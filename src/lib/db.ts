import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { ensureStorageDirs, DATA_DIR } from "./storage";
import { SEED_LINEUPS } from "./seed-data";
import type { Lineup, LineupListResponse, LineupQueryParams } from "./types";
import type { CS2MapId, GrenadeTypeId, SideId } from "./constants";

const DB_PATH = path.join(DATA_DIR, "lineups.db");

interface LineupRow {
  id: number;
  title: string;
  map: string;
  side: string;
  grenade: string;
  from_callout: string;
  to_callout: string;
  throw_type: string;
  tags: string;
  notes: string;
  setpos: string;
  clip_filename: string;
  poster_filename: string | null;
  duration_sec: number;
  is_favorite: number;
  verified_patch: string;
  created_at: string;
  updated_at: string;
}

const globalForDb = globalThis as unknown as {
  __cs2LineupsDb?: DatabaseSync;
};

function rowToLineup(row: LineupRow): Lineup {
  let parsedTags: string[] = [];
  try {
    const raw = JSON.parse(row.tags);
    if (Array.isArray(raw)) {
      parsedTags = raw.map((t) => String(t).trim()).filter(Boolean);
    }
  } catch {
    parsedTags = row.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
  }

  return {
    id: row.id,
    title: row.title,
    map: row.map as CS2MapId,
    side: row.side as SideId,
    grenade: row.grenade as GrenadeTypeId,
    fromCallout: row.from_callout,
    toCallout: row.to_callout,
    throwType: row.throw_type,
    tags: parsedTags,
    notes: row.notes,
    setpos: row.setpos,
    clipFilename: row.clip_filename,
    posterFilename: row.poster_filename,
    durationSec: row.duration_sec,
    isFavorite: row.is_favorite === 1,
    verifiedPatch: row.verified_patch,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS lineups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      map TEXT NOT NULL,
      side TEXT NOT NULL CHECK(side IN ('T', 'CT')),
      grenade TEXT NOT NULL CHECK(grenade IN ('smoke', 'flash', 'molotov', 'he')),
      from_callout TEXT NOT NULL,
      to_callout TEXT NOT NULL,
      throw_type TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      setpos TEXT NOT NULL DEFAULT '',
      clip_filename TEXT NOT NULL,
      poster_filename TEXT,
      duration_sec REAL NOT NULL DEFAULT 0,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      verified_patch TEXT NOT NULL DEFAULT 'CS2 2026',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_lineups_map ON lineups(map);
    CREATE INDEX IF NOT EXISTS idx_lineups_side ON lineups(side);
    CREATE INDEX IF NOT EXISTS idx_lineups_grenade ON lineups(grenade);
    CREATE INDEX IF NOT EXISTS idx_lineups_favorite ON lineups(is_favorite);

    CREATE VIRTUAL TABLE IF NOT EXISTS lineups_fts USING fts5(
      title,
      map,
      side,
      grenade,
      from_callout,
      to_callout,
      throw_type,
      tags,
      notes,
      content='lineups',
      content_rowid='id'
    );

    CREATE TRIGGER IF NOT EXISTS lineups_ai AFTER INSERT ON lineups BEGIN
      INSERT INTO lineups_fts(
        rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        new.id, new.title, new.map, new.side, new.grenade, new.from_callout, new.to_callout, new.throw_type, new.tags, new.notes
      );
    END;

    CREATE TRIGGER IF NOT EXISTS lineups_ad AFTER DELETE ON lineups BEGIN
      INSERT INTO lineups_fts(
        lineups_fts, rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        'delete', old.id, old.title, old.map, old.side, old.grenade, old.from_callout, old.to_callout, old.throw_type, old.tags, old.notes
      );
    END;

    CREATE TRIGGER IF NOT EXISTS lineups_au AFTER UPDATE ON lineups BEGIN
      INSERT INTO lineups_fts(
        lineups_fts, rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        'delete', old.id, old.title, old.map, old.side, old.grenade, old.from_callout, old.to_callout, old.throw_type, old.tags, old.notes
      );
      INSERT INTO lineups_fts(
        rowid, title, map, side, grenade, from_callout, to_callout, throw_type, tags, notes
      ) VALUES (
        new.id, new.title, new.map, new.side, new.grenade, new.from_callout, new.to_callout, new.throw_type, new.tags, new.notes
      );
    END;
  `);

  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM lineups").get() as {
    cnt: number;
  };
  if (countRow.cnt === 0) {
    const insertStmt = db.prepare(`
      INSERT INTO lineups (
        title, map, side, grenade, from_callout, to_callout, throw_type,
        tags, notes, setpos, clip_filename, poster_filename, duration_sec,
        is_favorite, verified_patch
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of SEED_LINEUPS) {
      insertStmt.run(
        item.title,
        item.map,
        item.side,
        item.grenade,
        item.fromCallout,
        item.toCallout,
        item.throwType,
        JSON.stringify(item.tags),
        item.notes,
        item.setpos,
        item.clipFilename,
        item.posterFilename,
        item.durationSec,
        0,
        item.verifiedPatch
      );
    }
  }
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__cs2LineupsDb) {
    ensureStorageDirs();
    const db = new DatabaseSync(DB_PATH);
    initSchema(db);
    globalForDb.__cs2LineupsDb = db;
  }
  return globalForDb.__cs2LineupsDb;
}

/**
 * Sanitize arbitrary user input into safe FTS5 prefix tokens.
 * Prevents syntax errors on strings like "W+Jumpthrow" or "A-Site".
 */
export function buildFtsQuery(raw: string): string | null {
  const tokens = raw
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"*`).join(" ");
}

export function queryLineups(params: LineupQueryParams): LineupListResponse {
  const db = getDb();
  const ftsQuery = params.q ? buildFtsQuery(params.q) : null;

  const baseClauses: string[] = [];
  const baseValues: (string | number)[] = [];

  let fromSql = "FROM lineups l";
  if (ftsQuery) {
    fromSql =
      "FROM lineups l INNER JOIN lineups_fts fts ON fts.rowid = l.id";
    baseClauses.push("lineups_fts MATCH ?");
    baseValues.push(ftsQuery);
  }

  if (params.side && params.side !== "all") {
    baseClauses.push("l.side = ?");
    baseValues.push(params.side.toUpperCase());
  }

  if (params.grenade && params.grenade !== "all") {
    baseClauses.push("l.grenade = ?");
    baseValues.push(params.grenade.toLowerCase());
  }

  if (params.favorites) {
    baseClauses.push("l.is_favorite = 1");
  }

  // Compute per-map counts for the active non-map filter set
  const countWhereSql =
    baseClauses.length > 0 ? `WHERE ${baseClauses.join(" AND ")}` : "";
  const countRows = db
    .prepare(
      `SELECT l.map as map, COUNT(*) as cnt ${fromSql} ${countWhereSql} GROUP BY l.map`
    )
    .all(...baseValues) as unknown as { map: string; cnt: number }[];

  const mapCounts: Record<string, number> = {};
  let totalAllMaps = 0;
  for (const r of countRows) {
    mapCounts[r.map] = r.cnt;
    totalAllMaps += r.cnt;
  }
  mapCounts.all = totalAllMaps;

  // Apply map filter for the item list
  const itemClauses = [...baseClauses];
  const itemValues = [...baseValues];
  if (params.map && params.map !== "all") {
    itemClauses.push("l.map = ?");
    itemValues.push(params.map.toLowerCase());
  }

  const itemWhereSql =
    itemClauses.length > 0 ? `WHERE ${itemClauses.join(" AND ")}` : "";

  let orderSql = "ORDER BY l.is_favorite DESC, l.id DESC";
  if (params.sort === "title") {
    orderSql = "ORDER BY l.title ASC, l.id DESC";
  } else if (params.sort === "favorites") {
    orderSql = "ORDER BY l.is_favorite DESC, l.created_at DESC, l.id DESC";
  } else if (params.sort === "newest") {
    orderSql = "ORDER BY l.created_at DESC, l.id DESC";
  } else if (ftsQuery) {
    orderSql = "ORDER BY bm25(lineups_fts), l.is_favorite DESC, l.id DESC";
  }

  const rows = db
    .prepare(`SELECT l.* ${fromSql} ${itemWhereSql} ${orderSql}`)
    .all(...itemValues) as unknown as LineupRow[];

  const items = rows.map(rowToLineup);
  return {
    items,
    total: items.length,
    mapCounts,
  };
}

export function getLineupById(id: number): Lineup | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM lineups WHERE id = ?")
    .get(id) as unknown as LineupRow | undefined;
  return row ? rowToLineup(row) : null;
}

export interface CreateLineupInput {
  title: string;
  map: string;
  side: string;
  grenade: string;
  fromCallout: string;
  toCallout: string;
  throwType: string;
  tags: string[];
  notes?: string;
  setpos?: string;
  clipFilename: string;
  posterFilename?: string | null;
  durationSec?: number;
  verifiedPatch?: string;
}

export function createLineup(input: CreateLineupInput): Lineup {
  const db = getDb();
  const result = db
    .prepare(
      `INSERT INTO lineups (
        title, map, side, grenade, from_callout, to_callout, throw_type,
        tags, notes, setpos, clip_filename, poster_filename, duration_sec,
        is_favorite, verified_patch
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    )
    .run(
      input.title.trim(),
      input.map.toLowerCase(),
      input.side.toUpperCase(),
      input.grenade.toLowerCase(),
      input.fromCallout.trim(),
      input.toCallout.trim(),
      input.throwType.trim(),
      JSON.stringify(input.tags),
      (input.notes || "").trim(),
      (input.setpos || "").trim(),
      input.clipFilename,
      input.posterFilename ?? null,
      Number.isFinite(input.durationSec) ? Number(input.durationSec) : 0,
      (input.verifiedPatch || "CS2 2026").trim()
    );

  const created = getLineupById(Number(result.lastInsertRowid));
  if (!created) {
    throw new Error("Failed to load newly created lineup.");
  }
  return created;
}

export interface UpdateLineupInput {
  title?: string;
  map?: string;
  side?: string;
  grenade?: string;
  fromCallout?: string;
  toCallout?: string;
  throwType?: string;
  tags?: string[];
  notes?: string;
  setpos?: string;
  clipFilename?: string;
  posterFilename?: string | null;
  durationSec?: number;
  isFavorite?: boolean;
  verifiedPatch?: string;
}

export function updateLineup(
  id: number,
  patch: UpdateLineupInput
): Lineup | null {
  const existing = getLineupById(id);
  if (!existing) return null;

  const db = getDb();
  db.prepare(
    `UPDATE lineups SET
      title = ?,
      map = ?,
      side = ?,
      grenade = ?,
      from_callout = ?,
      to_callout = ?,
      throw_type = ?,
      tags = ?,
      notes = ?,
      setpos = ?,
      clip_filename = ?,
      poster_filename = ?,
      duration_sec = ?,
      is_favorite = ?,
      verified_patch = ?,
      updated_at = datetime('now')
    WHERE id = ?`
  ).run(
    patch.title !== undefined ? patch.title.trim() : existing.title,
    patch.map !== undefined ? patch.map.toLowerCase() : existing.map,
    patch.side !== undefined ? patch.side.toUpperCase() : existing.side,
    patch.grenade !== undefined
      ? patch.grenade.toLowerCase()
      : existing.grenade,
    patch.fromCallout !== undefined
      ? patch.fromCallout.trim()
      : existing.fromCallout,
    patch.toCallout !== undefined
      ? patch.toCallout.trim()
      : existing.toCallout,
    patch.throwType !== undefined
      ? patch.throwType.trim()
      : existing.throwType,
    JSON.stringify(patch.tags !== undefined ? patch.tags : existing.tags),
    patch.notes !== undefined ? patch.notes.trim() : existing.notes,
    patch.setpos !== undefined ? patch.setpos.trim() : existing.setpos,
    patch.clipFilename !== undefined
      ? patch.clipFilename
      : existing.clipFilename,
    patch.posterFilename !== undefined
      ? patch.posterFilename
      : existing.posterFilename,
    patch.durationSec !== undefined && Number.isFinite(patch.durationSec)
      ? Number(patch.durationSec)
      : existing.durationSec,
    patch.isFavorite !== undefined
      ? patch.isFavorite
        ? 1
        : 0
      : existing.isFavorite
        ? 1
        : 0,
    patch.verifiedPatch !== undefined
      ? patch.verifiedPatch.trim()
      : existing.verifiedPatch,
    id
  );

  return getLineupById(id);
}

export function deleteLineup(id: number): Lineup | null {
  const existing = getLineupById(id);
  if (!existing) return null;
  const db = getDb();
  db.prepare("DELETE FROM lineups WHERE id = ?").run(id);
  return existing;
}
