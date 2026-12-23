use rusqlite::{
    params_from_iter, types::Value as SqlValue, Connection, OpenFlags, OptionalExtension, Row,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager};

const CATALOG_VERSION: &str = "2";
pub const DEFAULT_GLOBAL_SHORTCUT: &str = "Alt+L";

pub struct AppDb {
    conn: Mutex<Connection>,
    pub clips_dir: PathBuf,
    pub db_path: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Lineup {
    pub id: i64,
    pub title: String,
    pub map: String,
    pub side: String,
    pub grenade: String,
    pub from_callout: String,
    pub to_callout: String,
    pub throw_type: String,
    pub tags: Vec<String>,
    pub notes: String,
    pub setpos: String,
    pub clip_filename: String,
    pub poster_filename: Option<String>,
    pub duration_sec: f64,
    pub verified_patch: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LineupQueryParams {
    pub q: Option<String>,
    pub map: Option<String>,
    pub side: Option<String>,
    pub grenade: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LineupListResponse {
    pub items: Vec<Lineup>,
    pub total: usize,
    pub has_more: bool,
    pub map_counts: HashMap<String, i64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateLineupInput {
    pub title: String,
    pub map: String,
    pub side: String,
    pub grenade: String,
    pub from_callout: String,
    pub to_callout: String,
    pub throw_type: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub setpos: String,
    pub clip_filename: String,
    pub poster_filename: Option<String>,
    #[serde(default)]
    pub duration_sec: f64,
    pub verified_patch: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateLineupInput {
    pub title: Option<String>,
    pub map: Option<String>,
    pub side: Option<String>,
    pub grenade: Option<String>,
    pub from_callout: Option<String>,
    pub to_callout: Option<String>,
    pub throw_type: Option<String>,
    pub tags: Option<Vec<String>>,
    pub notes: Option<String>,
    pub setpos: Option<String>,
    pub clip_filename: Option<String>,
    pub poster_filename: Option<Option<String>>,
    pub duration_sec: Option<f64>,
    pub verified_patch: Option<String>,
}

const VALID_MAPS: &[&str] = &[
    "mirage", "inferno", "dust2", "ancient", "anubis", "nuke", "train", "vertigo", "overpass",
    "cache",
];
const VALID_SIDES: &[&str] = &["T", "CT"];
const VALID_GRENADES: &[&str] = &["smoke", "flash", "molotov", "he"];

const SCHEMA_SQL: &str = r#"
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA temp_store = MEMORY;
    PRAGMA cache_size = -8000;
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

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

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
"#;

fn parse_tags(raw: &str) -> Vec<String> {
    if let Ok(parsed) = serde_json::from_str::<Vec<String>>(raw) {
        return parsed
            .into_iter()
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .collect();
    }
    raw.split(',')
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .collect()
}

fn row_to_lineup(row: &Row<'_>) -> rusqlite::Result<Lineup> {
    let tags_raw: String = row.get("tags")?;
    Ok(Lineup {
        id: row.get("id")?,
        title: row.get("title")?,
        map: row.get("map")?,
        side: row.get("side")?,
        grenade: row.get("grenade")?,
        from_callout: row.get("from_callout")?,
        to_callout: row.get("to_callout")?,
        throw_type: row.get("throw_type")?,
        tags: parse_tags(&tags_raw),
        notes: row.get("notes")?,
        setpos: row.get("setpos")?,
        clip_filename: row.get("clip_filename")?,
        poster_filename: row.get("poster_filename")?,
        duration_sec: row.get("duration_sec")?,
        verified_patch: row.get("verified_patch")?,
        created_at: row.get("created_at")?,
        updated_at: row.get("updated_at")?,
    })
}

/// Sanitize arbitrary user input into safe FTS5 query clauses.
/// - Recognizes site/exec/defense compound phrases ("a site", "a exec", "b site", "b exec", "a defense", "b defense")
///   and maps them to exact tag matches.
/// - Prevents single-letter tokens (e.g. "a", "b") from wildcard-matching unrelated words.
/// - Targets only visible columns (excluding hidden `notes`).
pub fn build_fts_query(raw: &str) -> Option<String> {
    let tokens: Vec<String> = raw
        .trim()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .map(|t| t.trim().to_ascii_lowercase())
        .filter(|t| !t.is_empty())
        .collect();

    if tokens.is_empty() {
        return None;
    }

    let mut clauses: Vec<String> = Vec::new();
    let mut i = 0;

    while i < tokens.len() {
        let tok = tokens[i].as_str();
        let next = tokens.get(i + 1).map(String::as_str);

        if tok == "asite" {
            clauses.push("tags : \"a site\"".to_string());
            i += 1;
            continue;
        }
        if tok == "bsite" {
            clauses.push("tags : \"b site\"".to_string());
            i += 1;
            continue;
        }
        if tok == "aexec" || tok == "aexecute" {
            clauses.push("tags : \"a execute\"".to_string());
            i += 1;
            continue;
        }
        if tok == "bexec" || tok == "bexecute" {
            clauses.push("tags : \"b execute\"".to_string());
            i += 1;
            continue;
        }

        if (tok == "a" || tok == "b") && next.is_some() {
            let n = next.unwrap();
            let is_last = i + 1 == tokens.len() - 1;
            if n == "site" || n == "sit" || (n == "si" && is_last) {
                clauses.push(format!("tags : \"{tok} site\""));
                i += 2;
                continue;
            }
            if n.len() >= 2 && "execute".starts_with(n) {
                clauses.push(format!("tags : \"{tok} execute\""));
                i += 2;
                continue;
            }
            if n.len() >= 4 && "defense".starts_with(n) {
                clauses.push(format!("tags : \"{tok} defense\""));
                i += 2;
                continue;
            }
        }

        let term = if tok.len() == 1 {
            format!("\"{tok}\"")
        } else {
            format!("\"{tok}\"*")
        };
        clauses.push(format!(
            "{{title map side grenade from_callout to_callout throw_type tags}} : {term}"
        ));
        i += 1;
    }

    if clauses.is_empty() {
        None
    } else {
        Some(clauses.join(" AND "))
    }
}

fn sanitize_local_key(raw: &str) -> Option<String> {
    if raw.is_empty() || raw.contains("..") {
        return None;
    }
    let path = Path::new(raw);
    let file_name = path.file_name()?.to_str()?;
    if file_name != raw {
        return None;
    }
    if !file_name
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
    {
        return None;
    }
    Some(file_name.to_string())
}

fn validate_lineup_fields(
    title: &str,
    map: &str,
    side: &str,
    grenade: &str,
    from_callout: &str,
    to_callout: &str,
    throw_type: &str,
) -> Result<(), String> {
    if title.trim().len() < 2 {
        return Err("Title is required.".to_string());
    }
    if !VALID_MAPS.contains(&map.to_ascii_lowercase().as_str()) {
        return Err("Invalid CS2 map.".to_string());
    }
    if !VALID_SIDES.contains(&side.to_ascii_uppercase().as_str()) {
        return Err("Side must be T or CT.".to_string());
    }
    if !VALID_GRENADES.contains(&grenade.to_ascii_lowercase().as_str()) {
        return Err("Invalid grenade type.".to_string());
    }
    if from_callout.trim().is_empty() || to_callout.trim().is_empty() {
        return Err("From and To callouts are required.".to_string());
    }
    if throw_type.trim().is_empty() {
        return Err("Throw type is required.".to_string());
    }
    Ok(())
}

fn sync_bundled_catalog(
    conn: &mut Connection,
    bundled_path: &Path,
    db_existed: bool,
) -> Result<(), String> {
    let bundled = Connection::open_with_flags(bundled_path, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|e| format!("Failed to open bundled DB {}: {e}", bundled_path.display()))?;

    let bundled_count: i64 = bundled
        .query_row("SELECT COUNT(*) FROM lineups", [], |row| row.get(0))
        .map_err(|e| format!("Failed to count bundled lineups: {e}"))?;

    if !db_existed {
        conn.execute(
            "INSERT INTO app_meta (key, value) VALUES ('bundled_catalog_count', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [bundled_count.to_string()],
        )
        .map_err(|e| format!("Failed to store bundled catalog count: {e}"))?;
        conn.execute(
            "INSERT INTO app_meta (key, value) VALUES ('bundled_catalog_version', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [CATALOG_VERSION],
        )
        .map_err(|e| format!("Failed to store bundled catalog version: {e}"))?;
        return Ok(());
    }

    let last_synced: i64 = conn
        .query_row(
            "SELECT value FROM app_meta WHERE key = 'bundled_catalog_count'",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read bundled catalog count: {e}"))?
        .and_then(|s| s.parse::<i64>().ok())
        .unwrap_or(0);

    let last_version: String = conn
        .query_row(
            "SELECT value FROM app_meta WHERE key = 'bundled_catalog_version'",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read bundled catalog version: {e}"))?
        .unwrap_or_default();

    let version_changed = last_version != CATALOG_VERSION;
    if bundled_count <= last_synced && !version_changed {
        return Ok(());
    }

    let mut read_stmt = bundled
        .prepare(
            "SELECT title, map, side, grenade, from_callout, to_callout, throw_type,
                    tags, notes, setpos, clip_filename, poster_filename, duration_sec,
                    is_favorite, verified_patch, created_at, updated_at
             FROM lineups",
        )
        .map_err(|e| format!("Failed to prepare bundled lineup query: {e}"))?;

    let rows = read_stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, String>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, String>(8)?,
                row.get::<_, String>(9)?,
                row.get::<_, String>(10)?,
                row.get::<_, Option<String>>(11)?,
                row.get::<_, f64>(12)?,
                row.get::<_, i64>(13)?,
                row.get::<_, String>(14)?,
                row.get::<_, String>(15)?,
                row.get::<_, String>(16)?,
            ))
        })
        .map_err(|e| format!("Failed to query bundled lineups: {e}"))?;

    let tx = conn
        .transaction()
        .map_err(|e| format!("Failed to start catalog sync transaction: {e}"))?;

    let mut exists_stmt = tx
        .prepare("SELECT 1 FROM lineups WHERE clip_filename = ?1 LIMIT 1")
        .map_err(|e| format!("Failed to prepare existence check: {e}"))?;
    let mut update_tags_stmt = tx
        .prepare("UPDATE lineups SET tags = ?1 WHERE clip_filename = ?2")
        .map_err(|e| format!("Failed to prepare catalog tag sync: {e}"))?;
    let mut insert_stmt = tx
        .prepare(
            "INSERT INTO lineups (
                title, map, side, grenade, from_callout, to_callout, throw_type,
                tags, notes, setpos, clip_filename, poster_filename, duration_sec,
                is_favorite, verified_patch, created_at, updated_at
             ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
        )
        .map_err(|e| format!("Failed to prepare catalog insert: {e}"))?;

    for row in rows {
        let r = row.map_err(|e| format!("Failed to read bundled lineup row: {e}"))?;
        let already_present: bool = exists_stmt
            .query_row([&r.10], |_| Ok(true))
            .optional()
            .map_err(|e| format!("Failed to check existing lineup: {e}"))?
            .unwrap_or(false);
        if already_present {
            if version_changed {
                update_tags_stmt
                    .execute(rusqlite::params![r.7, r.10])
                    .map_err(|e| format!("Failed to update tags for {}: {e}", r.10))?;
            }
            continue;
        }
        insert_stmt
            .execute(rusqlite::params![
                r.0, r.1, r.2, r.3, r.4, r.5, r.6, r.7, r.8, r.9, r.10, r.11, r.12, r.13, r.14,
                r.15, r.16
            ])
            .map_err(|e| format!("Failed to insert bundled lineup {}: {e}", r.10))?;
    }

    drop(exists_stmt);
    drop(update_tags_stmt);
    drop(insert_stmt);

    tx.execute(
        "INSERT INTO app_meta (key, value) VALUES ('bundled_catalog_count', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [bundled_count.to_string()],
    )
    .map_err(|e| format!("Failed to update bundled catalog count: {e}"))?;

    tx.execute(
        "INSERT INTO app_meta (key, value) VALUES ('bundled_catalog_version', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [CATALOG_VERSION],
    )
    .map_err(|e| format!("Failed to update bundled catalog version: {e}"))?;

    if version_changed {
        tx.execute("INSERT INTO lineups_fts(lineups_fts) VALUES('rebuild')", [])
            .map_err(|e| format!("Failed to rebuild FTS5 index: {e}"))?;
    }

    tx.commit()
        .map_err(|e| format!("Failed to commit catalog sync transaction: {e}"))?;
    Ok(())
}

impl AppDb {
    pub fn init(app: &AppHandle) -> Result<Self, String> {
        let app_data_dir = app
            .path()
            .app_data_dir()
            .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
        let clips_dir = app_data_dir.join("clips");
        let db_path = app_data_dir.join("lineups.db");

        fs::create_dir_all(&app_data_dir)
            .map_err(|e| format!("Failed to create app data directory: {e}"))?;
        fs::create_dir_all(&clips_dir)
            .map_err(|e| format!("Failed to create local clips directory: {e}"))?;

        let bundled_path = [
            app.path()
                .resolve("resources/lineups.db", BaseDirectory::Resource)
                .ok(),
            Some(PathBuf::from("resources/lineups.db")),
            Some(PathBuf::from("src-tauri/resources/lineups.db")),
        ]
        .into_iter()
        .flatten()
        .find(|candidate| candidate.is_file());

        let db_existed = db_path.exists();
        if !db_existed {
            if let Some(ref candidate) = bundled_path {
                fs::copy(candidate, &db_path)
                    .map_err(|e| format!("Failed to copy bundled database: {e}"))?;
            } else {
                eprintln!(
                    "Warning: bundled lineups.db not found; creating an empty database at {}",
                    db_path.display()
                );
            }
        }

        let mut conn = Connection::open(&db_path)
            .map_err(|e| format!("Failed to open SQLite database: {e}"))?;
        conn.execute_batch(SCHEMA_SQL)
            .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))?;

        if let Some(ref candidate) = bundled_path {
            if let Err(err) = sync_bundled_catalog(&mut conn, candidate, db_existed) {
                eprintln!("Warning: failed to sync bundled catalog: {err}");
            }
        }

        Ok(Self {
            conn: Mutex::new(conn),
            clips_dir,
            db_path,
        })
    }

    pub fn get_global_shortcut(&self) -> Result<Option<String>, String> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| "Database lock poisoned.".to_string())?;
        let raw: Option<String> = conn
            .query_row(
                "SELECT value FROM app_meta WHERE key = 'global_shortcut'",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| format!("Failed to read global shortcut: {e}"))?;
        Ok(match raw {
            None => Some(DEFAULT_GLOBAL_SHORTCUT.to_string()),
            Some(s) if s.trim().is_empty() => None,
            Some(s) => Some(s.trim().to_string()),
        })
    }

    pub fn set_global_shortcut(&self, shortcut: Option<&str>) -> Result<(), String> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| "Database lock poisoned.".to_string())?;
        let val = shortcut.map(str::trim).unwrap_or("");
        conn.execute(
            "INSERT INTO app_meta (key, value) VALUES ('global_shortcut', ?1)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [val],
        )
        .map_err(|e| format!("Failed to save global shortcut: {e}"))?;
        Ok(())
    }

    pub fn query_lineups(&self, params: LineupQueryParams) -> Result<LineupListResponse, String> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| "Database lock poisoned.".to_string())?;
        query_lineups_with_conn(&conn, &params)
    }

    pub fn create_lineup(&self, input: CreateLineupInput) -> Result<Lineup, String> {
        let conn = self
            .conn
            .lock()
            .map_err(|_| "Database lock poisoned.".to_string())?;
        create_lineup_with_conn(&conn, input)
    }

    pub fn update_lineup(&self, id: i64, patch: UpdateLineupInput) -> Result<Lineup, String> {
        let (updated, old_clip, old_poster) = {
            let conn = self
                .conn
                .lock()
                .map_err(|_| "Database lock poisoned.".to_string())?;
            update_lineup_with_conn(&conn, id, patch)?
        };

        if let Some(old) = old_clip {
            if old != updated.clip_filename {
                self.delete_local_media_if_owned(&old);
            }
        }
        if let Some(old) = old_poster {
            if updated.poster_filename.as_deref() != Some(old.as_str()) {
                self.delete_local_media_if_owned(&old);
            }
        }

        Ok(updated)
    }

    pub fn delete_lineup(&self, id: i64) -> Result<(), String> {
        let deleted = {
            let conn = self
                .conn
                .lock()
                .map_err(|_| "Database lock poisoned.".to_string())?;
            delete_lineup_with_conn(&conn, id)?
        };

        self.delete_local_media_if_owned(&deleted.clip_filename);
        if let Some(poster) = deleted.poster_filename.as_deref() {
            self.delete_local_media_if_owned(poster);
        }
        Ok(())
    }

    pub fn delete_local_media_if_owned(&self, filename: &str) {
        let Some(raw_key) = filename.strip_prefix("local:") else {
            return;
        };
        let Some(safe_key) = sanitize_local_key(raw_key) else {
            return;
        };
        let target = self.clips_dir.join(safe_key);
        if target.starts_with(&self.clips_dir) && target.is_file() {
            if let Err(err) = fs::remove_file(&target) {
                eprintln!("Failed to delete local media {}: {err}", target.display());
            }
        }
    }
}

fn query_lineups_with_conn(
    conn: &Connection,
    params: &LineupQueryParams,
) -> Result<LineupListResponse, String> {
    let fts_query = params.q.as_deref().and_then(build_fts_query);

    let mut base_clauses: Vec<String> = Vec::new();
    let mut base_values: Vec<SqlValue> = Vec::new();

    let from_sql = if let Some(ref fq) = fts_query {
        base_clauses.push("lineups_fts MATCH ?".to_string());
        base_values.push(SqlValue::Text(fq.clone()));
        "FROM lineups l INNER JOIN lineups_fts fts ON fts.rowid = l.id"
    } else {
        "FROM lineups l"
    };

    if let Some(ref side) = params.side {
        let s = side.trim();
        if !s.is_empty() && !s.eq_ignore_ascii_case("all") {
            base_clauses.push("l.side = ?".to_string());
            base_values.push(SqlValue::Text(s.to_ascii_uppercase()));
        }
    }

    if let Some(ref grenade) = params.grenade {
        let g = grenade.trim();
        if !g.is_empty() && !g.eq_ignore_ascii_case("all") {
            base_clauses.push("l.grenade = ?".to_string());
            base_values.push(SqlValue::Text(g.to_ascii_lowercase()));
        }
    }

    let count_where = if base_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", base_clauses.join(" AND "))
    };

    let count_sql = format!(
        "SELECT l.map as map, COUNT(*) as cnt {from_sql} {count_where} GROUP BY l.map"
    );
    let mut count_stmt = conn
        .prepare(&count_sql)
        .map_err(|e| format!("Failed to prepare count query: {e}"))?;
    let mut count_rows = count_stmt
        .query(params_from_iter(base_values.iter().cloned()))
        .map_err(|e| format!("Failed to execute count query: {e}"))?;

    let mut map_counts: HashMap<String, i64> = HashMap::new();
    let mut total_all_maps: i64 = 0;
    while let Some(row) = count_rows
        .next()
        .map_err(|e| format!("Failed to read count row: {e}"))?
    {
        let map_name: String = row
            .get("map")
            .map_err(|e| format!("Failed to read map column: {e}"))?;
        let cnt: i64 = row
            .get("cnt")
            .map_err(|e| format!("Failed to read cnt column: {e}"))?;
        map_counts.insert(map_name, cnt);
        total_all_maps += cnt;
    }
    map_counts.insert("all".to_string(), total_all_maps);

    let mut item_clauses = base_clauses;
    let mut item_values = base_values;
    let mut selected_map: Option<String> = None;
    if let Some(ref map) = params.map {
        let m = map.trim();
        if !m.is_empty() && !m.eq_ignore_ascii_case("all") {
            let map_lower = m.to_ascii_lowercase();
            item_clauses.push("l.map = ?".to_string());
            item_values.push(SqlValue::Text(map_lower.clone()));
            selected_map = Some(map_lower);
        }
    }

    let total_matching: usize = match selected_map.as_deref() {
        Some(m) => (*map_counts.get(m).unwrap_or(&0)).max(0) as usize,
        None => (*map_counts.get("all").unwrap_or(&0)).max(0) as usize,
    };

    let item_where = if item_clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", item_clauses.join(" AND "))
    };

    let order_sql = "ORDER BY l.created_at DESC, l.id DESC";

    let offset = params.offset.unwrap_or(0).max(0);
    let item_sql = match params.limit {
        Some(lim) if lim > 0 => {
            item_values.push(SqlValue::Integer(lim));
            item_values.push(SqlValue::Integer(offset));
            format!("SELECT l.* {from_sql} {item_where} {order_sql} LIMIT ? OFFSET ?")
        }
        _ => format!("SELECT l.* {from_sql} {item_where} {order_sql}"),
    };
    let mut item_stmt = conn
        .prepare(&item_sql)
        .map_err(|e| format!("Failed to prepare lineups query: {e}"))?;
    let rows = item_stmt
        .query_map(params_from_iter(item_values.into_iter()), row_to_lineup)
        .map_err(|e| format!("Failed to execute lineups query: {e}"))?;

    let mut items = Vec::new();
    for r in rows {
        items.push(r.map_err(|e| format!("Failed to parse lineup row: {e}"))?);
    }
    let has_more = (offset as usize + items.len()) < total_matching;

    Ok(LineupListResponse {
        items,
        total: total_matching,
        has_more,
        map_counts,
    })
}

fn get_lineup_by_id_with_conn(conn: &Connection, id: i64) -> Result<Option<Lineup>, String> {
    conn.query_row("SELECT * FROM lineups WHERE id = ?", [id], row_to_lineup)
        .optional()
        .map_err(|e| format!("Failed to fetch lineup: {e}"))
}

fn create_lineup_with_conn(conn: &Connection, input: CreateLineupInput) -> Result<Lineup, String> {
    validate_lineup_fields(
        &input.title,
        &input.map,
        &input.side,
        &input.grenade,
        &input.from_callout,
        &input.to_callout,
        &input.throw_type,
    )?;

    if input.clip_filename.trim().is_empty() {
        return Err("A video clip filename is required.".to_string());
    }

    let tags_clean: Vec<String> = input
        .tags
        .into_iter()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .take(12)
        .collect();
    let tags_json =
        serde_json::to_string(&tags_clean).map_err(|e| format!("Failed to serialize tags: {e}"))?;

    let duration_sec = if input.duration_sec.is_finite() && input.duration_sec >= 0.0 {
        input.duration_sec
    } else {
        0.0
    };
    let verified_patch = input
        .verified_patch
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("CS2 2026")
        .to_string();

    conn.execute(
        r#"INSERT INTO lineups (
            title, map, side, grenade, from_callout, to_callout, throw_type,
            tags, notes, setpos, clip_filename, poster_filename, duration_sec,
            is_favorite, verified_patch
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)"#,
        rusqlite::params![
            input.title.trim(),
            input.map.trim().to_ascii_lowercase(),
            input.side.trim().to_ascii_uppercase(),
            input.grenade.trim().to_ascii_lowercase(),
            input.from_callout.trim(),
            input.to_callout.trim(),
            input.throw_type.trim(),
            tags_json,
            input.notes.trim(),
            input.setpos.trim(),
            input.clip_filename.trim(),
            input.poster_filename.as_deref().map(str::trim).filter(|s| !s.is_empty()),
            duration_sec,
            verified_patch,
        ],
    )
    .map_err(|e| format!("Failed to insert lineup: {e}"))?;

    let id = conn.last_insert_rowid();
    get_lineup_by_id_with_conn(conn, id)?
        .ok_or_else(|| "Failed to load newly created lineup.".to_string())
}

fn update_lineup_with_conn(
    conn: &Connection,
    id: i64,
    patch: UpdateLineupInput,
) -> Result<(Lineup, Option<String>, Option<String>), String> {
    let existing = get_lineup_by_id_with_conn(conn, id)?
        .ok_or_else(|| "Lineup not found.".to_string())?;

    let title = patch
        .title
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| existing.title.clone());
    let map = patch
        .map
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_else(|| existing.map.clone());
    let side = patch
        .side
        .map(|s| s.trim().to_ascii_uppercase())
        .unwrap_or_else(|| existing.side.clone());
    let grenade = patch
        .grenade
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_else(|| existing.grenade.clone());
    let from_callout = patch
        .from_callout
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| existing.from_callout.clone());
    let to_callout = patch
        .to_callout
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| existing.to_callout.clone());
    let throw_type = patch
        .throw_type
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| existing.throw_type.clone());

    validate_lineup_fields(
        &title,
        &map,
        &side,
        &grenade,
        &from_callout,
        &to_callout,
        &throw_type,
    )?;

    let tags_clean: Vec<String> = patch
        .tags
        .unwrap_or_else(|| existing.tags.clone())
        .into_iter()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .take(12)
        .collect();
    let tags_json =
        serde_json::to_string(&tags_clean).map_err(|e| format!("Failed to serialize tags: {e}"))?;

    let notes = patch
        .notes
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| existing.notes.clone());
    let setpos = patch
        .setpos
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| existing.setpos.clone());
    let clip_filename = patch
        .clip_filename
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.clip_filename.clone());
    let poster_filename = match patch.poster_filename {
        Some(opt) => opt.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        None => existing.poster_filename.clone(),
    };
    let duration_sec = patch
        .duration_sec
        .filter(|d| d.is_finite() && *d >= 0.0)
        .unwrap_or(existing.duration_sec);
    let verified_patch = patch
        .verified_patch
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| existing.verified_patch.clone());

    conn.execute(
        r#"UPDATE lineups SET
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
            verified_patch = ?,
            updated_at = datetime('now')
        WHERE id = ?"#,
        rusqlite::params![
            title,
            map,
            side,
            grenade,
            from_callout,
            to_callout,
            throw_type,
            tags_json,
            notes,
            setpos,
            clip_filename,
            poster_filename,
            duration_sec,
            verified_patch,
            id,
        ],
    )
    .map_err(|e| format!("Failed to update lineup: {e}"))?;

    let updated = get_lineup_by_id_with_conn(conn, id)?
        .ok_or_else(|| "Failed to load updated lineup.".to_string())?;
    Ok((updated, Some(existing.clip_filename), existing.poster_filename))
}

fn delete_lineup_with_conn(conn: &Connection, id: i64) -> Result<Lineup, String> {
    let existing = get_lineup_by_id_with_conn(conn, id)?
        .ok_or_else(|| "Lineup not found.".to_string())?;
    conn.execute("DELETE FROM lineups WHERE id = ?", [id])
        .map_err(|e| format!("Failed to delete lineup: {e}"))?;
    Ok(existing)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fts_query_sanitizes_symbols() {
        assert_eq!(
            build_fts_query("W+Jumpthrow"),
            Some("\"W\"* \"Jumpthrow\"*".to_string())
        );
        assert_eq!(
            build_fts_query("A-Site / Window!"),
            Some("\"A\"* \"Site\"* \"Window\"*".to_string())
        );
        assert_eq!(build_fts_query("   +++  "), None);
    }

    #[test]
    fn crud_and_fts_roundtrip() {
        let conn = Connection::open_in_memory().expect("open in-memory db");
        conn.execute_batch(SCHEMA_SQL).expect("init schema");

        let created = create_lineup_with_conn(
            &conn,
            CreateLineupInput {
                title: "Window Smoke from T Spawn".to_string(),
                map: "mirage".to_string(),
                side: "T".to_string(),
                grenade: "smoke".to_string(),
                from_callout: "T Spawn".to_string(),
                to_callout: "Mid Window".to_string(),
                throw_type: "Left-Click + Jumpthrow".to_string(),
                tags: vec!["instant".to_string(), "mid".to_string()],
                notes: "Aim at antenna tip".to_string(),
                setpos: "setpos 1 2 3".to_string(),
                clip_filename: "local:test.mp4".to_string(),
                poster_filename: Some("local:test.jpg".to_string()),
                duration_sec: 6.5,
                verified_patch: Some("CS2 2026".to_string()),
            },
        )
        .expect("create lineup");

        let search = query_lineups_with_conn(
            &conn,
            &LineupQueryParams {
                q: Some("window".to_string()),
                map: Some("mirage".to_string()),
                side: Some("T".to_string()),
                grenade: Some("smoke".to_string()),
                sort: None,
                limit: None,
                offset: None,
            },
        )
        .expect("search lineups");
        assert_eq!(search.total, 1);
        assert!(!search.has_more);
        assert_eq!(search.items[0].id, created.id);
        assert_eq!(search.map_counts.get("mirage"), Some(&1));

        // Verify pagination metadata
        let second = create_lineup_with_conn(
            &conn,
            CreateLineupInput {
                title: "CT Smoke from A Main".to_string(),
                map: "mirage".to_string(),
                side: "T".to_string(),
                grenade: "smoke".to_string(),
                from_callout: "A Main".to_string(),
                to_callout: "CT".to_string(),
                throw_type: "Left-Click + Jumpthrow".to_string(),
                tags: vec!["execute".to_string()],
                notes: "".to_string(),
                setpos: "".to_string(),
                clip_filename: "local:test2.mp4".to_string(),
                poster_filename: None,
                duration_sec: 5.0,
                verified_patch: None,
            },
        )
        .expect("create second lineup");

        let page1 = query_lineups_with_conn(
            &conn,
            &LineupQueryParams {
                limit: Some(1),
                offset: Some(0),
                ..LineupQueryParams::default()
            },
        )
        .expect("page 1");
        assert_eq!(page1.total, 2);
        assert_eq!(page1.items.len(), 1);
        assert!(page1.has_more);

        let page2 = query_lineups_with_conn(
            &conn,
            &LineupQueryParams {
                limit: Some(1),
                offset: Some(1),
                ..LineupQueryParams::default()
            },
        )
        .expect("page 2");
        assert_eq!(page2.total, 2);
        assert_eq!(page2.items.len(), 1);
        assert!(!page2.has_more);

        delete_lineup_with_conn(&conn, second.id).expect("delete second lineup");

        let (updated, _, _) = update_lineup_with_conn(
            &conn,
            created.id,
            UpdateLineupInput {
                title: Some("Deep Window Smoke".to_string()),
                map: None,
                side: None,
                grenade: None,
                from_callout: None,
                to_callout: None,
                throw_type: None,
                tags: None,
                notes: None,
                setpos: None,
                clip_filename: None,
                poster_filename: None,
                duration_sec: None,
                verified_patch: None,
            },
        )
        .expect("update lineup");
        assert_eq!(updated.title, "Deep Window Smoke");

        let deleted = delete_lineup_with_conn(&conn, created.id).expect("delete lineup");
        assert_eq!(deleted.id, created.id);

        let after_delete = query_lineups_with_conn(&conn, &LineupQueryParams::default())
            .expect("query after delete");
        assert_eq!(after_delete.total, 0);
    }
}
