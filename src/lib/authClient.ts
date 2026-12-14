"use client";

import type { Auth, User } from "firebase/auth";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInAnonymously,
  signOut as fbSignOut,
} from "firebase/auth";
import {
  AuthService,
  type AuthState,
  type FirebaseAuthLike,
  type FirebaseUserLike,
  type HumUser,
} from "@/core/auth/authService";

/**
 * Bridge between the real Firebase `Auth` instance and the framework-independent
 * AuthService in core. Keeping this adapter thin lets tests (and a future
 * React Native app) swap the handler set without touching UI code.
 */

function toFirebaseAuthLike(auth: Auth): FirebaseAuthLike {
  return {
    get currentUser(): FirebaseUserLike | null {
      return (auth.currentUser as unknown as FirebaseUserLike) ?? null;
    },
    onAuthStateChanged(cb: (u: FirebaseUserLike | null) => void): () => void {
      return onAuthStateChanged(auth, (u: User | null) => cb(u as unknown as FirebaseUserLike | null));
    },
    signInWithPopup(provider: unknown) {
      return signInWithPopup(auth, provider as GoogleAuthProvider);
    },
    signInAnonymously() {
      return signInAnonymously(auth);
    },
    signOut() {
      return fbSignOut(auth);
    },
  };
}

export interface AuthClient {
  readonly service: AuthService;
  subscribe(listener: (state: AuthState) => void): () => void;
  getUser(): HumUser | null;
}

export function createAuthClient(configuredAuth: Auth | null): AuthClient {
  let lastState: AuthState = {
    mode: configuredAuth ? "firebase" : "local-guest",
    user: null,
    error: null,
    busy: false,
  };
  const listeners = new Set<(state: AuthState) => void>();
  const emit = (state: AuthState) => {
    lastState = state;
    for (const fn of listeners) fn(state);
  };

  const authService = new AuthService({
    auth: configuredAuth ? toFirebaseAuthLike(configuredAuth) : null,
    onUserChanged: (user) => {
      emit({ ...lastState, user, busy: false, error: null });
    },
    onStateEmitted: (state) => emit(state),
  });

  return {
    service: authService,
    subscribe(listener) {
      listeners.add(listener);
      listener(lastState);
      return () => {
        listeners.delete(listener);
      };
    },
    getUser() {
      return lastState.user;
    },
  };
}
