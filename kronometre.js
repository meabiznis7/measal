// ============================================================
// kronometre.js — Measal Kronometre Modülü
// Pomodoro + Serbest Kronometre + Firestore istatistik/geçmiş
// ============================================================

import {
    auth, db, ADMIN_EMAIL, onAuthStateChanged, signOut,
    collection, addDoc, query, where, orderBy, onSnapshot, serverTimestamp
} from "./firebase-config.js?v=2";

import { limit as fsLimit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ====================== DOM REFERANSLARI ====================== */
const loginGate   = document.getElementById("loginGate");
const appArea      = document.getElementById("appArea");
const loggedOutNav = document.getElementById("loggedOutNav");
const loggedInNav  = document.getElementById("loggedInNav");
const navUserName  = document.getElementById("navUserName");

const tabPomodoro  = document.getElementById("tabPomodoro");
const tabStopwatch = document.getElementById("tabStopwatch");
const pomodoroCard = document.getElementById("pomodoroCard");
const stopwatchCard = document.getElementById("stopwatchCard");

const phasePill   = document.getElementById("phasePill");
const phaseLabel  = document.getElementById("phaseLabel");
const ringProgress = document.getElementById("ringProgress");
const pomoTimeDisplay = document.getElementById("pomoTimeDisplay");
const pomoCycleLabel  = document.getElementById("pomoCycleLabel");
const pomoStartBtn = document.getElementById("pomoStartBtn");
const pomoResetBtn = document.getElementById("pomoResetBtn");
const pomoSkipBtn  = document.getElementById("pomoSkipBtn");
const pomoDotsRow  = document.getElementById("pomoDotsRow");

const settingsToggle = document.getElementById("settingsToggle");
const settingsPanel  = document.getElementById("settingsPanel");
const setWork        = document.getElementById("setWork");
const setShortBreak  = document.getElementById("setShortBreak");
const setLongBreak   = document.getElementById("setLongBreak");
const setLongEvery   = document.getElementById("setLongEvery");
const setSound       = document.getElementById("setSound");
const setAutoStart   = document.getElementById("setAutoStart");
const settingsCancelBtn = document.getElementById("settingsCancelBtn");
const settingsSaveBtn   = document.getElementById("settingsSaveBtn");

const swTimeDisplay = document.getElementById("swTimeDisplay");
const swLapCount    = document.getElementById("swLapCount");
const swStartBtn    = document.getElementById("swStartBtn");
const swResetBtn    = document.getElementById("swResetBtn");
const swLapBtn      = document.getElementById("swLapBtn");
const lapList       = document.getElementById("lapList");

const statTodayMinutes = document.getElementById("statTodayMinutes");
const statTodayPomos   = document.getElementById("statTodayPomos");
const statStreak       = document.getElementById("statStreak");
const weekChart         = document.getElementById("weekChart");
const historyList       = document.getElementById("historyList");

const toast = document.getElementById("toast");

const RING_CIRCUMFERENCE = 2 * Math.PI * 124;
ringProgress.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
ringProgress.style.strokeDashoffset = `0`;

/* ====================== TOAST ====================== */
let toastTimer = null;
function showToast(msg, icon = "✅") {
    toast.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

/* ====================== BİLDİRİM SESİ (Web Audio, dosyasız) ====================== */
function playChime() {
    if (!setSound.checked) return;
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const now = ctx.currentTime;
        [0, 0.18, 0.36].forEach((delay, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.value = i === 2 ? 1046.5 : 880; // hafif melodik üçleme
            gain.gain.setValueAtTime(0, now + delay);
            gain.gain.linearRampToValueAtTime(0.22, now + delay + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + delay);
            osc.stop(now + delay + 0.4);
        });
        setTimeout(() => ctx.close(), 1200);
    } catch (e) { /* sessiz geç */ }
}

/* ====================== AUTH ====================== */
let currentUser = null;

onAuthStateChanged(auth, (user) => {
    currentUser = user;
    if (user) {
        loginGate.style.display = "none";
        appArea.style.display = "block";
        loggedInNav.style.display = "flex";
        loggedOutNav.style.display = "none";
        navUserName.textContent = user.displayName || user.email;
        initStatsListeners(user.uid);
    } else {
        loginGate.style.display = "block";
        appArea.style.display = "none";
        loggedInNav.style.display = "none";
        loggedOutNav.style.display = "flex";
        pausePomodoro();
        pauseStopwatch();
    }
});

document.getElementById("logoutBtn")?.addEventListener("click", async () => {
    await signOut(auth);
});

/* ====================== AYARLAR (localStorage'da kalıcı) ====================== */
const SETTINGS_KEY = "measal_kronometre_settings_v1";
function loadSettings() {
    try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { work: 25, shortBreak: 5, longBreak: 15, longEvery: 4, sound: true, autoStart: false };
}
function saveSettingsToStorage(s) {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) {}
}

let settings = loadSettings();
applySettingsToInputs();

function applySettingsToInputs() {
    setWork.value = settings.work;
    setShortBreak.value = settings.shortBreak;
    setLongBreak.value = settings.longBreak;
    setLongEvery.value = settings.longEvery;
    setSound.checked = settings.sound;
    setAutoStart.checked = settings.autoStart;
}

settingsToggle.addEventListener("click", () => {
    settingsPanel.classList.toggle("open");
});
settingsCancelBtn.addEventListener("click", () => {
    applySettingsToInputs();
    settingsPanel.classList.remove("open");
});
settingsSaveBtn.addEventListener("click", () => {
    const work = clampInt(setWork.value, 1, 180, 25);
    const shortBreak = clampInt(setShortBreak.value, 1, 60, 5);
    const longBreak = clampInt(setLongBreak.value, 1, 90, 15);
    const longEvery = clampInt(setLongEvery.value, 2, 12, 4);
    settings = { work, shortBreak, longBreak, longEvery, sound: setSound.checked, autoStart: setAutoStart.checked };
    saveSettingsToStorage(settings);
    settingsPanel.classList.remove("open");
    resetPomodoro(true);
    showToast("Ayarlar kaydedildi", "⚙️");
});
function clampInt(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

/* ====================== MODE TABS ====================== */
function setMode(mode) {
    const isPomo = mode === "pomodoro";
    tabPomodoro.classList.toggle("active", isPomo);
    tabStopwatch.classList.toggle("active", !isPomo);
    pomodoroCard.style.display = isPomo ? "block" : "none";
    stopwatchCard.style.display = isPomo ? "none" : "block";
}
tabPomodoro.addEventListener("click", () => setMode("pomodoro"));
tabStopwatch.addEventListener("click", () => setMode("stopwatch"));

/* ====================== POMODORO MOTORU ====================== */
const PHASES = { WORK: "work", SHORT_BREAK: "short_break", LONG_BREAK: "long_break" };

let pomoState = {
    phase: PHASES.WORK,
    pomoIndex: 1,
    remainingSec: settings.work * 60,
    totalSec: settings.work * 60,
    running: false,
    intervalId: null,
    sessionStartedAt: null,
};

function phaseDurationSec(phase) {
    if (phase === PHASES.WORK) return settings.work * 60;
    if (phase === PHASES.SHORT_BREAK) return settings.shortBreak * 60;
    return settings.longBreak * 60;
}

function renderPomoDots() {
    const total = settings.longEvery;
    pomoDotsRow.innerHTML = "";
    for (let i = 1; i <= total; i++) {
        const dot = document.createElement("div");
        dot.className = "pomo-dot";
        if (i < pomoState.pomoIndex) dot.classList.add("done");
        else if (i === pomoState.pomoIndex && pomoState.phase === PHASES.WORK) dot.classList.add("current");
        pomoDotsRow.appendChild(dot);
    }
}

function fmtTime(totalSeconds) {
    const m = Math.floor(totalSeconds / 60);
    const s = Math.floor(totalSeconds % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function renderPomoUI() {
    pomoTimeDisplay.textContent = fmtTime(pomoState.remainingSec);

    const isWork = pomoState.phase === PHASES.WORK;
    pomodoroCard.classList.toggle("work-state", isWork);
    pomodoroCard.classList.toggle("break-state", !isWork);
    phasePill.classList.toggle("break", !isWork);
    ringProgress.classList.toggle("break", !isWork);

    if (pomoState.phase === PHASES.WORK) {
        phaseLabel.textContent = "ÇALIŞMA ZAMANI";
        pomoCycleLabel.textContent = `${pomoState.pomoIndex}. Pomodoro`;
    } else if (pomoState.phase === PHASES.SHORT_BREAK) {
        phaseLabel.textContent = "KISA MOLA";
        pomoCycleLabel.textContent = "Biraz nefes al";
    } else {
        phaseLabel.textContent = "UZUN MOLA";
        pomoCycleLabel.textContent = "Kendine iyi bak";
    }

    const progressRatio = 1 - (pomoState.remainingSec / pomoState.totalSec);
    ringProgress.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - progressRatio)}`;

    pomoStartBtn.textContent = pomoState.running ? "⏸" : "▶";
    renderPomoDots();
}

function startPomodoro() {
    if (!currentUser) { showToast("Önce giriş yapmalısın", "🔒"); return; }
    if (pomoState.running) return;
    pomoState.running = true;
    if (!pomoState.sessionStartedAt) pomoState.sessionStartedAt = new Date();
    pomoState.intervalId = setInterval(tickPomodoro, 1000);
    renderPomoUI();
}

function pausePomodoro() {
    pomoState.running = false;
    if (pomoState.intervalId) { clearInterval(pomoState.intervalId); pomoState.intervalId = null; }
    renderPomoUI();
}

function tickPomodoro() {
    pomoState.remainingSec -= 1;
    if (pomoState.remainingSec <= 0) {
        completePhase();
        return;
    }
    renderPomoUI();
}

function completePhase() {
    pausePomodoro();
    playChime();

    const finishedPhase = pomoState.phase;
    const plannedSec = pomoState.totalSec;

    if (finishedPhase === PHASES.WORK) {
        logSession({
            type: "pomodoro_work",
            durationSec: plannedSec,
            pomoIndex: pomoState.pomoIndex,
        });
        showToast(`${settings.work} dakikalık pomodoro tamamlandı 🎉`, "🍅");
    } else {
        showToast("Mola bitti, devam edelim!", "☕");
    }

    if (finishedPhase === PHASES.WORK) {
        const isLongBreakTime = pomoState.pomoIndex % settings.longEvery === 0;
        pomoState.phase = isLongBreakTime ? PHASES.LONG_BREAK : PHASES.SHORT_BREAK;
    } else {
        pomoState.phase = PHASES.WORK;
        pomoState.pomoIndex += 1;
    }

    pomoState.totalSec = phaseDurationSec(pomoState.phase);
    pomoState.remainingSec = pomoState.totalSec;
    pomoState.sessionStartedAt = null;
    renderPomoUI();

    if (settings.autoStart) {
        setTimeout(() => startPomodoro(), 600);
    }
}

function resetPomodoro(silent) {
    pausePomodoro();
    pomoState.phase = PHASES.WORK;
    pomoState.pomoIndex = 1;
    pomoState.totalSec = phaseDurationSec(PHASES.WORK);
    pomoState.remainingSec = pomoState.totalSec;
    pomoState.sessionStartedAt = null;
    renderPomoUI();
    if (!silent) showToast("Sıfırlandı", "↺");
}

function skipPhase() {
    if (!currentUser) { showToast("Önce giriş yapmalısın", "🔒"); return; }
    pausePomodoro();
    const finishedPhase = pomoState.phase;
    if (finishedPhase === PHASES.WORK) {
        const isLongBreakTime = pomoState.pomoIndex % settings.longEvery === 0;
        pomoState.phase = isLongBreakTime ? PHASES.LONG_BREAK : PHASES.SHORT_BREAK;
    } else {
        pomoState.phase = PHASES.WORK;
        pomoState.pomoIndex += 1;
    }
    pomoState.totalSec = phaseDurationSec(pomoState.phase);
    pomoState.remainingSec = pomoState.totalSec;
    pomoState.sessionStartedAt = null;
    renderPomoUI();
}

pomoStartBtn.addEventListener("click", () => {
    if (pomoState.running) pausePomodoro();
    else startPomodoro();
});
pomoResetBtn.addEventListener("click", () => resetPomodoro(false));
pomoSkipBtn.addEventListener("click", skipPhase);

renderPomoUI();

/* ====================== SERBEST KRONOMETRE ====================== */
let swState = {
    running: false,
    startTs: null,
    elapsedMs: 0,
    intervalId: null,
    laps: [],
};

function fmtStopwatch(ms) {
    const totalMs = Math.max(0, ms);
    const m = Math.floor(totalMs / 60000);
    const s = Math.floor((totalMs % 60000) / 1000);
    const tenth = Math.floor((totalMs % 1000) / 100);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${tenth}`;
}

function renderStopwatch() {
    const currentElapsed = swState.elapsedMs + (swState.running ? performance.now() - swState.startTs : 0);
    swTimeDisplay.textContent = fmtStopwatch(currentElapsed);
    swStartBtn.textContent = swState.running ? "⏸" : "▶";
    swLapCount.textContent = `${swState.laps.length} tur`;
}

function startStopwatch() {
    if (!currentUser) { showToast("Önce giriş yapmalısın", "🔒"); return; }
    if (swState.running) return;
    swState.running = true;
    swState.startTs = performance.now();
    swState.intervalId = setInterval(renderStopwatch, 100);
    renderStopwatch();
}

function pauseStopwatch() {
    if (!swState.running) { renderStopwatch(); return; }
    swState.elapsedMs += performance.now() - swState.startTs;
    swState.running = false;
    if (swState.intervalId) { clearInterval(swState.intervalId); swState.intervalId = null; }
    renderStopwatch();
}

function resetStopwatch() {
    const totalElapsed = swState.elapsedMs + (swState.running ? performance.now() - swState.startTs : 0);
    pauseStopwatch();

    if (totalElapsed >= 10000) {
        logSession({
            type: "stopwatch",
            durationSec: Math.round(totalElapsed / 1000),
            laps: swState.laps.length,
        });
        showToast("Kronometre oturumu kaydedildi", "⏱");
    }

    swState = { running: false, startTs: null, elapsedMs: 0, intervalId: null, laps: [] };
    lapList.innerHTML = "";
    renderStopwatch();
}

function addLap() {
    if (!swState.running && swState.elapsedMs === 0) return;
    const currentElapsed = swState.elapsedMs + (swState.running ? performance.now() - swState.startTs : 0);
    swState.laps.push(currentElapsed);
    renderLaps();
    renderStopwatch();
}

function renderLaps() {
    lapList.innerHTML = swState.laps.slice().reverse().map((t, idx) => {
        const lapNum = swState.laps.length - idx;
        return `<div class="lap-row"><span class="lap-n">Tur ${lapNum}</span><span class="lap-t">${fmtStopwatch(t)}</span></div>`;
    }).join("");
}

swStartBtn.addEventListener("click", () => {
    if (swState.running) pauseStopwatch();
    else startStopwatch();
});
swResetBtn.addEventListener("click", resetStopwatch);
swLapBtn.addEventListener("click", addLap);

renderStopwatch();

/* ====================== FIRESTORE: OTURUM KAYDETME ====================== */
async function logSession({ type, durationSec, pomoIndex = null, laps = null }) {
    if (!currentUser) return;
    try {
        await addDoc(collection(db, "sessions"), {
            uid: currentUser.uid,
            type,
            durationSec,
            pomoIndex,
            laps,
            createdAt: serverTimestamp(),
            dayKey: localDayKey(new Date()),
        });
    } catch (err) {
        console.error("Oturum kaydedilemedi:", err);
        showToast("Oturum kaydedilemedi, internetini kontrol et", "⚠️");
    }
}

function localDayKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

/* ====================== FIRESTORE: İSTATİSTİK DİNLEYİCİLERİ ====================== */
let unsubSessions = null;

function initStatsListeners(uid) {
    if (unsubSessions) unsubSessions();

    const q = query(
        collection(db, "sessions"),
        where("uid", "==", uid),
        orderBy("createdAt", "desc"),
        fsLimit(500)
    );

    unsubSessions = onSnapshot(q, (snap) => {
        const sessions = [];
        snap.forEach(docSnap => sessions.push({ id: docSnap.id, ...docSnap.data() }));
        renderStats(sessions);
        renderHistory(sessions);
    }, (err) => {
        console.error("İstatistikler yüklenemedi:", err);
        historyList.innerHTML = `<div class="history-empty">İstatistikler yüklenemedi: ${escapeHtml(err.message)}</div>`;
    });
}

function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str || "";
    return div.innerHTML;
}

function renderStats(sessions) {
    const todayKey = localDayKey(new Date());

    let todaySec = 0;
    let todayPomos = 0;
    const daySet = new Set();

    sessions.forEach(s => {
        if (!s.dayKey) return;
        daySet.add(s.dayKey);
        if (s.dayKey === todayKey) {
            todaySec += s.durationSec || 0;
            if (s.type === "pomodoro_work") todayPomos += 1;
        }
    });

    statTodayMinutes.textContent = Math.round(todaySec / 60);
    statTodayPomos.textContent = todayPomos;

    // Streak: bugünden (veya en son çalışılan günden) geriye, ara vermeden çalışılan gün sayısı
    let streak = 0;
    let cursor = new Date();
    if (!daySet.has(todayKey)) {
        cursor.setDate(cursor.getDate() - 1);
    }
    while (daySet.has(localDayKey(cursor))) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
    }
    statStreak.textContent = streak;

    renderWeekChart(sessions);
}

function renderWeekChart(sessions) {
    const days = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        days.push({ key: localDayKey(d), label: d.toLocaleDateString("tr-TR", { weekday: "short" }).slice(0, 3), totalSec: 0 });
    }
    const dayMap = {};
    days.forEach(d => dayMap[d.key] = d);

    sessions.forEach(s => {
        if (s.dayKey && dayMap[s.dayKey]) {
            dayMap[s.dayKey].totalSec += (s.durationSec || 0);
        }
    });

    const maxSec = Math.max(...days.map(d => d.totalSec), 1);

    weekChart.innerHTML = days.map(d => {
        const heightPct = Math.max(4, Math.round((d.totalSec / maxSec) * 100));
        const minutes = Math.round(d.totalSec / 60);
        return `
            <div class="week-bar-wrap">
                <div class="week-bar ${d.totalSec > 0 ? 'has-data' : ''}" style="height:${heightPct}%;" title="${minutes} dakika"></div>
                <div class="week-bar-lbl">${d.label}</div>
            </div>
        `;
    }).join("");
}

function renderHistory(sessions) {
    const recent = sessions.slice(0, 12);
    if (recent.length === 0) {
        historyList.innerHTML = `<div class="history-empty">Henüz tamamlanmış bir oturumun yok.</div>`;
        return;
    }
    historyList.innerHTML = recent.map(s => {
        const isPomo = s.type === "pomodoro_work";
        const icon = isPomo ? "🍅" : "⏱";
        const title = isPomo ? `${s.pomoIndex ? s.pomoIndex + ". " : ""}Pomodoro` : "Serbest Kronometre";
        const minutes = Math.round((s.durationSec || 0) / 60);
        const durLabel = minutes > 0 ? `${minutes} dk` : `${s.durationSec || 0} sn`;
        const dateLabel = s.createdAt && s.createdAt.toDate
            ? s.createdAt.toDate().toLocaleDateString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
            : "";
        return `
            <div class="history-row">
                <span class="hicon">${icon}</span>
                <div class="hbody">
                    <div class="htitle">${title}</div>
                    <div class="hmeta">${dateLabel}</div>
                </div>
                <span class="hdur">${durLabel}</span>
            </div>
        `;
    }).join("");
}

/* ====================== SEKME KAPANIRKEN UYARI (veri kaybını önle) ====================== */
window.addEventListener("beforeunload", (e) => {
    if (pomoState.running || swState.running) {
        e.preventDefault();
        e.returnValue = "";
    }
});
