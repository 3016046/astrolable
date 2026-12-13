/**
 * Mouse, touch and keyboard controls for the sky globe.
 *
 * We use Pointer Events, which cover mouse, pen and touch with one API.
 *  - One pointer down and moving → rotate.
 *  - Two pointers (fingers) → pinch to zoom.
 *  - Mouse wheel / trackpad → zoom.
 *  - Until any of these (or any click or key press), the sky slowly spins.
 *  - Keyboard (when the globe has focus): arrows rotate, + / − zoom, 0 resets.
 */

import { SkyGlobe, type LonLat } from './globe.ts';

const KEY_STEP_DEGREES = 6;
const KEY_ZOOM_FACTOR = 1.25;
/** Zoom per pixel of wheel movement: trackpad pinch, then scroll / mouse wheel. */
const PINCH_ZOOM_RATE = 0.004;
const SCROLL_ZOOM_RATE = 0.0022;

export function attachControls(globe: SkyGlobe, home: LonLat): void {
  const canvas = globe.canvas;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;

  // Spin the sky until the player does anything: a click or tap anywhere,
  // a key press (typing a guess, too), or a scroll/pinch on the sky.
  globe.startSpin();
  const stopSpin = () => {
    globe.stopSpin();
    for (const type of ['pointerdown', 'keydown'] as const) document.removeEventListener(type, stopSpin, true);
    canvas.removeEventListener('wheel', stopSpin);
  };
  for (const type of ['pointerdown', 'keydown'] as const) document.addEventListener(type, stopSpin, true);
  canvas.addEventListener('wheel', stopSpin);

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); // keep getting moves even outside the canvas
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    globe.stopFlight();
    if (pointers.size === 2) {
      pinchStartDistance = pointerSpread(pointers);
      pinchStartZoom = globe.zoomLevel;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) return; // just hovering
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);

    if (pointers.size === 1) {
      // Drag: the bit of sky under the pointer follows the pointer.
      // Because the view is mirrored (east is left), dragging right must
      // INCREASE the longitude at the centre; dragging down moves the view
      // north, i.e. increases latitude.
      const k = globe.degreesPerPixel;
      const [lon, lat] = globe.center;
      globe.center = [lon + (now.x - last.x) * k, lat + (now.y - last.y) * k];
    } else if (pointers.size === 2 && pinchStartDistance > 0) {
      globe.zoomLevel = pinchStartZoom * (pointerSpread(pointers) / pinchStartDistance);
    }
  });

  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    pinchStartDistance = 0;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault(); // don't scroll the page
      // Trackpads send many small deltas, mouse wheels a few big ones;
      // an exponential keeps both feeling smooth. Browsers report a trackpad
      // pinch as a wheel event with ctrlKey set, with smaller deltas than a
      // scroll, so it gets a faster rate.
      let rate = e.ctrlKey ? PINCH_ZOOM_RATE : SCROLL_ZOOM_RATE;
      if (e.deltaMode === WheelEvent.DOM_DELTA_LINE) rate *= 16; // some mice count in lines, not pixels
      globe.zoomLevel = globe.zoomLevel * Math.exp(-e.deltaY * rate);
    },
    { passive: false },
  );

  canvas.addEventListener('keydown', (e) => {
    const [lon, lat] = globe.center;
    const step = KEY_STEP_DEGREES / globe.zoomLevel;
    switch (e.key) {
      // "Left" shows what is to the left on screen, which is EAST (higher RA).
      case 'ArrowLeft': globe.center = [lon + step, lat]; break;
      case 'ArrowRight': globe.center = [lon - step, lat]; break;
      case 'ArrowUp': globe.center = [lon, lat + step]; break;
      case 'ArrowDown': globe.center = [lon, lat - step]; break;
      case '+':
      case '=': globe.zoomLevel *= KEY_ZOOM_FACTOR; break;
      case '-':
      case '_': globe.zoomLevel /= KEY_ZOOM_FACTOR; break;
      case '0': globe.zoomLevel = SkyGlobe.START_ZOOM; globe.flyTo(home); break;
      default: return; // let other keys (Tab!) work normally
    }
    e.preventDefault();
  });
}

/** Distance between the first two pointers, in pixels. */
function pointerSpread(pointers: Map<number, { x: number; y: number }>): number {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
}
