# Vision Board

A tactile, softly pastel, collaborative web app for arranging personal vision boards like a physical collage.

## Features

- **Full-screen collage canvas** on warm off-white dotted paper with pan, wheel/trackpad zoom, two-finger touch pinch zoom, undo/redo, and keyboard shortcuts.
- **Tactile collage pieces**:
  - **Images** as posters, loose prints, or Polaroids with editable handwritten captions (device upload or SSRF-safe image links with live preview & error diagnostics).
  - **Torn-paper notes** in 6 soft pastel colors with deterministic torn contours, **`clean` / `soft` / `rough`** edge styles, contour shuffle, washi tape, inline editing, and one-click text alignment (`left` / `center` / `right`).
  - **Text labels** (`Sans`, `Hand`, `Serif`) with alignment toggle and optional highlight strip.
  - **Doodles** (heart, star, sparkle, arrow, underline, and freeform drawing tool).
  - **Magazine-cutout `"Vision board"` title** rendered deterministically from mismatched paper scraps.
- **Accounts, privacy & persistence**:
  - Multi-user email/password accounts (`scrypt` + `HttpOnly` cookie sessions) with multiple private boards per user.
  - Interactive signed-out sample collage with optional claim-on-signup so edits carry into your first saved board.
  - Uploaded images validated by magic bytes (raw SVG uploads rejected), stored outside the static web root, and served only after verifying board access.
- **Live collaboration**:
  - Shareable secret **invite links** (SHA-256 hashed, 7-day expiry, revocable anytime) — boards remain private by default.
  - Real-time WebSocket sync, collaborator cursors in world coordinates, live viewer avatars, active editing halos, and instant session eviction on access removal.
- **Export**: crisp `1×` / `2×` PNG export (full collage or current view, dotted paper or transparent background) with CORS caching helper.
- **Responsive & accessible**: left-edge vertical dock on desktop collapses to a bottom horizontal dock on mobile (`44×44px` targets, safe-area inset, double-tap editing), self-hosted `@fontsource` fonts, single-pointer alternatives for drag/rotate/resize/reorder (`WCAG 2.5.7`), and `prefers-reduced-motion` support.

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

## Project Structure

```text
├── design-system/   # MASTER.md and WCAG-verified CSS tokens
├── public/          # Static sample collage images
├── server/          # Fastify API, auth, SQLite schema, SSRF/MIME guards, WS hub
├── shared/          # Shared types, Zod schemas, geometry, PRNG, sample board
├── src/             # React 19 canvas engine, pieces, floating chrome, modals
└── tests/           # Vitest unit & integration test suites
```

## Environment Variables

Copy `.env.example` to `.env` when running in production (no secrets required locally):

- `NODE_ENV` — set to `production` to serve built `dist/` and enable `Secure` cookies
- `HOST` — bind address (`0.0.0.0` in containers)
- `PORT` — HTTP/WebSocket port (defaults to `3001`)
- `DATA_DIR` — directory for SQLite database and private uploads (defaults to `./data`)
- `ALLOWED_ORIGINS` — comma-separated allowed origins for CSRF/WebSocket checks

## Deployment (Single Service with Docker)

Because this app uses stateful WebSockets (`ws`), SQLite, and local image uploads, the simplest host is a single container service with a persistent volume mounted at `/data` (e.g., **Railway** or **Fly.io**):

1. Push this repo to GitHub.
2. Create a new service from the GitHub repo (auto-detects `Dockerfile`).
3. Mount a persistent volume at `/data`.
4. Set `NODE_ENV=production`, `DATA_DIR=/data`, `HOST=0.0.0.0`, and `ALLOWED_ORIGINS=https://<your-domain>`.
5. Expose the app port (`PORT`, default `3001`).

*(Alternatively, if deploying the frontend to Vercel, pair it with a managed backend such as Supabase, Convex, or Cloudflare D1 + R2 + Durable Objects.)*

## Security Highlights

- `scrypt` password hashing with constant-time comparison and SHA-256 hashed session cookies (`HttpOnly`, `SameSite=Lax`).
- Default-deny board/asset/WebSocket access returning `404` for unauthorized requests so private board existence is never leaked.
- Board membership is re-checked on every WebSocket message; removing a member or revoking a link takes immediate effect.
- Uploads are checked against magic bytes (allowlisting JPEG, PNG, WebP, GIF only — SVG blocked to prevent stored XSS).
- `/api/link-preview` blocks private, loopback, link-local, metadata, and reserved IPs across DNS resolution and redirects.
