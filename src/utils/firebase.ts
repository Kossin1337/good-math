import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, type Auth } from "firebase/auth";


//TODO: move these values to .env in a moment

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string,
};

// const firebaseConfig = {
//   apiKey: process.env.VITE_FIREBASE_API_KEY as string,
//   authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN as string,
//   projectId: process.env.VITE_FIREBASE_PROJECT_ID as string,
//   storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET as string,
//   messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string,
//   appId: process.env.VITE_FIREBASE_APP_ID as string,
// };


// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Firestore instance
export const db = getFirestore(app);

// Auth (Google sign-in for the owner panel). Created lazily: getAuth() throws when the
// API key is missing, and the panel's demo mode must still work without Firebase config.
let authInstance: Auth | null = null;
export const getFirebaseAuth = (): Auth => (authInstance ??= getAuth(app));
