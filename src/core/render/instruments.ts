import type { InstrumentId } from "../types";

/**
 * Instrument metadata. SoundFonts come from the FluidR3_GM bank
 * (CC BY 3.0, see README) loaded via smplr; each instrument also has fallback
 * synthesizer voice parameters for offline / no-network situations.
 */

export interface InstrumentDef {
  id: InstrumentId;
  /** Display label. */
  label: string;
  /** smplr instrument name in the FluidR3_GM bank. */
  soundfontInstrument: string;
  /** Comfortable MIDI range for solo expression. */
  minMidi: number;
  maxMidi: number;
  /** Emoji/glyph for the picker. */
  glyph: string;
  /** One-line character description for the UI. */
  blurb: string;
  /** Fallback synth voice tuning. */
  voice: {
    oscillator: OscillatorType;
    /** Secondary oscillator detune ratio (1 = none). */
    secondOscillator: number;
    /** Attack / decay / sustain level / release in seconds; sustain 0..1. */
    attack: number;
    decay: number;
    sustain: number;
    release: number;
    /** Vibrato rate/depth for bowed/flute voices. */
    vibratoRate: number;
    vibratoDepth: number;
  };
}

export const instruments: Record<InstrumentId, InstrumentDef> = {
  guitar: {
    id: "guitar",
    label: "Guitar",
    soundfontInstrument: "acoustic_guitar_nylon",
    minMidi: 40, // E2
    maxMidi: 76, // E5
    glyph: "🎸",
    blurb: "Warm nylon plucks, naturally decaying",
    voice: {
      oscillator: "triangle",
      secondOscillator: 1.005,
      attack: 0.005,
      decay: 0.6,
      sustain: 0.0,
      release: 0.08,
      vibratoRate: 0,
      vibratoDepth: 0,
    },
  },
  violin: {
    id: "violin",
    label: "Violin",
    soundfontInstrument: "violin",
    minMidi: 55, // G3
    maxMidi: 93, // A6
    glyph: "🎻",
    blurb: "Sustained bowed strings with slow attack",
    voice: {
      oscillator: "sawtooth",
      secondOscillator: 0.5,
      attack: 0.12,
      decay: 0.2,
      sustain: 0.85,
      release: 0.25,
      vibratoRate: 5.5,
      vibratoDepth: 0.012,
    },
  },
  flute: {
    id: "flute",
    label: "Flute",
    soundfontInstrument: "flute",
    minMidi: 60, // C4
    maxMidi: 96, // C7
    glyph: "🪈",
    blurb: "Breathy, bright woodwind tone",
    voice: {
      oscillator: "sine",
      secondOscillator: 1.0,
      attack: 0.08,
      decay: 0.1,
      sustain: 0.9,
      release: 0.15,
      vibratoRate: 4.2,
      vibratoDepth: 0.006,
    },
  },
};

export const instrumentList: InstrumentDef[] = [instruments.guitar, instruments.violin, instruments.flute];
