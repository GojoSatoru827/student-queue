import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// =========================================================================
// ВСТАВЬ СЮДА СВОИ КЛЮЧИ ИЗ FIREBASE (Project Settings -> Your apps -> Web)
// =========================================================================
const firebaseConfig = {
  apiKey: "ВСТАВЬ_API_KEY",
  authDomain: "ВСТАВЬ_PROJECT_ID.firebaseapp.com",
  projectId: "ВСТАВЬ_PROJECT_ID",
  storageBucket: "ВСТАВЬ_PROJECT_ID.appspot.com",
  messagingSenderId: "ВСТАВЬ_SENDER_ID",
  appId: "ВСТАВЬ_APP_ID"
};

export const isFirebaseConfigured = firebaseConfig.apiKey !== "ВСТАВЬ_API_KEY";

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const db = app ? getFirestore(app) : null;
