# CLAUDE.md — Shufflefy

## Overview
Shufflefy is a **serverless, client-side-only React SPA & PWA** for shuffling Spotify playlists using an unbiased Fisher-Yates algorithm and exporting playlists as zipped JSON backups. There is **no backend server**—all authentication and Spotify Web API calls happen directly in the browser.

## Tech Stack
- **Framework:** React 19 (`react`, `react-dom` ^19.0.0) + TypeScript (~5.8.2)
- **Build Tool:** Vite (^6.2.0) with `@vitejs/plugin-react` (^5.0.4)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite` ^4.1.14) using `@theme` tokens in `src/index.css` (Spotify palette: `#1DB954`, `#121212`, `#181818`, `#282828`)
- **Animations:** `motion` (^12.23.24, imported from `motion/react`)
- **Icons:** `lucide-react` (^0.546.0)
- **HTTP Client:** `axios` (^1.13.6) for Spotify Web API requests; native `fetch` for OAuth token exchange/refresh
- **Export & Zip:** `jszip` (^3.10.1) + `file-saver` (^2.0.5)
- **PWA:** Static `public/manifest.json` + `public/sw.js` (registered in `index.html`)
- **Note on unused deps:** `@google/genai` (^1.29.0) is a leftover from the initial starter template and is not used by the app.

## Deployment (GitHub Pages)
- Live at `https://trompedil.github.io/Shufflefy/`; `.github/workflows/deploy.yml` runs lint + build and deploys on every push to `main`.
- `vite.config.ts` sets `base: '/Shufflefy/'` for `build` and `preview` (dev stays at `/`). Reference public files relative (`./…` in `index.html`/`manifest.json`/`sw.js`) or via `import.meta.env.BASE_URL` in code — never as absolute `/…`.
- The Client ID comes from the repository variable `VITE_SPOTIFY_CLIENT_ID` (Settings → Secrets and variables → Actions → Variables).
- Spotify Redirect URIs: `https://trompedil.github.io/Shufflefy/` (with trailing slash) and `http://127.0.0.1:3000` (without).

## Commands
- `npm run dev` — Start Vite dev server on `0.0.0.0:3000`
- `npm run build` — Production build (`vite build` -> `dist/`)
- `npm run preview` — Preview production build (served under `/Shufflefy/`)
- `npm run lint` — TypeScript typecheck (`tsc --noEmit`)

## GitHub
- Use the gh CLI for all GitHub operations (PRs, issues, releases, repo actions).
- Use git only for local operations (status, diff, branch, commit).
- Only commit or push when explicitly instructed to do so.

## Environment Variables
Configured in `.env` (or environment) and forwarded in `vite.config.ts`. `.env` is git-ignored and must be created manually after cloning (see README "Setup Instructions"). For local testing the Spotify Redirect URI is `http://127.0.0.1:3000` (Spotify rejects `localhost`):
- `VITE_SPOTIFY_CLIENT_ID` (or `SPOTIFY_CLIENT_ID`) — **Required.** Spotify Developer App Client ID.
- `VITE_SPOTIFY_REDIRECT_URI` (or `SPOTIFY_REDIRECT_URI`) — Exposed in `vite.config.ts`, but unused: `src/services/spotifyAuth.ts` derives `REDIRECT_URI` from `window.location.origin` + `import.meta.env.BASE_URL` (origin only when the base is `/`).

## Project Structure
- `index.html` — Entry HTML, PWA meta tags, and `/sw.js` registration
- `vite.config.ts` — Vite config (port 3000, `@` path alias to root, env var `define` mappings)
- `tsconfig.json` — TypeScript config (`ES2022`, `bundler` moduleResolution, `vite/client` types)
- `public/manifest.json` & `public/sw.js` — PWA manifest and service worker (network-first for page navigations, cache-first for static assets, ignores cross-origin/non-GET requests; bump `CACHE_NAME` when the precached file list changes; old caches are deleted on activate)
- `public/logo.svg` (favicon + in-app logo), `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` — own app logo (shuffle arrows), deliberately not the Spotify logo
- `src/main.tsx` — React root mount
- `src/index.css` — Tailwind v4 import, `@theme` color variables, custom scrollbar styling
- `src/types.ts` — TypeScript interfaces (`SpotifyPlaylist`, `SpotifyTrack`, `ShuffleProgress`) and `getTrackCount()` helper
- `src/services/spotifyAuth.ts` — Spotify OAuth 2.0 **PKCE** flow (`getAuthUrl`, `redirectToAuthCodeFlow`, `getAccessToken`, `refreshAccessToken`, `getValidAccessToken`, `clearTokens`)
- `src/services/spotifyApi.ts` — Shared Web API helpers: `spotifyRequest` (fresh token per request, retries on network errors/429 with `Retry-After`/5xx), `getCurrentUserId`, `getMyPlaylists`, `getPlaylistTotal`, `fetchAllPlaylistEntries`
- `src/services/shuffleService.ts` — Fetch → safety checks → Fisher-Yates → write back → verify; recovery record + resume (`shufflePlaylist`, `resumePendingShuffle`, `getPendingShuffle`, `clearPendingShuffle`)
- `src/services/exportService.ts` — Fetches full track metadata (including `isrc`, album, release date, duration, track/disc numbers, URI) for selected playlists, generates per-playlist `.json` files, zips with `JSZip`, and triggers download via `file-saver`
- `src/App.tsx` — Main UI and application state (login screen, burger menu with Export & Logout, playlist list with sorting by name/track count asc/desc, select/clear all, shuffle/export progress bars, success/notice/error messages, resume banner for interrupted shuffles)
- `ANDROID_DEPLOYMENT.md` & `README.md` — Setup and Capacitor/Bubblewrap APK packaging notes

## Important Implementation Details & Quirks
1. **Authentication (PKCE):**
   - Tokens (`access_token`, `refresh_token`, `expires_in`, `expires_at`) and PKCE `verifier` are stored in `localStorage`.
   - `getValidAccessToken()` refreshes tokens automatically with a 60-second expiry buffer and preserves the existing `refresh_token` if Spotify omits a new one.
   - Desktop uses a popup (`window.open`) + `window.postMessage` (`SPOTIFY_AUTH_CODE` / `SPOTIFY_AUTH_ERROR`); mobile browsers and standalone PWAs use full-page redirect (`window.location.assign`).
   - `REDIRECT_URI` in `src/services/spotifyAuth.ts` is `origin + BASE_URL` (must match the Spotify Developer Dashboard Redirect URI; if packaging as a Capacitor APK, update this to use `VITE_SPOTIFY_REDIRECT_URI` / custom URL scheme).
   - Scopes: `playlist-read-private`, `playlist-read-collaborative`, `playlist-modify-public`, `playlist-modify-private` (the user `email`/`country`/`product` fields were removed from the API in Feb 2026, so `user-read-*` scopes are not requested).
2. **Spotify Web API (post February 2026 changes):**
   - `/playlists/{id}/tracks` no longer exists — use `/playlists/{id}/items` (GET/PUT/POST/DELETE).
   - Playlist object: `tracks` → `items` (`items.total`; use `getTrackCount()`); playlist entry: `track` → `item`.
   - Playlist contents are only returned for playlists the user **owns or collaborates on**. `fetchPlaylists()` loads `GET /me` + `/me/playlists?limit=50` and hides all other playlists (single page; pagination isn't implemented if the user has >50 playlists).
   - Track `external_ids` (ISRC) was removed in Feb 2026 but restored in March 2026.
   - Development Mode: app owner needs Spotify Premium; new apps are limited to 5 users; quotas are counted per developer account (429 with `reason: QUOTA_EXCEEDED`).
3. **Shuffle safety (data-loss protection):**
   - The write is `PUT` (replaces playlist with first 100) + `POST` appends of 100, so an interruption would leave a truncated playlist.
   - Playlists containing local files (`spotify:local:`) are skipped (they cannot be re-added via API); playlists that changed during loading are skipped too.
   - Before the first write, the full shuffled URI list is stored in `localStorage` as `shufflefy_pending` with `nextIndex`, updated after every batch, and removed only after `items.total` was verified.
   - POST retries first check `items.total` to avoid adding a batch twice. On resume, `nextIndex` is aligned with the actual total, otherwise the playlist is rewritten from scratch (PUT).
   - While a pending record exists, the UI shows a Resume/Discard banner and new shuffles are blocked.
4. **Null Safety:**
   - `playlist.images` from Spotify can be `null` (`playlist.images?.[0]?.url`).
   - Deleted/unavailable playlist entries can have `item === null`; they are filtered out before shuffling (and thereby removed from the playlist, reported as a notice) and exporting.
5. **Testing:** There are no automated tests; `npm run lint` is the only check. Spotify flows must be tested manually with a real Client ID.