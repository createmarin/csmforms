import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Lightweight per-IP sliding window rate limiter for Turnstile verification
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;
const ipHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (ipHits.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    ipHits.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipHits.set(ip, timestamps);
  // Opportunistic cleanup so memory stays bounded
  if (ipHits.size > 500) {
    for (const [key, list] of ipHits.entries()) {
      const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length === 0) ipHits.delete(key);
      else ipHits.set(key, fresh);
    }
  }
  return false;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));

// Security headers for API and HTML responses
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Simple health endpoint (no secrets exposed)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Cloudflare Turnstile server-side verification endpoint
app.post('/api/verify-turnstile', async (req: Request, res: Response) => {
  const clientIp = req.ip || 'unknown';
  if (isRateLimited(clientIp)) {
    res.status(429).json({
      ok: false,
      skipped: false,
      message: 'リクエストが集中しています。しばらく待ってから再度お試しください。',
    });
    return;
  }

  const secretKey = (process.env.TURNSTILE_SECRET_KEY || '').trim();
  if (!secretKey) {
    // Allow local/preview environments without Turnstile secret to continue smoothly
    res.json({
      ok: true,
      skipped: true,
      reason: 'not-configured',
    });
    return;
  }

  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token || token.length > 4096) {
    res.status(400).json({
      ok: false,
      skipped: false,
      message: 'ボット検証トークンが見つからないか、形式が不正です。',
    });
    return;
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secretKey);
    formData.append('response', token);
    if (clientIp && clientIp !== 'unknown') {
      formData.append('remoteip', clientIp);
    }

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString(),
      signal: AbortSignal.timeout(8000),
    });

    if (!verifyRes.ok) {
      res.status(502).json({
        ok: false,
        skipped: false,
        message: '検証サーバーへの接続に失敗しました。',
      });
      return;
    }

    const result = (await verifyRes.json()) as {
      success?: boolean;
      'error-codes'?: string[];
    };

    if (result.success) {
      res.json({ ok: true, skipped: false });
      return;
    }

    res.status(403).json({
      ok: false,
      skipped: false,
      errorCodes: Array.isArray(result['error-codes']) ? result['error-codes'] : [],
      message: 'ボット検証を通過できませんでした。もう一度お試しください。',
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    res.status(isTimeout ? 504 : 502).json({
      ok: false,
      skipped: false,
      message: isTimeout
        ? 'ボット検証がタイムアウトしました。再度お試しください。'
        : 'ボット検証中にエラーが発生しました。',
    });
  }
});

// Reject unknown API endpoints with JSON 404
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ ok: false, message: 'Not Found' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CSM-Forms server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
