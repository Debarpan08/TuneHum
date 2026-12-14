"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HumRecorder, MicError } from "@/core/recording/recorder";
import type { InstrumentId, Melody, SavedProject } from "@/core/types";
import { transposeToInstrumentRange } from "@/core/notes/melody";
import { MelodyRenderer } from "@/core/render/renderer";
import { renderMelodyOffline } from "@/core/render/offlineRender";
import { downloadWav } from "@/core/audio/wav";
import { saveProject } from "@/core/storage/projectStore";
import { analyzeRecording } from "@/lib/analyze";
import { useAuth } from "@/lib/useAuth";
import { RecordPanel } from "@/components/RecordPanel";
import { WaveformCanvas } from "@/components/WaveformCanvas";
import { PianoRoll } from "@/components/PianoRoll";
import { InstrumentPicker } from "@/components/InstrumentPicker";
import { TransportBar } from "@/components/TransportBar";
import { ProjectsPanel } from "@/components/ProjectsPanel";
import { AuthPanel } from "@/components/AuthPanel";
import { LandingPage } from "@/components/LandingPage";

type Stage = "idle" | "starting" | "recording" | "analyzing" | "edit";

export default function HomePage() {
  const [stage, setStage] = useState<Stage>("idle");
  const [level, setLevel] = useState(0);
  const [recordDuration, setRecordDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [compatNotice, setCompatNotice] = useState<string | null>(null);

  const [recording, setRecording] = useState<{ pcm: Float32Array; sampleRate: number } | null>(null);
  const [melody, setMelody] = useState<Melody | null>(null);
  const [currentProject, setCurrentProject] = useState<SavedProject | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [analysisWarning, setAnalysisWarning] = useState<string | null>(null);
  const undoStack = useRef<Melody[]>([]);

  const [instrument, setInstrument] = useState<InstrumentId>("guitar");
  const [tempoScale, setTempoScale] = useState(1);
  const [reverb, setReverb] = useState(0.25);
  const [playing, setPlaying] = useState(false);
  const [engineLabel, setEngineLabel] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState(0);
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const recorderRef = useRef<HumRecorder | null>(null);
  const rendererRef = useRef<MelodyRenderer | null>(null);
  const rafRef = useRef<number | null>(null);
  const { state: authState, client: authClient, firebaseConfigured } = useAuth();

  // Browser compatibility probe
  useEffect(() => {
    if (typeof window !== "undefined" && !navigator.mediaDevices?.getUserMedia) {
      setCompatNotice(
        "This browser does not expose getUserMedia. Please use Google Chrome, Edge, Safari, or Firefox over HTTPS or localhost.",
      );
    }
  }, []);

  // Recording clock for the live duration counter
  // Use a ref to avoid re-render loop from setRecordDuration on every tick
  const durationRef = useRef(recordDuration);
  durationRef.current = recordDuration;

  useEffect(() => {
    if (stage !== "recording") return;
    const t = window.setInterval(() => {
      durationRef.current = recorderRef.current?.currentDurationSec ?? 0;
    }, 100);
    return () => window.clearInterval(t);
  }, [stage]);

  // Playhead animation loop
  useEffect(() => {
    if (!playing) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      return;
    }
    const tick = () => {
      const renderer = rendererRef.current;
      if (renderer) {
        setPlayhead(renderer.positionSec());
        if (!renderer.playback.playing) setPlaying(false);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [playing]);

  useEffect(() => () => rendererRef.current?.dispose(), []);

  const stopPlayback = useCallback(async () => {
    await rendererRef.current?.stop();
    setPlaying(false);
    setPlayhead(0);
  }, []);

  // ---- recording flow ------------------------------------------------------
  const startRecording = async () => {
    setError(null);
    setSavedNotice(null);
    setCurrentProject(null);
    setStage("starting");
    try {
      await stopPlayback();
      setRecording(null);
      setMelody(null);
      undoStack.current = [];

      const recorder = new HumRecorder({
        onLevel: setLevel,
        maxDurationSec: 30,
      });
      recorderRef.current = recorder;
      await recorder.start();
      setRecordDuration(0);
      setStage("recording");
    } catch (e) {
      setError(describeMicError(e));
      setStage("idle");
    }
  };

  const setMelodyAndRecording = (
    rec: { pcm: Float32Array; sampleRate: number } | null,
    mel: Melody | null,
  ) => {
    setRecording(rec);
    setMelody(mel);
    undoStack.current = [];
  };

  const stopRecording = async () => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    try {
      setStage("analyzing");
      const result = await recorder.stop();
      // Auto-cut recordings longer than 30 s
      const pcm =
        result.durationSec > 30.2
          ? result.pcm.slice(0, Math.floor(result.sampleRate * 30))
          : result.pcm;
      const analysis = await analyzeRecording(pcm, result.sampleRate);
      if (analysis.segment.warning) {
        setAnalysisWarning(
          analysis.segment.warning === "no-voiced-audio" || analysis.segment.warning === "no-notes-detected"
            ? "We couldn't lock onto definite notes. Try humming slightly louder and steadier, closer to the microphone."
            : analysis.segment.warning,
        );
      } else {
        setAnalysisWarning(null);
      }
      setRecording({ pcm, sampleRate: result.sampleRate });
      setMelody(analysis.segment.melody);
      undoStack.current = [];
      setStage("edit");

      // Auto-save the recorded audio & melody into local IndexedDB
      try {
        const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const defaultName = `Hum ${timeStr}`;
        const saved = await saveProject({
          name: defaultName,
          instrument,
          melody: analysis.segment.melody,
          recording: { pcm, sampleRate: result.sampleRate },
          ownerUid: authState.user?.uid ?? null,
        });
        setCurrentProject(saved);
        setSavedNotice(`Audio recorded & stored as "${saved.name}"`);
        setRefreshKey((k) => k + 1);
      } catch (saveErr) {
        console.error("Auto-store failed:", saveErr);
      }
    } catch (e) {
      setError(
        e instanceof MicError && e.code === "interrupted"
          ? "Take too short — please hum for at least 3 seconds."
          : describeMicError(e),
      );
      setStage("idle");
    } finally {
      recorderRef.current = null;
      setLevel(0);
    }
  };

  const cancelRecording = () => {
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setStage("idle");
    setLevel(0);
    setError(null);
  };

  // ---- playback ------------------------------------------------------------
  const play = async () => {
    if (!melody || !melody.notes.length) return;
    try {
      setBusy(true);
      if (!rendererRef.current) rendererRef.current = new MelodyRenderer();
      const state = await rendererRef.current.play(instrument, melody, reverb, tempoScale, () => {
        setPlaying(false);
        setPlayhead(0);
      });
      setEngineLabel(state.engine === "soundfont" ? "SoundFont (FluidR3_GM)" : "Built-in fallback synth");
      setPlaying(true);
    } catch (e) {
      setError(e instanceof Error && e.message.includes("Web Audio") ? "Audio context unavailable — try clicking again." : String(e));
    } finally {
      setBusy(false);
    }
  };

  // ---- edits ---------------------------------------------------------------
  const applyEdit = useCallback((mutator: (m: Melody) => Melody) => {
    setMelody((prev) => {
      if (!prev) return prev;
      undoStack.current.push(prev);
      return mutator(prev);
    });
  }, []);

  const undo = () => {
    const prev = undoStack.current.pop();
    if (prev) setMelody(prev);
    if (undoStack.current.length === 0) {
      setCanUndo(false);
    }
  };
  const [canUndo, setCanUndo] = useState(false);
  useEffect(() => {
    setCanUndo(undoStack.current.length > 0);
  }, [melody]);

  // ---- persistence + export ------------------------------------------------
  const doSave = async (name: string) => {
    if (!melody || !recording) return;
    try {
      setBusy(true);
      const saved = await saveProject({
        id: currentProject?.id,
        name,
        instrument,
        melody,
        recording,
        ownerUid: authState.user?.uid ?? null,
      });
      setCurrentProject(saved);
      setSavedNotice(`Project updated & stored as "${saved.name}"`);
      setRefreshKey((k) => k + 1);
    } catch (e) {
      setError(`Saving failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    if (!melody || !melody.notes.length) return;
    try {
      setBusy(true);
      await stopPlayback();
      const { buffer } = await renderMelodyOffline(instrument, melody, {
        sampleRate: 44100,
        reverb,
        tempoScale,
      });
      const name = `humtune-${instrument}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.wav`;
      downloadWav(buffer, name);
    } catch (e) {
      setError(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const loadProject = async (project: SavedProject) => {
    await stopPlayback();
    setCurrentProject(project);
    setRecording({ pcm: project.recording.pcm, sampleRate: project.recording.sampleRate });
    setMelody(project.melody);
    setInstrument(project.instrument);
    undoStack.current = [];
    setStage("edit");
    setSavedNotice(`Loaded "${project.name}" from local storage`);
    setError(null);
  };

  const displayMelody =
    melody && melody.notes.length ? transposeToInstrumentRange(melody, instrument) : melody ?? null;

  const emptyMelody =
    stage === "edit" && analysisWarning?.includes("couldn't lock") === false && displayMelody?.notes.length === 0;

  // MANDATORY LOGIN: If user is not authenticated, show Stan Store style Landing Page
  const isAuthenticated = Boolean(authState.user);

  if (!isAuthenticated) {
    return (
      <LandingPage
        state={authState}
        client={authClient}
        firebaseConfigured={firebaseConfigured}
        onGuestAccess={() => authClient?.service.signInAsGuest()}
      />
    );
  }

  // AUTHENTICATED USER: Show Stan Store style Creator Studio
  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between overflow-x-hidden bg-[#fdf6e3]">
      <main className="relative z-10 mx-auto w-full max-w-7xl px-3.5 sm:px-6 lg:px-8 pb-12 sm:pb-16 pt-4 sm:pt-6">
        {/* Studio Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 rounded-lg border-2 border-black bg-white px-4 sm:px-6 py-3.5 sm:py-4 shadow-[6px_6px_0_0_#000]">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3 group">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-lg border-2 border-black bg-[#ffdb33] text-lg sm:text-xl font-bold text-black shadow-[3px_3px_0_0_#000] group-hover:translate-x-0.5 group-hover:translate-y-0.5 group-hover:shadow-[1px_1px_0_0_#000] transition-all">
              🎵
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg sm:text-xl font-black uppercase tracking-tight text-black">HumTune</span>
                <span className="rounded-lg border-2 border-black bg-[#ff90e8] px-2 py-0.5 text-[9px] sm:text-[10px] font-black text-black uppercase">
                  Studio
                </span>
              </div>
              <span className="text-[11px] font-bold text-black/60 hidden xs:inline">hum → acoustic synthesizer</span>
            </div>
          </Link>

          {/* User Profile Capsule & Sign Out */}
          <AuthPanel
            state={authState}
            client={authClient}
            firebaseConfigured={firebaseConfigured}
            onSignOut={() => stopPlayback()}
          />
        </header>

        {/* Compatibility Warning */}
        {compatNotice && (
          <div className="mt-4 rounded-lg border-2 border-black bg-[#ffdb33] p-3.5 sm:p-4 text-xs font-bold text-black shadow-[4px_4px_0_0_#000]">
            ⚠️ {compatNotice}
          </div>
        )}

        {/* Main Studio Grid:
            - Mobile (<768px): 1-column stacked
            - Tablet (768px - 1023px): Workspace full width, Sidebar as 2-column grid
            - Desktop (≥1024px): 2 columns (Workspace + 320px Sidebar) */}
        <div className="mt-5 sm:mt-6 grid gap-5 sm:gap-6 lg:grid-cols-[1fr_320px] min-w-0">
          {/* Main Left Workspace Column */}
          <div className="flex flex-col gap-5 sm:gap-6 min-w-0 w-full">
            {/* 1. Vocal Capture Record Deck */}
            <RecordPanel
              stage={stage}
              level={level}
              durationSec={recordDuration}
              error={error}
              savedNotice={savedNotice}
              onStart={startRecording}
              onStop={stopRecording}
              onCancel={cancelRecording}
            />

            {/* 2. Waveform & Piano Roll Section (Visible in Edit Stage) */}
            {stage === "edit" && (
              <>
                {/* Captured Waveform Card */}
                <section className="rounded-lg border-2 border-black bg-white p-5 sm:p-6 shadow-[6px_6px_0_0_#000] min-w-0 overflow-hidden">
                  <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b-2 border-black pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">📊</span>
                      <h3 className="text-xs font-black uppercase tracking-wider text-black">
                        Captured Waveform
                      </h3>
                      <span className="rounded-lg border-2 border-black bg-[#a3e635] px-2.5 py-0.5 text-[10px] font-black text-black">
                        ● Stored in IndexedDB
                      </span>
                    </div>

                    {analysisWarning && (
                      <span className="rounded-lg border-2 border-black bg-[#ffdb33] px-2.5 py-1 text-xs font-bold text-black">
                        {analysisWarning}
                      </span>
                    )}
                  </div>

                  <WaveformCanvas
                    pcm={recording?.pcm ?? null}
                    sampleRate={recording?.sampleRate ?? null}
                    markers={
                      displayMelody && recording
                        ? displayMelody.notes.map((n) => ({
                          seconds: n.start,
                          color: "#000000",
                        }))
                        : undefined
                    }
                  />
                </section>

                {/* Piano Roll Melody Editor Card */}
                <section className="rounded-lg border-2 border-black bg-white p-5 sm:p-6 shadow-[6px_6px_0_0_#000] min-w-0 overflow-hidden">
                  <div className="mb-3.5 flex flex-wrap items-center justify-between gap-1.5 border-b-2 border-black pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm">🎹</span>
                      <h3 className="text-xs font-black uppercase tracking-wider text-black">
                        Piano-Roll Note Editor
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-black/60 font-bold">
                      drag to move · double-click to add · ⌫ to delete
                    </span>
                  </div>

                  {emptyMelody ? (
                    <div className="rounded-lg border-2 border-black bg-[#fdf6e3] p-6 sm:p-8 text-center text-xs font-bold text-black/70">
                      No notes detected. Try humming slightly louder or closer to your microphone.
                    </div>
                  ) : displayMelody ? (
                    <div className="min-w-0 w-full overflow-hidden">
                      <PianoRoll
                        melody={displayMelody}
                        playing={playing}
                        positionSec={playhead}
                        onEdit={applyEdit}
                      />
                      <p className="mt-2 text-right text-[10px] text-black/50 font-mono font-bold sm:hidden">
                        ← Scroll horizontally to view full melody →
                      </p>
                    </div>
                  ) : null}
                </section>
              </>
            )}
          </div>

          {/* Right Sidebar: Stan Store Creator Blocks */}
          <aside className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-5 sm:gap-6">
            <InstrumentPicker value={instrument} onChange={setInstrument} melody={displayMelody} />

            <ProjectsPanel
              refreshKey={refreshKey}
              onLoadProject={loadProject}
              signedInUid={authState.user ? authState.user.uid : null}
              activeProjectId={currentProject?.id ?? null}
            />
          </aside>
        </div>

        {/* Master Studio Transport Console (Bottom Floating Bar) */}
        <div className="mt-5 sm:mt-6">
          <TransportBar
            melody={displayMelody}
            playing={playing}
            instrument={instrument}
            engineLabel={engineLabel}
            tempoScale={tempoScale}
            reverb={reverb}
            busy={busy}
            canUndo={canUndo}
            currentProjectName={currentProject?.name ?? null}
            onPlay={play}
            onStop={stopPlayback}
            onTempoChange={(v) => {
              setTempoScale(v);
            }}
            onReverbChange={(v) => {
              setReverb(v);
              rendererRef.current?.setReverb(v);
            }}
            onExport={doExport}
            onSave={doSave}
            onUndo={undo}
            onDiscard={() => {
              stopPlayback();
              setMelodyAndRecording(null, null);
              setCurrentProject(null);
              setSavedNotice(null);
              setStage("idle");
              setAnalysisWarning(null);
            }}
          />
        </div>

        {/* Studio Footer */}
        <footer className="mt-8 sm:mt-12 rounded-lg border-2 border-black bg-[#ffdb33] py-4 text-center text-xs font-black uppercase text-black px-4 shadow-[4px_4px_0_0_#000]">
          <p>
            HumTune · The All-in-One Vocal Synthesizer for Creators · 100% Private &amp; On-Device
          </p>
        </footer>
      </main>
    </div>
  );
}

function describeMicError(e: unknown): string {
  if (e instanceof MicError) {
    switch (e.code) {
      case "denied":
        return "Microphone access was denied. Please allow it in your browser settings and try again.";
      case "no-device":
        return "No microphone found. Please connect an audio input device.";
      case "unsupported":
        return "Your browser does not support required Web Audio APIs. Try Google Chrome, Edge, or Firefox.";
      case "interrupted":
        return "Recording was interrupted. Please keep the tab open while humming.";
      default:
        return e.message || "Microphone error occurred.";
    }
  }
  return e instanceof Error ? e.message : String(e);
}
