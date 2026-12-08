import express from 'express';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = express();
const PORT = process.env.PORT || 4000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Hackathon MVP storage. Replace with MongoDB for persistent multi-instance deployment.
const sessions = new Map();

app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'StateSync API', time: new Date().toISOString() }));

app.get('/api/state/:id', (req, res) => {
  const state = sessions.get(req.params.id);
  if (!state) return res.status(404).json({ error: 'No server snapshot found' });
  res.json(state);
});

app.put('/api/state/:id', (req, res) => {
  const incoming = req.body;
  if (!incoming || typeof incoming !== 'object' || !incoming.document) {
    return res.status(400).json({ error: 'Invalid state payload' });
  }
  const current = sessions.get(req.params.id);
  const expectedVersion = Number(incoming.baseVersion ?? 0);

  // Optimistic concurrency: reject stale updates instead of silently overwriting them.
  if (current && expectedVersion !== current.version) {
    return res.status(409).json({
      error: 'VERSION_CONFLICT',
      message: 'A newer version exists on the server.',
      current,
      attempted: incoming
    });
  }

  const saved = {
    ...incoming,
    sessionId: req.params.id,
    version: (current?.version || 0) + 1,
    updatedAt: new Date().toISOString(),
    deviceId: incoming.deviceId || 'unknown-device'
  };
  sessions.set(req.params.id, saved);
  res.json({ ok: true, state: saved });
});

app.get('/api/state/:id/history', (req, res) => {
  const state = sessions.get(req.params.id);
  res.json(state ? [{ ...state, snapshotLabel: 'Latest server snapshot' }] : []);
});

// Serve the built frontend when deployed as a single service.
const dist = path.resolve(__dirname, '../dist');
app.use(express.static(dist));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(dist, 'index.html'), err => err && next());
});

app.listen(PORT, () => console.log(`StateSync API running on http://localhost:${PORT}`));