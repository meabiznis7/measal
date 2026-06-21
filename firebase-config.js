// ============================================================
// firebase-config.js
// Tüm sayfalar bu dosyayı <script type="module" src="js/firebase-config.js"></script>
// ile çağırır. Auth ve Firestore tek noktadan export edilir.
// ============================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getFunctions,
  httpsCallable
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyD1N7jRz5kho6gZgnwzl1CB4rs5zwWXaws",
  authDomain: "destek-sistemi-7bab2.firebaseapp.com",
  projectId: "destek-sistemi-7bab2",
  storageBucket: "destek-sistemi-7bab2.firebasestorage.app",
  messagingSenderId: "619705583828",
  appId: "1:619705583828:web:a85c754276030cb1c6d341",
  measurementId: "G-3CBJ062037"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const functionsInstance = getFunctions(app);

// Admin panelinden kullanıcıyı tamamen silmek için kullanılan fonksiyon
const deleteUserCompletely = httpsCallable(functionsInstance, "deleteUserCompletely");

// Admin e-postası tek noktadan yönetilir (admin.html ve rules bunu kullanır)
const ADMIN_EMAIL = "measal.yonetici@outlook.com";

// Google ile giriş/kayıt için provider
const googleProvider = new GoogleAuthProvider();

export {
  app,
  auth,
  db,
  ADMIN_EMAIL,
  googleProvider,
  deleteUserCompletely,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  signOut,
  updateProfile,
  doc,
  setDoc,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  runTransaction
};
