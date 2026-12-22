import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_API_BASE = (process.env.FITNESS_API_BASE || 'https://aaronep.pythonanywhere.com').replace(/\/+$/, '');
const UPSTREAM_TIMEOUT_MS = 35_000;

// Strict read-only allowlist of backend analytics endpoints (no Strava sync, webhooks, OAuth, or write routes)
const ALLOWED_EXACT_PATHS = new Set<string>([
  '/api/v1/activities',
  '/api/v1/power-profile',
  '/api/v1/power-trends',
  '/api/v1/power-trends-by-gear',
  '/api/v1/actual-power-trends',
  '/api/v1/speed-trends',
  '/api/v1/segment-report',
  '/api/v1/bike-comparison',
  '/api/v1/bicycle-usage',
  '/api/v1/chain-usage',
]);

const ALLOWED_ACTIVITY_DETAIL_RE = /^\/api\/v1\/activity\/[A-Za-z0-9_-]{1,64}$/;

const BLOCKED_SUBSTRING_RE =
  /(strava|sync|webhook|oauth|dropbox|upload|delete|update|reset|auth|login|token|callback|gear-update|migrate|admin)/i;

const PRIVATE_HOST_RE = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[?::1\]?|\[?fe80:|\[?fc|\[?fd)/i;
const PRIVATE_172_RE = /^172\.(1[6-9]|2\d|3[01])\./;

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (PRIVATE_HOST_RE.test(lower) || PRIVATE_172_RE.test(lower)) {
    return true;
  }
  if (lower.endsWith('.local') || lower.endsWith('.internal')) {
    return true;
  }
  return false;
}

function resolveValidatedTargetBase(rawHeader: string | undefined): { base: string } | { error: string } {
  const candidate = (rawHeader || '').trim();
  if (!candidate) {
    return { base: DEFAULT_API_BASE };
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { error: 'Invalid API base URL format.' };
  }

  if (parsed.protocol !== 'https:') {
    return { error: 'Only HTTPS upstream API base URLs are permitted by the proxy.' };
  }
  if (parsed.username || parsed.password) {
    return { error: 'Embedded credentials are not allowed in the API base URL.' };
  }
  if (isPrivateOrLoopbackHost(parsed.hostname)) {
    return { error: 'Loopback and private network hosts are blocked by the proxy.' };
  }
  if (parsed.search || parsed.hash) {
    return { error: 'API base URL must not include query strings or fragments.' };
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return { base: `${parsed.origin}${normalizedPath}` };
}

function isAllowedReadPath(apiPath: string): boolean {
  if (!apiPath.startsWith('/api/v1/')) {
    return false;
  }
  if (apiPath.includes('..') || apiPath.includes('//') || apiPath.includes('\\')) {
    return false;
  }
  if (BLOCKED_SUBSTRING_RE.test(apiPath)) {
    return false;
  }
  return ALLOWED_EXACT_PATHS.has(apiPath) || ALLOWED_ACTIVITY_DETAIL_RE.test(apiPath);
}

const ALLOWED_QUERY_KEYS = new Set<string>([
  'page',
  'per_page',
  'limit',
  'offset',
  'refresh',
  'start_date',
  'end_date',
  'since',
  'until',
  'gear_id',
  'bike',
  'type',
  'sport_type',
  'device_watts',
  'period',
  'days',
  'sort',
  'order',
]);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      mode: 'proxy',
      readOnly: true,
      defaultApiBase: DEFAULT_API_BASE,
    });
  });

  // Reject any non-GET methods on the proxy path
  app.all('/proxy/*', (req: Request, res: Response, next) => {
    if (req.method !== 'GET') {
      res.status(405).json({
        error: 'Method not allowed. The fitness proxy is strictly read-only (GET only).',
      });
      return;
    }
    next();
  });

  app.get('/proxy/*', async (req: Request, res: Response) => {
    const rawSubPath = req.path.slice('/proxy'.length) || '/';
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(rawSubPath);
    } catch {
      res.status(400).json({ error: 'Malformed URL path encoding.' });
      return;
    }

    if (!isAllowedReadPath(decodedPath)) {
      res.status(403).json({
        error: 'Blocked route. Only allowlisted read-only fitness analytics endpoints may be accessed.',
        path: decodedPath,
      });
      return;
    }

    const headerValue = req.header('x-target-base');
    const resolved = resolveValidatedTargetBase(headerValue);
    if ('error' in resolved) {
      res.status(400).json({ error: resolved.error });
      return;
    }

    const upstreamUrl = new URL(`${resolved.base}${decodedPath}`);
    for (const [key, value] of Object.entries(req.query)) {
      if (!ALLOWED_QUERY_KEYS.has(key)) {
        continue;
      }
      if (typeof value === 'string' && value.length <= 128) {
        upstreamUrl.searchParams.set(key, value);
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

    try {
      const upstreamRes = await fetch(upstreamUrl.toString(), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TrainingBikeLedger/1.0 (ReadOnly)',
        },
        signal: controller.signal,
      });

      const contentType = upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8';
      const bodyText = await upstreamRes.text();

      res.status(upstreamRes.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      res.send(bodyText);
    } catch (err: unknown) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      res.status(isAbort ? 504 : 502).json({
        error: isAbort
          ? `Upstream API timed out after ${Math.round(UPSTREAM_TIMEOUT_MS / 1000)}s.`
          : 'Unable to reach the configured backend fitness API.',
        detail: err instanceof Error ? err.message : 'Unknown network error',
        upstream: resolved.base,
        path: decodedPath,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Training & Bike Ledger server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
