import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import { GeoProjection } from './GeoProjection.js';

// Multiplexed Client Tile Bundle Loader:
// Coalesces up to 24 DEM / Satellite / Hybrid Label requests within an 18ms window into a SINGLE /api/tile-bundle HTTP GET!
// Eliminates HTTP/1.1 connection contention and prevents burst subresource 403 rate-limiting.

const dataUriCache = new Map();
const pendingKeyWaiters = new Map(); // key -> Array<resolve>
let batchTimer = null;
let bundleInFlight = false;
let prewarmPackPromise = null;

async function fetchWithClientTimeout(url, timeoutMs = 4200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

let serverlessStaticMode =
  typeof window !== 'undefined' &&
  (window.location.hostname.endsWith('.github.io') ||
    window.location.hostname.endsWith('.pages.dev') ||
    window.location.hostname.endsWith('.netlify.app') ||
    window.location.hostname.endsWith('.vercel.app'));

function ensurePrewarmPackLoaded() {
  if (serverlessStaticMode) {
    return Promise.resolve();
  }
  if (!prewarmPackPromise) {
    prewarmPackPromise = fetchWithClientTimeout('/api/prewarm-pack', 2500)
      .then((r) => {
        if (r.status === 404) {
          serverlessStaticMode = true;
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((payload) => {
        const tiles = payload?.tiles || {};
        for (const [k, uri] of Object.entries(tiles)) {
          if (uri) dataUriCache.set(k, uri);
        }
      })
      .catch(() => {});
  }
  return prewarmPackPromise;
}

function buildDirectCorsTileUrl(layer, z, x, y) {
  if (layer === 'sat') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  if (layer === 'ref') {
    return `https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`;
  }
  if (layer === 'dem') {
    return `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${z}/${x}/${y}.png`;
  }
  return null;
}

async function fetchSingleTileFallback(key) {
  const [layer, z, x, y] = key.split(':');
  if (!serverlessStaticMode) {
    try {
      const r = await fetchWithClientTimeout(`/api/tiles/${layer}/${z}/${x}/${y}`, 3800);
      if (r.ok && r.headers.get('X-Tile-Fallback') !== '1') {
        const blob = await r.blob();
        return URL.createObjectURL(blob);
      }
      if (r.status === 404) {
        serverlessStaticMode = true;
      }
    } catch {
      // Fallback to direct CORS upstream below
    }
  }
  const directUrl = buildDirectCorsTileUrl(layer, z, x, y);
  if (!directUrl) return null;
  try {
    const r = await fetchWithClientTimeout(directUrl, 4500);
    if (!r.ok) return null;
    const blob = await r.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

let bundleBlockedUntil = 0;

async function fetchBundleWithRetry(chunk, attempt = 0) {
  if (serverlessStaticMode) {
    const directMap = {};
    await Promise.all(
      chunk.map(async (k) => {
        directMap[k] = await fetchSingleTileFallback(k);
      })
    );
    return directMap;
  }
  if (performance.now() < bundleBlockedUntil) return {};
  try {
    const res = await fetchWithClientTimeout(`/api/tile-bundle?keys=${encodeURIComponent(chunk.join(','))}`, 4500);
    if (!res.ok) {
      if (res.status === 404) {
        serverlessStaticMode = true;
        return fetchBundleWithRetry(chunk, attempt);
      }
      if (res.status === 403) {
        bundleBlockedUntil = performance.now() + 15000;
        return {};
      }
      if (attempt < 1) {
        await new Promise((r) => setTimeout(r, 600));
        return fetchBundleWithRetry(chunk, attempt + 1);
      }
      const fallbackMap = {};
      for (const k of chunk) {
        fallbackMap[k] = await fetchSingleTileFallback(k);
      }
      return fallbackMap;
    }
    const payload = await res.json();
    return payload?.tiles || {};
  } catch {
    return {};
  }
}

async function flushTileBatch() {
  batchTimer = null;
  if (bundleInFlight || pendingKeyWaiters.size === 0) return;
  bundleInFlight = true;

  try {
    await ensurePrewarmPackLoaded();

    // Immediately resolve any keys already satisfied by the prewarm pack!
    for (const [k, resolvers] of Array.from(pendingKeyWaiters.entries())) {
      if (dataUriCache.has(k)) {
        const uri = dataUriCache.get(k);
        pendingKeyWaiters.delete(k);
        for (const resolve of resolvers) resolve(uri);
      }
    }

    while (pendingKeyWaiters.size > 0) {
      const allKeys = Array.from(pendingKeyWaiters.keys());
      const chunkSize = serverlessStaticMode ? 10 : 14;
      const chunk = allKeys.slice(0, chunkSize);
      const waitersForChunk = new Map();
      for (const k of chunk) {
        waitersForChunk.set(k, pendingKeyWaiters.get(k) || []);
        pendingKeyWaiters.delete(k);
      }

      const tiles = await fetchBundleWithRetry(chunk);
      for (const [k, resolvers] of waitersForChunk.entries()) {
        const uri = tiles[k] || null;
        if (uri) {
          if (dataUriCache.size >= 900) {
            const first = dataUriCache.keys().next().value;
            const evicted = dataUriCache.get(first);
            if (typeof evicted === 'string' && evicted.startsWith('blob:')) {
              URL.revokeObjectURL(evicted);
            }
            dataUriCache.delete(first);
          }
          dataUriCache.set(k, uri);
        }
        for (const resolve of resolvers) resolve(uri);
      }

      if (pendingKeyWaiters.size > 0) {
        await new Promise((r) => setTimeout(r, serverlessStaticMode ? 45 : 140));
      }
    }
  } finally {
    bundleInFlight = false;
    if (pendingKeyWaiters.size > 0 && !batchTimer) {
      batchTimer = setTimeout(flushTileBatch, 90);
    }
  }
}

export async function fetchBundledTileDataUri(layer, z, x, y) {
  await ensurePrewarmPackLoaded();
  const maxCoord = 1 << z;
  const wrappedX = ((x % maxCoord) + maxCoord) % maxCoord;
  const clampedY = Math.max(0, Math.min(maxCoord - 1, y));
  const key = `${layer}:${z}:${wrappedX}:${clampedY}`;

  if (dataUriCache.has(key)) {
    return dataUriCache.get(key);
  }

  return new Promise((resolve) => {
    const existing = pendingKeyWaiters.get(key);
    if (existing) {
      existing.push(resolve);
    } else {
      pendingKeyWaiters.set(key, [resolve]);
    }

    if (!batchTimer && !bundleInFlight) {
      batchTimer = setTimeout(flushTileBatch, 28);
    }
  });
}

async function decodeDataUriToBitmap(dataUri) {
  if (!dataUri) return null;
  const res = await fetch(dataUri);
  const blob = await res.blob();
  return await createImageBitmap(blob);
}

const MIN_ZOOM = 10;
const DEM_MAX_ZOOM = 12;

export class SatelliteTerrainEngine {
  constructor(renderer, scene, projection, { isSoftwareWebGL = false } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.projection = projection;
    this.isSoftwareWebGL = isSoftwareWebGL;

    this.maxZoom = isSoftwareWebGL ? 13 : 14;
    this.gridSegments = isSoftwareWebGL ? 22 : 40;
    this.rootRadius = isSoftwareWebGL ? 1 : 2; // 3x3 (~90km) on software CPU vs 5x5 (~150km) on hardware GPU
    this.maxAnisotropy = isSoftwareWebGL ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

    this.mapMode = 'satellite'; // 'satellite' | 'hybrid' | 'google3dtiles'
    this.googleApiKey = '';
    this.googleTilesRenderer = null;

    this.terrainGroup = new THREE.Group();
    this.scene.add(this.terrainGroup);

    this.sharedUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.35, -0.85).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4e0) },
      uHorizonColor: { value: new THREE.Color(0x9ec5e8) },
      uCameraPos: { value: new THREE.Vector3() },
      uNightFactor: { value: 0.0 },
    };

    this._initHorizonBaseDisc();

    this.tiles = new Map();
    this.demCache = new Map();
    this.demArrays = new Map();

    this.loadQueue = [];
    this.activeLoads = 0;
    this.maxConcurrentLoads = isSoftwareWebGL ? 6 : 12;

    this._lastQuadtreeUpdatePos = new THREE.Vector3(1e9, 1e9, 1e9);
    this._quadtreeTimer = 0;
    this._stats = { loadedTiles: 0, visibleMeshes: 0, pendingLoads: 0 };
  }

  _initHorizonBaseDisc() {
    const geo = new THREE.CircleGeometry(240000, this.isSoftwareWebGL ? 32 : 64);
    geo.rotateX(-Math.PI / 2);
    this.baseDiscMat = new THREE.MeshStandardMaterial({
      color: 0x1c3d5c,
      roughness: 0.55,
      metalness: 0.1,
    });
    this.baseDiscMat.onBeforeCompile = (shader) => {
      shader.uniforms.uHorizonColor = this.sharedUniforms.uHorizonColor;
      shader.uniforms.uCameraPos = this.sharedUniforms.uCameraPos;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldPosBase;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vWorldPosBase = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uHorizonColor;
         uniform vec3 uCameraPos;
         varying vec3 vWorldPosBase;`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `float distH = length(vWorldPosBase.xz - uCameraPos.xz);
         float haze = 1.0 - exp(-max(0.0, distH - 8000.0) * 0.000032);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonColor, clamp(haze, 0.0, 1.0));
         #include <dithering_fragment>`
      );
    };
    this.baseDisc = new THREE.Mesh(geo, this.baseDiscMat);
    this.baseDisc.position.y = -18;
    this.baseDisc.receiveShadow = false;
    this.scene.add(this.baseDisc);
  }

  setMapMode(mode, googleKey = '') {
    const prevMode = this.mapMode;
    this.mapMode = mode;
    if (googleKey) this.googleApiKey = googleKey.trim();

    if (mode === 'google3dtiles' && this.googleApiKey) {
      this._enableGoogle3DTiles();
      this.terrainGroup.visible = false;
      return;
    }

    this.terrainGroup.visible = true;
    if (this.googleTilesRenderer) {
      this.scene.remove(this.googleTilesRenderer.group);
      this.googleTilesRenderer.dispose();
      this.googleTilesRenderer = null;
    }

    if (prevMode !== mode) {
      this.clearAllTiles();
    }
  }

  _enableGoogle3DTiles() {
    if (this.googleTilesRenderer) {
      this.scene.remove(this.googleTilesRenderer.group);
      this.googleTilesRenderer.dispose();
    }
    const rootUrl = `https://tile.googleapis.com/v1/3dtiles/root.json?key=${encodeURIComponent(this.googleApiKey)}`;
    const tiles = new TilesRenderer(rootUrl);
    tiles.fetchOptions.mode = 'cors';
    tiles.errorTarget = 8;
    this.scene.add(tiles.group);
    this.googleTilesRenderer = tiles;
  }

  clearAllTiles() {
    this.loadQueue.length = 0;
    for (const node of this.tiles.values()) {
      this._disposeNode(node);
    }
    this.tiles.clear();
    this._lastQuadtreeUpdatePos.set(1e9, 1e9, 1e9);
  }

  _disposeNode(node) {
    node.disposed = true;
    if (node.mesh) {
      this.terrainGroup.remove(node.mesh);
      node.mesh.geometry.dispose();
      if (node.mesh.material.map) node.mesh.material.map.dispose();
      node.mesh.material.dispose();
      node.mesh = null;
    }
  }

  rebuildForNewOrigin() {
    for (const node of this.tiles.values()) {
      if (node.ready && node.mesh && node.demInfo) {
        const newGeo = this._buildTileGeometry(node.z, node.x, node.y, node.demInfo);
        node.mesh.geometry.dispose();
        node.mesh.geometry = newGeo;
      }
    }
    this._lastQuadtreeUpdatePos.set(1e9, 1e9, 1e9);
  }

  getGroundElevationAt(lat, lon) {
    for (let z = DEM_MAX_ZOOM; z >= MIN_ZOOM; z--) {
      const tf = GeoProjection.latLonToTileFloat(lat, lon, z);
      const tx = Math.floor(tf.x);
      const ty = Math.floor(tf.y);
      const key = `${z}/${tx}/${ty}`;
      const arr = this.demArrays.get(key);
      if (arr) {
        const u = tf.x - tx;
        const v = tf.y - ty;
        return this._sampleDemBilinear(arr, u, v);
      }
    }
    return 0;
  }

  _sampleDemBilinear(arr, u, v) {
    const fx = Math.max(0, Math.min(255, u * 255));
    const fy = Math.max(0, Math.min(255, v * 255));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(255, x0 + 1);
    const y1 = Math.min(255, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;

    const h00 = arr[y0 * 256 + x0];
    const h10 = arr[y0 * 256 + x1];
    const h01 = arr[y1 * 256 + x0];
    const h11 = arr[y1 * 256 + x1];

    const top = h00 + (h10 - h00) * tx;
    const bot = h01 + (h11 - h01) * tx;
    return top + (bot - top) * ty;
  }

  async _fetchDemArray(z, x, y) {
    const maxCoord = 1 << z;
    const wrappedX = ((x % maxCoord) + maxCoord) % maxCoord;
    const clampedY = Math.max(0, Math.min(maxCoord - 1, y));
    const key = `${z}/${wrappedX}/${clampedY}`;

    if (this.demCache.has(key)) return this.demCache.get(key);

    const promise = (async () => {
      try {
        const dataUri = await fetchBundledTileDataUri('dem', z, wrappedX, clampedY);
        const bitmap = await decodeDataUriToBitmap(dataUri);
        if (!bitmap) throw new Error('DEM unavailable');

        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bitmap, 0, 0, 256, 256);
        bitmap.close();

        const imgData = ctx.getImageData(0, 0, 256, 256).data;
        const heights = new Float32Array(256 * 256);
        for (let i = 0; i < 65536; i++) {
          const r = imgData[i * 4];
          const g = imgData[i * 4 + 1];
          const b = imgData[i * 4 + 2];
          let h = r * 256.0 + g + b / 256.0 - 32768.0;
          if (!Number.isFinite(h) || h < -450 || h > 9000) h = 0;
          heights[i] = h;
        }
        this.demArrays.set(key, heights);
        return heights;
      } catch {
        const flat = new Float32Array(256 * 256);
        this.demArrays.set(key, flat);
        return flat;
      }
    })();

    if (this.demCache.size > 260) {
      const oldest = this.demCache.keys().next().value;
      this.demCache.delete(oldest);
      this.demArrays.delete(oldest);
    }
    this.demCache.set(key, promise);
    return promise;
  }

  async _getDemInfoForTile(z, x, y) {
    if (z <= DEM_MAX_ZOOM) {
      const arr = await this._fetchDemArray(z, x, y);
      return { arr, uOffset: 0, vOffset: 0, uvScale: 1.0 };
    }
    const shift = z - DEM_MAX_ZOOM;
    const factor = 1 << shift;
    const parentX = Math.floor(x / factor);
    const parentY = Math.floor(y / factor);
    const arr = await this._fetchDemArray(DEM_MAX_ZOOM, parentX, parentY);
    const uOffset = (x - parentX * factor) / factor;
    const vOffset = (y - parentY * factor) / factor;
    return { arr, uOffset, vOffset, uvScale: 1.0 / factor };
  }

  async _loadTileTexture(z, x, y) {
    const maxCoord = 1 << z;
    const wrappedX = ((x % maxCoord) + maxCoord) % maxCoord;
    const clampedY = Math.max(0, Math.min(maxCoord - 1, y));

    const satUri = await fetchBundledTileDataUri('sat', z, wrappedX, clampedY);
    const satBitmap = await decodeDataUriToBitmap(satUri);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    if (satBitmap) {
      ctx.drawImage(satBitmap, 0, 0, 256, 256);
      satBitmap.close();
    } else if (z > MIN_ZOOM) {
      throw new Error('Child satellite tile unavailable; keep parent LOD visible');
    } else {
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#0f2c47');
      grad.addColorStop(1, '#143859');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    }

    if (this.mapMode === 'hybrid' && z >= 11) {
      const [roadsUri, labelsUri] = await Promise.all([
        z >= 12 ? fetchBundledTileDataUri('roads', z, wrappedX, clampedY) : Promise.resolve(null),
        fetchBundledTileDataUri('labels', z, wrappedX, clampedY),
      ]);
      const [roadsBmp, labelsBmp] = await Promise.all([
        decodeDataUriToBitmap(roadsUri).catch(() => null),
        decodeDataUriToBitmap(labelsUri).catch(() => null),
      ]);
      if (roadsBmp) {
        ctx.globalAlpha = 0.72;
        ctx.drawImage(roadsBmp, 0, 0, 256, 256);
        roadsBmp.close();
      }
      if (labelsBmp) {
        ctx.globalAlpha = 0.96;
        ctx.drawImage(labelsBmp, 0, 0, 256, 256);
        labelsBmp.close();
      }
      ctx.globalAlpha = 1.0;
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAnisotropy;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.minFilter = this.isSoftwareWebGL ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = !this.isSoftwareWebGL;
    return texture;
  }

  _buildTileGeometry(z, tx, ty, demInfo) {
    const S = this.gridSegments;
    const rowStride = S + 3;
    const vertCount = rowStride * rowStride;

    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const elevations = new Float32Array(vertCount);
    const slopes = new Float32Array(vertCount);

    const { arr, uOffset, vOffset, uvScale } = demInfo;
    const skirtDrop = 185.0 * Math.pow(1.4, this.maxZoom - z);

    for (let gy = -1; gy <= S + 1; gy++) {
      const clampedGy = Math.max(0, Math.min(S, gy));
      const vLocal = clampedGy / S;
      const lat = GeoProjection.tileYToLat(ty + vLocal, z);

      for (let gx = -1; gx <= S + 1; gx++) {
        const clampedGx = Math.max(0, Math.min(S, gx));
        const uLocal = clampedGx / S;
        const lon = GeoProjection.tileXToLon(tx + uLocal, z);

        const isSkirt = gx < 0 || gx > S || gy < 0 || gy > S;
        const demU = uOffset + uLocal * uvScale;
        const demV = vOffset + vLocal * uvScale;
        const h = Math.max(0.0, this._sampleDemBilinear(arr, demU, demV));

        const world = this.projection.latLonToWorld(lat, lon, isSkirt ? Math.min(-45.0, h - skirtDrop) : h);
        const idx = (gy + 1) * rowStride + (gx + 1);

        positions[idx * 3] = world.x;
        positions[idx * 3 + 1] = world.y;
        positions[idx * 3 + 2] = world.z;

        uvs[idx * 2] = uLocal;
        uvs[idx * 2 + 1] = 1.0 - vLocal;
        elevations[idx] = h;
      }
    }

    const vL = new THREE.Vector3();
    const vR = new THREE.Vector3();
    const vD = new THREE.Vector3();
    const vU = new THREE.Vector3();
    const dxVec = new THREE.Vector3();
    const dzVec = new THREE.Vector3();
    const norm = new THREE.Vector3();

    for (let gy = 0; gy <= S; gy++) {
      for (let gx = 0; gx <= S; gx++) {
        const idx = (gy + 1) * rowStride + (gx + 1);
        const idxL = (gy + 1) * rowStride + Math.max(1, gx);
        const idxR = (gy + 1) * rowStride + Math.min(S + 1, gx + 2);
        const idxU = Math.max(1, gy) * rowStride + (gx + 1);
        const idxD = Math.min(S + 1, gy + 2) * rowStride + (gx + 1);

        vL.fromArray(positions, idxL * 3);
        vR.fromArray(positions, idxR * 3);
        vU.fromArray(positions, idxU * 3);
        vD.fromArray(positions, idxD * 3);

        dxVec.subVectors(vR, vL);
        if (gx === 0 || gx === S) dxVec.multiplyScalar(2.0);
        dzVec.subVectors(vD, vU);
        if (gy === 0 || gy === S) dzVec.multiplyScalar(2.0);

        norm.crossVectors(dzVec, dxVec).normalize();
        if (norm.y < 0) norm.negate();

        normals[idx * 3] = norm.x;
        normals[idx * 3 + 1] = norm.y;
        normals[idx * 3 + 2] = norm.z;
        slopes[idx] = 1.0 - Math.max(0.0, Math.min(1.0, norm.y));
      }
    }

    for (let gy = -1; gy <= S + 1; gy++) {
      for (let gx = -1; gx <= S + 1; gx++) {
        if (gx >= 0 && gx <= S && gy >= 0 && gy <= S) continue;
        const idx = (gy + 1) * rowStride + (gx + 1);
        const cIdx = (Math.max(0, Math.min(S, gy)) + 1) * rowStride + (Math.max(0, Math.min(S, gx)) + 1);
        normals[idx * 3] = normals[cIdx * 3];
        normals[idx * 3 + 1] = normals[cIdx * 3 + 1];
        normals[idx * 3 + 2] = normals[cIdx * 3 + 2];
        slopes[idx] = slopes[cIdx];
      }
    }

    const quadCount = (rowStride - 1) * (rowStride - 1);
    const indices = new Uint32Array(quadCount * 6);
    let ptr = 0;
    for (let r = 0; r < rowStride - 1; r++) {
      for (let c = 0; c < rowStride - 1; c++) {
        const a = r * rowStride + c;
        const b = a + 1;
        const d = (r + 1) * rowStride + c;
        const e = d + 1;

        indices[ptr++] = a;
        indices[ptr++] = d;
        indices[ptr++] = b;
        indices[ptr++] = b;
        indices[ptr++] = d;
        indices[ptr++] = e;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('aElevation', new THREE.BufferAttribute(elevations, 1));
    geometry.setAttribute('aSlope', new THREE.BufferAttribute(slopes, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }

  _createTileMaterial(texture) {
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.85,
      metalness: 0.04,
    });

    mat.customProgramCacheKey = () => 'skywalk-terrain-pbr-v4';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.sharedUniforms.uTime;
      shader.uniforms.uSunDir = this.sharedUniforms.uSunDir;
      shader.uniforms.uSunColor = this.sharedUniforms.uSunColor;
      shader.uniforms.uHorizonColor = this.sharedUniforms.uHorizonColor;
      shader.uniforms.uCameraPos = this.sharedUniforms.uCameraPos;
      shader.uniforms.uNightFactor = this.sharedUniforms.uNightFactor;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute float aElevation;
           attribute float aSlope;
           varying float vElevation;
           varying float vSlope;
           varying vec3 vWorldPos;`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vElevation = aElevation;
           vSlope = aSlope;
           vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           uniform vec3 uSunDir;
           uniform vec3 uSunColor;
           uniform vec3 uHorizonColor;
           uniform vec3 uCameraPos;
           uniform float uNightFactor;
           varying float vElevation;
           varying float vSlope;
           varying vec3 vWorldPos;

           float hash21(vec2 p) {
             p = fract(p * vec2(123.34, 456.21));
             p += dot(p, p + 45.32);
             return fract(p.x * p.y);
           }

           float vnoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             vec2 u = f * f * (3.0 - 2.0 * f);
             float a = hash21(i);
             float b = hash21(i + vec2(1.0, 0.0));
             float c = hash21(i + vec2(0.0, 1.0));
             float d = hash21(i + vec2(1.0, 1.0));
             return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
           }

           float fbm2(vec2 p) {
             return vnoise(p) * 0.65 + vnoise(p * 2.13 + vec2(17.1, 31.7)) * 0.35;
           }`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           // Filmic Satellite De-Haze & Natural Chroma Mastering (eliminates washed-out orbital blue haze!)
           float rawLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
           vec3 dehazed = max(vec3(0.0), (diffuseColor.rgb - vec3(0.018, 0.024, 0.036)) * 1.08);
           float dehazeLum = dot(dehazed, vec3(0.299, 0.587, 0.114));
           diffuseColor.rgb = clamp(mix(vec3(dehazeLum), dehazed, 1.24), 0.0, 1.0);

           // Crisp Alpine Snowcap Brilliance above 2,300m (Mt. Fuji, Matterhorn, Everest)
           float snowMask = smoothstep(2150.0, 2950.0, vElevation) * smoothstep(0.34, 0.62, rawLum) * (1.0 - smoothstep(0.45, 0.78, vSlope));
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.0), snowMask * 0.42);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           vec3 satCol = diffuseColor.rgb;
           float lum = dot(satCol, vec3(0.299, 0.587, 0.114));

           float isSeaLevel = 1.0 - smoothstep(0.6, 3.2, vElevation);
           float notConcreteOrSand = 1.0 - smoothstep(0.26, 0.44, satCol.r);
           float waterChroma = smoothstep(-0.015, 0.045, max(satCol.b, satCol.g * 0.94) - satCol.r * 1.08);
           float flatMask = 1.0 - smoothstep(0.018, 0.065, vSlope);
           float lakeMask = flatMask * waterChroma * (1.0 - smoothstep(0.34, 0.54, lum));
           float oceanMask = isSeaLevel * flatMask * max(waterChroma, notConcreteOrSand * 0.85);
           float vWaterMask = clamp(max(oceanMask, lakeMask), 0.0, 1.0);

           roughnessFactor = mix(clamp(0.88 - vSlope * 0.22, 0.52, 0.92), 0.08, vWaterMask);`
        )
        .replace(
          '#include <dithering_fragment>',
          `vec3 viewVec = normalize(uCameraPos - vWorldPos);
           float distCam = length(uCameraPos - vWorldPos);
           vec3 sunDirN = normalize(uSunDir);

           // 1. Drifting Volumetric Cumulus Cloud Shadows across Mountains, Forests & Cities!
           vec2 cloudUv = vWorldPos.xz * 0.00019 + vec2(uTime * 0.0038, uTime * 0.0021);
           float cloudDapple = smoothstep(0.48, 0.77, fbm2(cloudUv));
           gl_FragColor.rgb *= mix(1.0, 0.62, cloudDapple * 0.68 * (1.0 - uNightFactor));

           // 2. World-Space Sub-Texel Micro-Relief Crags & Forest Canopy Detail (view-invariant, zero shimmer!)
           if (vWaterMask < 0.2 && distCam < 22000.0) {
             float mScale = 0.038;
             float h0 = vnoise(vWorldPos.xz * mScale);
             float hx = vnoise((vWorldPos.xz + vec2(4.2, 0.0)) * mScale);
             float hz = vnoise((vWorldPos.xz + vec2(0.0, 4.2)) * mScale);
             vec3 microGrad = vec3(h0 - hx, 0.0, h0 - hz) * (0.38 + vSlope * 1.75);
             float microLit = dot(microGrad, sunDirN);
             float nearFade = 1.0 - smoothstep(4500.0, 21000.0, distCam);
             gl_FragColor.rgb *= 1.0 + clamp(microLit, -0.24, 0.28) * nearFade * (1.0 - uNightFactor * 0.8);
           }

           // 3. Next-Gen PBR Ocean, Turquoise Lagoons, Shoreline Surf Foam & Solar Glitter Path!
           if (vWaterMask > 0.05) {
             vec2 wp1 = vWorldPos.xz * 0.019 + vec2(uTime * 0.38, -uTime * 0.24);
             vec2 wp2 = vWorldPos.xz * 0.056 + vec2(-uTime * 0.52, uTime * 0.34);
             vec2 wp3 = vWorldPos.xz * 0.135 + vec2(uTime * 0.74, uTime * 0.61);
             float w1 = sin(wp1.x) * cos(wp1.y);
             float w2 = sin(wp2.x + wp2.y) * 0.55;
             float w3 = cos(wp3.x - wp3.y) * 0.28;
             vec3 waveN = normalize(vec3((w1 + w2 + w3) * 0.072, 1.0, (w1 - w2 + w3) * 0.072));

             // Deep sapphire ocean + coastal turquoise reef richness
             float shallowCoast = (1.0 - smoothstep(0.05, 2.2, vElevation)) * isSeaLevel;
             vec3 deepSeaTint = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.76, 0.96, 1.16) + vec3(0.0, 0.025, 0.055), 0.45 * (1.0 - uNightFactor));
             vec3 reefTint = deepSeaTint + vec3(0.0, 0.075, 0.085) * shallowCoast * (1.0 - uNightFactor);
             gl_FragColor.rgb = mix(gl_FragColor.rgb, reefTint, vWaterMask);

             // Subtle animated shoreline whitecap surf foam where elevation meets land (0.2m .. 1.45m)
             float shoreBand = smoothstep(0.15, 0.65, vElevation) * (1.0 - smoothstep(0.65, 1.55, vElevation));
             float surfWave = smoothstep(0.35, 0.88, sin(vElevation * 8.0 - uTime * 2.1 + vnoise(vWorldPos.xz * 0.05) * 3.0));
             gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.92, 0.96, 1.0) * (1.0 - uNightFactor * 0.75), shoreBand * surfWave * vWaterMask * 0.55);

             vec3 halfV = normalize(sunDirN + viewVec);
             float spec = pow(max(dot(waveN, halfV), 0.0), 240.0);
             float midSpec = pow(max(dot(waveN, halfV), 0.0), 42.0);
             float fresnel = pow(1.0 - max(dot(waveN, viewVec), 0.0), 4.2);

             vec3 glint = uSunColor * (spec * 2.35 + midSpec * 0.28) * (1.0 - uNightFactor * 0.84) * (1.0 - cloudDapple * 0.55);
             gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonColor * 0.78, fresnel * 0.44 * vWaterMask);
             gl_FragColor.rgb += glint * vWaterMask;
           }

           // 4. Night Metropolitan Highway & City Block Illumination
           if (uNightFactor > 0.02 && vWaterMask < 0.25 && vSlope < 0.14 && vElevation < 2600.0) {
             float urbanCandidate = smoothstep(0.06, 0.34, lum) * (1.0 - smoothstep(0.58, 0.82, lum));
             float notDenseForest = smoothstep(0.0, 0.08, satCol.r - satCol.g * 0.82);
             vec2 blockCell = floor(vWorldPos.xz * 0.022);
             float citySpark = hash21(blockCell);
             float fineSpark = hash21(floor(vWorldPos.xz * 0.085));
             float streetGrid = step(0.84, fract(vWorldPos.x * 0.0085)) + step(0.84, fract(vWorldPos.z * 0.0085));
             float lightIntensity = urbanCandidate * (0.35 + 0.65 * notDenseForest) *
               (smoothstep(0.5, 0.96, citySpark) * 0.85 + min(1.0, streetGrid) * fineSpark * 0.48);
             vec3 sodiumGold = vec3(1.0, 0.72, 0.34);
             vec3 coolLed = vec3(0.75, 0.88, 1.0);
             vec3 cityCol = mix(sodiumGold, coolLed, step(0.74, fineSpark));
             gl_FragColor.rgb += cityCol * lightIntensity * uNightFactor * 1.45;
           }

           // 5. Physical Rayleigh Aerial Perspective Horizon Blend
           float hazeDist = max(0.0, distCam - 2400.0);
           float hazeAmount = 1.0 - exp(-hazeDist * 0.000022);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizonColor, clamp(hazeAmount, 0.0, 0.96));

           #include <dithering_fragment>`
        );
    };

    return mat;
  }

  _ensureNode(z, x, y) {
    const key = `${z}/${x}/${y}`;
    let node = this.tiles.get(key);
    if (!node) {
      node = {
        key,
        z,
        x,
        y,
        ready: false,
        loading: false,
        disposed: false,
        mesh: null,
        demInfo: null,
        lastUsedFrame: 0,
        retryAfter: 0,
      };
      this.tiles.set(key, node);
    }
    if (!node.ready && !node.loading && performance.now() >= node.retryAfter) {
      node.loading = true;
      this.loadQueue.push(node);
    }
    return node;
  }

  _processLoadQueue() {
    if (!this._readyBuildQueue) this._readyBuildQueue = [];

    // Budget GPU geometry + texture upload to at most 2 tiles per animation frame (silky 60 FPS, zero hitches!)
    let builtThisFrame = 0;
    while (this._readyBuildQueue.length > 0 && builtThisFrame < 2) {
      const item = this._readyBuildQueue.shift();
      const { node, demInfo, texture } = item;
      if (node.disposed) {
        texture.dispose();
        continue;
      }
      node.demInfo = demInfo;
      const geo = this._buildTileGeometry(node.z, node.x, node.y, demInfo);
      const mat = this._createTileMaterial(texture);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = !this.isSoftwareWebGL && node.z >= 13;
      mesh.visible = false;
      this.terrainGroup.add(mesh);

      node.mesh = mesh;
      node.ready = true;
      node.loading = false;
      this._lastQuadtreeUpdatePos.set(1e9, 1e9, 1e9);
      builtThisFrame++;
    }

    if (this.activeLoads >= this.maxConcurrentLoads || this.loadQueue.length === 0) return;

    this.loadQueue.sort((a, b) => a.priority - b.priority);

    while (this.activeLoads < this.maxConcurrentLoads && this.loadQueue.length > 0) {
      const node = this.loadQueue.shift();
      if (node.disposed) continue;
      this.activeLoads++;

      Promise.all([
        this._getDemInfoForTile(node.z, node.x, node.y),
        this._loadTileTexture(node.z, node.x, node.y),
      ])
        .then(([demInfo, texture]) => {
          if (node.disposed) {
            texture.dispose();
            return;
          }
          this._readyBuildQueue.push({ node, demInfo, texture });
        })
        .catch(() => {
          node.loading = false;
          node.retryAfter = performance.now() + 5000;
        })
        .finally(() => {
          this.activeLoads--;
        });
    }
  }

  _tileDistanceToPoint(z, tx, ty, worldPos) {
    const bounds = GeoProjection.tileToLatLonBounds(tx, ty, z);
    const nw = this.projection.latLonToWorld(bounds.latNorth, bounds.lonWest, 0);
    const se = this.projection.latLonToWorld(bounds.latSouth, bounds.lonEast, 0);

    const minX = Math.min(nw.x, se.x);
    const maxX = Math.max(nw.x, se.x);
    const minZ = Math.min(nw.z, se.z);
    const maxZ = Math.max(nw.z, se.z);

    const dx = worldPos.x < minX ? minX - worldPos.x : worldPos.x > maxX ? worldPos.x - maxX : 0;
    const dz = worldPos.z < minZ ? minZ - worldPos.z : worldPos.z > maxZ ? worldPos.z - maxZ : 0;
    return Math.hypot(dx, dz);
  }

  _shouldSubdivide(z, dist2D, altitudeAGL) {
    if (z >= this.maxZoom) return false;
    const scale = this.isSoftwareWebGL ? 0.65 : 1.0;
    if (z === 10) return dist2D < 26000 * scale;
    if (z === 11) return dist2D < 14500 * scale;
    if (z === 12) return dist2D < 7800 * scale && altitudeAGL < 9500;
    if (z === 13) return dist2D < 3400 * scale && altitudeAGL < 3800;
    return false;
  }

  _traverseQuadtree(z, tx, ty, focusPos, altitudeAGL, frameId, visibleSet) {
    const node = this._ensureNode(z, tx, ty);
    node.lastUsedFrame = frameId;

    const dist = this._tileDistanceToPoint(z, tx, ty, focusPos);
    node.priority = (z === MIN_ZOOM ? 0 : 2000 * (z - MIN_ZOOM)) + dist;

    if (this._shouldSubdivide(z, dist, altitudeAGL)) {
      const c0 = this._ensureNode(z + 1, tx * 2, ty * 2);
      const c1 = this._ensureNode(z + 1, tx * 2 + 1, ty * 2);
      const c2 = this._ensureNode(z + 1, tx * 2, ty * 2 + 1);
      const c3 = this._ensureNode(z + 1, tx * 2 + 1, ty * 2 + 1);
      c0.lastUsedFrame = frameId;
      c1.lastUsedFrame = frameId;
      c2.lastUsedFrame = frameId;
      c3.lastUsedFrame = frameId;

      const children = [
        [tx * 2, ty * 2, c0],
        [tx * 2 + 1, ty * 2, c1],
        [tx * 2, ty * 2 + 1, c2],
        [tx * 2 + 1, ty * 2 + 1, c3],
      ];

      for (const [cx, cy, cn] of children) {
        cn.priority = 2000 * (z + 1 - MIN_ZOOM) + this._tileDistanceToPoint(z + 1, cx, cy, focusPos);
      }

      if (c0.ready && c1.ready && c2.ready && c3.ready) {
        for (const [cx, cy] of children) {
          this._traverseQuadtree(z + 1, cx, cy, focusPos, altitudeAGL, frameId, visibleSet);
        }
        return;
      }
    }

    if (node.ready && node.mesh) {
      visibleSet.add(node);
    }
  }

  update(aircraftPos, cameraPos, atmosphere, dt, frameId) {
    this.sharedUniforms.uTime.value += dt;
    this.sharedUniforms.uSunDir.value.copy(atmosphere.sunDirection);
    this.sharedUniforms.uSunColor.value.copy(atmosphere.sunColor);
    this.sharedUniforms.uHorizonColor.value.copy(atmosphere.horizonColor);
    this.sharedUniforms.uCameraPos.value.copy(cameraPos);
    this.sharedUniforms.uNightFactor.value = atmosphere.nightFactor;

    this.baseDisc.position.x = aircraftPos.x;
    this.baseDisc.position.z = aircraftPos.z;

    if (this.mapMode === 'google3dtiles' && this.googleTilesRenderer) {
      this.googleTilesRenderer.update();
      return;
    }

    this._quadtreeTimer += dt;
    const movedDist = aircraftPos.distanceTo(this._lastQuadtreeUpdatePos);

    if (movedDist > 120 || this._quadtreeTimer > 0.35) {
      this._lastQuadtreeUpdatePos.copy(aircraftPos);
      this._quadtreeTimer = 0;

      const geo = this.projection.worldToLatLon(aircraftPos.x, aircraftPos.y, aircraftPos.z);
      const groundH = this.getGroundElevationAt(geo.lat, geo.lon);
      const altitudeAGL = Math.max(0, aircraftPos.y - groundH);

      const rootTile = GeoProjection.latLonToTileFloat(geo.lat, geo.lon, MIN_ZOOM);
      const centerTx = Math.floor(rootTile.x);
      const centerTy = Math.floor(rootTile.y);
      const maxRoot = 1 << MIN_ZOOM;

      const visibleSet = new Set();
      const radius = this.rootRadius;
      for (let dy = -radius; dy <= radius; dy++) {
        const ty = centerTy + dy;
        if (ty < 0 || ty >= maxRoot) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const tx = (((centerTx + dx) % maxRoot) + maxRoot) % maxRoot;
          this._traverseQuadtree(MIN_ZOOM, tx, ty, aircraftPos, altitudeAGL, frameId, visibleSet);
        }
      }

      let visibleCount = 0;
      for (const node of this.tiles.values()) {
        if (node.mesh) {
          const vis = visibleSet.has(node);
          node.mesh.visible = vis;
          if (vis) visibleCount++;
        }
      }

      if (this.tiles.size > 240) {
        const unused = [];
        for (const node of this.tiles.values()) {
          if (!visibleSet.has(node) && !node.loading && frameId - node.lastUsedFrame > 180) {
            unused.push(node);
          }
        }
        unused.sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
        const toRemove = Math.min(unused.length, this.tiles.size - 190);
        for (let i = 0; i < toRemove; i++) {
          this.tiles.delete(unused[i].key);
          this._disposeNode(unused[i]);
        }
      }

      this._stats.loadedTiles = this.tiles.size;
      this._stats.visibleMeshes = visibleCount;
      this._stats.pendingLoads = this.loadQueue.length + this.activeLoads;
    }

    this._processLoadQueue();
  }
}
