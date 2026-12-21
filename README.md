# CS2 Lineup Aggregator

A fast, local-first **Counter-Strike 2** utility lineup aggregator built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and built-in **Node SQLite (`node:sqlite` + FTS5)**. Designed to get you from search to a looping throw clip in seconds during freeze time.

## Features

- **Freeze-Time-Fast Search & Filters:** Press `/` or `Ctrl+K` to search callouts, titles, tags, or throw types using SQLite **FTS5** prefix matching (with safe query sanitization for inputs like `W+Jumpthrow`). Filter by **Map** (with live counts), **Side** (`T` / `CT`), **Utility** (`Smoke`, `Flash`, `Molotov`, `HE`), **Throw Type**, **Saved**, and **Sort** — all synced with URL query parameters.
- **Looping Clip Player:** Seamless auto-looping playback for `.mp4`, `.webm`, and `.mov` clips with:
  - Slow-motion speed controls (`0.25x`, `0.5x`, `0.75x`, `1x`, `1.25x`)
  - Frame stepping (`,` / `.`)
  - Crosshair zoom (`1x`, `2x`, `3x`) with click-and-drag pan (`Z`)
  - One-click `setpos` / `setang` console command copy
  - Save/favorite, edit, and delete with inline confirmation
- **Local Upload & Poster Capture:** Add or edit lineups with local video uploads, automatic duration detection, and a built-in **Capture Frame as Poster** button.
- **Dual Storage Driver (`local` / `r2` / `auto`):**
  - **Local disk** out of the box (`data/clips/`), streamed via `/api/clips/[filename]` with full HTTP `206 Partial Content` (`Range` header) support.
  - **Optional Cloudflare R2** for presigned direct browser uploads and public CDN delivery (`STORAGE_DRIVER=auto` automatically switches to R2 when `R2_*` env vars are configured).

## Prerequisites

- **Node.js >= 22.5** (required for built-in `node:sqlite`)
- **npm** (on Windows PowerShell, use `npm.cmd` and `npx.cmd` if script execution policy blocks `.ps1` shims)

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Generate 14 starter preview clips + seed data/lineups.db
npm run seed

# 3. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Windows PowerShell note:** Use `npm.cmd run seed` and `npm.cmd run dev` if `npm` fails due to execution policy restrictions.

## Cloudflare R2 Setup (Optional)

1. Copy `.env.example` to `.env.local` and fill in your R2 credentials:
   ```bash
   cp .env.example .env.local
   ```
2. Set:
   - `STORAGE_DRIVER=auto` (or `r2`)
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
   - Optional public delivery: `R2_PUBLIC_URL` and `NEXT_PUBLIC_R2_PUBLIC_URL`
   - Optional browser upload origins: `R2_CORS_ORIGINS` (comma-separated, defaults to `http://localhost:3000`)
3. Apply CORS rules and sync any local clips in `data/clips/` to R2:
   ```bash
   npm run r2:cors
   npm run r2:sync
   ```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Build the production Next.js bundle |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |
| `npm run seed` | Generate starter `.mp4` / `.jpg` clips and seed `data/lineups.db` (pass `-- --force` to overwrite) |
| `npm run r2:sync` | Upload local clips from `data/clips/` to Cloudflare R2 |
| `npm run r2:cors` | Apply CORS configuration from `R2_CORS_ORIGINS` to your R2 bucket |

## Project Layout

```text
├── scripts/
│   ├── seed.mjs            # Starter MP4/JPG clip generator & DB seeder
│   └── r2-sync.mjs         # Cloudflare R2 CORS & clip sync CLI
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── clips/[filename]/route.ts   # HTTP 206 Range streaming endpoint
│   │   │   ├── lineups/route.ts            # Search/filter GET & upload POST
│   │   │   ├── lineups/[id]/route.ts       # GET / PATCH / DELETE lineup
│   │   │   └── uploads/presign/route.ts    # Presigned R2 upload URLs
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── ClipPlayerModal.tsx
│   │   ├── DialogPolyfillInit.tsx
│   │   ├── FilterBar.tsx
│   │   ├── LineupAggregator.tsx
│   │   ├── LineupCard.tsx
│   │   └── LineupFormModal.tsx
│   └── lib/
│       ├── constants.ts
│       ├── db.ts           # node:sqlite + FTS5 schema & queries
│       ├── media.ts        # Local vs R2 public media URL resolver
│       ├── seed-data.ts
│       ├── storage.ts      # Dual local disk / Cloudflare R2 storage layer
│       └── types.ts
├── data/                   # Local SQLite DB & uploaded clips (gitignored)
└── .env.example            # Storage & Cloudflare R2 config template
```
