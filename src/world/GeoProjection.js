// Floating-Origin WGS84 & Web Mercator Local Tangent Plane Projection
// Ensures sub-centimeter precision anywhere on Earth without WebGL float32 jitter.
// Three.js coordinate convention:
//   +X = East (meters)
//   +Y = Up / Altitude MSL (meters)
//   +Z = South (meters)  ->  -Z = True North (heading 0 deg faces -Z)

const EARTH_RADIUS = 6378137.0;
const DEG2RAD = Math.PI / 180.0;
const RAD2DEG = 180.0 / Math.PI;

export class GeoProjection {
  constructor(originLat = 35.432, originLon = 138.765) {
    this.setOrigin(originLat, originLon);
  }

  setOrigin(lat, lon) {
    this.originLat = lat;
    this.originLon = lon;
    this.cosLat = Math.max(0.05, Math.cos(lat * DEG2RAD));
    // Local meters per degree at current origin latitude
    this.metersPerDegLat = (Math.PI * EARTH_RADIUS) / 180.0; // ~111,319.49 m
    this.metersPerDegLon = this.metersPerDegLat * this.cosLat;
  }

  // Convert (lat, lon, altMeters) -> Three.js { x, y, z }
  latLonToWorld(lat, lon, alt = 0) {
    let dLon = lon - this.originLon;
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    const dLat = lat - this.originLat;

    return {
      x: dLon * this.metersPerDegLon,
      y: alt,
      z: -dLat * this.metersPerDegLat,
    };
  }

  // Convert Three.js (x, y, z) -> { lat, lon, alt }
  worldToLatLon(x, y, z) {
    const lat = Math.max(-85.0, Math.min(85.0, this.originLat - z / this.metersPerDegLat));
    let lon = this.originLon + x / this.metersPerDegLon;
    if (lon > 180) lon -= 360;
    if (lon < -180) lon += 360;
    return { lat, lon, alt: y };
  }

  // Web Mercator slippy-map tile coordinates
  static latLonToTileFloat(lat, lon, z) {
    const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
    const n = 1 << z;
    const x = ((lon + 180.0) / 360.0) * n;
    const latRad = clampedLat * DEG2RAD;
    const y = ((1.0 - Math.log(Math.tan(latRad) + 1.0 / Math.cos(latRad)) / Math.PI) / 2.0) * n;
    return { x, y };
  }

  static tileToLatLonBounds(tx, ty, z) {
    const n = 1 << z;
    const lonWest = (tx / n) * 360.0 - 180.0;
    const lonEast = ((tx + 1) / n) * 360.0 - 180.0;
    const nNorth = Math.PI - (2.0 * Math.PI * ty) / n;
    const nSouth = Math.PI - (2.0 * Math.PI * (ty + 1)) / n;
    const latNorth = RAD2DEG * Math.atan(0.5 * (Math.exp(nNorth) - Math.exp(-nNorth)));
    const latSouth = RAD2DEG * Math.atan(0.5 * (Math.exp(nSouth) - Math.exp(-nSouth)));
    return { latNorth, latSouth, lonWest, lonEast };
  }

  static tileYToLat(tyFloat, z) {
    const n = 1 << z;
    const arg = Math.PI - (2.0 * Math.PI * tyFloat) / n;
    return RAD2DEG * Math.atan(0.5 * (Math.exp(arg) - Math.exp(-arg)));
  }

  static tileXToLon(txFloat, z) {
    const n = 1 << z;
    return (txFloat / n) * 360.0 - 180.0;
  }
}
