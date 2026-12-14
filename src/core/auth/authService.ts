/**
 * Framework-independent authentication service.
 *
 * - Firebase Google Sign-In and optional anonymous sign-in when Firebase is
 *   configured (config injected by the caller from NEXT_PUBLIC_FIREBASE_*).
 * - A fully local guest mode when Firebase is unavailable, so the app always
 *   works without any mandatory backend.
 *
 * Dependencies are injected for testability: tests pass a stub `Auth`-like
 * object and never touch the network.
 */

export interface HumUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isGuest: boolean;
  /** "google" | "anonymous" | "local-guest" */
  provider: string;
}

export type AuthMode = "unconfigured" | "firebase" | "local-guest";

export interface AuthState {
  mode: AuthMode;
  user: HumUser | null;
  error: string | null;
  busy: boolean;
}

export interface AuthHandlers {
  onUserChanged: (user: HumUser | null) => void;
  onStateEmitted: (state: AuthState) => void;
  /** Minimal surface of firebase/auth used; injectable for tests. */
  auth: FirebaseAuthLike | null;
}

/** Structural subset of firebase Auth needed here. */
export interface FirebaseAuthLike {
  currentUser: FirebaseUserLike | null;
  onAuthStateChanged(cb: (user: FirebaseUserLike | null) => void): () => void;
  signInWithPopup(provider: unknown): Promise<{ user: FirebaseUserLike }>;
  signInAnonymously(): Promise<{ user: FirebaseUserLike }>;
  signOut(): Promise<void>;
  setPersistence?(mode: unknown): Promise<void>;
}

export interface FirebaseUserLike {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
  providerId?: string;
  providerData?: Array<{ providerId: string } | null>;
}

const GUEST_STORAGE_KEY = "humtune.guest-uid";

function toHumUser(u: FirebaseUserLike | null): HumUser | null {
  if (!u) return null;
  const provider =
    u.providerData?.find((p) => p?.providerId?.includes("google"))?.providerId ??
    (u.isAnonymous ? "anonymous" : (u.providerId ?? "unknown"));
  return {
    uid: u.uid,
    displayName: u.displayName,
    email: u.email,
    photoURL: u.photoURL,
    isGuest: u.isAnonymous,
    provider,
  };
}

export class AuthService {
  private state: AuthState;
  private unsubFb: (() => void) | null = null;

  constructor(private h: AuthHandlers) {
    const configured = Boolean(h.auth);
    this.state = { mode: configured ? "firebase" : "local-guest", user: null, error: null, busy: false };
    if (configured && h.auth) {
      this.unsubFb = h.auth.onAuthStateChanged((u) => {
        this.setUser(toHumUser(u));
      });
    }
    this.emit();
  }

  /**
   * Store the signed-in user in this service's own state before notifying
   * listeners. Without this, a later `setBusy(false)` emit would spread the
   * old state (user: null) and clear the freshly signed-in user.
   */
  private setUser(user: HumUser | null) {
    this.state = { ...this.state, user, busy: false, error: null };
    this.h.onUserChanged(user);
  }

  private emit() {
    this.h.onStateEmitted({ ...this.state });
  }

  setBusy(busy: boolean, error: string | null = this.state.error) {
    this.state = { ...this.state, busy, error };
    this.emit();
  }

  private setError(error: string | null) {
    this.state = { ...this.state, error, busy: false };
    this.emit();
  }

  get AuthState(): Readonly<AuthState> {
    return this.state;
  }

  /** True when Google sign-in is available (Firebase configured). */
  get googleAvailable(): boolean {
    return this.state.mode === "firebase";
  }

  /** Sign in with Google via Firebase popup. */
  async signInWithGoogle(): Promise<HumUser | null> {
    if (!this.h.auth) throw new Error("Firebase is not configured; use guest mode.");
    this.setBusy(true);
    try {
      const { GoogleAuthProvider } = await import("firebase/auth");
      const provider = new GoogleAuthProvider();
      provider.addScope("email");
      const cred = await this.h.auth.signInWithPopup(provider);
      this.setBusy(false, null);
      const user = toHumUser(cred.user);
      this.setUser(user);
      return user;
    } catch (err) {
      const e = err as { code?: string; message?: string };
      const friendly =
        e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request"
          ? "Sign-in cancelled."
          : e.message ?? "Google sign-in failed.";
      this.setError(friendly);
      return null;
    }
  }

  /**
   * Continue as a guest.
   *
   * With Firebase configured this signs in anonymously so the same UID
   * survives reloads; otherwise it creates a device-local guest identity.
   */
  async signInAsGuest(): Promise<HumUser | null> {
    if (this.h.auth) {
      this.setBusy(true);
      try {
        const { signInAnonymously } = await import("firebase/auth");
        void signInAnonymously; // shadowed; use injected handler for testability
        const cred = await this.h.auth.signInAnonymously();
        this.setBusy(false, null);
        const user = toHumUser(cred.user);
        this.setUser(user);
        return user;
      } catch (err) {
        this.setError((err as Error).message ?? "Guest sign-in failed.");
        return null;
      }
    }
    // Local guest: stable per-device identity, no network involved.
    let uid: string;
    try {
      uid = localStorage.getItem(GUEST_STORAGE_KEY) ?? "";
      if (!uid) {
        uid =
          "guest-" +
          (typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID().slice(0, 8)
            : Math.random().toString(36).slice(2, 10));
        localStorage.setItem(GUEST_STORAGE_KEY, uid);
      }
    } catch {
      uid = "guest-session";
    }
    const user: HumUser = {
      uid,
      displayName: "Guest",
      email: null,
      photoURL: null,
      isGuest: true,
      provider: "local-guest",
    };
    this.setUser(user);
    return user;
  }

  async signOut(): Promise<void> {
    if (this.h.auth) {
      try {
        await this.h.auth.signOut();
        this.setUser(null);
        return;
      } catch (err) {
        this.setError((err as Error).message ?? "Sign out failed.");
        return;
      }
    }
    try {
      localStorage.removeItem(GUEST_STORAGE_KEY);
    } catch {
      // private mode: session identity only
    }
    this.setUser(null);
  }

  dispose() {
    this.unsubFb?.();
    this.unsubFb = null;
  }
}

/** Convenience: build `AuthHandlers`-style wiring from plain callbacks. */
export function wireAuthService(
  auth: FirebaseAuthLike | null,
  onUserChanged: (user: HumUser | null) => void,
  onStateEmitted: (state: AuthState) => void,
): AuthService {
  return new AuthService({ auth, onUserChanged, onStateEmitted });
}
