import { Soundfont, type Soundfont as SoundfontInstrument } from "smplr";
import { midiToName, type InstrumentId, type Melody } from "../types";
import { instruments } from "./instruments";
import { articulation } from "./effectChain";

/**
 * Sample-based rendering using smplr's Soundfont engine over the FluidR3_GM
 * general MIDI bank (see README for licensing). Playback schedules every note
 * of a melody with preserved relative timing and per-note velocity.
 */

// FluidR3_GM is the shipped default bank; MusyngKite is heavier and CC BY-SA.
export interface SoundfontEngineOptions {
  kit?: "FluidR3_GM" | "MusyngKite";
}

export class SoundfontRenderEngine {
  private loaded = new Map<InstrumentId, SoundfontInstrument>();

  constructor(private options: SoundfontEngineOptions = {}) {}

  /** Preload one instrument's samples into the given context. */
  async load(instrument: InstrumentId, context: BaseAudioContext, destination: AudioNode): Promise<SoundfontInstrument> {
    const def = instruments[instrument];
    const sf = Soundfont(context, {
      instrument: def.soundfontInstrument,
      destination,
      kit: this.options.kit ?? "FluidR3_GM",
    });
    await sf.ready;
    this.loaded.set(instrument, sf);
    return sf;
  }

  isLoaded(instrument: InstrumentId): boolean {
    return this.loaded.has(instrument);
  }

  /**
   * Schedule a whole melody.
   *
   * @param startTime AudioContext time at which melody time 0 begins.
   * @param tempoScale 1 = original timing, 2 = half speed, etc.
   */
  play(
    instrument: InstrumentId,
    melody: Melody,
    startTime: number,
    tempoScale: number,
  ): Array<() => void> {
    const sf = this.loaded.get(instrument);
    if (!sf) throw new Error(`Instrument not loaded: ${instrument}`);

    const stopFns: Array<() => void> = [];
    for (const note of melody.notes) {
      const art = articulation(instrument);
      const sustain = note.duration * tempoScale * art.durationFactor + art.release;
      const velocity = Math.min(127, Math.max(1, Math.round(note.velocity * art.velocityScale)));
      const when = startTime + note.start * tempoScale;
      const stopped = sf.start({
        note: midiToName(note.pitch),
        time: when,
        duration: Math.max(0.05, sustain),
        velocity,
      });
      if (typeof stopped === "function") stopFns.push(stopped);
    }
    return stopFns;
  }

  /** Stop every scheduled note (used when playback is interrupted). */
  dispose() {
    for (const [, sf] of this.loaded) {
      try {
        sf.stop();
      } catch {
        // smplr tolerates double stop; guard anyway
      }
    }
    this.loaded.clear();
  }
}
