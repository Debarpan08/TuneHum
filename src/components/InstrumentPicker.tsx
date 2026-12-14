"use client";

import { instrumentList } from "@/core/render/instruments";
import type { InstrumentId, Melody } from "@/core/types";
import { midiToName } from "@/core/types";

export interface InstrumentPickerProps {
  value: InstrumentId;
  onChange: (id: InstrumentId) => void;
  melody: Melody | null;
}

export function InstrumentPicker({ value, onChange, melody }: InstrumentPickerProps) {
  return (
    <div className="rounded-lg border-2 border-black bg-white p-5 sm:p-6 shadow-[6px_6px_0_0_#000]">
      <div className="flex items-center justify-between pb-3 border-b-2 border-black">
        <div className="flex items-center gap-2">
          <span className="text-base">🎻</span>
          <h3 className="text-xs font-black tracking-wider text-black uppercase">
            Instrument
          </h3>
        </div>
        <span className="rounded-lg border-2 border-black bg-[#7dd3fc] px-2.5 py-0.5 text-[10px] font-black text-black">
          FluidR3_GM
        </span>
      </div>

      {/* Block Buttons */}
      <div className="mt-4 grid grid-cols-1 gap-3">
        {instrumentList.map((inst) => {
          const active = inst.id === value;
          return (
            <button
              key={inst.id}
              type="button"
              onClick={() => onChange(inst.id)}
              aria-pressed={active}
              className={`group flex items-center gap-3.5 rounded-lg border-2 border-black p-3 text-left transition-all min-h-[60px] ${
                active
                  ? "bg-[#ffdb33] shadow-[4px_4px_0_0_#000]"
                  : "bg-white shadow-[3px_3px_0_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_0_#000]"
              }`}
            >
              {/* Glyph Pill */}
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-black text-2xl ${
                  active ? "bg-white" : "bg-[#fdf6e3]"
                }`}
              >
                {inst.glyph}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black uppercase text-black">{inst.label}</span>
                  <span className="rounded border-2 border-black bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-black">
                    {midiToName(inst.minMidi)}–{midiToName(inst.maxMidi)}
                  </span>
                </div>
                <span className="block truncate text-xs font-medium text-black/70 mt-0.5">
                  {inst.blurb}
                </span>
              </div>

              {active && (
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 border-black bg-[#a3e635] text-xs font-black text-black">
                  ✓
                </div>
              )}
            </button>
          );
        })}
      </div>

      {melody && melody.notes.length > 0 && (
        <div className="mt-4 rounded-lg border-2 border-black bg-[#fdf6e3] p-3 text-[11px] font-medium leading-relaxed text-black/80">
          💡 <span className="font-black text-black">Octave Transposition:</span> Pitches snap into
          the chosen instrument&rsquo;s natural musical range.
        </div>
      )}
    </div>
  );
}
