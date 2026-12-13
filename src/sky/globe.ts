/**
 * The sky globe: draws the constellations on a <canvas> with d3-geo.
 *
 * How the drawing works
 * ---------------------
 * d3-geo's job is to turn [lon, lat] into screen [x, y]. We use a
 * *stereographic* projection, like planetarium software: you see half of the
 * sky, every shape keeps its true proportions, and shapes grow towards the
 * edge (to twice their size at 90° from the centre), as if you were looking
 * up into a dome. We first used an *orthographic* projection (a photo of a
 * ball), but its squashed edges made the sky look like a ball seen from the
 * OUTSIDE, even though it wasn't mirrored.
 *
 * Seen from inside, not outside
 * -----------------------------
 * A globe of the Earth is seen from outside, with east on the right. The sky
 * is seen from inside the sphere: when you face south and look up, east is
 * on your LEFT. So we mirror the projection horizontally (`reflectX(true)`),
 * which makes right ascension increase towards the left, as on real star
 * charts. Without this, every constellation would appear mirror-imaged.
 *
 * Canvas, not SVG: we redraw everything on every frame while dragging, and
 * canvas is faster at that, especially on phones.
 */

import { geoDistance, geoGraticule10, geoInterpolate, geoPath, geoStereographic, type GeoProjection } from 'd3-geo';
import type { Constellation, GameData } from '../lib/types.ts';

export type LonLat = [number, number];

/** Colours of the base map. Guess shading (stage c) is drawn underneath the figures and stars. */
const COLORS = {
  space: '#0a1030', // the sphere's background
  rim: '#3a4790', // its outline
  grid: 'rgba(143, 179, 255, 0.07)', // RA/Dec grid
  equator: 'rgba(143, 179, 255, 0.22)', // celestial equator
  boundary: 'rgba(200, 215, 255, 0.7)', // only used when showBoundaries is on (Retle's border hint)
  fillEdge: 'rgba(5, 7, 15, 0.55)', // thin line between neighbouring shaded constellations
  figure: 'rgba(120, 200, 255, 0.28)', // stick figures
  label: 'rgba(220, 228, 255, 0.85)',
};

export interface GlobeOptions {
  /** Where the view starts centred. */
  center?: LonLat;
}

export class SkyGlobe {
  static readonly MIN_ZOOM = 1;
  /**
   * Opening zoom. At zoom 1 the whole visible half of the sky fits, but the
   * dome makes the middle small, so start a little closer.
   */
  static readonly START_ZOOM = 1.6;
  static readonly MAX_ZOOM = 8;

  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly data: GameData;
  readonly projection: GeoProjection;

  /** Zoom: 1 = the whole hemisphere just fits. */
  private zoom = SkyGlobe.START_ZOOM;
  private cssSize = 0; // canvas size in CSS pixels
  private frameRequested = false;
  private flight: number | null = null; // animation frame id while flying
  private spin: number | null = null; // animation frame id while idly spinning

  /** Fill colour per constellation id (used by the game to shade guesses). */
  fills = new Map<string, string>();
  /** Which constellations get their name drawn: a set of ids, or 'all'. */
  labels: Set<string> | 'all' = new Set();
  /** Text put before a label, e.g. "✓ " so meaning doesn't rely on colour. */
  labelPrefix = new Map<string, string>();
  /**
   * Draw every constellation border? Off in the game: the player only sees
   * the shape of a constellation once they've guessed it (its shading shows
   * the outline). Handy to switch on while developing.
   */
  showBoundaries = false;
  /** Draw diagonal stripes over these fills (the found target), a cue that doesn't rely on colour. */
  striped = new Set<string>();
  /** Outline these more strongly (e.g. the latest guess). */
  highlighted = new Set<string>();
  /** Dashed outline only, no fill (Retle hints: shows a shape without naming it). */
  dashed = new Set<string>();
  /** Replace a label's text entirely (Retle's initials hint, e.g. "C…"). */
  labelText = new Map<string, string>();

  constructor(canvas: HTMLCanvasElement, data: GameData, options: GlobeOptions = {}) {
    this.canvas = canvas;
    this.data = data;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not supported');
    this.ctx = ctx;

    const [lon, lat] = options.center ?? [84, 0]; // Orion
    this.projection = geoStereographic()
      .reflectX(true) // see "Seen from inside" above
      .rotate([-lon, -lat])
      .clipAngle(90); // only draw the visible half

    // Redraw at the right resolution whenever the canvas changes size.
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
  }

  // ---------------------------------------------------------------- view

  /** The [lon, lat] at the centre of the view. */
  get center(): LonLat {
    const [l, p] = this.projection.rotate();
    return [-l, -p];
  }

  set center([lon, lat]: LonLat) {
    // Keep latitude in −90…90 so the poles can't flip the sky upside down.
    const clamped = Math.max(-90, Math.min(90, lat));
    this.projection.rotate([-wrapLon(lon), -clamped]);
    this.requestDraw();
  }

  get zoomLevel(): number {
    return this.zoom;
  }

  set zoomLevel(z: number) {
    this.zoom = Math.max(SkyGlobe.MIN_ZOOM, Math.min(SkyGlobe.MAX_ZOOM, z));
    this.projection.scale(this.fitScale());
    this.requestDraw();
  }

  /** Degrees of sky per CSS pixel at the centre of the view. Used by drag. */
  get degreesPerPixel(): number {
    // Stereographic: distance from the centre r = scale × tan(angle / 2), so
    // at the centre one radian of sky is scale / 2 pixels.
    return (180 / Math.PI / this.projection.scale()) * 2;
  }

  /** Smoothly rotate to put `target` in the centre. */
  flyTo(target: LonLat, durationMs = 700): void {
    if (this.flight !== null) cancelAnimationFrame(this.flight);
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || durationMs <= 0) {
      this.center = target;
      return;
    }
    // geoInterpolate follows the great circle, so we take the shortest way round.
    const path = geoInterpolate(this.center, target);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease in-out
      this.center = path(eased) as LonLat;
      this.flight = t < 1 ? requestAnimationFrame(step) : null;
    };
    this.flight = requestAnimationFrame(step);
  }

  /**
   * Turn the sky slowly, the way the real sky turns (right ascension at
   * the centre increasing), until stopSpin(). It waits while a flyTo is
   * running. Skipped for people who ask their system for reduced motion.
   */
  startSpin(degreesPerSecond = 3): void {
    if (this.spin !== null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let last = performance.now();
    const step = (now: number) => {
      // Cap the time step, so coming back to a hidden tab doesn't jump.
      const seconds = Math.min(now - last, 100) / 1000;
      last = now;
      if (this.flight === null) {
        const [lon, lat] = this.center;
        this.center = [lon + degreesPerSecond * seconds, lat];
      }
      this.spin = requestAnimationFrame(step);
    };
    this.spin = requestAnimationFrame(step);
  }

  /** Stop the idle spin. */
  stopSpin(): void {
    if (this.spin !== null) cancelAnimationFrame(this.spin);
    this.spin = null;
  }

  /** Called with no arguments when the player drags, scrolls or uses keys on the sky. */
  onTouch: () => void = () => {};

  /** The controls call this when the player uses the sky. */
  touched(): void {
    this.onTouch();
  }

  /** Stop a flyTo in progress (e.g. when the player grabs the globe). */
  stopFlight(): void {
    if (this.flight !== null) cancelAnimationFrame(this.flight);
    this.flight = null;
  }

  /** Is this sky position on the visible half of the globe? */
  isVisible(p: LonLat): boolean {
    return geoDistance(p, this.center) < Math.PI / 2;
  }

  // ---------------------------------------------------------------- drawing

  /** Ask for a redraw on the next animation frame (several requests → one draw). */
  requestDraw(): void {
    if (this.frameRequested) return;
    this.frameRequested = true;
    requestAnimationFrame(() => {
      this.frameRequested = false;
      this.draw();
    });
  }

  /** Projection scale that makes the visible half of the sky fill the disc at zoom 1. */
  private fitScale(): number {
    return this.baseRadius() * this.zoom;
  }

  private baseRadius(): number {
    return this.cssSize / 2 - 2; // leave room for the rim line
  }

  private resize(): void {
    const size = this.canvas.clientWidth;
    if (size === 0) return;
    this.cssSize = size;
    // Draw at the screen's real pixel density so lines stay sharp on phones.
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.projection.translate([size / 2, size / 2]).scale(this.fitScale());
    this.draw();
  }

  draw(): void {
    const { ctx, data } = this;
    const size = this.cssSize;
    const path = geoPath(this.projection, ctx);
    ctx.clearRect(0, 0, size, size);

    // Everything is clipped to the disc of the sphere.
    ctx.save();
    ctx.beginPath();
    path({ type: 'Sphere' });
    ctx.fillStyle = COLORS.space;
    ctx.fill();
    ctx.clip();

    // 1. Shaded constellations (guesses).
    // A thin dark edge keeps two neighbouring guesses of similar colour apart.
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = COLORS.fillEdge;
    for (const [id, color] of this.fills) {
      ctx.beginPath();
      path(data.boundaries[id]);
      ctx.fillStyle = color;
      if (this.striped.has(id)) {
        // Striped (start, end, the found answer): a see-through tint, a solid
        // edge in the same colour, then stripes, so the stars and stick
        // figure inside stay visible.
        ctx.globalAlpha = 0.22;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.restore();
        // Stripes last: they replace the current path, so the stroke above must come first.
        this.drawStripes(path, id, color);
      } else {
        ctx.fill();
        ctx.stroke();
      }
    }

    // 2. RA/Dec grid and the celestial equator.
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = COLORS.grid;
    ctx.beginPath();
    path(geoGraticule10());
    ctx.stroke();
    ctx.strokeStyle = COLORS.equator;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    path({ type: 'LineString', coordinates: [[-180, 0], [-90, 0], [0, 0], [90, 0], [180, 0]] });
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. All constellation borders (hidden in the game, see showBoundaries).
    if (this.showBoundaries) {
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = COLORS.boundary;
      ctx.beginPath();
      for (const id in data.boundaries) path(data.boundaries[id]);
      ctx.stroke();
    }

    // 4. Stick figures.
    ctx.lineWidth = 1;
    ctx.strokeStyle = COLORS.figure;
    ctx.beginPath();
    for (const id in data.lines) path(data.lines[id]);
    ctx.stroke();

    // 5. Stars.
    this.drawStars();

    // 6. Dashed hint outlines, then highlighted outlines (e.g. the latest guess).
    if (this.dashed.size) {
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = '#ffe9a8';
      for (const id of this.dashed) {
        ctx.beginPath();
        path(data.boundaries[id]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    if (this.highlighted.size) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      for (const id of this.highlighted) {
        ctx.beginPath();
        path(data.boundaries[id]);
        ctx.stroke();
      }
    }

    ctx.restore();

    // 7. Rim of the sphere, then labels on top of everything.
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLORS.rim;
    ctx.beginPath();
    path({ type: 'Sphere' });
    ctx.stroke();

    this.drawLabels();
  }

  /** Thin, half-transparent diagonal stripes in `color`, clipped to one constellation's shape. */
  private drawStripes(path: ReturnType<typeof geoPath>, id: string, color: string): void {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    path(this.data.boundaries[id]);
    ctx.clip();
    ctx.beginPath();
    const size = this.cssSize;
    for (let x = -size; x < size; x += 10) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + size, size);
    }
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  private drawStars(): void {
    const { ctx } = this;
    // Stars grow a little as you zoom in, but not as fast as the map.
    const zoomBoost = Math.sqrt(this.zoom);
    for (const [lon, lat, mag, bv] of this.data.stars) {
      if (!this.isVisible([lon, lat])) continue;
      const xy = this.projection([lon, lat]);
      if (!xy) continue;
      // Brighter (smaller magnitude) → bigger dot.
      const r = Math.max(0.5, (4.8 - mag) * 0.55) * zoomBoost;
      ctx.beginPath();
      ctx.arc(xy[0], xy[1], r, 0, 2 * Math.PI);
      ctx.fillStyle = starColor(bv);
      ctx.globalAlpha = Math.min(1, 0.45 + (4.5 - mag) * 0.15);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Names of the constellations in `labels`. Where two would overlap, the
   * more important one wins: the highlighted guess first, then the striped
   * ones (the answer, or the Travle start and end), then bigger
   * constellations. A label that doesn't fit tries one line up or down, and
   * is otherwise skipped (zooming in makes room, because the map grows
   * faster than the text).
   */
  private drawLabels(): void {
    const { ctx } = this;
    if (this.labels !== 'all' && this.labels.size === 0) return;
    const fontSize = Math.round(11 + this.zoom);
    ctx.font = `${fontSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const rank = (c: Constellation) => (this.highlighted.has(c.id) ? 0 : this.striped.has(c.id) ? 1 : 2);
    const wanted = this.data.constellations
      .filter((c) => this.labels === 'all' || this.labels.has(c.id))
      .sort((a, b) => rank(a) - rank(b) || b.area - a.area);

    const placed: Box[] = [];
    const lineHeight = fontSize + 3;
    for (const c of wanted) {
      const text = this.labelText.get(c.id) ?? (this.labelPrefix.get(c.id) ?? '') + c.name;
      const halfWidth = ctx.measureText(text).width / 2 + 2;
      for (const pos of c.labels) {
        if (!this.isVisible(pos)) continue;
        const xy = this.projection(pos);
        if (!xy) continue;
        for (const dy of [0, -lineHeight, lineHeight]) {
          const box: Box = [xy[0] - halfWidth, xy[1] + dy - lineHeight / 2, xy[0] + halfWidth, xy[1] + dy + lineHeight / 2];
          if (placed.some((p) => overlaps(p, box))) continue;
          placed.push(box);
          // Dark outline behind the text so it reads on any background.
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(5, 7, 15, 0.85)';
          ctx.strokeText(text, xy[0], xy[1] + dy);
          ctx.fillStyle = COLORS.label;
          ctx.fillText(text, xy[0], xy[1] + dy);
          break;
        }
      }
    }
  }
}

/** A screen rectangle: [left, top, right, bottom]. */
type Box = [number, number, number, number];

function overlaps(a: Box, b: Box): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
}

/** Wrap a longitude into −180…180. */
function wrapLon(lon: number): number {
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/**
 * Approximate star colour from the B−V colour index: hot blue stars have
 * B−V below 0, the Sun is about 0.65, cool red giants are 1.5 and above.
 * We only tint slightly; real stars look mostly white to the eye.
 */
function starColor(bv: number): string {
  if (bv < 0) return '#cfe0ff';
  if (bv < 0.3) return '#e8efff';
  if (bv < 0.6) return '#fbf8ff';
  if (bv < 1.0) return '#fff2d6';
  if (bv < 1.4) return '#ffdcae';
  return '#ffc08a';
}
