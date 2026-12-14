"use client";

import { useEffect, useRef, useState } from "react";
import { hitTest, addNote, deleteNote, moveNote, resizeNote, type NoteHit } from "@/core/notes/editorOps";
import { midiToName, type Melody } from "@/core/types";

export interface PianoRollProps {
  melody: Melody;
  playing: boolean;
  /** Playhead position in seconds, updated by rAF from the page. */
  positionSec: number;
  onEdit: (mutator: (m: Melody) => Melody) => void;
}

const ROW_H = 15;
const PX_PER_SEC = 110;
const LOWEST = 40; // E2
const HIGHEST = 88; // E6

/** Editable piano-roll for the converted melody (canvas, pointer-driven). */
export function PianoRoll({ melody, playing, positionSec, onEdit }: PianoRollProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const melodyRef = useRef(melody);
  melodyRef.current = melody;
  const [selected, setSelected] = useState<number | null>(null);
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selected;

  const dragRef = useRef<{
    hit: NoteHit;
    grabOffsetSec: number;
    zone: NoteHit["zone"];
  } | null>(null);

  const dragEdge = (drag: NonNullable<typeof dragRef.current>, idx: number, t: number) => {
    const zone = drag.zone;
    if (zone === "start-edge" || zone === "end-edge") {
      onEditWithSelect(idx, (m) => resizeNote(m, idx, zone, t));
    }
  };

  const contentWidth = Math.max(720, (melody.duration + 2.5) * PX_PER_SEC);
  const contentHeight = (HIGHEST - LOWEST + 1) * ROW_H;

  // ---- rendering -----------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(contentWidth * dpr);
      canvas.height = Math.floor(contentHeight * dpr);
      canvas.style.width = `${contentWidth}px`;
      canvas.style.height = `${contentHeight}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Light paper background
      ctx.fillStyle = "#fdf6e3";
      ctx.fillRect(0, 0, contentWidth, contentHeight);

      // horizontal pitch lanes
      for (let p = LOWEST; p <= HIGHEST; p++) {
        const y = (HIGHEST - p) * ROW_H;
        const pc = ((p % 12) + 12) % 12;
        const blackKey = [1, 3, 6, 8, 10].includes(pc);
        ctx.fillStyle = blackKey ? "rgba(0,0,0,0.06)" : "rgba(0,0,0,0.02)";
        ctx.fillRect(0, y, contentWidth, ROW_H - 1);
        if (pc === 0) {
          ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
          ctx.font = "bold 9px ui-sans-serif, system-ui";
          ctx.fillText(`C${Math.floor(p / 12) - 1}`, 5, y + ROW_H - 4);
          ctx.fillStyle = "rgba(0,0,0,0.35)";
          ctx.fillRect(0, y + ROW_H - 1, contentWidth, 1);
        }
      }

      // vertical time grid each 0.5 s
      for (let t = 0; t <= melody.duration + 1; t += 0.5) {
        const x = t * PX_PER_SEC;
        ctx.fillStyle = t % 1 === 0 ? "rgba(0,0,0,0.18)" : "rgba(0,0,0,0.07)";
        ctx.fillRect(x, 0, 1, contentHeight);
      }

      // notes (flat neobrutalist blocks)
      melodyRef.current.notes.forEach((n, i) => {
        const x = n.start * PX_PER_SEC;
        const w = Math.max(6, n.duration * PX_PER_SEC);
        const y = (HIGHEST - n.pitch) * ROW_H;
        const isSel = i === selectedRef.current;
        const alpha = 0.55 + 0.45 * (n.velocity / 127);
        ctx.fillStyle = isSel ? "#ff90e8" : "#ffdb33";
        const r = 2;
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, w - 2, ROW_H - 3, r);
        ctx.fill();

        // Note border
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (w > 34 && ROW_H > 12) {
          ctx.fillStyle = "#000000";
          ctx.font = "bold 10px ui-sans-serif, system-ui";
          ctx.fillText(midiToName(n.pitch), x + 6, y + ROW_H - 5);
        }
      });

      // playhead
      const px = positionSec * PX_PER_SEC;
      ctx.fillStyle = playing ? "#ff5c5c" : "rgba(0,0,0,0.25)";
      ctx.fillRect(px, 0, playing ? 2.5 : 1, contentHeight);
    };
    draw();
  }, [melody, selected, positionSec, playing, contentWidth, contentHeight]);

  // ---- interaction ---------------------------------------------------------
  type XY = { clientX: number; clientY: number };
  const timeAt = (e: XY): number => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return (e.clientX - rect.left) / PX_PER_SEC;
  };
  const pitchAt = (e: XY): number => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return HIGHEST - Math.round((e.clientY - rect.top) / ROW_H);
  };

  const findHit = (e: XY): NoteHit | null => hitTest(melodyRef.current, timeAt(e), pitchAt(e));

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const hit = findHit(e);
    canvasRef.current?.setPointerCapture(e.pointerId);
    if (!hit) {
      setSelected(null);
      return;
    }
    setSelected(hit.index);
    dragRef.current = {
      hit,
      zone: hit.zone,
      grabOffsetSec: hit.zone === "body" ? timeAt(e) - melodyRef.current.notes[hit.index].start : 0,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const t = timeAt(e);
    const idx = drag.hit.index;
    if (drag.zone === "body") {
      onEditWithSelect(idx, (m) => moveNote(m, idx, t - drag.grabOffsetSec, pitchAt(e)));
    } else {
      dragEdge(drag, idx, t);
    }
  };

  const onEditWithSelect = (idx: number, mutator: (m: Melody) => Melody) => {
    onEdit((m) => {
      const next = mutator(m);
      selectedRef.current = Math.min(idx, next.notes.length - 1);
      return next;
    });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (findHit(e)) return;
    const note = {
      start: Math.max(0, timeAt(e)),
      pitch: pitchAt(e),
    };
    onEditWithSelect(melodyRef.current.notes.length, (m) =>
      addNote(m, note, 0.25, 84),
    );
    setSelected(melodyRef.current.notes.length);
  };

  // keyboard editing on the selected note
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const idx = selectedRef.current;
      if (idx === null) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        onEdit((m) => {
          const next = deleteNote(m, idx);
          selectedRef.current = next.notes.length === idx ? (idx > 0 ? idx - 1 : null) : idx;
          return next;
        });
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        const delta = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 12 : 1);
        onEdit((m) => {
          const n = m.notes[idx];
          if (!n) return m;
          return moveNote(m, idx, n.start, n.pitch + delta);
        });
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        const delta = (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.25 : 0.05);
        onEdit((m) => {
          const n = m.notes[idx];
          if (!n) return m;
          return moveNote(m, idx, Math.max(0, n.start + delta), n.pitch);
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEdit]);

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-auto rounded-lg border-2 border-black bg-[#fdf6e3] shadow-[4px_4px_0_0_#000]">
      <canvas
        ref={canvasRef}
        className="block cursor-crosshair touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={onDoubleClick}
      />
    </div>
  );
}
