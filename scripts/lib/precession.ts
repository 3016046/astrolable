/**
 * Precession: converting sky coordinates between the years 1875 and 2000.
 *
 * Why we need this
 * ----------------
 * Earth's axis slowly wobbles (one full circle every ~26 000 years), so the
 * RA/Dec grid drifts across the stars. In 1930 the IAU drew the constellation
 * borders along RA/Dec lines *of the year 1875* (written "B1875"). Since then
 * the grid has moved by ~1.7°, so in modern J2000 coordinates (what
 * d3-celestial stores) those borders are no longer exactly along RA/Dec lines.
 *
 * To densify the borders correctly we therefore:
 *   1. convert each corner to B1875 coordinates (where the borders ARE grid lines),
 *   2. add points along the 1875 declination line,
 *   3. convert everything back to J2000.
 *
 * The maths
 * ---------
 * Precession is a rotation of the sphere. We use the standard IAU 1976
 * formulas (Lieske et al. 1977) for the three rotation angles ζ, z, θ, and
 * build the rotation matrix P = Rz(−z) · Ry(θ) · Rz(−ζ).
 * P turns a B1875 direction vector into a J2000 one; its transpose undoes it.
 */

export type LonLat = [number, number];
type Vec3 = [number, number, number];
type Mat3 = [Vec3, Vec3, Vec3];

const DEG = Math.PI / 180;
const ARCSEC = DEG / 3600;

/** Julian date of the epoch B1875.0 (a "Besselian" year start). */
const JD_B1875 = 2405889.258550475;
/** Julian date of J2000.0 (1 January 2000, noon). */
const JD_J2000 = 2451545.0;

function precessionMatrix(fromJd: number, toJd: number): Mat3 {
  const T = (fromJd - JD_J2000) / 36525; // starting epoch, in centuries from J2000
  const t = (toJd - fromJd) / 36525; // time span, in centuries
  const zeta =
    ((2306.2181 + 1.39656 * T - 0.000139 * T * T) * t +
      (0.30188 - 0.000344 * T) * t * t +
      0.017998 * t ** 3) *
    ARCSEC;
  const z =
    ((2306.2181 + 1.39656 * T - 0.000139 * T * T) * t +
      (1.09468 + 0.000066 * T) * t * t +
      0.018203 * t ** 3) *
    ARCSEC;
  const theta =
    ((2004.3109 - 0.8533 * T - 0.000217 * T * T) * t -
      (0.42665 + 0.000217 * T) * t * t -
      0.041833 * t ** 3) *
    ARCSEC;
  return multiply(rotZ(-z), multiply(rotY(theta), rotZ(-zeta)));
}

function rotZ(a: number): Mat3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [[c, s, 0], [-s, c, 0], [0, 0, 1]];
}
function rotY(a: number): Mat3 {
  const c = Math.cos(a), s = Math.sin(a);
  return [[c, 0, -s], [0, 1, 0], [s, 0, c]];
}
function multiply(a: Mat3, b: Mat3): Mat3 {
  const r = (i: number, j: number) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  return [
    [r(0, 0), r(0, 1), r(0, 2)],
    [r(1, 0), r(1, 1), r(1, 2)],
    [r(2, 0), r(2, 1), r(2, 2)],
  ];
}
function transpose(m: Mat3): Mat3 {
  return [
    [m[0][0], m[1][0], m[2][0]],
    [m[0][1], m[1][1], m[2][1]],
    [m[0][2], m[1][2], m[2][2]],
  ];
}
function apply(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

/** [lon, lat] in degrees → unit vector. */
export function toVector([lon, lat]: LonLat): Vec3 {
  return [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG)];
}
/** Unit vector → [lon, lat] in degrees, lon in −180…180. */
export function toLonLat(v: Vec3): LonLat {
  return [Math.atan2(v[1], v[0]) / DEG, Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG];
}

const B1875_TO_J2000 = precessionMatrix(JD_B1875, JD_J2000);
const J2000_TO_B1875 = transpose(B1875_TO_J2000); // rotations are undone by transposing

/** J2000 [lon, lat] → B1875 [RA 0…360, Dec]. */
export function j2000ToB1875(p: LonLat): LonLat {
  const [ra, dec] = toLonLat(apply(J2000_TO_B1875, toVector(p)));
  return [(ra + 360) % 360, dec];
}

/** B1875 [RA, Dec] → J2000 [lon −180…180, lat]. */
export function b1875ToJ2000(p: LonLat): LonLat {
  return toLonLat(apply(B1875_TO_J2000, toVector(p)));
}
