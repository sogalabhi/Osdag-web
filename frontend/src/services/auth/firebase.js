/**
 * Firebase app configuration.
 *
 * The values come from `VITE_FIREBASE_*` environment variables. The historical
 * project config is the fallback so an existing deployment keeps working while
 * it migrates its build-time configuration.
 */
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyA7jWyaZrnUW-bUvPO3rUemcGodEOLTsfg",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "osdag-web.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "osdag-web",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "osdag-web.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "626332992229",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:626332992229:web:55ba0732271dad426c0a0c",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-THD12GCPGB",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
