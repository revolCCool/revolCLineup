# CS2 Lineups (Desktop App)

A lightweight **Counter-Strike 2** utility lineup viewer built for freeze time. Pop it up from anywhere, search **580 curated lineups across 10 maps**, and watch crisp looping throw clips without eating into your FPS or RAM.

**[Download the latest Windows installer (~2 MB)](https://github.com/revolCCool/revolCLineup/releases/latest)**

## Features

### Built for Freeze Time
- **Instant Global Hotkey** — Press `Alt+L` anywhere to show or hide the app and jump straight into search. Rebind to any combo or F-key (or disable it) in **Settings**.
- **Fast Search & Filters** — Press `/` or `Ctrl+K` to search callouts, titles, tags, or throw types across **580 curated lineups** on **10 CS2 maps** (*Mirage, Inferno, Dust2, Ancient, Anubis, Nuke, Train, Vertigo, Overpass, Cache*), with one-click **Map**, **Side (`T` / `CT`)**, and **Utility (`Smoke`, `Flash`, `Molotov`, `HE`)** filters.
- **4:3 & Narrow-Window Friendly** — Clean responsive layout with wheel-scrollable map tabs for stretched or side-monitor setups.

### Precision Clip Player
- **Seamless Looping Playback** — Click any lineup card to watch crisp, ad-free looping clips streamed directly from Cloudflare R2 CDN.
- **Slow-Motion & Frame Stepping** — Switch between `0.25x`–`1.25x` speed or step frame-by-frame (`,` / `.`) to catch exact release timing.
- **Crosshair Zoom (`Z`)** — Toggle `1x` / `2x` / `3x` zoom and drag to pan so you can inspect pixel-accurate aim references.

### Lightweight by Design
- **Tiny ~2 MB Windows Installer** — Powered by Tauri v2 with bundled offline search and fonts.
- **Low RAM Footprint** — Row-virtualized grid, click-to-play cards, automatic memory trim when you Alt-Tab back to CS2, and full WebView2 suspend while hidden.
- **Automatic Catalog Updates** — New lineups bundled in future releases sync automatically into your local search database.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt+L` | Show/hide the app from anywhere *(customizable in Settings)* |
| `/` or `Ctrl+K` | Focus the search bar |
| `Space` | Play / pause clip |
| `,` / `.` | Step backward / forward one frame |
| `Z` | Cycle crosshair zoom (`1x` → `2x` → `3x`) |
| `Esc` | Close modal or clear focused search |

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
│   ├── components/           # FilterBar, LineupAggregator, VirtualLineupGrid, LineupCard, ClipPlayerModal, SettingsModal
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
        ├── lib.rs            # Tauri commands, read-only viewer, customizable global hotkey
        └── db.rs             # Embedded rusqlite + FTS5 database layer
```
