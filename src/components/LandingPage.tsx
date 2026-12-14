"use client";

import type { AuthState } from "@/core/auth/authService";
import type { AuthClient } from "@/lib/authClient";

export interface LandingPageProps {
  state: AuthState;
  client: AuthClient | null;
  firebaseConfigured: boolean;
  onGuestAccess?: () => void;
}

const CARD = "rounded-lg border-2 border-black bg-white shadow-[6px_6px_0_0_#000]";
const BTN =
  "rounded-lg border-2 border-black font-black transition-all shadow-[4px_4px_0_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[2px_2px_0_0_#000] active:translate-x-1 active:translate-y-1 active:shadow-none disabled:cursor-wait disabled:opacity-60 disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-[4px_4px_0_0_#000]";

export function LandingPage({
  state,
  client,
  firebaseConfigured,
  onGuestAccess,
}: LandingPageProps) {
  const handleGoogleSignIn = () => {
    if (!client) return;
    void client.service.signInWithGoogle();
  };

  const handleGuestSignIn = () => {
    if (client) {
      void client.service.signInAsGuest();
    } else {
      onGuestAccess?.();
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between overflow-x-hidden bg-[#fdf6e3]">
      {/* Top Navbar */}
      <header className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-lg border-2 border-black bg-[#ffdb33] text-xl font-bold shadow-[3px_3px_0_0_#000]">
              🎵
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl sm:text-2xl font-black uppercase tracking-tight text-black">
                  HumTune
                </span>
                <span className="rounded-lg border-2 border-black bg-[#ff90e8] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-black">
                  Studio
                </span>
              </div>
              <p className="text-xs font-bold text-black/70 hidden xs:block">
                Turn your voice into real instruments
              </p>
            </div>
          </div>

          {/* Social Proof Pill */}
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#a3e635] px-3 py-1 text-xs font-black text-black shadow-[3px_3px_0_0_#000]">
              ★★★★★ <span>4.9/5 by Creators</span>
            </span>
          </div>
        </div>
      </header>

      {/* Main Split Hero Section */}
      <main className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 items-center gap-10 sm:gap-14 lg:grid-cols-12 lg:gap-16 px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {/* Left Section: Pitch & Visual Demo */}
        <section className="flex flex-col justify-center lg:col-span-7">
          {/* Eyebrow chip */}
          <div className="inline-flex w-fit items-center gap-2 rounded-lg border-2 border-black bg-white px-3.5 py-1.5 text-xs font-black text-black shadow-[3px_3px_0_0_#000]">
            <span className="flex h-2 w-2 rounded-full border border-black bg-[#ff5c5c]" />
            <span>ALL-IN-ONE VOCAL STUDIO</span>
            <span className="text-black/30">|</span>
            <span className="font-bold">100% On-Device</span>
          </div>

          {/* Main Headline */}
          <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-black uppercase tracking-tight text-black leading-[1.05]">
            Turn your voice into{" "}
            <span className="inline-block -rotate-1 border-2 border-black bg-[#ffdb33] px-2 py-0.5 shadow-[4px_4px_0_0_#000]">
              real studio music.
            </span>
          </h1>

          {/* Subheadline */}
          <p className="mt-5 text-base sm:text-lg leading-relaxed font-medium text-black/80 max-w-2xl">
            Hum or sing any melody into your microphone. HumTune analyzes your pitch in real time and
            plays it back as <strong className="font-black text-black">Acoustic Guitar</strong>,{" "}
            <strong className="font-black text-black">Solo Violin</strong>, or{" "}
            <strong className="font-black text-black">Concert Flute</strong> — right in your browser
            with zero audio uploads.
          </p>

          {/* Audio Transformation Block */}
          <div className={`mt-8 p-5 sm:p-6 ${CARD}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-black">
              <span className="flex items-center gap-2 text-xs font-black uppercase text-black">
                <span className="flex h-2.5 w-2.5 border border-black bg-[#ff5c5c]" />
                Live vocal → FluidR3_GM instrument
              </span>
              <span className="rounded-lg border-2 border-black bg-[#7dd3fc] px-2.5 py-0.5 text-[10px] font-black text-black">
                Zero Cloud Latency
              </span>
            </div>

            {/* Simulated Live Audio Equalizer Bars */}
            <div className="mt-4 flex h-14 items-center justify-between gap-1 overflow-hidden rounded-lg border-2 border-black bg-[#fdf6e3] px-3 py-2">
              {[25, 45, 65, 35, 80, 95, 70, 45, 85, 100, 75, 50, 90, 65, 40, 75, 90, 95, 60, 45, 80, 100, 70, 45, 30, 65, 85, 50].map((height, i) => (
                <div
                  key={i}
                  className="flex-1 border border-black"
                  style={{
                    height: `${height}%`,
                    backgroundColor: i % 3 === 0 ? "#ffdb33" : i % 3 === 1 ? "#ff90e8" : "#7dd3fc",
                    animation: `pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite ${i * 0.07}s`,
                  }}
                />
              ))}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-black">
              <span className="flex items-center gap-1.5">🎙️ Hum any tune</span>
              <span className="font-black">→</span>
              <span className="flex items-center gap-1.5">🎵 YIN Pitch Analysis</span>
              <span className="font-black">→</span>
              <span className="flex items-center gap-1.5">🎸 🎻 🪈 Real SoundFont</span>
            </div>
          </div>

          {/* Feature Blocks (2x2 Grid) */}
          <div className="mt-6 sm:mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              { icon: "⚡", bg: "#ffdb33", title: "YIN Pitch Detection", body: "On-device pitch tracking runs in parallel Web Workers without freezing the page." },
              { icon: "🎻", bg: "#ff90e8", title: "Sampled Instruments", body: "Acoustic guitar, warm violin, and concert flute with algorithmic reverb." },
              { icon: "🔒", bg: "#a3e635", title: "100% Private & Local", body: "Audio is stored in your browser's IndexedDB. No audio is ever uploaded." },
              { icon: "🎛️", bg: "#7dd3fc", title: "Piano-Roll & WAV Export", body: "Edit notes visually, adjust tempo and space, and download master 16-bit WAV files." },
            ].map((f) => (
              <div key={f.title} className={`flex items-start gap-3.5 p-4 ${CARD}`}>
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-black text-lg"
                  style={{ backgroundColor: f.bg }}
                >
                  {f.icon}
                </div>
                <div>
                  <h2 className="text-sm font-black uppercase text-black">{f.title}</h2>
                  <p className="mt-1 text-xs font-medium text-black/70 leading-relaxed">{f.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right Section: Login Card */}
        <section className="flex justify-center lg:col-span-5 w-full">
          <div className="relative w-full max-w-md rounded-lg border-2 border-black bg-white p-6 sm:p-8 shadow-[8px_8px_0_0_#000]">
            {/* Card Header */}
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#ffdb33] px-3 py-1 text-xs font-black text-black">
                🔐 SIGN-IN REQUIRED
              </span>
              <span className="text-xs font-black text-black/50">v0.1.0</span>
            </div>

            <h2 className="mt-5 text-2xl font-black uppercase tracking-tight text-black">
              Start Creating Music
            </h2>
            <p className="mt-2 text-sm font-medium leading-relaxed text-black/70">
              Sign in with your Google account to open your studio workstation and manage your saved
              melody library.
            </p>

            {/* Error banner */}
            {state.error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border-2 border-black bg-[#ff5c5c] p-3.5 text-xs text-black"
              >
                <span className="text-sm">⚠️</span>
                <div className="min-w-0 flex-1">
                  <p className="font-black uppercase">Sign-In Notice</p>
                  <p className="mt-0.5 font-bold">{state.error}</p>
                </div>
              </div>
            )}

            {!firebaseConfigured && (
              <div className="mt-4 rounded-lg border-2 border-black bg-[#7dd3fc] p-3 text-xs font-bold text-black">
                Firebase is not configured. Add the NEXT_PUBLIC_FIREBASE_* values to .env.local, or
                continue as a local guest.
              </div>
            )}

            {/* Sign-in buttons */}
            <div className="mt-7 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={state.busy || !firebaseConfigured}
                className={`flex w-full items-center justify-center gap-3.5 bg-[#ffdb33] px-6 py-4 text-sm font-black uppercase text-black min-h-[54px] ${BTN}`}
              >
                {state.busy ? (
                  <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-black border-t-transparent" />
                ) : (
                  <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                )}
                <span>{state.busy ? "Connecting to Google…" : "Sign in with Google"}</span>
              </button>

              <button
                type="button"
                onClick={handleGuestSignIn}
                disabled={state.busy}
                className={`flex w-full items-center justify-center gap-2 bg-white px-4 py-3 text-xs font-black uppercase text-black min-h-[46px] ${BTN}`}
              >
                <span>👤</span>
                <span>Continue as Guest</span>
              </button>
            </div>

            {/* Privacy list */}
            <div className="mt-8 border-t-2 border-black pt-5">
              <h3 className="text-xs font-black uppercase tracking-wider text-black/60">
                Creator Privacy Guarantee
              </h3>
              <ul className="mt-3 space-y-2 text-xs font-medium text-black/80">
                {[
                  "Audio recordings never leave your device",
                  "Projects are preserved in your local IndexedDB",
                  "Zero trackers, no cloud uploads, completely private",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-black bg-[#a3e635] text-[10px] font-black">
                      ✓
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-6 text-[10px] font-medium leading-relaxed text-black/50">
              Instrument synthesis uses FluidR3_GM General MIDI (CC BY 3.0) routed through Tone.js and
              smplr engines.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t-2 border-black bg-[#ffdb33] py-4 text-center text-xs font-black uppercase text-black px-4">
        <p>HumTune · The All-in-One Vocal Synthesizer · 100% Private &amp; On-Device</p>
      </footer>
    </div>
  );
}
