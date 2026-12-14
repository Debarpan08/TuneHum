"use client";

import { useEffect, useState } from "react";
import type { InstrumentId, Melody } from "@/core/types";

export interface TransportBarProps {
  melody: Melody | null;
  playing: boolean;
  instrument: InstrumentId;
  engineLabel: string | null;
  tempoScale: number;
  reverb: number;
  busy: boolean;
  canUndo: boolean;
  currentProjectName?: string | null;
  onPlay: () => void;
  onStop: () => void;
  onTempoChange: (v: number) => void;
  onReverbChange: (v: number) => void;
  onExport: () => void;
  onSave: (name: string) => void;
  onUndo: () => void;
  onDiscard: () => void;
}

export function TransportBar({
  melody,
  playing,
  engineLabel,
  tempoScale,
  reverb,
  busy,
  canUndo,
  currentProjectName,
  onPlay,
  onStop,
  onTempoChange,
  onReverbChange,
  onExport,
  onSave,
  onUndo,
  onDiscard,
}: TransportBarProps) {
  const [name, setName] = useState("");
  const hasMelody = Boolean(melody?.notes.length);
  const speedLabel =
    tempoScale === 1 ? "1.00×" : `${tempoScale.toFixed(2)}×${tempoScale > 1 ? " slower" : " faster"}`;

  const BTN =
    "rounded-lg border-2 border-black font-black transition-all shadow-[3px_3px_0_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_0_#000] active:translate-x-1 active:translate-y-1 active:shadow-none disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-x-0 disabled:hover:translate-y-0 disabled:hover:shadow-[3px_3px_0_0_#000]";

  useEffect(() => {
    if (currentProjectName) {
      setName(currentProjectName);
    }
  }, [currentProjectName]);

  return (
    <section className="relative overflow-hidden rounded-lg border-2 border-black bg-white p-5 sm:p-6 shadow-[6px_6px_0_0_#000]">
      {/* Main Playback & FX Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 sm:gap-5">
        {/* Play/Stop Button */}
        <div className="flex items-center justify-between sm:justify-start gap-3">
          <button
            type="button"
            onClick={playing ? onStop : onPlay}
            disabled={!hasMelody || busy}
            aria-label={playing ? "Stop playback" : "Play melody"}
            className={`flex h-14 w-14 shrink-0 items-center justify-center text-lg sm:text-xl font-black ${BTN} ${
              playing ? "bg-[#ff90e8] text-black" : "bg-[#a3e635] text-black"
            }`}
          >
            {playing ? <span className="text-base">■</span> : <span className="ml-0.5">▶</span>}
          </button>

          <span className="text-xs font-black uppercase text-black/70 sm:hidden">
            {playing ? "Playing Melody" : hasMelody ? "Ready to Play" : "No Melody Yet"}
          </span>
        </div>

        {/* Sliders Grid: Tempo & Reverb */}
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Tempo Slider */}
          <div className="rounded-lg border-2 border-black bg-[#fdf6e3] p-3">
            <div className="flex items-center justify-between text-xs font-black text-black">
              <span className="flex items-center gap-1.5 uppercase">
                <span>⏱️</span> Tempo
              </span>
              <span className="rounded border-2 border-black bg-[#ffdb33] px-2 py-0.5 font-mono text-[11px] font-black text-black">
                {speedLabel}
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={tempoScale}
              onChange={(e) => onTempoChange(Number(e.target.value))}
              className="mt-3"
              aria-label="Tempo scale"
            />
          </div>

          {/* Reverb Slider */}
          <div className="rounded-lg border-2 border-black bg-[#fdf6e3] p-3">
            <div className="flex items-center justify-between text-xs font-black text-black">
              <span className="flex items-center gap-1.5 uppercase">
                <span>🌌</span> Reverb
              </span>
              <span className="rounded border-2 border-black bg-[#ffdb33] px-2 py-0.5 font-mono text-[11px] font-black text-black">
                {Math.round(reverb * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={reverb}
              onChange={(e) => onReverbChange(Number(e.target.value))}
              className="mt-3"
              aria-label="Reverb amount"
            />
          </div>
        </div>
      </div>

      {/* Editing, Project Naming, Save & Export Row */}
      <div className="mt-4 sm:mt-5 flex flex-col md:flex-row items-stretch md:items-center gap-3 border-t-2 border-black pt-4">
        <div className="flex items-center gap-2 flex-1">
          {/* Undo Button */}
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-black uppercase text-black shrink-0 ${BTN} ${
              canUndo ? "bg-[#7dd3fc]" : "bg-[#e5e0d0]"
            }`}
          >
            <span>↩</span> Undo
          </button>

          {/* Project Name Input */}
          <div className="relative min-w-0 flex-1">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                currentProjectName ??
                (melody && melody.notes.length
                  ? `My "${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} hum"`
                  : "Melody title…")
              }
              disabled={!hasMelody}
              className="w-full rounded-lg border-2 border-black bg-white px-3.5 py-2 text-xs font-bold text-black outline-none placeholder:text-black/40 focus:shadow-[3px_3px_0_0_#000] disabled:opacity-40 transition-all"
              aria-label="Project name"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Save locally Button */}
          <button
            type="button"
            onClick={() => {
              onSave(name.trim() || currentProjectName || `Hum ${new Date().toLocaleString()}`);
            }}
            disabled={!hasMelody || busy}
            className={`flex-1 md:flex-none flex items-center justify-center gap-2 bg-[#7dd3fc] px-4 py-2.5 text-xs font-black uppercase text-black min-h-[42px] ${BTN}`}
          >
            <span>💾</span>
            <span>Save Locally</span>
          </button>

          {/* Export WAV Button */}
          <button
            type="button"
            onClick={onExport}
            disabled={!hasMelody || busy}
            className={`flex-1 md:flex-none flex items-center justify-center gap-2 bg-[#ff90e8] px-4 py-2.5 text-xs font-black uppercase text-black min-h-[42px] ${BTN}`}
          >
            <span>⬇</span>
            <span>Export WAV</span>
          </button>

          {/* Discard Take Action */}
          {melody && (
            <button
              type="button"
              onClick={onDiscard}
              className="rounded-lg border-2 border-black bg-white px-2.5 py-2 text-xs font-black uppercase text-black hover:bg-[#ff5c5c] transition-colors shrink-0"
              title="Discard take"
            >
              ✕ Discard
            </button>
          )}
        </div>
      </div>

      {/* Render engine indicator */}
      {engineLabel && (
        <div className="mt-3 flex flex-wrap items-center justify-between text-[11px] font-bold text-black/60 gap-1">
          <p>
            Engine: <span className="font-black text-black">{engineLabel}</span>
            {engineLabel.includes("fallback") && " (offline fallback voice)"}
          </p>
          <span className="font-mono text-[10px] text-black/40">FluidR3_GM CC BY 3.0</span>
        </div>
      )}
    </section>
  );
}
