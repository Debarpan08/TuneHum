"use client";

import { useEffect, useState } from "react";
import {
  deleteProject,
  getProject,
  listProjectSummaries,
  renameProject,
} from "@/core/storage/projectStore";
import { instruments } from "@/core/render/instruments";
import type { SavedProject } from "@/core/types";

export interface ProjectsPanelProps {
  refreshKey: number;
  onLoadProject: (project: SavedProject) => void;
  signedInUid: string | null;
  activeProjectId?: string | null;
}

type Summary = Awaited<ReturnType<typeof listProjectSummaries>>;

export function ProjectsPanel({
  refreshKey,
  onLoadProject,
  signedInUid,
  activeProjectId,
}: ProjectsPanelProps) {
  const [projects, setProjects] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listProjectSummaries()
      .then((rows) => {
        if (!cancelled) {
          setProjects(rows);
          setError(null);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not read saved projects");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const onRename = async (id: string, current: string) => {
    const name = window.prompt("Project name", current)?.trim();
    if (!name || name === current) return;
    try {
      await renameProject(id, name);
      setProjects((prev) => prev?.map((p) => (p.id === id ? { ...p, name } : p)) ?? null);
    } catch {
      setError("Rename failed");
    }
  };

  return (
    <div className="rounded-lg border-2 border-black bg-white p-5 sm:p-6 shadow-[6px_6px_0_0_#000]">
      <div className="flex items-center justify-between pb-3 border-b-2 border-black">
        <div className="flex items-center gap-2">
          <span className="text-base">📁</span>
          <h3 className="text-xs font-black tracking-wider text-black uppercase">
            Saved Melodies
          </h3>
        </div>
        <span className="rounded-lg border-2 border-black bg-[#a3e635] px-2.5 py-0.5 text-[10px] font-black text-black">
          💾 IndexedDB
        </span>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-4 text-xs font-bold text-black/70">
          <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-black border-t-transparent" />
          <span>Loading your library…</span>
        </div>
      )}

      {error && (
        <p className="mt-3 rounded-lg border-2 border-black bg-[#ff5c5c] px-2 py-1 text-xs font-bold text-black">
          {error}
        </p>
      )}

      {projects && projects.length === 0 && (
        <div className="py-6 sm:py-8 text-center">
          <span className="text-2xl block mb-1.5">🎼</span>
          <p className="text-xs font-black uppercase text-black">No melodies saved yet</p>
          <p className="mt-1 text-[11px] font-medium text-black/60">
            Record a take and it will appear here.
          </p>
        </div>
      )}

      {/* Project Cards */}
      <ul className="mt-3 sm:mt-4 space-y-3 max-h-72 sm:max-h-80 overflow-y-auto pr-1">
        {(projects ?? []).map((p) => {
          const isActive = activeProjectId === p.id;
          return (
            <li
              key={p.id}
              className={`group flex items-center gap-3 rounded-lg border-2 border-black p-3 ${
                isActive
                  ? "bg-[#ffdb33] shadow-[3px_3px_0_0_#000]"
                  : "bg-white shadow-[2px_2px_0_0_#000]"
              }`}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border-2 border-black bg-[#fdf6e3] text-xl">
                {instruments[p.instrument].glyph}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="block truncate text-xs sm:text-sm font-black text-left text-black underline-offset-2 hover:underline"
                    title="Load project into studio"
                    onClick={async () => {
                      const full = await getProject(p.id);
                      if (full) onLoadProject(full);
                    }}
                  >
                    {p.name}
                  </button>
                  {isActive && (
                    <span className="shrink-0 rounded border-2 border-black bg-white px-1.5 text-[9px] font-black text-black">
                      ACTIVE
                    </span>
                  )}
                </div>
                <span className="block text-[10px] sm:text-[11px] font-bold text-black/60 mt-0.5">
                  {p.noteCount} notes ·{" "}
                  {new Date(p.updatedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onRename(p.id, p.name)}
                  className="rounded border-2 border-black bg-white p-1 text-xs hover:bg-[#7dd3fc] transition-colors"
                  aria-label={`Rename ${p.name}`}
                  title="Rename melody"
                >
                  ✏️
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Delete “${p.name}” from this device?`)) return;
                    await deleteProject(p.id);
                    setProjects((prev) => prev?.filter((x) => x.id !== p.id) ?? null);
                  }}
                  className="rounded border-2 border-black bg-white p-1 text-xs hover:bg-[#ff5c5c] transition-colors"
                  aria-label={`Delete ${p.name}`}
                  title="Delete melody"
                >
                  🗑
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {signedInUid && (
        <div className="mt-4 border-t-2 border-black pt-3 text-[10px] font-bold text-black/60 flex items-center gap-1.5">
          <span>🔒</span>
          <span>Stored in IndexedDB under your creator session.</span>
        </div>
      )}
    </div>
  );
}
