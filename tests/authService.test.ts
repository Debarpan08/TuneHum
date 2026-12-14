import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AuthService,
  type AuthState,
  type FirebaseAuthLike,
  type FirebaseUserLike,
} from "@/core/auth/authService";

const user = (over: Partial<FirebaseUserLike> = {}): FirebaseUserLike => ({
  uid: "u1",
  displayName: "Ada Lovelace",
  email: "ada@example.com",
  photoURL: null,
  isAnonymous: false,
  providerData: [{ providerId: "google.com" }],
  ...over,
});

function makeAuthLike(initialUser: FirebaseUserLike | null = null): FirebaseAuthLike & {
  __setUser: (u: FirebaseUserLike | null) => void;
} {
  let current: FirebaseUserLike | null = initialUser;
  const listeners: Array<(u: FirebaseUserLike | null) => void> = [];
  return {
    get currentUser() {
      return current;
    },
    onAuthStateChanged(cb) {
      listeners.push(cb);
      return () => {
        const i = listeners.indexOf(cb);
        if (i >= 0) listeners.splice(i, 1);
      };
    },
    signInWithPopup: vi.fn(async () => ({
      user: (current = user({
        uid: "google-1",
        displayName: "Grace Hopper",
        email: "grace@example.com",
      }))!,
    })),
    signInAnonymously: vi.fn(async () => ({
      user: (current = user({ uid: "anon-1", isAnonymous: true, providerData: [] }))!,
    })),
    signOut: vi.fn(async () => {
      current = null;
    }),
    __setUser: (u) => {
      current = u;
      for (const fn of listeners) fn(u);
    },
  };
}

describe("AuthService with Firebase (Google + anonymous)", () => {
  it("reports the firebase mode and reacts to upstream sign-ins", () => {
    const auth = makeAuthLike();
    const onUser = vi.fn();
    const service = new AuthService({ auth, onUserChanged: onUser, onStateEmitted: vi.fn() });
    expect(service.googleAvailable).toBe(true);
    auth.__setUser(user({ uid: "google-1" }));
    expect(onUser).toHaveBeenCalledWith(expect.objectContaining({ uid: "google-1", isGuest: false }));
    service.dispose();
  });

  it("signs in with Google and maps provider data", async () => {
    const auth = makeAuthLike();
    const states: AuthState[] = [];
    const service = new AuthService({
      auth,
      onUserChanged: vi.fn(),
      onStateEmitted: (s) => states.push(s),
    });
    const u = await service.signInWithGoogle();
    expect(u?.provider).toBe("google.com");
    expect(u?.email).toBe("grace@example.com");
    expect(states.some((s) => s.busy)).toBe(true);
    expect(states[states.length - 1].busy).toBe(false);
  });

  it("surfaces a friendly message when the popup is closed", async () => {
    const auth = makeAuthLike();
    (auth.signInWithPopup as ReturnType<typeof vi.fn>).mockRejectedValue({
      code: "auth/popup-closed-by-user",
    });
    const states: AuthState[] = [];
    const service = new AuthService({
      auth,
      onUserChanged: vi.fn(),
      onStateEmitted: (s) => states.push(s),
    });
    const u = await service.signInWithGoogle();
    expect(u).toBeNull();
    expect(states[states.length - 1].error).toMatch(/cancelled|canceled|Sign-in/i);
  });

  it("falls back to anonymous guest sign-in when configured", async () => {
    const auth = makeAuthLike();
    const onUser = vi.fn();
    const service = new AuthService({ auth, onUserChanged: onUser, onStateEmitted: vi.fn() });
    const u = await service.signInAsGuest();
    expect(auth.signInAnonymously).toHaveBeenCalledOnce();
    expect(u?.isGuest).toBe(true);
    expect(onUser).toHaveBeenCalledWith(expect.objectContaining({ uid: "anon-1" }));
  });

  it("signs out via firebase", async () => {
    const auth = makeAuthLike();
    const onUser = vi.fn();
    const service = new AuthService({ auth, onUserChanged: onUser, onStateEmitted: vi.fn() });
    await service.signOut();
    expect(auth.signOut).toHaveBeenCalledOnce();
    expect(onUser).toHaveBeenLastCalledWith(null);
  });
});

describe("AuthService without Firebase (local guest)", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", {
      store: new Map<string, string>(),
      getItem(v: string) {
        return (this as any).store.get(v) ?? null;
      },
      setItem(k: string, v: string) {
        (this as any).store.set(k, v);
      },
      removeItem(k: string) {
        (this as any).store.delete(k);
      },
    });
  });

  it("runs in local-guest mode and keeps a stable per-device uid", async () => {
    const onUser = vi.fn();
    const service = new AuthService({ auth: null, onUserChanged: onUser, onStateEmitted: vi.fn() });
    expect(service.googleAvailable).toBe(false);
    const u1 = await service.signInAsGuest();
    const u2 = await service.signInAsGuest();
    expect(u1?.uid).toBe(u2?.uid);
    expect(u1?.provider).toBe("local-guest");
    expect(u1?.isGuest).toBe(true);
  });

  it("clears guest identity on sign out", async () => {
    const onUser = vi.fn();
    const service = new AuthService({ auth: null, onUserChanged: onUser, onStateEmitted: vi.fn() });
    await service.signInAsGuest();
    await service.signOut();
    expect(onUser).toHaveBeenLastCalledWith(null);
  });
});
