# Vision Board 2027

A tactile, softly pastel, collaborative web app for arranging personal vision boards like a physical collage — now updated for **2027** with templates, film looks, fasteners, stamps, wallpaper exports, view-only sharing, and short join codes.

## Features

- **Full-screen collage canvas** across **5 paper surfaces** (`Dotted`, `Warm plain`, `Graph grid`, `Kraft paper`, and `Soft blush`) with pan, wheel/trackpad zoom, two-finger touch pinch zoom, magnetic snap guides (`Alt` bypasses), undo/redo, and keyboard shortcuts (`Cmd/Ctrl+A`, `Shift+drag` marquee multi-select, group drag & align).
- **Templates & board switcher**:
  - **Starter layouts gallery** with live previews (`Blank board`, `Yearly vision board`, `Life areas`, and `Quarterly plan`) — create a new board or apply to the current board (saving a safety snapshot first).
  - Mini SVG collage thumbnails, one-click board duplication, **Backup JSON** download (`/api/boards/:boardId/export-json`), and **Layers panel** (front-to-back list, pointer drag reorder, rename, hide/show, lock/unlock, duplicate, delete, two-way canvas sync).
  - **Search, tags & filters**: search by note text, captions, labels, titles, stamps, and tags (`Cmd/Ctrl+F`); filter by item type or tag chips and smoothly center/highlight matching items.
  - **Version history** (click `Saved` or open from board menu): lean gzipped snapshots (~1–2 KB each) with SHA-256 deduplication, max **15 snapshots/board** (max **5 auto** at 15-min interval, **Off by default** to keep the DB small), read-only canvas preview, human-readable diff summary before restore, and safe restores that create a new snapshot entry.
  - **Presentation mode**: hides all editing chrome and smoothly glides between Overview and selected/focal stops using keyboard (`←` / `→` / `Space` / `Home` / `Esc`), mouse, or touch swipe.
  - **On-demand How to use tutorial**: manual spotlight walkthrough (never auto-opens) covering photos, notes, moving/resizing, layers, and saving/exporting. Saves completion per account across devices (and in `localStorage` for guest mode), showing a brief quick-tips card on subsequent clicks.
- **Tactile collage pieces**:
  - **Images** as posters, loose prints, Polaroids (with editable captions, frame tints, and caption font toggle), or **die-cut Stickers** (auto white vinyl silhouette border around transparent PNG/WebP cutouts + `Rounded`, `Circle`, `Arch`, `Heart`, and `Star` shape stickers with border thickness control). Supports **5 film looks** (`Original`, `Warm 35mm`, `Matte`, `B&W`, `Fade`), device upload, and SSRF-safe image links with live preview.
  - **Torn-paper notes** in 6 pastel colors with deterministic torn contours (`clean` / `soft` / `rough`), contour shuffle, font & size controls, ink color swatches, alignment toggle (`left` / `center` / `right`), and inline editing.
  - **Text labels** (`Sans`, `Hand`, `Serif`) with weight, size, color, alignment, and pastel highlight washes.
  - **Fasteners** on images and notes: **Tape**, glossy **Pin**, or **Clip** across 4 placements (`None`, `Top`, `Corners`, `Sides`) and 6 pastel colors.
  - **Doodles & 2027 ink stamps**: heart, star, sparkle, arrow, underline, freeform drawing, plus editable date/milestone stamps (`rect`, `pill`, `round`).
  - **Magazine-cutout `"Vision board 2027"` title** rendered deterministically from mismatched paper scraps on one line.
- **Accounts, privacy & persistence**:
  - Multi-user email/password accounts (`scrypt` + `HttpOnly` cookie sessions) with multiple private boards per user.
  - **Account settings**: update display name & avatar/cursor color, change password (revokes other sessions), or permanently delete account (password-confirmed; removes owned upload files from disk).
  - Interactive signed-out sample collage with claim-on-signup — guest `data:image/*` photos are automatically uploaded as real private asset files on registration.
  - Uploaded images validated by magic bytes (SVG blocked), stored outside the static web root, and served only after verifying board access.
- **Live collaboration & sharing**:
  - Private by default. Owners can share via **7-day revocable invite links** *or* **8-character Join Codes** (e.g. `K4M9-P2X7`, entered in the board menu under **Join with code**).
  - Supports both **Editor** (`Can edit`) and server-enforced read-only **Viewer** (`Can view`) roles, with live `role_changed` updates and instant session eviction on removal.
  - Real-time WebSocket sync, world-coordinate cursors, active editing halos, and clickable viewer avatars to **Jump & Follow** collaborators live.
- **Board PNG & Wallpaper export**:
  - **Board PNG**: `1×` / `2×` export (`Full collage` or `Current view`, matching board paper or transparent) with CORS caching helper.
  - **Wallpaper**: native-resolution **Phone** (`1290 × 2796`), **Desktop** (`2560 × 1440`), **Tablet** (`2048 × 2732`), and **Ultrawide** (`3440 × 1440`) presets with `Fit`/`Fill` framing, live aspect-ratio preview, and a phone lock-screen clock safe-space toggle.
- **Installable PWA, responsive & accessible**:
  - Web manifest, `180`/`192`/`512` icons, iOS meta tags, and production service worker (network-only for `/api/*` and `/ws` so private data is never cached).
  - Desktop left-edge vertical dock collapses to a mobile bottom horizontal dock (`44×44px` targets, safe-area inset, double-tap editing), self-hosted `@fontsource` fonts, single-pointer controls (`WCAG 2.5.7`), and `prefers-reduced-motion` support.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, `@phosphor-icons/react`, `html-to-image`
- **Backend**: Node.js 22, Fastify 5, `ws` WebSockets, Drizzle ORM + SQLite (`better-sqlite3`), Zod

## Local Development

```bash
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- API & WebSockets: `http://127.0.0.1:3001` (proxied automatically by Vite)

### Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Run Vite dev server and Fastify/WS server together |
| `npm run typecheck` | Typecheck client, shared, and server TypeScript |
| `npm test` | Run Vitest unit & privacy/collaboration integration tests |
| `npm run build` | Build production SPA (`dist/`) and server (`dist-server/`) |
| `npm run start` | Start compiled server (serves `dist/` when `NODE_ENV=production`) |
| `npm run backup` | Create a safe online SQLite `.backup()` + `uploads/` snapshot |

## Project Structure

```text
├── design-system/   # MASTER.md and WCAG-verified CSS tokens
├── public/          # Static sample collage images, PWA icons, manifest, sw.js
├── server/          # Fastify API, auth, SQLite migrations, SSRF/MIME guards, WS hub, backup script
├── shared/          # Shared types, Zod schemas, geometry, PRNG, templates, sample board
├── src/             # React 19 canvas engine, pieces, floating chrome, modals
└── tests/           # Vitest unit & integration test suites
```

## Environment Variables

Copy `.env.example` to `.env` when running in production (no secrets required locally):

- `NODE_ENV` — set to `production` to serve built `dist/` and enable `Secure` cookies
- `HOST` — bind address (`0.0.0.0` in containers)
- `PORT` — HTTP/WebSocket port (defaults to `3001`; platforms like Railway inject `PORT` automatically)
- `DATA_DIR` — directory for SQLite database and private uploads (defaults to `./data`)
- `ALLOWED_ORIGINS` — comma-separated allowed origins for CSRF/WebSocket checks
- `BACKUP_DIR` / `BACKUP_KEEP` — optional snapshot path and retention count for `npm run backup` (defaults to `<DATA_DIR>/backups`, keeps newest `14`)

## Deployment (Single Service with Docker)

Because this app uses stateful WebSockets (`ws`), SQLite, and local image uploads, the simplest host is a single container service with a persistent volume mounted at `/data` (e.g., **Railway** or **Fly.io**):

1. Push this repo to GitHub.
2. Create a new service from the GitHub repo (auto-detects `Dockerfile`).
3. Mount a persistent volume at `/data`.
4. Set `NODE_ENV=production`, `DATA_DIR=/data`, `HOST=0.0.0.0`, and `ALLOWED_ORIGINS=https://<your-domain>`.
5. Match your platform's Public Networking **Target Port** to the injected `PORT` (e.g. `8080` on Railway — check deploy logs for `listening on http://0.0.0.0:<PORT>`).

SQLite schema migrations run automatically on startup without touching existing saved boards.

## Security Highlights

- `scrypt` password hashing with constant-time comparison and SHA-256 hashed session cookies (`HttpOnly`, `SameSite=Lax`).
- Default-deny board/asset/WebSocket access returning `404` for unauthorized requests so private board existence is never leaked; `viewer` write attempts return `403`/`FORBIDDEN`.
- Board membership and role are re-checked on every WebSocket message; removing a member or revoking a link/code takes immediate effect.
- Join codes use `crypto.randomBytes`, namespaced `code:` SHA-256 hashes (isolated from link tokens), and strict rate limiting.
- Uploads are checked against magic bytes (JPEG, PNG, WebP, GIF only — SVG blocked to prevent stored XSS).
- `/api/link-preview` blocks private, loopback, link-local, metadata, and reserved IPs across DNS resolution and redirects.
- Service worker never caches `/api/*` or `/ws` responses.
