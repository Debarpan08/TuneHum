"use client";

import { initializeApp, getApp, getApps, type FirebaseApp } from "firebase/app";

/**
 * Firebase client config from NEXT_PUBLIC_* env vars. All of these are
 * public by design (Firebase web SDK identifiers). The app also works
 * without them: it then runs in local-guest mode.
 */

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export function readFirebaseConfig(): FirebaseConfig | null {
  const cfg = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  if (Object.values(cfg).every(Boolean)) return cfg as FirebaseConfig;
  return null;
}

let app: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === "undefined") return null; // browser-only
  if (app !== null) return app;
  const cfg = readFirebaseConfig();
  if (!cfg) return null;
  try {
    app = getApps().length ? getApp() : initializeApp(cfg);
    return app;
  } catch {
    return null;
  }
}
