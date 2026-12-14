"use client";

import { useEffect, useState } from "react";
import { getAuth, type Auth } from "firebase/auth";
import { getFirebaseApp } from "./firebase";
import { createAuthClient, type AuthClient } from "./authClient";
import type { AuthState } from "@/core/auth/authService";

export interface UseAuthResult {
  state: AuthState;
  client: AuthClient | null;
  /** True when Firebase env vars are present and the SDK initialized. */
  firebaseConfigured: boolean;
}

const INIT_STATE: AuthState = { mode: "local-guest", user: null, error: null, busy: false };

export function useAuth(): UseAuthResult {
  const [client, setClient] = useState<AuthClient | null>(null);
  const [state, setState] = useState<AuthState>(INIT_STATE);
  const [firebaseConfigured, setConfigured] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;
    let created: AuthClient | null = null;

    (async () => {
      let auth: Auth | null = null;
      try {
        const app = getFirebaseApp();
        if (app) auth = getAuth(app);
      } catch {
        auth = null;
      }
      if (cancelled) return;
      setConfigured(Boolean(auth));

      created = createAuthClient(auth);
      if (cancelled) {
        created.service.dispose();
        return;
      }
      setClient(created);
      // Emit the current state right away, then listen for sign-in/out events.
      unsubscribe = created.subscribe(setState);
      setState(created.service.AuthState);
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
      created?.service.dispose();
    };
  }, []);

  return { state, client, firebaseConfigured };
}
