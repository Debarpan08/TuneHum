import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { SavedProject } from "../types";

/**
 * Local project storage. Everything — melody, edits and the raw hummed
 * recording — lives in the browser's IndexedDB. Nothing is ever uploaded;
 * there is no server in the conversion path.
 */

interface HumTuneDB extends DBSchema {
  projects: {
    key: string;
    value: SavedProject;
    indexes: { "updated-at": number };
  };
}

const DB_NAME = "humtune";
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<HumTuneDB>> | null = null;

function getDb(): Promise<IDBPDatabase<HumTuneDB>> {
  if (!dbPromise) {
    dbPromise = openDB<HumTuneDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("projects")) {
          const store = db.createObjectStore("projects", { keyPath: "id" });
          store.createIndex("updated-at", "updatedAt");
        }
      },
    });
  }
  return dbPromise;
}

let idCounter = 0;
export function newProjectId(): string {
  idCounter += 1;
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `${Date.now().toString(36)}-${rand.slice(0, 8)}-${idCounter}`;
}

/** Test helper: close and drop the cached connection so a fresh DB opens. */
export async function closeDatabase(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise;
  db.close();
  dbPromise = null;
}

export async function saveProject(
  project: Omit<SavedProject, "id" | "createdAt" | "updatedAt"> & { id?: string },
): Promise<SavedProject> {
  const db = await getDb();
  const existing = project.id ? await db.get("projects", project.id) : undefined;
  const now = Date.now();
  const full: SavedProject = {
    ...project,
    id: project.id ?? newProjectId(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await db.put("projects", full);
  return full;
}

export async function listProjectSummaries(): Promise<
  Array<Pick<SavedProject, "id" | "name" | "instrument" | "createdAt" | "updatedAt"> & { noteCount: number }>
> {
  const db = await getDb();
  const all = await db.getAllFromIndex("projects", "updated-at");
  return all
    .reverse()
    .map((p) => ({
      id: p.id,
      name: p.name,
      instrument: p.instrument,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      noteCount: p.melody.notes.length,
    }));
}

export async function getProject(id: string): Promise<SavedProject | undefined> {
  const db = await getDb();
  return db.get("projects", id);
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("projects", id);
}

export async function renameProject(id: string, name: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get("projects", id);
  if (!existing) return;
  await db.put("projects", { ...existing, name, updatedAt: Date.now() });
}

export async function estimateStorageUse(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e) return null;
    return { usageBytes: e.usage ?? 0, quotaBytes: e.quota ?? 0 };
  } catch {
    return null;
  }
}
