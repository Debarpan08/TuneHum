import type { InstrumentId, Melody } from "../types";
import { EffectChain, type AudioContextLike } from "./effectChain";
import { SoundfontRenderEngine } from "./soundfontEngine";
import { FallbackRenderEngine } from "./fallbackEngine";

/**
 * Playback engine: picks the SoundFont renderer when its samples are ready
 * and falls back to the synth voice otherwise. Owns playback state so an
 * interrupted page (tab hide, navigation, play while playing) can always be
 * cleanly stopped.
 */

export type RenderEngineKind = "soundfont" | "fallback";

export interface PlaybackState {
  playing: boolean;
  engine: RenderEngineKind | null;
  startTimeContextTime: number;
  startedAtMs: number; // wall clock, for UI playhead positioning
  tempoScale: number;
  melodyDuration: number;
}

export class MelodyRenderer {
  private chain: EffectChain | null = null;
  private soundfont = new SoundfontRenderEngine();
  private fallback = new FallbackRenderEngine();
  private activeVoices: Array<{ stop: () => void }> = [];
  private caretaker: number | null = null;
  private state: PlaybackState = {
    playing: false,
    engine: null,
    startTimeContextTime: 0,
    startedAtMs: 0,
    tempoScale: 1,
    melodyDuration: 0,
  };
  private stopping: Promise<void> | null = null;

  getContext(): AudioContextLike | null {
    return this.chain?.context ?? null;
  }

  getEngineKind(): RenderEngineKind | null {
    return this.state.engine;
  }

  /** Live reverb update on the shared effect chain, if it exists. */
  setReverb(amount: number) {
    this.chain?.setReverb(amount);
  }

  /**
   * Prepare the audio graph and (best effort) the SoundFont for one
   * instrument. Resolves with the engine that will actually be used.
   */
  async ensureReady(instrument: InstrumentId, reverb: number): Promise<RenderEngineKind> {
    if (!this.chain) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error("Web Audio not supported");
      this.chain = new EffectChain(new Ctor(), { reverb });
    } else {
      this.chain.setReverb(reverb);
    }
    if (this.chain.context.state === "suspended") {
      await this.chain.context.resume();
    }
    if (!this.soundfont.isLoaded(instrument)) {
      try {
        await Promise.race([
          this.soundfont.load(instrument, this.chain.context, this.chain.input),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("soundfont load timeout")), 12000),
          ),
        ]);
        return "soundfont";
      } catch {
        // fall through to the synth fallback
      }
    }
    return this.soundfont.isLoaded(instrument) ? "soundfont" : "fallback";
  }

  get playback(): Readonly<PlaybackState> {
    return this.state;
  }

  async play(
    instrument: InstrumentId,
    melody: Melody,
    reverb: number,
    tempoScale: number,
    onEnded?: () => void,
  ): Promise<PlaybackState> {
    await this.stop();
    const engine = await this.ensureReady(instrument, reverb);
    if (!this.chain) throw new Error("audio not ready");
    const ctx = this.chain.context;
    await ctx.resume();

    const startTime = ctx.currentTime + 0.08;
    const voices =
      engine === "soundfont"
        ? this.soundfont
            .play(instrument, melody, startTime, tempoScale)
            .map((fn) => ({ stop: fn }))
        : this.fallback.play(
            instrument,
            melody,
            ctx,
            this.chain.input,
            startTime,
            tempoScale,
          );
    this.activeVoices = voices;
    const melodyDuration = melody.duration * tempoScale;
    this.state = {
      playing: true,
      engine,
      startTimeContextTime: startTime,
      startedAtMs: performance.now() - (ctx.currentTime - startTime) * 1000,
      tempoScale,
      melodyDuration,
    };

    const tail = 600; // let releases ring out after the last note
    this.caretaker = window.setTimeout(() => {
      if (this.state.playing) {
        void this.stop();
        onEnded?.();
      }
    }, Math.max(500, melodyDuration * 1000 + tail));

    return this.state;
  }

  /** Coroutine-safe stop; concurrent calls share one teardown. */
  async stop(): Promise<void> {
    if (this.stopping) return this.stopping;
    if (!this.state.playing && this.activeVoices.length === 0) {
      this.state = { ...this.state, playing: false, engine: null };
      return;
    }
    this.stopping = (async () => {
      if (this.caretaker !== null) {
        clearTimeout(this.caretaker);
        this.caretaker = null;
      }
      const voices = this.activeVoices;
      this.activeVoices = [];
      for (const v of voices) {
        try {
          v.stop();
        } catch {
          // voice already stopped
        }
      }
      try {
        this.soundfont.dispose();
        this.soundfont = new SoundfontRenderEngine();
      } catch {
        // not loaded
      }
      this.state = { ...this.state, playing: false, engine: null };
    })();
    await this.stopping;
    this.stopping = null;
  }

  /** Seconds into the melody at this instant, for the playhead. */
  positionSec(): number {
    if (!this.state.playing) return 0;
    const elapsed = (performance.now() - this.state.startedAtMs) / 1000;
    return Math.max(0, Math.min(elapsed / (this.state.tempoScale || 1), this.state.melodyDuration));
  }

  dispose() {
    void this.stop();
    this.chain?.dispose();
    this.chain = null;
    this.soundfont.dispose();
  }
}
