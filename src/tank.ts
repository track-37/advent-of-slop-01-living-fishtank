// The residents: fish that made it to the tank wander it slowly, blow the occasional bubble,
// and wiggle in the minimal zen. Nothing else lives in the tank, and that is the point.

import { updateAppearance, type Fish } from './fish';
import { burst } from './particles';
import type { World } from './physics';

export function stepResident(f: Fish, w: World, dt: number): void {
  if (f.held) {
    updateAppearance(f, dt);
    return;
  }
  const water = w.zones.water;

  f.bubbleT -= dt;
  if (f.bubbleT <= 0) {
    f.bubbleT = 2.5 + Math.random() * 5;
    burst(w.particles, 'bubble', f.x + f.facing * f.r * 1.1, f.y - f.r * 0.3, 1, 0);
  }

  f.waitT -= dt;
  if (f.waitT <= 0) {
    f.tx = water.x + 14 + Math.random() * Math.max(1, water.w - 28);
    f.ty = water.y + 12 + Math.random() * Math.max(1, water.h - 24);
    f.waitT = 1.2 + Math.random() * 3;
  }

  const dx = f.tx - f.x;
  const dy = f.ty - f.y;
  const d = Math.hypot(dx, dy);
  if (d > 9) {
    const speed = 40;
    f.vx += ((dx / d) * speed - f.vx) * Math.min(1, dt * 1.7);
    f.vy += ((dy / d) * speed - f.vy) * Math.min(1, dt * 1.7);
  } else {
    const slow = 1 - Math.min(1, 1.6 * dt);
    f.vx *= slow;
    f.vy *= slow;
  }
  f.x += f.vx * dt;
  f.y += f.vy * dt;

  // The soft walls of the glass.
  const m = 10;
  if (f.x < water.x + m) {
    f.x = water.x + m;
    f.vx = Math.abs(f.vx) * 0.4;
  }
  if (f.x > water.x + water.w - m) {
    f.x = water.x + water.w - m;
    f.vx = -Math.abs(f.vx) * 0.4;
  }
  if (f.y < water.y + m * 0.6) {
    f.y = water.y + m * 0.6;
    f.vy = Math.abs(f.vy) * 0.4;
  }
  if (f.y > water.y + water.h - m) {
    f.y = water.y + water.h - m;
    f.vy = -Math.abs(f.vy) * 0.4;
  }

  updateAppearance(f, dt);
}
