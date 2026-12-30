/**
 * SQLite-backed clock list.
 *
 * State is nothing more than an ordered set of IANA zone ids: everything else
 * (local time, sun position, overlap) is derived fresh on every request, so
 * there is no cache to invalidate and no DST table to migrate.
 */

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const MAX_CLOCKS = 24;

export interface StorageHandle {
  db: DatabaseSync;
  close(): void;
}

export function openStorage(storageDir: string): StorageHandle {
  fs.mkdirSync(storageDir, { recursive: true });
  const db = new DatabaseSync(path.join(storageDir, "chronos.sqlite"));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS clocks (
      tz TEXT PRIMARY KEY,
      position INTEGER NOT NULL,
      added_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS clocks_position ON clocks (position);
  `);
  return {
    db,
    close() {
      db.close();
    },
  };
}

export function listZones(storage: StorageHandle): string[] {
  const rows = storage.db
    .prepare("SELECT tz FROM clocks ORDER BY position ASC, tz ASC")
    .all() as Array<{ tz: string }>;
  return rows.map((r) => r.tz);
}

export function countZones(storage: StorageHandle): number {
  const row = storage.db.prepare("SELECT COUNT(*) AS count FROM clocks").get() as {
    count: number;
  };
  return Number(row.count);
}

export type AddResult =
  | { ok: true; added: boolean }
  | { ok: false; error: "limit_reached" };

export function addZone(storage: StorageHandle, tz: string): AddResult {
  const existing = storage.db.prepare("SELECT 1 AS hit FROM clocks WHERE tz = ?").get(tz);
  if (existing) return { ok: true, added: false };
  if (countZones(storage) >= MAX_CLOCKS) return { ok: false, error: "limit_reached" };

  const row = storage.db
    .prepare("SELECT COALESCE(MAX(position), -1) AS maxpos FROM clocks")
    .get() as { maxpos: number };
  storage.db
    .prepare("INSERT INTO clocks (tz, position) VALUES (?, ?)")
    .run(tz, Number(row.maxpos) + 1);
  return { ok: true, added: true };
}

export function removeZone(storage: StorageHandle, tz: string): boolean {
  const info = storage.db.prepare("DELETE FROM clocks WHERE tz = ?").run(tz);
  return Number(info.changes) > 0;
}

/** Promote a zone to the reference slot (position 0), preserving the rest. */
export function promoteZone(storage: StorageHandle, tz: string): boolean {
  const zones = listZones(storage);
  if (!zones.includes(tz)) return false;
  if (zones[0] === tz) return true;
  const reordered = [tz, ...zones.filter((z) => z !== tz)];
  const stmt = storage.db.prepare("UPDATE clocks SET position = ? WHERE tz = ?");
  reordered.forEach((zone, index) => stmt.run(index, zone));
  return true;
}
