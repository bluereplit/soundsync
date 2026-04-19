# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## SoundSync App

Audio sample-trigger sessions over WebSocket. Pages:
- `/` home (host or join)
- `/dashboard/<id>` host master deck (sound grid + mixer + Search button)
- `/session/<id>` participant view (sound grid + Search button)
- `/admin` library + connectors (file upload + URL add + tag/description/start/end metadata)

### Sound library
- DB table `sounds` columns: `filePath`, `description`, `tags[]`, `startTime`, `endTime` (in addition to existing fields).
- API: `GET /api/sounds`, `GET /api/sounds/search?q=`, `GET /api/sounds/tags`,
  `POST /api/sounds`, `POST /api/sounds/upload` (multipart: `audio` file + optional `sidecar` JSON or `meta` field),
  `GET /api/sounds/:id/audio` (HTTP Range support), `POST/DELETE /api/sounds/:id/tags`.
- Upload accepts: mp3, m4a, aac, ogg/oga/opus, wav, flac, webm. Max 50 MB. Validated MIME + ext + clamped metadata.
- Files stored at `SOUND_DATA_DIR` (defaults to `<api-server cwd>/data/sounds`). On systemd: `/var/lib/soundsync/audio` (set by deploy script).
- Startup seed downloads ~8 demo sounds from `actions.google.com/sounds` if the DB is empty (race-safe via Postgres advisory lock).

### Frontend
- `SoundSearch` modal: text input + Web Speech API microphone (when supported) + popular tag chips with counts. Selecting a result sends a sound trigger over WebSocket and pulses the local pad.
- `SoundPad` honors `startTime`/`endTime` (seeks on load and pauses at end via `timeupdate`).
- Admin page has both an "Upload audio file" form and a legacy "Add sound by URL" form, both with description / tags / start / end.

### Codegen note
`lib/api-spec/orval.config.ts` has `indexFiles: false` for the `zod` target so orval does not regenerate `lib/api-zod/src/index.ts` (which we maintain manually as `export * from "./generated/api"`).

### Deployment
See `deploy/README.md`. nginx body limit aligned to 50 MB.
