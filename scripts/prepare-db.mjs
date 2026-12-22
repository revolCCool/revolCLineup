import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const SRC_DB = path.join(ROOT, "data", "lineups.db");
const OUT_DIR = path.join(ROOT, "src-tauri", "resources");
const OUT_DB = path.join(OUT_DIR, "lineups.db");

if (!fs.existsSync(SRC_DB)) {
  if (fs.existsSync(OUT_DB)) {
    const existing = new DatabaseSync(OUT_DB, { readOnly: true });
    const countRow = existing.prepare("SELECT COUNT(*) as cnt FROM lineups").get();
    if (!countRow || countRow.cnt <= 0) {
      existing.close();
      console.error(`Bundled database exists but has no lineups: ${OUT_DB}`);
      process.exit(1);
    }
    const ftsRow = existing
      .prepare(
        `SELECT COUNT(*) as cnt FROM lineups_fts WHERE lineups_fts MATCH '"window"*'`
      )
      .get();
    existing.close();
    console.log(
      `Source DB not found; using existing bundled DB: ${OUT_DB} (${countRow.cnt} lineups, FTS5 "window"* hits: ${ftsRow.cnt})`
    );
    process.exit(0);
  }
  console.error(`Source database not found: ${SRC_DB}`);
  process.exit(1);
}

// Checkpoint WAL on source DB so all committed rows are flushed into lineups.db
{
  const src = new DatabaseSync(SRC_DB);
  const res = src.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get();
  console.log("Source WAL checkpoint:", res);
  src.close();
}

fs.mkdirSync(OUT_DIR, { recursive: true });

// Remove any stale sidecar files before copying
for (const ext of ["", "-wal", "-shm"]) {
  const p = OUT_DB + ext;
  if (fs.existsSync(p)) {
    fs.unlinkSync(p);
  }
}

fs.copyFileSync(SRC_DB, OUT_DB);

// Convert bundled DB to DELETE journal mode and VACUUM into a single self-contained file
{
  const dest = new DatabaseSync(OUT_DB);
  dest.exec("PRAGMA journal_mode = DELETE;");
  dest.exec("VACUUM;");

  const countRow = dest.prepare("SELECT COUNT(*) as cnt FROM lineups").get();
  if (!countRow || countRow.cnt <= 0) {
    throw new Error("Bundled database has no lineups.");
  }

  const ftsRow = dest
    .prepare(
      `SELECT COUNT(*) as cnt FROM lineups_fts WHERE lineups_fts MATCH '"window"*'`
    )
    .get();

  console.log(
    `Bundled DB ready: ${OUT_DB} (${countRow.cnt} lineups, FTS5 "window"* hits: ${ftsRow.cnt})`
  );
  dest.close();
}

const stats = fs.statSync(OUT_DB);
console.log(`Bundled DB size: ${(stats.size / 1024).toFixed(1)} KB`);
