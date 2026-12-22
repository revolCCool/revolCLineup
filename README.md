# CS2 Lineups (Desktop App)

A lightweight **Counter-Strike 2** utility lineup aggregator desktop app built with **Tauri v2**, **Vite**, **React 19**, **Tailwind CSS v4**, and embedded **Rust SQLite (`rusqlite` + FTS5)**. Designed to pop up in a fraction of a second during freeze time with low RAM usage.

## Features

- **Freeze-Time Global Hotkey (`Alt+L`):** Press `Alt+L` anywhere to toggle the window open/hidden and immediately focus the search bar.
- **Instant Local Search (FTS5):** Press `/` or `Ctrl+K` to search callouts, titles, tags, or throw types against the bundled local SQLite database (`%APPDATA%\com.cs2lineups.app\lineups.db`) using **FTS5** prefix matching and `bm25()` ranking.
- **Looping Clip Player:** Streams curated clips directly from **Cloudflare R2** (`$0` egress, tiny desktop installer) with:
  - Slow-motion speed controls (`0.25x`, `0.5x`, `0.75x`, `1x`, `1.25x`)
  - Frame stepping (`,` / `.`)
  - Crosshair zoom (`1x`, `2x`, `3x`) with click-and-drag pan (`Z`)
  - One-click `setpos` / `setang` console command copy
- **Local Vault Additions:** Adding or editing a lineup inside the desktop app saves new clips/posters locally in `%APPDATA%\com.cs2lineups.app\clips\` (no R2 API secrets embedded in the executable).
- **Bundled Fonts:** Ships Inter Variable and JetBrains Mono Variable locally for crisp typography offline.

## Prerequisites (for building from source)

- **Node.js >= 22.5** (for `scripts/prepare-db.mjs` and `scripts/seed.mjs` which use built-in `node:sqlite`)
- **Rust** (`stable-x86_64-pc-windows-msvc` via `rustup`)
- **Visual Studio 2022 Build Tools** with the **Desktop development with C++** workload
- **WebView2 Runtime** (pre-installed on Windows 10/11)

> **Windows PowerShell note:** Use `npm.cmd` and `npx.cmd` if script execution policy blocks `.ps1` shims.

## Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite frontend dev server (`http://localhost:1420`) |
| `npm run build` | Typecheck (`tsc --noEmit`) and build the frontend into `dist/` |
| `npm run db:prepare` | Checkpoint `data/lineups.db` and bundle a compact copy into `src-tauri/resources/lineups.db` |
| `npm run tauri:dev` | Run the Tauri v2 desktop app in development mode |
| `npm run tauri:build` | Bundle the DB, build the frontend, and compile the Windows NSIS `.exe` installer |
| `npm run seed` | Generate starter preview clips and seed `data/lineups.db` |
| `npm run r2:sync` | Upload local clips from `data/clips/` to Cloudflare R2 |
| `npm run r2:cors` | Apply CORS configuration from `R2_CORS_ORIGINS` to your R2 bucket |

## Configuration

The desktop app reads `VITE_R2_PUBLIC_URL` at build time (defaults to the configured public R2 bucket URL in `src/lib/media.ts`). Copy `.env.example` to `.env.local` if you want to override it or run `npm run r2:sync` / `npm run r2:cors`.

## Project Layout

```text
├── index.html
├── vite.config.ts
├── scripts/
│   ├── prepare-db.mjs        # WAL-checkpoints & copies data/lineups.db -> src-tauri/resources/
│   ├── generate-icon.mjs     # Generates 1024x1024 source PNG for Tauri icons
│   ├── seed.mjs              # Starter clip generator & DB seeder
│   └── r2-sync.mjs           # Cloudflare R2 CORS & clip sync CLI
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── globals.css
│   ├── components/           # FilterBar, LineupAggregator, LineupCard, ClipPlayerModal, LineupFormModal
│   └── lib/
│       ├── api.ts            # Typed Tauri IPC command wrappers
│       ├── constants.ts
│       ├── media.ts          # R2 CDN vs local:%APPDATA% asset URL resolver
│       └── types.ts
└── src-tauri/
    ├── Cargo.toml
    ├── tauri.conf.json
    ├── capabilities/default.json
    ├── icons/
    ├── resources/lineups.db  # Bundled seed DB copied to %APPDATA% on first launch
    └── src/
        ├── main.rs
        ├── lib.rs            # Tauri commands, raw-byte local media save, Alt+L shortcut
        └── db.rs             # Embedded rusqlite + FTS5 database layer
```
