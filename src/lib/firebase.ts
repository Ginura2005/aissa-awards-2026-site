import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
// Web config comes from env vars (see .env.example). These values are
// public by design in any Firebase web app; access is controlled by firestore.rules.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
  firestoreDatabaseId: import.meta.env.VITE_FIRESTORE_DATABASE_ID,
};

const app = initializeApp(firebaseConfig);

// ── App Check DISABLED ────────────────────────────────────────────────────────
// App Check with reCAPTCHA v3 requires awards.aissa.lk to be registered in
// both the Google reCAPTCHA admin console AND Firebase App Check settings.
// Until that registration is confirmed, App Check blocks ALL Firestore reads,
// causing the leaderboard and admin to hang indefinitely.
// To re-enable: register the domain, then uncomment the block below.
//
// import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
// if (import.meta.env.DEV) { (self as any).FIREBASE_APPCHECK_DEBUG_TOKEN = true; }
// if (import.meta.env.VITE_RECAPTCHA_SITE_KEY) {
//   initializeAppCheck(app, {
//     provider: new ReCaptchaV3Provider(import.meta.env.VITE_RECAPTCHA_SITE_KEY),
//     isTokenAutoRefreshEnabled: true,
//   });
// }

// ── Firestore with offline persistence (IndexedDB) ────────────────────────────
// persistentLocalCache: caches all reads in IndexedDB so:
//   • Offline reads are 100% FREE (served from IndexedDB)
//   • UI shows cached data instantly on reconnect before server sync
//   • persistentMultipleTabManager shares the cache across tabs
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
}, firebaseConfig.firestoreDatabaseId || undefined);

// ── Shared settings cache (module-level, 30-min TTL) ─────────────────────────
// All pages call getSettings() instead of raw getDoc(settings/global).
// This means settings are fetched at most once per 30 minutes per tab,
// shared across all components — no more 6 independent fetches.
import { doc, getDoc } from 'firebase/firestore';

interface AppSettings {
  leaderboardVisible?: boolean;
  winnersVisible?: boolean;
  nominationsOpen?: boolean;
  nominationDeadline?: number;
  nominationsOpenDate?: number;
  judgingStartDate?: number;
  installationDate?: number;
  scoringWeights?: { instagram: number; facebook: number; whatsapp: number; linkedin: number };
  awardYear?: string;
  [key: string]: unknown;
}

let _settingsCache: AppSettings | null = null;
let _settingsCacheTime = 0;
const SETTINGS_TTL_MS = 5 * 60 * 1000; // 5 minutes

export async function getSettings(): Promise<AppSettings> {
  const now = Date.now();

  // 1. Module-level memory cache (fastest — zero reads)
  if (_settingsCache && now - _settingsCacheTime < SETTINGS_TTL_MS) {
    return _settingsCache;
  }

  // 2. sessionStorage cache (survives page navigation within a tab)
  const stored = sessionStorage.getItem('aissa_settings');
  const storedTime = parseInt(sessionStorage.getItem('aissa_settings_time') || '0', 10);
  if (stored && now - storedTime < SETTINGS_TTL_MS) {
    _settingsCache = JSON.parse(stored);
    _settingsCacheTime = storedTime;
    return _settingsCache!;
  }

  // 3. Firestore fetch (costs 1 read, max once per 30 min)
  try {
    const snap = await getDoc(doc(db, 'settings', 'global'));
    const data: AppSettings = snap.exists() ? (snap.data() as AppSettings) : {};
    _settingsCache = data;
    _settingsCacheTime = now;
    sessionStorage.setItem('aissa_settings', JSON.stringify(data));
    sessionStorage.setItem('aissa_settings_time', now.toString());
    return data;
  } catch {
    return _settingsCache ?? {};
  }
}

/** Call this after admin writes new settings so all pages see fresh data. */
export function invalidateSettingsCache() {
  _settingsCache = null;
  _settingsCacheTime = 0;
  sessionStorage.removeItem('aissa_settings');
  sessionStorage.removeItem('aissa_settings_time');
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const signInWithGoogle = () => signInWithPopup(auth, googleProvider);
export const logout = () => signOut(auth);
