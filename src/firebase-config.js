// Firebase web config (public values, not secrets). Leave null to run without login (data stays on this device).
// Fill from Firebase console > Project settings > Your apps > Web app, or set VITE_FIREBASE_* env vars at build time.
const env = import.meta.env || {};
export const firebaseConfig = env.VITE_FIREBASE_API_KEY ? {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
} : null;

/** Local development/tests: VITE_FIREBASE_EMULATOR=127.0.0.1 uses the Auth (9099) and Firestore (8080) emulators. */
export const emulaattori = env.VITE_FIREBASE_EMULATOR || null;
