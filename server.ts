import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface LocationPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  heading: number | null;
  updatedAt: number;
}

interface TrackingSession {
  id: string;
  requesterToken: string;
  phoneE164: string;
  phoneLocal: string;
  carrier: string;
  label: string;
  requesterName: string;
  status: 'waiting' | 'active' | 'stopped';
  location: LocationPoint | null;
  trail: Array<{ lat: number; lng: number; updatedAt: number }>;
  address: string | null;
  sharerConnected: boolean;
  createdAt: number;
  expiresAt: number;
}

interface ClientMeta {
  sessionId: string;
  role: 'tracker' | 'sharer';
}

const SESSION_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const sessions = new Map<string, TrackingSession>();
const rooms = new Map<string, Set<WebSocket>>();
const clientMeta = new WeakMap<WebSocket, ClientMeta>();
const reverseCache = new Map<string, { address: string; expiresAt: number }>();

function parsePakistaniMobile(rawInput: string): {
  valid: boolean;
  e164: string;
  local: string;
  carrier: string;
} {
  const digitsOnly = rawInput.replace(/[^\d]/g, '');
  let subscriber = '';

  if (digitsOnly.startsWith('0092') && digitsOnly.length === 14) {
    subscriber = digitsOnly.slice(4);
  } else if (digitsOnly.startsWith('92') && digitsOnly.length === 12) {
    subscriber = digitsOnly.slice(2);
  } else if (digitsOnly.startsWith('03') && digitsOnly.length === 11) {
    subscriber = digitsOnly.slice(1);
  } else if (digitsOnly.startsWith('3') && digitsOnly.length === 10) {
    subscriber = digitsOnly;
  }

  if (!/^3\d{9}$/.test(subscriber)) {
    return { valid: false, e164: '', local: '', carrier: '' };
  }

  const prefix = `0${subscriber.slice(0, 3)}`;
  const prefixNum = Number(subscriber.slice(0, 3));
  let carrier = 'Pakistan Mobile';

  if (prefixNum >= 300 && prefixNum <= 309) {
    carrier = 'Jazz';
  } else if (prefixNum >= 310 && prefixNum <= 319) {
    carrier = 'Zong 4G';
  } else if (prefixNum >= 320 && prefixNum <= 329) {
    carrier = 'Jazz / Warid';
  } else if (prefixNum >= 330 && prefixNum <= 339) {
    carrier = 'Ufone 4G';
  } else if (prefixNum >= 340 && prefixNum <= 349) {
    carrier = 'Telenor';
  } else if (prefixNum === 355) {
    carrier = 'SCOM (AJK & GB)';
  } else if (prefixNum === 364) {
    carrier = 'Onic / Special';
  }

  return {
    valid: true,
    e164: `+92${subscriber}`,
    local: `0${subscriber.slice(0, 3)}-${subscriber.slice(3)}`,
    carrier,
  };
}

function sanitizeSession(session: TrackingSession) {
  return {
    id: session.id,
    phoneE164: session.phoneE164,
    phoneLocal: session.phoneLocal,
    carrier: session.carrier,
    label: session.label,
    requesterName: session.requesterName,
    status: session.status,
    location: session.location,
    trail: session.trail,
    address: session.address,
    sharerConnected: session.sharerConnected,
    createdAt: session.createdAt,
    expiresAt: session.expiresAt,
  };
}

function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function broadcastToRoom(sessionId: string, payload: unknown) {
  const room = rooms.get(sessionId);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  for (const client of room) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(serialized);
    }
  }
}

async function resolveAddress(lat: number, lng: number): Promise<string | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = reverseCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.address;
  }
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', lat.toFixed(6));
    url.searchParams.set('lon', lng.toFixed(6));
    url.searchParams.set('zoom', '16');
    url.searchParams.set('accept-language', 'en');

    const resp = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'RastaLinkPK/1.0 (consent-location-sharing)',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
        state?: string;
      };
    };
    const addr = data.address;
    const parts = [
      addr?.road,
      addr?.neighbourhood || addr?.suburb,
      addr?.city || addr?.town || addr?.village,
    ].filter(Boolean);
    const formatted = parts.length > 0 ? parts.join(', ') : data.display_name || null;
    if (formatted) {
      reverseCache.set(key, { address: formatted, expiresAt: Date.now() + 60_000 });
    }
    return formatted;
  } catch {
    return null;
  }
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(id);
      rooms.delete(id);
    }
  }
}

setInterval(cleanupExpiredSessions, 5 * 60 * 1000).unref();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/sessions', (req, res) => {
    const body = req.body as {
      phoneNumber?: unknown;
      label?: unknown;
      requesterName?: unknown;
    };

    if (typeof body?.phoneNumber !== 'string') {
      res.status(400).json({ error: 'Valid Pakistani phone number is required.' });
      return;
    }

    const parsed = parsePakistaniMobile(body.phoneNumber);
    if (!parsed.valid) {
      res.status(400).json({
        error: 'Invalid Pakistani mobile number. Use format 03XX-XXXXXXX or +92 3XX XXXXXXX.',
      });
      return;
    }

    const label =
      typeof body.label === 'string' ? body.label.trim().slice(0, 60) : '';
    const requesterName =
      typeof body.requesterName === 'string'
        ? body.requesterName.trim().slice(0, 60)
        : '';

    const id = crypto.randomBytes(6).toString('base64url');
    const requesterToken = crypto.randomBytes(16).toString('hex');
    const now = Date.now();

    const session: TrackingSession = {
      id,
      requesterToken,
      phoneE164: parsed.e164,
      phoneLocal: parsed.local,
      carrier: parsed.carrier,
      label,
      requesterName,
      status: 'waiting',
      location: null,
      trail: [],
      address: null,
      sharerConnected: false,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };

    sessions.set(id, session);
    res.status(201).json({
      session: sanitizeSession(session),
      requesterToken,
    });
  });

  app.get('/api/sessions/:id', (req, res) => {
    const session = sessions.get(req.params.id);
    if (!session || session.expiresAt <= Date.now()) {
      res.status(404).json({ error: 'Tracking session not found or expired.' });
      return;
    }
    res.json({ session: sanitizeSession(session) });
  });

  app.post('/api/sessions/:id/location', async (req, res) => {
    const session = sessions.get(req.params.id);
    if (!session || session.expiresAt <= Date.now()) {
      res.status(404).json({ error: 'Tracking session not found or expired.' });
      return;
    }

    const body = req.body as {
      lat?: unknown;
      lng?: unknown;
      accuracy?: unknown;
      speed?: unknown;
      heading?: unknown;
    };

    if (!isValidLatLng(body.lat, body.lng)) {
      res.status(400).json({ error: 'Invalid latitude or longitude.' });
      return;
    }

    const lat = body.lat as number;
    const lng = body.lng as number;
    const accuracy =
      typeof body.accuracy === 'number' && Number.isFinite(body.accuracy) && body.accuracy >= 0
        ? Math.round(body.accuracy)
        : null;
    const speed =
      typeof body.speed === 'number' && Number.isFinite(body.speed) && body.speed >= 0
        ? Number(body.speed.toFixed(1))
        : null;
    const heading =
      typeof body.heading === 'number' && Number.isFinite(body.heading)
        ? Math.round(body.heading)
        : null;

    const updatedAt = Date.now();
    session.status = 'active';
    session.location = { lat, lng, accuracy, speed, heading, updatedAt };
    session.trail.push({ lat, lng, updatedAt });
    if (session.trail.length > 60) {
      session.trail.shift();
    }

    const address = await resolveAddress(lat, lng);
    if (address) {
      session.address = address;
    }

    const sanitized = sanitizeSession(session);
    broadcastToRoom(session.id, { type: 'location:update', session: sanitized });
    res.json({ session: sanitized });
  });

  app.post('/api/sessions/:id/stop', (req, res) => {
    const session = sessions.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    session.status = 'stopped';
    session.sharerConnected = false;
    const sanitized = sanitizeSession(session);
    broadcastToRoom(session.id, { type: 'session:stopped', session: sanitized });
    res.json({ session: sanitized });
  });

  app.delete('/api/sessions/:id', (req, res) => {
    const session = sessions.get(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    const token = req.header('x-requester-token');
    if (!token || token !== session.requesterToken) {
      res.status(403).json({ error: 'Unauthorized session delete.' });
      return;
    }
    broadcastToRoom(session.id, { type: 'session:deleted', sessionId: session.id });
    sessions.delete(session.id);
    rooms.delete(session.id);
    res.json({ deleted: true });
  });

  app.get('/api/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!isValidLatLng(lat, lng)) {
      res.status(400).json({ error: 'Invalid coordinates.' });
      return;
    }
    const address = await resolveAddress(lat, lng);
    res.json({ address });
  });

  app.get('/api/route', async (req, res) => {
    const fromLat = Number(req.query.fromLat);
    const fromLng = Number(req.query.fromLng);
    const toLat = Number(req.query.toLat);
    const toLng = Number(req.query.toLng);

    if (!isValidLatLng(fromLat, fromLng) || !isValidLatLng(toLat, toLng)) {
      res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
      return;
    }

    try {
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${fromLng.toFixed(6)},${fromLat.toFixed(6)};${toLng.toFixed(6)},${toLat.toFixed(6)}?overview=full&geometries=geojson&steps=true`;
      const upstream = await fetch(osrmUrl, {
        headers: {
          'User-Agent': 'RastaLinkPK/1.0',
        },
        signal: AbortSignal.timeout(8000),
      });

      if (!upstream.ok) {
        res.status(502).json({ error: 'Routing service returned an error.' });
        return;
      }

      const data = (await upstream.json()) as {
        code?: string;
        routes?: Array<{
          distance: number;
          duration: number;
          geometry: { coordinates: Array<[number, number]> };
          legs?: Array<{
            steps?: Array<{
              distance: number;
              duration: number;
              name: string;
              maneuver?: { type?: string; modifier?: string };
            }>;
          }>;
        }>;
      };

      const route = data.routes?.[0];
      if (!route) {
        res.status(404).json({ error: 'No driving route found between these coordinates.' });
        return;
      }

      const pathLatLng = route.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
      const steps =
        route.legs?.[0]?.steps?.map((step) => ({
          distance: Math.round(step.distance),
          duration: Math.round(step.duration),
          name: step.name || '',
          type: step.maneuver?.type || 'turn',
          modifier: step.maneuver?.modifier || '',
        })) ?? [];

      res.json({
        distanceMeters: Math.round(route.distance),
        durationSeconds: Math.round(route.duration),
        path: pathLatLng,
        steps,
      });
    } catch {
      res.status(504).json({ error: 'Unable to reach driving route server.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          sessionId?: string;
          role?: 'tracker' | 'sharer';
          lat?: number;
          lng?: number;
          accuracy?: number;
          speed?: number;
          heading?: number;
        };

        if (msg.type === 'join' && typeof msg.sessionId === 'string') {
          const session = sessions.get(msg.sessionId);
          if (!session || session.expiresAt <= Date.now()) {
            ws.send(JSON.stringify({ type: 'error', message: 'Session not found or expired.' }));
            return;
          }

          let room = rooms.get(session.id);
          if (!room) {
            room = new Set();
            rooms.set(session.id, room);
          }
          room.add(ws);
          const role = msg.role === 'sharer' ? 'sharer' : 'tracker';
          clientMeta.set(ws, { sessionId: session.id, role });

          if (role === 'sharer') {
            session.sharerConnected = true;
            broadcastToRoom(session.id, {
              type: 'presence:update',
              session: sanitizeSession(session),
            });
          }

          ws.send(JSON.stringify({ type: 'session:state', session: sanitizeSession(session) }));
          return;
        }

        if (msg.type === 'location:push' && typeof msg.sessionId === 'string') {
          const session = sessions.get(msg.sessionId);
          if (!session || session.expiresAt <= Date.now()) return;
          if (!isValidLatLng(msg.lat, msg.lng)) return;

          const lat = msg.lat as number;
          const lng = msg.lng as number;
          const updatedAt = Date.now();
          session.status = 'active';
          session.sharerConnected = true;
          session.location = {
            lat,
            lng,
            accuracy:
              typeof msg.accuracy === 'number' && Number.isFinite(msg.accuracy)
                ? Math.round(msg.accuracy)
                : null,
            speed:
              typeof msg.speed === 'number' && Number.isFinite(msg.speed) && msg.speed >= 0
                ? Number(msg.speed.toFixed(1))
                : null,
            heading:
              typeof msg.heading === 'number' && Number.isFinite(msg.heading)
                ? Math.round(msg.heading)
                : null,
            updatedAt,
          };
          session.trail.push({ lat, lng, updatedAt });
          if (session.trail.length > 60) {
            session.trail.shift();
          }

          // Broadcast immediate coordinates first, then resolve street address asynchronously
          broadcastToRoom(session.id, {
            type: 'location:update',
            session: sanitizeSession(session),
          });

          const address = await resolveAddress(lat, lng);
          if (address && address !== session.address) {
            session.address = address;
            broadcastToRoom(session.id, {
              type: 'location:update',
              session: sanitizeSession(session),
            });
          }
          return;
        }

        if (msg.type === 'sharing:stop' && typeof msg.sessionId === 'string') {
          const session = sessions.get(msg.sessionId);
          if (!session) return;
          session.status = 'stopped';
          session.sharerConnected = false;
          broadcastToRoom(session.id, {
            type: 'session:stopped',
            session: sanitizeSession(session),
          });
        }
      } catch {
        // Ignore malformed socket frames
      }
    });

    ws.on('close', () => {
      const meta = clientMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.sessionId);
      if (room) {
        room.delete(ws);
        if (room.size === 0) {
          rooms.delete(meta.sessionId);
        }
      }
      if (meta.role === 'sharer') {
        const session = sessions.get(meta.sessionId);
        if (session) {
          // Check if another sharer socket is still connected
          let anySharer = false;
          if (room) {
            for (const client of room) {
              if (clientMeta.get(client)?.role === 'sharer') {
                anySharer = true;
                break;
              }
            }
          }
          session.sharerConnected = anySharer;
          broadcastToRoom(session.id, {
            type: 'presence:update',
            session: sanitizeSession(session),
          });
        }
      }
    });
  });

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`RastaLink PK server running on http://0.0.0.0:${port}`);
  });
}

startServer();
