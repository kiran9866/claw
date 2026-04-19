// server.js — Claw: boutique & care studio site + tiny API.
// Express + better-sqlite3, no build step, ES modules.

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  insertContact,
  insertAppointment,
  listContacts,
  listAppointments,
} from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// ADMIN_TOKEN is read from the environment. In production it is REQUIRED —
// the process will refuse to start without it. In local development we fall
// back to a placeholder so `npm start` is frictionless, but the fallback is
// never active when NODE_ENV=production.
const ADMIN_TOKEN_ENV = process.env.ADMIN_TOKEN;
if (IS_PRODUCTION && !ADMIN_TOKEN_ENV) {
  console.error(
    '✗ ADMIN_TOKEN is required in production. Set the env var and restart.'
  );
  process.exit(1);
}
const ADMIN_TOKEN = ADMIN_TOKEN_ENV || 'claw-dev-token-change-me';

app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

// -------- Static site (serves claw.html at /) --------
app.use(
  express.static(__dirname, {
    index: false,
    extensions: ['html'],
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'claw.html'));
});

// -------- Products catalog (static, JSON-from-code) --------
const PRODUCTS = [
  {
    id: 'linen-collar',
    name: 'The Linen Weave Collar',
    tag: 'New',
    meta: 'Hand-finished, solid brass hardware',
    price: 68,
    image: 'https://images.unsplash.com/photo-1601758124510-52d02ddb7cbd?w=700&q=80&auto=format&fit=crop',
    alt: 'Linen weave collar in caramel on a soft background',
  },
  {
    id: 'heritage-biscuits',
    name: 'Heritage Biscuit Box',
    tag: null,
    meta: 'Slow-baked in small batches · 12 ct.',
    price: 32,
    image: 'https://images.unsplash.com/photo-1585499193347-e6d17bdc7e14?w=700&q=80&auto=format&fit=crop',
    alt: 'A box of slow-baked biscuits with a wax seal',
  },
  {
    id: 'cedar-bed',
    name: 'Cedar Dream Bed',
    tag: 'Bestseller',
    meta: 'Walnut frame, washable cover',
    price: 210,
    image: 'https://images.unsplash.com/photo-1601758228041-f3b2795255f1?w=700&q=80&auto=format&fit=crop',
    alt: 'A cedar dog bed with a washable linen cover',
  },
  {
    id: 'wellness-drops',
    name: 'Herb Wellness Drops',
    tag: null,
    meta: 'Calming blend · vet-formulated',
    price: 44,
    image: 'https://images.unsplash.com/photo-1518155317743-a8ff43ea6a5f?w=700&q=80&auto=format&fit=crop',
    alt: 'Amber bottle of calming wellness drops beside a sprig of herbs',
  },
];

app.get('/api/products', (_req, res) => {
  res.json({ products: PRODUCTS });
});

// -------- Validation helpers --------
const str = (v, max = 500) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

const isEmail = (s) =>
  typeof s === 'string' &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim()) &&
  s.length <= 200;

const isISODate = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

const ALLOWED_SERVICES = new Set([
  'Spa & Grooming',
  'Daycare & Boarding',
  'Wellness Counsel',
  'Boutique Inquiry',
  'Just saying hi',
]);

// -------- POST /api/contact --------
app.post('/api/contact', (req, res) => {
  const body = req.body ?? {};
  const name = str(body.name, 120);
  const email = str(body.email, 200);
  const pet = str(body.pet, 120);
  const service = str(body.service, 120);
  const message = str(body.message, 2000);

  const errors = {};
  if (!name) errors.name = 'Please share your name.';
  if (!email) errors.email = 'Email is required.';
  else if (!isEmail(email)) errors.email = 'That email looks off.';
  if (service && !ALLOWED_SERVICES.has(service)) {
    errors.service = 'Unknown service.';
  }

  if (Object.keys(errors).length) {
    return res.status(400).json({ ok: false, errors });
  }

  try {
    const id = insertContact({ name, email, pet, service, message });
    return res.status(201).json({ ok: true, id });
  } catch (err) {
    console.error('contact insert failed', err);
    return res.status(500).json({ ok: false, error: 'Could not save — try again?' });
  }
});

// -------- POST /api/appointments --------
app.post('/api/appointments', (req, res) => {
  const body = req.body ?? {};
  const name = str(body.name, 120);
  const email = str(body.email, 200);
  const pet = str(body.pet, 120);
  const service = str(body.service, 120);
  const preferred_date = str(body.preferred_date, 64);
  const notes = str(body.notes ?? body.message, 2000);

  const errors = {};
  if (!name) errors.name = 'Please share your name.';
  if (!email) errors.email = 'Email is required.';
  else if (!isEmail(email)) errors.email = 'That email looks off.';
  if (!service) errors.service = 'Please choose a service.';
  else if (!ALLOWED_SERVICES.has(service)) errors.service = 'Unknown service.';
  if (preferred_date && !isISODate(preferred_date)) {
    errors.preferred_date = 'Expected format YYYY-MM-DD.';
  }

  if (Object.keys(errors).length) {
    return res.status(400).json({ ok: false, errors });
  }

  try {
    const id = insertAppointment({ name, email, pet, service, preferred_date, notes });
    return res.status(201).json({ ok: true, id });
  } catch (err) {
    console.error('appointment insert failed', err);
    return res.status(500).json({ ok: false, error: 'Could not save — try again?' });
  }
});

// -------- GET /api/admin/submissions (bearer-protected) --------
function requireAdmin(req, res, next) {
  const auth = req.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || token !== ADMIN_TOKEN) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  next();
}

app.get('/api/admin/submissions', requireAdmin, (_req, res) => {
  res.json({
    ok: true,
    contacts: listContacts(),
    appointments: listAppointments(),
  });
});

// -------- Health check (handy for sanity pings) --------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

// -------- 404 for unmatched API routes --------
app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'not found' });
});

// -------- Error handler --------
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'invalid JSON' });
  }
  console.error('unexpected error', err);
  res.status(500).json({ ok: false, error: 'server error' });
});

app.listen(PORT, () => {
  const usingFallback = !ADMIN_TOKEN_ENV;
  const dbPath = process.env.DB_PATH || './claw.db';
  console.log(`Claw is open for business → http://localhost:${PORT}`);
  console.log(`  · env:    ${IS_PRODUCTION ? 'production' : 'development'}`);
  console.log(`  · db:     ${dbPath}`);
  console.log(
    usingFallback
      ? '  ⚠  ADMIN_TOKEN not set — using local dev fallback. REQUIRED in production.'
      : '  ✓  ADMIN_TOKEN loaded from env.'
  );
});
