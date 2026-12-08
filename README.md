# StateSync Web — Hackathon MVP

**Problem statement:** SNH-WD-01 — Websites That Resume Themselves

StateSync demonstrates a recovery workspace that keeps document content, workflow stage, selected section, temporary calculations, and completed actions together. It supports browser-local recovery, API-backed snapshots, online/offline status, sync retries, and optimistic version checks for conflict detection.

## Run locally

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

- Frontend: http://localhost:5173
- API health check: http://localhost:4000/api/health

The frontend proxies `/api` requests to the Express server.

## Demo flow

1. Open the app and edit the report or change workflow steps.
2. Wait for the sync indicator to show **Up to date**.
3. Use **Test recovery** to demonstrate restoring the browser snapshot.
4. Open **Preferences → Simulate another device edit** to trigger the conflict-resolution UI.
5. To test offline mode, open browser DevTools → Network → Offline, make edits, then return online. Local storage keeps the current browser's draft while offline.
6. For a second-browser test, open the same app in another browser profile. The API demo session ID is `q4-product-research-demo`.

## Important MVP limitations

- The Express server stores snapshots in memory. Restarting it clears server state. Use MongoDB or another persistent database for a production/hackathon deployment that must survive server restarts.
- The demo uses a shared fixed session ID and has no real authentication. Do not deploy it with real user data. Add authentication, ownership checks, rate limits, and persistent storage before public use.
- Indexed local state is stored in `localStorage` for easy setup in this MVP. For larger/offline-first payloads, migrate the local persistence layer to IndexedDB.
- The current conflict model uses optimistic version checks. It detects stale writes but is not a full CRDT/operational-transform implementation.
- Browser/device identity is a demo label, not verified device identity.
- Exact scroll/cursor restoration is represented in the state model but needs more UI lifecycle handling before claiming pixel-perfect restoration.

## API

- `GET /api/health`
- `GET /api/state/:id`
- `PUT /api/state/:id` — optimistic concurrency; returns HTTP 409 for stale versions
- `GET /api/state/:id/history`

## Suggested next steps

1. Move local persistence from `localStorage` to IndexedDB.
2. Add real auth and per-user session ownership.
3. Persist server snapshots in MongoDB.
4. Implement a deliberate merge UI with field-level diffs.
5. Add tests for offline queues, stale updates, reload recovery, and server failure.
6. Deploy frontend/backend and record a backup demo video.

Built as a focused solo hackathon MVP. Validate all flows before presenting.
