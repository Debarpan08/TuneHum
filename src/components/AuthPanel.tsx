"use client";

import type { AuthState } from "@/core/auth/authService";
import type { AuthClient } from "@/lib/authClient";

export interface AuthPanelProps {
  state: AuthState;
  client: AuthClient | null;
  firebaseConfigured: boolean;
  onSignOut?: () => void;
}

export function AuthPanel({ state, client, onSignOut }: AuthPanelProps) {
  const user = state.user;

  const handleSignOut = async () => {
    if (client) {
      await client.service.signOut();
    }
    onSignOut?.();
  };

  if (!user) return null;

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {/* User profile capsule */}
      <div className="flex items-center gap-2 rounded-lg border-2 border-black bg-white py-1 pl-1 pr-3 sm:pr-4 shadow-[3px_3px_0_0_#000]">
        {user.photoURL ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.photoURL}
            alt=""
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded border-2 border-black object-cover"
          />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded border-2 border-black bg-[#ff90e8] text-xs font-black text-black">
            {user.isGuest ? "👤" : (user.displayName?.[0] ?? "🎶")}
          </span>
        )}
        <div className="flex flex-col text-left">
          <span className="max-w-28 sm:max-w-44 truncate text-xs font-black text-black">
            {user.displayName ?? user.email ?? "Creator"}
          </span>
          <span className="text-[10px] font-bold uppercase text-black/60 hidden xs:inline">
            {user.isGuest ? "Guest Creator" : "Google Account"}
          </span>
        </div>
      </div>

      {/* Sign out button */}
      <button
        type="button"
        disabled={!client || state.busy}
        onClick={handleSignOut}
        className="shrink-0 rounded-lg border-2 border-black bg-[#ffdb33] px-3.5 py-2 text-xs font-black uppercase text-black shadow-[3px_3px_0_0_#000] transition-all hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_0_#000] active:translate-x-1 active:translate-y-1 active:shadow-none disabled:opacity-50"
      >
        Sign out
      </button>
    </div>
  );
}
