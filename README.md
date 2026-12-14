# HumTune 🎵

Hum a melody for 5–30 seconds and hear it played back as **guitar**, **violin**, or **flute** —
entirely in your browser. No accounts required, no audio ever leaves your device.

## How it works

```
 ┌────────────┐   AudioWorklet   ┌──────────────┐   Web Worker    ┌───────────────┐
 │ Microphone │ ── (worklet) ──▶ │ PCM buffer   │ ── analyze ──▶  │ YIN tracks +  │
 └────────────┘                  │ (main thread)│                 │ segmentation  │
                                 └──────────────┘                 └──────┬────────┘
                                                                         ▼
 ┌──────────────┐   SoundFont (smplr, FluidR3_GM) + Tone.js reverb    ┌───────────────┐
 │ Piano-roll   │ ◀──────────── playback / offline WAV render ──────  │ Melody model  │
 └──────────────┘                                                      └───────┬───────┘
                                                                               ▼
                                                                IndexedDB (private, local)
```

1. **Recording** — raw mono mic capture with browser processing (AGC, gating, echo
   cancellation) disabled. Samples are streamed through an `AudioWorklet`
   (`public/recorder-worklet.js`, with a `ScriptProcessorNode` fallback).
2. **Pitch tracking** — audio is downsampled to 16 kHz and analyzed in a **Web Worker**
   using the **YIN** algorithm (à cheveigné & Kawahara) with parabolic interpolation,
   producing per-frame pitch, YIN confidence and RMS.
3. **Note segmentation** — median-smoothed continuous pitch is snapped to semitones with
   hysteresis, so vibrato/portamento doesn't shred notes; short blips are discarded,
   brief voicing dropouts are bridged (legato), rests get their own minimum length, and
   per-note velocity is derived from relative loudness. Natural timing is preserved.
4. **Instrument rendering** — verified SoundFont-based synthesis via
   [smplr](https://github.com/danigb/smplr)'s `Soundfont` engine loading the
   **FluidR3_GM** General MIDI bank (guitar nylon / violin / flute), routed through a
   **Tone.js** `Reverb` + `Limiter` chain. If the sample CDN is unreachable, a built-in
   synth fallback (per-instrument oscillator voices with envelopes/vibrato) keeps the
   app working offline — playback never fails silently.
5. **Export** — an `OfflineAudioContext` renders the identical schedule faster than
   real time, and a pure TS encoder writes a 16-bit PCM WAV file.

## Architecture

Framework-independent core in `src/core/` (no React, no DOM outside clearly-marked
browser entry points), designed for reuse in a future React Native app:

| Module | Path | Responsibility |
| --- | --- | --- |
| Recording | `core/recording/recorder.ts` | mic access, permissions, chunk capture, auto-stop |
| Pitch detection | `core/pitch/yin.ts`, `core/pitch/tracker.ts` | YIN + frame-wise tracking |
| Analysis worker | `core/pitch/pitch.worker.ts` | off-main-thread pipeline |
| Segmentation | `core/notes/segmentation.ts` | notes, rests, dynamics |
| Melody model | `core/types.ts`, `core/notes/melody.ts`, `core/notes/editorOps.ts` | transforms + pure edit ops |
| Rendering | `core/render/*` | effect chain (Tone.js), SoundFont engine, fallback synth, offline render |
| WAV export | `core/audio/wav.ts` | 16-bit PCM encoder |
| Storage | `core/storage/projectStore.ts` | IndexedDB projects (idb) |
| Auth | `core/auth/authService.ts` | Firebase Google / anonymous sign-in, local guest mode |
| UI | `src/app/page.tsx`, `src/components/*` | record panel, waveform, piano-roll editor, instrument picker, transport, projects |

## Privacy

* Audio is captured, analyzed, rendered and stored **100% locally**.
* Projects (melody + original recording) live in your browser's **IndexedDB** — there is
  no upload endpoint in the codebase at all.
* The only network fetch is the SoundFont sample bank from
  `gleitz.github.io` (static audio samples; no user data is sent).

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000 (mic needs HTTPS or localhost)
npm test           # vitest suite (41 tests)
npm run build      # production build
```

### Optional: Google Sign-In via Firebase

Without any configuration HumTune runs in **local guest mode** (identity kept in
`localStorage`). To add Firebase Authentication (Google + anonymous):

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com),
   enable **Google** and **Anonymous** providers under Authentication → Sign-in method,
   and add your dev/prod domains under Authentication → Settings → Authorized domains.
2. Create `.env.local` from `.env.example` and fill in the `NEXT_PUBLIC_FIREBASE_*`
   values from Project settings → Your apps → SDK setup and configuration.
3. Restart `npm run dev`. The header now offers **Sign in with Google**; "Guest" uses
   Firebase anonymous sign-in so a guest UID survives reloads and can later be linked
   to a Google account.

`NEXT_PUBLIC_*` values are public identifiers by design (they identify, not protect,
your Firebase project — security comes from your Firebase rules). Never put a secret
in them.

## Instrument samples — licensing

Playback uses smplr's `Soundfont` engine fetching MIDI.js-rendered samples authored
into the [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts)
bank, **FluidR3_GM** subset:

* FluidR3_GM is distributed as **Creative Commons Attribution 3.0 (CC BY 3.0)** — see
  the bank README and <https://creativecommons.org/licenses/by/3.0/200>.
* If you switch to the MusyngKite bank (heavier samples), the license changes to
  **CC BY-SA 3.0** (`kit: "MusyngKite"` in `core/render/soundfontEngine.ts`).
* The original Fluid SoundFont (subset source) is itself released under a liberal
  "free to use, unable to sell separately" license from FluidSynth; consult it if you
  redistribute the underlying bank.
* Tone.js reverb IRs are procedurally generated (no third-party material).

Keep the attribution notice in this README when redistributing; CC BY requires it.

## Browser compatibility

| Feature | Chrome/Edge | Firefox | Safari |
| --- | --- | --- | --- |
| Recording (AudioWorklet) | ✅ | ✅ | ✅ 14.1+ (ScriptProcessor fallback on older) |
| Microphone permission | ✅ (secure context: HTTPS or localhost) | ✅ | ✅ |
| SoundFont playback | ✅ | ✅ | ✅ |
| Offline WAV export | ✅ | ✅ | ✅ |
| Web Worker analysis | ✅ | ✅ | ✅ (falls back to main-thread analysis) |

Known limitations:

* iOS Safari may pause the AudioContext when the tab loses focus or a phone call starts;
  playback stops safely and the UI reports it. Tap play again to resume.
* Humming with strong breath noise can reduce detection accuracy — steady "du/la" syllables
  segment best. The app warns when no notes could be detected.
* Very low pitches (< ~100 Hz) may be detected an octave high by YIN; the octave-shifted
  transposition into each instrument range keeps results musical.

## Testing

`npm test` runs the Vitest suite in `tests/`:

* **YIN & tracking** — pure/harmonic tones, glide tracking, noise rejection, silence.
* **Segmentation** — note splitting, legato bridging, blip removal, dynamics mapping.
* **WAV export** — RIFF header layout, 16-bit quantization, stereo interleave.
* **Resampling** — length ratio and frequency preservation.
* **Editor ops** — hit testing, move/resize/add/delete, overlap trimming.
* **Storage** — save/list/get/rename/delete against fake-indexeddb.
* **Auth** — Google sign-in, popup-cancel handling, anonymous guest mode, local guest
  identity, sign-out — all against injected fakes (no network).

## Incomplete / future work

* The future React Native app is not part of this release; the `core/` layer is kept
  DOM-free to make that feasible (recording/analysis/synthesis need native audio
  equivalents on Android/iOS).
* Google Five-star default instruments only — swapping to other FluidR3_GM instruments
  (e.g. electric guitar) is a one-line change in `core/render/instruments.ts`.
* No key quantization or metronome aid yet; hummed pitches are used as sung.
