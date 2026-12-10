// The stage plan: where the dispenser, the playground and the tank live, in landscape and in portrait.

export type Rect = { x: number; y: number; w: number; h: number };

export type Orientation = 'landscape' | 'portrait';

export type Zones = {
  w: number;
  h: number;
  dpr: number;
  orientation: Orientation;
  dispenser: Rect;
  playground: Rect;
  tank: Rect;
  /** The water itself, inside the glass, below the rim. */
  water: Rect;
  /** Height of the docked footer toolbar in portrait; 0 in landscape, where it floats. */
  barH: number;
};

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function computeZones(w: number, h: number, dpr: number): Zones {
  const orientation: Orientation = w >= h * 1.05 ? 'landscape' : 'portrait';

  if (orientation === 'landscape') {
    // Dispenser column on the left, tank column on the right, the playground between.
    const dw = clamp(w * 0.11, 92, 168);
    const tw = clamp(w * 0.19, 168, 300);
    const dispenser: Rect = { x: 0, y: 0, w: dw, h };
    const tank: Rect = { x: w - tw, y: h * 0.22, w: tw, h: h * 0.78 };
    const playground: Rect = { x: dw, y: 0, w: w - dw - tw, h };
    const glass = 10;
    const rim = 26;
    const water: Rect = { x: tank.x + glass, y: tank.y + rim, w: tw - glass * 2, h: tank.h - rim - glass };
    return { w, h, dpr, orientation, dispenser, playground, tank, water, barH: 0 };
  }

  // Portrait: dispenser docked on top, the toolbar's footer bar at the very bottom,
  // the tank along the sixth just above it, and the playground between.
  const barH = 48;
  const dh = clamp(h * 0.14, 84, 132);
  const th = Math.max(h / 6, 72);
  const dispenser: Rect = { x: 0, y: 0, w, h: dh };
  const tank: Rect = { x: 0, y: h - barH - th, w, h: th };
  const playground: Rect = { x: 0, y: dh, w, h: h - dh - th - barH };
  const glass = 8;
  const rim = 16;
  const water: Rect = { x: tank.x + glass, y: tank.y + rim, w: w - glass * 2, h: th - rim - glass };
  return { w, h, dpr, orientation, dispenser, playground, tank, water, barH };
}

export const inRect = (r: Rect, x: number, y: number, pad = 0): boolean =>
  x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

/** A rounded rectangle path, for the glass and the panels. */
export function roundRectPath(ctx: CanvasRenderingContext2D, r: Rect, radius: number): void {
  const rad = Math.min(radius, r.w / 2, r.h / 2);
  ctx.beginPath();
  ctx.moveTo(r.x + rad, r.y);
  ctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rad);
  ctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rad);
  ctx.arcTo(r.x, r.y + r.h, r.x, r.y, rad);
  ctx.arcTo(r.x, r.y, r.x + r.w, r.y, rad);
  ctx.closePath();
}