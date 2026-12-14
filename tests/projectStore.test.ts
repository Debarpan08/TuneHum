import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import {
  closeDatabase,
  deleteProject,
  getProject,
  listProjectSummaries,
  renameProject,
  saveProject,
} from "@/core/storage/projectStore";
import type { SavedProject } from "@/core/types";

const sample = {
  name: "Test hum",
  instrument: "guitar" as const,
  melody: { notes: [{ pitch: 60, start: 0, duration: 0.4, velocity: 90 }], duration: 1 },
  recording: { pcm: new Float32Array([0.1, 0.2, 0.3]), sampleRate: 48000 },
  ownerUid: null,
};

beforeEach(async () => {
  // Drop the cached connection first so the store reopens against a fresh
  // fake IndexedDB, then reset the global database state itself.
  await closeDatabase();
  (globalThis as { indexedDB: unknown }).indexedDB = new IDBFactory();
});

describe("local project storage", () => {
  it("saves and lists projects with computed metadata", async () => {
    const saved = await saveProject(sample);
    expect(saved.id).toBeTruthy();
    const rows = await listProjectSummaries();
    expect(rows).toHaveLength(1);
    expect(rows[0].noteCount).toBe(1);
    expect(rows[0].instrument).toBe("guitar");
  });

  it("returns full projects including raw recording", async () => {
    const saved = await saveProject(sample);
    const full = await getProject(saved.id);
    expect(full?.recording.pcm).toBeInstanceOf(Float32Array);
    expect(full?.recording.sampleRate).toBe(48000);
    expect(full?.createdAt).toBeTypeOf("number");
  });

  it("updates the same record when saving with an id", async () => {
    const first = await saveProject(sample);
    const second = await saveProject({ ...sample, id: first.id, name: "Renamed hum" });
    expect(second.id).toBe(first.id);
    expect(second.createdAt).toBe(first.createdAt);
    expect(second.updatedAt).toBeGreaterThanOrEqual(first.updatedAt);
    const rows = await listProjectSummaries();
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("Renamed hum");
  });

  it("lists newest first", async () => {
    const a = await saveProject({ ...sample, name: "old" });
    await new Promise((r) => setTimeout(r, 5));
    await saveProject({ ...sample, name: "new" });
    const rows = await listProjectSummaries();
    expect(rows[0].name).toBe("new");
    expect(rows[1].id).toBe(a.id);
  });

  it("renames and deletes", async () => {
    const saved = await saveProject(sample);
    await renameProject(saved.id, "Project X");
    expect((await getProject(saved.id))?.name).toBe("Project X");
    await deleteProject(saved.id);
    expect(await getProject(saved.id)).toBeUndefined();
    expect(await listProjectSummaries()).toHaveLength(0);
  });
});

afterAll(async () => {
  // fake-indexeddb auto handles shutdown.
});
