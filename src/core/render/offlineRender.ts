import type { InstrumentId, Melody } from "../types";
import { EffectChain, articulation } from "./effectChain";
import { FallbackRenderEngine } from "./fallbackEngine";
import { SoundfontRenderEngine } from "./soundfontEngine";

/**
 * Offline (faster than real-time) rendering used by WAV export.
 * The OfflineAudioContext renders the same note schedule the live engines
 * use, with the same reverb amount, so exported WAV matches playback.
 */

export interface OfflineRenderResult {
  buffer: AudioBuffer;
  engine: RenderEngineKind;
}

type RenderEngineKind = "soundfont" | "fallback";

export interface OfflineRenderOptions {
  sampleRate: number;
  reverb: number; // 0..1, wet amount used in live playback
  tempoScale?: number;
}

export async function renderMelodyOffline(
  instrument: InstrumentId,
  melody: Melody,
  options: OfflineRenderOptions,
): Promise<OfflineRenderResult> {
  const tempoScale = options.tempoScale ?? 1;
  const tailSeconds = 2.0; // reverb + string decay ring-out
  const duration = Math.max(1, melody.duration * tempoScale + tailSeconds);
  const channels = 2;

  const OfflineCtor =
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;
  if (!OfflineCtor) throw new Error("OfflineAudioContext not supported");

  const ctx = new OfflineCtor(channels, Math.ceil(duration * options.sampleRate), options.sampleRate);

  // Build a reverb chain inside the offline context. Reuse EffectChain — it
  // wraps any BaseAudioContext via Tone, keeping export consistent with
  // playback. Tone's Limiter/Reverb work offline in a wrapped context.
  const chain = new EffectChain(ctx, { reverb: options.reverb });

  let engine: RenderEngineKind = "fallback";
  let rendered = false;
  try {
    const sf = new SoundfontRenderEngine();
    await sf.load(instrument, ctx, chain.input);
    sf.play(instrument, melody, 0.1 / options.sampleRate, tempoScale);
    engine = "soundfont";
    rendered = true;
  } catch {
    rendered = false;
  }

  if (!rendered) {
    new FallbackRenderEngine().play(
      instrument,
      melody,
      ctx,
      chain.input,
      0.1 / options.sampleRate,
      tempoScale,
    );
    engine = "fallback";
  }

  const buffer = await ctx.startRendering();
  chain.dispose();
  return { buffer, engine };
}

/** Re-exported for tests/README references; keeps related logic together. */
export { articulation };
