"use client";

import { useEffect, useState, useRef } from "react";

export interface RecordPanelProps {
  stage: "idle" | "starting" | "recording" | "analyzing" | "edit";
  level: number;
  durationSec: number;
  error: string | null;
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
  savedNotice?: string | null;
}

export function RecordPanel({
  stage,
  level,
  durationSec,
  error,
  onStart,
  onStop,
  onCancel,
  savedNotice,
}: RecordPanelProps) {
  // 32-bar visualizer state
  const [levelHistory, setLevelHistory] = useState<number[]>(() =>
    [0.08, 0.12, 0.16, 0.22, 0.18, 0.14, 0.25, 0.35, 0.28, 0.18, 0.12, 0.15,
      0.2, 0.24, 0.18, 0.14, 0.18, 0.26, 0.32, 0.28, 0.16, 0.12, 0.15, 0.22,
      0.26, 0.18, 0.14, 0.12, 0.16, 0.14, 0.1, 0.08]
  );

  // Update visualizer bars in real time during recording
  // Use a ref for level to avoid infinite re-renders from setLevelHistory
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    if (stage === "recording") {
      setLevelHistory((prev) => {
        const boosted = Math.max(0.08, Math.min(1, levelRef.current * 2.8));
        return [...prev.slice(1), boosted];
      });
    } else if (stage === "idle" || stage === "edit") {
      setLevelHistory([
        0.08, 0.12, 0.16, 0.22, 0.18, 0.14, 0.25, 0.35, 0.28, 0.18, 0.12, 0.15,
        0.2, 0.24, 0.18, 0.14, 0.18, 0.26, 0.32, 0.28, 0.16, 0.12, 0.15, 0.22,
        0.26, 0.18, 0.14, 0.12, 0.16, 0.14, 0.1, 0.08
      ]);
    }
  }, [stage]);

  const isRecording = stage === "recording";
  const isStarting = stage === "starting";
  const isAnalyzing = stage === "analyzing";

  const BTN =
    "rounded-lg border-2 border-black font-black transition-all shadow-[4px_4px_0_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[2px_2px_0_0_#000] active:translate-x-1 active:translate-y-1 active:shadow-none";

  return (
    <section className="relative overflow-hidden rounded-lg border-2 border-black bg-white p-5 sm:p-8 shadow-[6px_6px_0_0_#000]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-2.5 w-2.5 border border-black bg-[#ff5c5c]" />
            <span className="text-[11px] font-black uppercase tracking-wider text-black">
              Vocal Recording Studio
            </span>
          </div>
          <h2 className="mt-1.5 text-xl sm:text-2xl font-black uppercase tracking-tight text-black">
            Hum Your Melody
          </h2>
          <p className="mt-1 text-xs sm:text-sm font-medium text-black/60">
            Hum or sing steadily for 3–30s. Audio is captured and converted locally on your device.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isRecording ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#ff5c5c] px-3 py-1 text-xs font-black text-black animate-pulse">
              <span className="h-2 w-2 border border-black bg-white" />
              RECORDING ACTIVE
            </span>
          ) : isStarting ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#ffdb33] px-3 py-1 text-xs font-black text-black">
              <span className="h-2 w-2 animate-spin rounded-full border-2 border-black border-t-transparent" />
              CONNECTING MIC
            </span>
          ) : isAnalyzing ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-[#7dd3fc] px-3 py-1 text-xs font-black text-black">
              <span className="h-2 w-2 animate-spin rounded-full border-2 border-black border-t-transparent" />
              EXTRACTING NOTES
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 py-1 text-xs font-black text-black">
              <span className="h-2 w-2 border border-black bg-[#a3e635]" />
              STUDIO READY
            </span>
          )}
        </div>
      </div>

      {/* Audio Monitor */}
      <div className="mt-5 sm:mt-6 rounded-lg border-2 border-black bg-[#fdf6e3] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-1 pb-3 text-xs border-b-2 border-black">
          <div className="flex items-center gap-2 font-bold">
            <span className="font-mono text-black/60 text-[11px] sm:text-xs">INPUT:</span>
            {isRecording ? (
              <span className="font-black text-black flex items-center gap-1.5 text-[11px] sm:text-xs">
                <span className="h-2 w-2 border border-black bg-[#ff5c5c] animate-ping" />
                Live Microphone Stream
              </span>
            ) : isStarting ? (
              <span className="font-bold text-black text-[11px] sm:text-xs">
                Waiting for microphone permission…
              </span>
            ) : isAnalyzing ? (
              <span className="font-bold text-black text-[11px] sm:text-xs">
                Detecting notes with YIN algorithm…
              </span>
            ) : (
              <span className="text-black/60 text-[11px] sm:text-xs">Microphone Standby</span>
            )}
          </div>

          <div className="font-mono text-[11px] sm:text-xs">
            {isRecording ? (
              <span className="rounded border-2 border-black bg-[#ff5c5c] px-2.5 py-0.5 font-black text-black">
                {durationSec.toFixed(1)}s / 30.0s
              </span>
            ) : (
              <span className="text-black/60 font-mono font-bold">Max: 30s (Min: 3s)</span>
            )}
          </div>
        </div>

        {/* Dynamic Spectrum Equalizer Bars */}
        <div className="mt-3 flex h-14 sm:h-16 items-center justify-between gap-0.5 sm:gap-1 overflow-hidden rounded border-2 border-black bg-white px-3 sm:px-4 py-2">
          {levelHistory.map((val, idx) => (
            <div
              key={idx}
              className="flex-1 border border-black transition-all duration-75"
              style={{
                height: `${Math.max(12, Math.min(100, val * 100))}%`,
                backgroundColor: isRecording
                  ? val > 0.45
                    ? "#ff5c5c"
                    : val > 0.18
                      ? "#ffdb33"
                      : "#ff90e8"
                  : isAnalyzing
                    ? "#7dd3fc"
                    : "#e5e0d0",
              }}
            />
          ))}
        </div>

        {/* Visualizer Status Subtext */}
        <div className="mt-3 flex flex-wrap items-center justify-between text-[11px] sm:text-xs font-bold text-black/70 gap-1.5">
          <span>
            {isRecording ? (
              level > 0.04 ? (
                <span className="font-black text-black flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 border border-black bg-[#a3e635]" />
                  Voice Detected — Audio is actively recording
                </span>
              ) : (
                <span className="text-black flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 border border-black bg-[#ffdb33] animate-pulse" />
                  Listening — Hum or sing into your microphone
                </span>
              )
            ) : isStarting ? (
              <span className="text-black">Please allow microphone access in your browser…</span>
            ) : isAnalyzing ? (
              <span className="text-black font-bold">
                Segmenting notes and preparing SoundFont playback…
              </span>
            ) : stage === "edit" ? (
              <span className="text-black font-black">
                ✓ Melody transcribed &amp; stored locally. Ready for next take.
              </span>
            ) : (
              <span>Click &quot;START RECORDING&quot; and hum steadily for 3 to 30 seconds.</span>
            )}
          </span>

          {isRecording && (
            <span className="font-mono text-[11px] sm:text-xs">
              {durationSec < 3 ? (
                <span className="text-black font-black">Min 3s needed</span>
              ) : (
                <span className="text-black font-black">✓ Ready to stop</span>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-5 sm:mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <button
          type="button"
          onClick={onStart}
          disabled={isRecording || isStarting || isAnalyzing}
          aria-label="Start recording audio"
          className={`group flex items-center justify-center gap-3 px-6 py-4 text-sm sm:text-base font-black uppercase min-h-[52px] ${BTN} ${
            isRecording || isStarting || isAnalyzing
              ? "cursor-not-allowed bg-[#e5e0d0] text-black/40 shadow-none hover:translate-x-0 hover:translate-y-0"
              : "bg-[#ffdb33] text-black"
          }`}
        >
          {isStarting ? (
            <>
              <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-black border-t-transparent" />
              <span>Connecting Mic…</span>
            </>
          ) : stage === "edit" ? (
            <>
              <span className="text-xl">🎙️</span>
              <span>Record New Take</span>
            </>
          ) : (
            <>
              <span className="text-xl">🎙️</span>
              <span>Start Recording</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onStop}
          disabled={!isRecording}
          aria-label="Stop recording audio"
          className={`group flex items-center justify-center gap-3 px-6 py-4 text-sm sm:text-base font-black uppercase min-h-[52px] ${BTN} ${
            isRecording
              ? "bg-[#ff5c5c] text-black animate-pulse"
              : "cursor-not-allowed bg-[#e5e0d0] text-black/40 shadow-none hover:translate-x-0 hover:translate-y-0"
          }`}
        >
          <span className="flex h-6 w-6 items-center justify-center rounded border-2 border-black bg-white text-xs font-black text-black">
            ■
          </span>
          <div className="text-left">
            <span className="block font-black tracking-wide text-xs sm:text-sm">Stop Recording</span>
            <span className="block text-[10px] font-bold normal-case opacity-80">
              {isRecording ? "Click to convert & save" : "Active during recording"}
            </span>
          </div>
        </button>

        {isRecording && (
          <button
            type="button"
            onClick={onCancel}
            className="sm:ml-auto text-center text-xs font-black uppercase text-black underline underline-offset-4 hover:text-[#ff5c5c] transition-colors py-1"
          >
            ✕ Discard take
          </button>
        )}
      </div>

      {/* Persistent Local Storage Card */}
      <div className="mt-5 sm:mt-6 flex items-start gap-3 rounded-lg border-2 border-black bg-[#a3e635] p-4 text-xs">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border-2 border-black bg-white text-lg font-bold">
          💾
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-black uppercase text-black">Local Storage (IndexedDB)</span>
            <span className="rounded border-2 border-black bg-white px-2 py-0.5 text-[10px] font-black text-black">
              Auto-Save Active
            </span>
          </div>
          {savedNotice ? (
            <p className="mt-1 font-black text-black">✅ {savedNotice}</p>
          ) : (
            <p className="mt-1 font-medium text-black/80 leading-relaxed">
              Every take is automatically preserved in your browser&rsquo;s local IndexedDB. No
              manual upload needed.
            </p>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-3 rounded-lg border-2 border-black bg-[#ff5c5c] p-4 text-xs sm:text-sm text-black"
        >
          <span className="text-lg">⚠️</span>
          <span className="font-bold">{error}</span>
        </div>
      )}
    </section>
  );
}
