// ============================================================
//  FIREBASE CONFIGURATION
//  Replace the firebaseConfig values with YOUR Firebase project
//  credentials from https://console.firebase.google.com
// ============================================================

import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, inMemoryPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDdyZe6voifnFyx4iQc1VJRVeEEYwnOdN4",
  authDomain: "zainab-skillup.firebaseapp.com",
  projectId: "zainab-skillup",
  storageBucket: "zainab-skillup.firebasestorage.app",
  messagingSenderId: "256559385545",
  appId: "1:256559385545:web:61dcf1e7928515f0993618",
  measurementId: "G-P6M9HLZTP0"
};

// Guard against double-initialisation during hot reloads
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Use inMemoryPersistence to avoid the Android "String cannot be cast to Boolean"
// crash that occurs with getReactNativePersistence + New Architecture in Expo Go.
// Users will stay logged in for the session; re-login is required after closing the app.
let auth;
try {
  auth = initializeAuth(app, { persistence: inMemoryPersistence });
} catch (e) {
  // Auth already initialized (e.g. fast-refresh)
  auth = getAuth(app);
}

export { auth };
export const db = getFirestore(app);
export default app;
