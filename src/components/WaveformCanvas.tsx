"use client";

import { useEffect, useRef } from "react";

export interface WaveformCanvasProps {
  pcm: Float32Array | null;
  sampleRate: number | null;
  /** Optional marker time in seconds for recorded melody start. */
  markers?: { seconds: number; color: string }[];
  className?: string;
}

/** Peaks-over-time visualization of the hummed recording. */
export function WaveformCanvas({ pcm, sampleRate, markers, className }: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pcm || !sampleRate) return;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width * dpr));
      const height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.clearRect(0, 0, width, height);

      // Center baseline
      ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
      ctx.fillRect(0, height / 2 - 1, width, 2);

      const buckets = Math.min(width, Math.max(64, pcm.length / 16));
      const per = Math.floor(pcm.length / buckets) || 1;

      // Flat neobrutalist waveform bars with black outlines
      for (let i = 0; i < buckets; i++) {
        let peak = 0;
        for (let j = i * per; j < (i + 1) * per && j < pcm.length; j += 2) {
          const v = Math.abs(pcm[j]);
          if (v > peak) peak = v;
        }
        const h = Math.max(2, peak * height * 0.85);
        const x = (i / buckets) * width;
        const barWidth = Math.max(2, width / buckets - 1);

        ctx.fillStyle = "#ff5c5c";
        ctx.fillRect(x, (height - h) / 2, barWidth, h);
      }

      // Draw note onset markers if provided
      if (markers) {
        for (const m of markers) {
          const x = (m.seconds / (pcm.length / sampleRate)) * width;
          ctx.fillStyle = "#000000";
          ctx.fillRect(x, 0, Math.max(2, 1.5 * dpr), height);
        }
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [pcm, sampleRate, markers]);

  return (
    <canvas
      ref={canvasRef}
      className={
        className ??
        "h-24 w-full rounded-none border-2 border-black bg-[#fdf6e3] shadow-[4px_4px_0_0_#000]"
      }
      aria-label="Recording waveform"
      role="img"
    />
  );
}
