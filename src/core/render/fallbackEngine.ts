import { midiToFreq, type InstrumentId, type Melody } from "../types";
import { instruments } from "./instruments";

/**
 * Offline-capable synthesizer fallback used when SoundFont samples cannot be
 * fetched (no network / CDN unreachable). Each instrument gets a small
 * digital voice with per-note envelopes so timing and dynamics are preserved
 * even without external samples — never a silent failure.
 */

export interface VoiceHandle {
  stop: () => void;
}

export class FallbackRenderEngine {
  /**
   * Schedule a melody onto any (online or offline) AudioContext.
   * @param startTime context time for melody time 0.
   */
  play(
    instrument: InstrumentId,
    melody: Melody,
    context: BaseAudioContext,
    destination: AudioNode,
    startTime: number,
    tempoScale: number,
  ): VoiceHandle[] {
    const def = instruments[instrument].voice;
    const voices: VoiceHandle[] = [];

    for (const note of melody.notes) {
      const when = startTime + note.start * tempoScale;
      const dur = note.duration * tempoScale;
      voices.push(this.playNote(def, note.pitch, when, dur, note.velocity, context, destination));
    }
    return voices;
  }

  playNote(
    def: typeof instruments["guitar"]["voice"],
    midi: number,
    when: number,
    duration: number,
    velocity: number,
    context: BaseAudioContext,
    destination: AudioNode,
  ): VoiceHandle {
    const ctx = context as AudioContext; // OscillatorNode only exists online
    const freq = midiToFreq(midi);
    const now = Math.max(when, ctx.currentTime);
    const amp = Math.pow(velocity / 127, 1.6) * 0.5;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    const osc = ctx.createOscillator();
    osc.type = def.oscillator;
    osc.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = def.oscillator;
    osc2.frequency.setValueAtTime(freq * def.secondOscillator, now);
    const gain2 = ctx.createGain();
    gain2.gain.value = 0.35;

    let lfo: OscillatorNode | null = null;
    let lfoGain: GainNode | null = null;
    if (def.vibratoDepth > 0 && duration > 0.25) {
      lfo = ctx.createOscillator();
      lfo.frequency.value = def.vibratoRate;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 0;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfoGain.connect(osc2.frequency);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = Math.min(9000, freq * 8 + 1200);
    filter.Q.value = 0.7;

    osc.connect(gain);
    osc2.connect(gain2);
    gain2.connect(gain);
    gain.connect(filter);
    filter.connect(destination);

    const rel = def.release;
    const sustainEnd = now + Math.max(0.05, duration);
    // Envelope: attack -> decay -> sustain (0 for plucked) -> release.
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(amp, now + def.attack);
    gain.gain.linearRampToValueAtTime(amp * def.sustain, now + def.attack + def.decay);
    if (def.sustain === 0) {
      // Plucked decay: exponential ring-out approximates string physics.
      const decayTail = Math.max(duration * 1.2, 0.4);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.setTargetAtTime(0, now + def.decay, decayTail / 4);
      sustainEnd;
    } else {
      gain.gain.setValueAtTime(amp * def.sustain, now + def.attack + def.decay);
      gain.gain.setValueAtTime(amp * def.sustain, Math.max(sustainEnd - rel, now));
      gain.gain.linearRampToValueAtTime(0.0001, Math.max(sustainEnd, now + def.attack + def.decay + rel));
    }

    osc.start(now);
    osc2.start(now);
    if (lfo) {
      lfo.start(now);
      if (lfoGain) {
        lfoGain.gain.setValueAtTime(0, now);
        lfoGain.gain.linearRampToValueAtTime(freq * def.vibratoDepth, now + duration * 0.5);
      }
    }
    const stopAt = Math.max(sustainEnd + rel + 0.15, now + 0.2);
    osc.stop(stopAt);
    osc2.stop(stopAt);
    lfo?.stop(stopAt);
    osc.onended = () => {
      try {
        gain.disconnect();
        gain2.disconnect();
        filter.disconnect();
      } catch {
        // already disconnected
      }
    };

    return {
      stop: () => {
        const t = ctx.currentTime;
        try {
          gain.gain.cancelScheduledValues(t);
          gain.gain.setTargetAtTime(0, t, 0.03);
          osc.stop(t + 0.12);
          osc2.stop(t + 0.12);
          lfo?.stop(t + 0.12);
        } catch {
          // already stopped
        }
      },
    };
  }
}
