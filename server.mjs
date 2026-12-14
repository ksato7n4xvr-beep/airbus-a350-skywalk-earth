import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 3000);

// Prevent transient socket resets or aborted streams from ever terminating the server process
process.on('uncaughtException', (err) => {
  console.error('[server] uncaughtException (recovered):', err?.message || err);
});
process.on('unhandledRejection', (err) => {
  console.error('[server] unhandledRejection (recovered):', err?.message || err);
});

const MAX_CACHE_ENTRIES = 1400;
const tileCache = new Map();
const inflightRequests = new Map();

function cacheSet(key, value) {
  if (tileCache.has(key)) tileCache.delete(key);
  else if (tileCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = tileCache.keys().next().value;
    tileCache.delete(oldestKey);
  }
  tileCache.set(key, value);
}

function cacheGet(key) {
  const item = tileCache.get(key);
  if (!item) return null;
  tileCache.delete(key);
  tileCache.set(key, item);
  return item;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function buildTileUpstreamUrl(layer, z, x, y) {
  switch (layer) {
    case 'sat':
      return `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    case 'sat_alt':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    case 'dem':
      return `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
    case 'labels':
      return `https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`;
    case 'roads':
      return `https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${z}/${y}/${x}`;
    default:
      return null;
  }
}

let activeUpstreamCount = 0;
const upstreamWaiters = [];

async function withUpstreamSlot(fn) {
  if (activeUpstreamCount >= 10) {
    await new Promise((resolve) => upstreamWaiters.push(resolve));
  }
  activeUpstreamCount++;
  try {
    return await fn();
  } finally {
    activeUpstreamCount--;
    const next = upstreamWaiters.shift();
    if (next) next();
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 5500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function getOrFetchTile(layer, zRaw, xRaw, yRaw) {
  const z = Math.max(0, Math.min(18, Number(zRaw)));
  const maxCoord = 1 << z;
  const x = ((Number(xRaw) % maxCoord) + maxCoord) % maxCoord;
  const y = Math.max(0, Math.min(maxCoord - 1, Number(yRaw)));
  const cacheKey = `${layer}:${z}:${x}:${y}`;

  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  if (inflightRequests.has(cacheKey)) {
    return inflightRequests.get(cacheKey);
  }

  const upstreamUrl = buildTileUpstreamUrl(layer, z, x, y);
  if (!upstreamUrl) return null;

  const promise = withUpstreamSlot(async () => {
    try {
      let upstreamRes = await fetchWithTimeout(upstreamUrl);
      if (!upstreamRes.ok && layer === 'sat') {
        upstreamRes = await fetchWithTimeout(buildTileUpstreamUrl('sat_alt', z, x, y));
      }
      if (!upstreamRes.ok) return null;

      const arrayBuf = await upstreamRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const contentType = upstreamRes.headers.get('content-type') || (layer === 'sat' ? 'image/jpeg' : 'image/png');
      const dataUri = `data:${contentType};base64,${buffer.toString('base64')}`;

      const entry = { buffer, contentType, dataUri };
      cacheSet(cacheKey, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inflightRequests.delete(cacheKey);
    }
  });

  inflightRequests.set(cacheKey, promise);
  return promise;
}

const TRANSPARENT_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

const prewarmedKeys = new Set();

const server = http.createServer(async (req, res) => {
  res.on('error', () => {});
  req.on('error', () => {});

  try {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // Non-blocking Instant Prewarm Pack: immediately returns whatever root tiles are already in RAM (< 2ms, never blocks!)
    if (pathname === '/api/prewarm-pack') {
      const tiles = {};
      for (const k of prewarmedKeys) {
        const entry = tileCache.get(k);
        if (entry?.dataUri) tiles[k] = entry.dataUri;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(JSON.stringify({ tiles }));
      return;
    }

    // Multiplexed Tile Bundle Endpoint: GET or POST /api/tile-bundle
    if (pathname === '/api/tile-bundle') {
      let rawKeys = [];
      if (req.method === 'POST') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (Array.isArray(parsed?.keys)) rawKeys = parsed.keys.slice(0, 32);
        } catch {
          rawKeys = [];
        }
      } else {
        rawKeys = (parsedUrl.searchParams.get('keys') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 32);
      }

      const tiles = {};
      await Promise.all(
        rawKeys.map(async (k) => {
          const parts = String(k).split(':');
          if (parts.length !== 4) return;
          const [layer, z, x, y] = parts;
          const entry = await getOrFetchTile(layer, z, x, y);
          tiles[k] = entry ? entry.dataUri : null;
        })
      );

      if (!res.writableEnded) {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
        });
        res.end(JSON.stringify({ tiles }));
      }
      return;
    }

    // Single Tile Proxy: /api/tiles/:layer/:z/:x/:y
    const tileMatch = pathname.match(/^\/api\/tiles\/([a-z_]+)\/(\d+)\/(\d+)\/(\d+)(?:\.[a-z]+)?$/);
    if (tileMatch) {
      const [, layer, zStr, xStr, yStr] = tileMatch;
      const entry = await getOrFetchTile(layer, zStr, xStr, yStr);
      if (res.writableEnded) return;
      if (entry) {
        res.writeHead(200, {
          'Content-Type': entry.contentType,
          'Cache-Control': 'public, max-age=86400',
        });
        res.end(entry.buffer);
      } else {
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=300',
          'X-Tile-Fallback': '1',
        });
        res.end(TRANSPARENT_1X1_PNG);
      }
      return;
    }

    // Worldwide Place Search Proxy: /api/geocode?q=...
    if (pathname === '/api/geocode') {
      const q = (parsedUrl.searchParams.get('q') || '').trim();
      if (!q) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('[]');
        return;
      }
      try {
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=6&accept-language=ja,en&q=${encodeURIComponent(q)}`;
        const nomRes = await fetchWithTimeout(
          nomUrl,
          {
            headers: {
              'User-Agent': 'AirbusSkywalkEarthSim/1.0 (Educational 3D Flight Simulator)',
            },
          },
          5500
        );
        const data = nomRes.ok ? await nomRes.json() : [];
        const results = Array.isArray(data)
          ? data.map((item) => ({
              name: item.display_name,
              shortName: (item.name || item.display_name.split(',')[0] || q).trim(),
              lat: Number(item.lat),
              lon: Number(item.lon),
              type: item.type || item.class || 'place',
            }))
          : [];
        if (!res.writableEnded) {
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=3600',
          });
          res.end(JSON.stringify(results));
        }
      } catch {
        if (!res.writableEnded) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('[]');
        }
      }
      return;
    }

    if (pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, cachedTiles: tileCache.size }));
      return;
    }

    // Static Asset Serving from dist/ using error-safe stream.pipeline
    let safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    if (safePath === '/' || safePath === '') safePath = '/index.html';
    let filePath = path.join(DIST_DIR, safePath);

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    if (!fs.existsSync(filePath)) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Build in progress...');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    });
    pipeline(fs.createReadStream(filePath), res, () => {});
  } catch {
    if (!res.writableEnded) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Internal server error');
    }
  }
});

async function prewarmFeaturedDestinations() {
  const spots = [
    [35.432, 138.765], // Mt. Fuji
    [35.612, 139.778], // Tokyo Bay
    [-16.535, -151.705], // Bora Bora
    [46.015, 7.715], // Matterhorn
    [40.675, -74.038], // Manhattan
    [36.058, -112.142], // Grand Canyon
    [48.845, 2.275], // Paris
    [25.132, 55.105], // Dubai
  ];
  for (const [lat, lon] of spots) {
    const z = 10;
    const n = 1 << z;
    const cx = Math.floor(((lon + 180) / 360) * n);
    const latRad = (lat * Math.PI) / 180;
    const cy = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    const jobs = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const wx = (((cx + dx) % n) + n) % n;
        const wy = Math.max(0, Math.min(n - 1, cy + dy));
        prewarmedKeys.add(`sat:${z}:${wx}:${wy}`);
        prewarmedKeys.add(`dem:${z}:${wx}:${wy}`);
        jobs.push(getOrFetchTile('sat', z, wx, wy));
        jobs.push(getOrFetchTile('dem', z, wx, wy));
      }
    }
    await Promise.all(jobs);
  }
}

server.on('error', (err) => {
  console.error('[server] HTTP server error:', err?.message || err);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Airbus Skywalk 3D Earth Flight Simulator running at http://localhost:${PORT}`);
  prewarmFeaturedDestinations().catch(() => {});
});
