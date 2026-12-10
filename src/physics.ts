// The machine's physics: gravity, slippery snow, booster hoops, tinkling bells, the waterline,
// the ghost clock, and the long drop off the bottom of the world.

import { closestOnSegment, NOTES, type Level, type Segment } from './level';
import { updateAppearance, type Fish } from './fish';
import { burst, type Particle } from './particles';
import type { Sound } from './audio';
import type { Zones } from './layout';

export type World = {
  zones: Zones;
  level: Level;
  fishes: Fish[];
  particles: Particle[];
  sound: Sound;
  time: number;
};

const GRAV = 1350;
const DRAG = 0.09;
const REST = 0.32;
/** Tangential loss per contact substep: snow is slippery, not frictionless. */
const FRICTION = 0.0016;
const BOOST = 2350;
const MAX_SPEED = 1500;
/** Seconds a fish may loiter in the playground before the grey takes it. */
const GHOST_AFTER = 60;
const GREY_TIME = 9;
const SUBDT = 1 / 240;

export function stepFishes(w: World, dt: number): void {
  for (const f of w.fishes) {
    if (f.state === 'resident') continue; // the tank steps its own residents
    stepFlying(f, w, dt);
  }
  for (let i = w.fishes.length - 1; i >= 0; i--) {
    const f = w.fishes[i];
    if (f !== undefined && f.state === 'gone' && f.goneT >= 1) w.fishes.splice(i, 1);
  }
}

function stepFlying(f: Fish, w: World, dt: number): void {
  if (f.held) {
    // In the thumb's grip: the wiggle carries on, everything else waits.
    updateAppearance(f, dt);
    return;
  }
  if (f.state === 'gone') {
    f.goneT += dt * 2.4;
    f.y += 130 * dt;
    return;
  }

  f.age += dt;
  if (f.state === 'flying' && f.age >= GHOST_AFTER) {
    f.grey = Math.min(1, (f.age - GHOST_AFTER) / GREY_TIME);
    if (f.grey >= 1) {
      f.state = 'ghost';
      f.vy = Math.min(f.vy, -70);
      f.vx *= 0.3;
    }
  }

  if (f.state === 'flying') {
    hoopFields(f, w, dt);
    bells(f, w);
    const n = Math.max(1, Math.ceil(dt / SUBDT));
    const h = dt / n;
    for (let i = 0; i < n && f.state === 'flying'; i++) integrate(f, w, h);
  }

  if (f.state === 'ghost') stepGhost(f, w, dt);
  updateAppearance(f, dt);
}

/** The field inside a hoop: a steady push along its arrows, going with or fighting against. */
function hoopFields(f: Fish, w: World, dt: number): void {
  f.hoopCd = Math.max(0, f.hoopCd - dt);
  for (const item of w.level.items) {
    if (item.kind !== 'hoop') continue;
    const d = Math.hypot(f.x - item.x, f.y - item.y);
    if (d >= item.r + f.r * 0.5) continue;
    f.vx += Math.cos(item.angle) * BOOST * dt;
    f.vy += Math.sin(item.angle) * BOOST * dt;
    if (f.hoopCd <= 0 && f.lastHoopId !== item.id) {
      item.flash = 1;
      f.lastHoopId = item.id;
      f.hoopCd = 0.45;
      w.sound.whoosh();
      burst(w.particles, 'spark', f.x, f.y, 5, 120);
    }
  }
}

/** A bell rings when a fish enters its reach — per fish, with no cooldown between fish.
 *  Several fish in one bell, several rings; a fish loitering in one bell rings it once
 *  until it swims out and back in. */
function bells(f: Fish, w: World): void {
  const inside: number[] = [];
  for (const item of w.level.items) {
    if (item.kind !== 'bell') continue;
    if (Math.hypot(f.x - item.x, f.y - item.y) >= 30 + f.r * 0.5) continue;
    inside.push(item.id);
    if (f.bellsIn.includes(item.id)) continue;
    item.swing = 1;
    item.phase = 0;
    const note = NOTES[item.note];
    if (note !== undefined) w.sound.bell(note.freq);
    burst(w.particles, 'spark', item.x, item.y - 6, 7, 130);
  }
  f.bellsIn = inside;
}

function integrate(f: Fish, w: World, h: number): void {
  const z = w.zones;

  f.vy += GRAV * h;
  const dragK = 1 - DRAG * h;
  f.vx *= dragK;
  f.vy *= dragK;
  const sp = Math.hypot(f.vx, f.vy);
  if (sp > MAX_SPEED) {
    f.vx *= MAX_SPEED / sp;
    f.vy *= MAX_SPEED / sp;
  }

  f.x += f.vx * h;
  f.y += f.vy * h;

  for (const seg of w.level.segments) collideSegment(f, w, seg);
  collideRect(f, z.dispenser);

  // The tank: the waterline takes the fish; the glass turned away bounces it back.
  const { tank: t, water } = z;
  if (
    f.vy > 0 &&
    f.x > water.x - 6 &&
    f.x < water.x + water.w + 6 &&
    f.y >= water.y - 2 &&
    f.y <= water.y + 30
  ) {
    enterTank(f, w);
    return;
  }
  if (z.orientation === 'landscape' && f.x < t.x + 18 && f.y > t.y - 6) {
    collideSegment(f, w, { ax: t.x + 6, ay: t.y + 8, bx: t.x + 6, by: t.y + t.h - 6, r: 5 });
  }

  // The edges of the world.
  if (f.x < f.r) {
    f.x = f.r;
    f.vx = Math.abs(f.vx) * 0.45;
  }
  if (f.x > z.w - f.r) {
    f.x = z.w - f.r;
    f.vx = -Math.abs(f.vx) * 0.45;
  }
  if (f.y < -320) {
    f.y = -320;
    f.vy = Math.abs(f.vy) * 0.3;
  }
  if (f.y > z.h - 4) {
    // Off the bottom of the world: gone, with a distant splat.
    f.state = 'gone';
    f.goneT = 0;
    w.sound.splat(0.3);
  }
}

function collideSegment(f: Fish, w: World, seg: Segment): void {
  // A cheap broad phase before the real work.
  const rad = f.r + seg.r;
  const minX = Math.min(seg.ax, seg.bx) - rad;
  const maxX = Math.max(seg.ax, seg.bx) + rad;
  const minY = Math.min(seg.ay, seg.by) - rad;
  const maxY = Math.max(seg.ay, seg.by) + rad;
  if (f.x < minX || f.x > maxX || f.y < minY || f.y > maxY) return;

  const c = closestOnSegment(f.x, f.y, seg.ax, seg.ay, seg.bx, seg.by);
  if (c.d >= rad) return;
  let nx: number;
  let ny: number;
  if (c.d < 0.0001) {
    nx = 0;
    ny = -1;
  } else {
    nx = (f.x - c.x) / c.d;
    ny = (f.y - c.y) / c.d;
  }
  f.x = c.x + nx * rad;
  f.y = c.y + ny * rad;

  const vn = f.vx * nx + f.vy * ny;
  if (vn >= 0) return;
  const tx = -ny;
  const ty = nx;
  const vt = (f.vx * tx + f.vy * ty) * (1 - FRICTION);
  const bounce = -vn * REST;
  f.vx = nx * bounce + tx * vt;
  f.vy = ny * bounce + ty * vt;

  const imp = -vn;
  if (imp > 200) {
    f.squashV += Math.min(2.4, imp * 0.004);
    if (w.time - f.lastSoundT > 0.07) {
      f.lastSoundT = w.time;
      const strength = Math.min(1, imp / 900);
      if (imp > 620) {
        w.sound.splat(strength);
        burst(w.particles, 'snow', c.x, c.y, Math.min(12, Math.round(3 + imp / 90)), 90 + imp * 0.12);
      } else {
        w.sound.squish(strength * 0.8);
        burst(w.particles, 'snow', c.x, c.y, Math.min(8, Math.round(2 + imp / 140)), 60 + imp * 0.08);
      }
    }
  }
}

function collideRect(f: Fish, rect: { x: number; y: number; w: number; h: number }): void {
  const cx = Math.max(rect.x, Math.min(f.x, rect.x + rect.w));
  const cy = Math.max(rect.y, Math.min(f.y, rect.y + rect.h));
  const dx = f.x - cx;
  const dy = f.y - cy;
  const d = Math.hypot(dx, dy);
  if (d >= f.r) return;
  let nx: number;
  let ny: number;
  if (d < 0.0001) {
    nx = 0;
    ny = -1;
  } else {
    nx = dx / d;
    ny = dy / d;
  }
  f.x = cx + nx * f.r;
  f.y = cy + ny * f.r;
  const vn = f.vx * nx + f.vy * ny;
  if (vn < 0) {
    f.vx -= (1 + REST) * vn * nx;
    f.vy -= (1 + REST) * vn * ny;
  }
}

/** The waterline takes the fish: a splash, and a resident of the tank from then on. */
function enterTank(f: Fish, w: World): void {
  const water = w.zones.water;
  f.state = 'resident';
  f.y = water.y + 14;
  f.vy = 46;
  f.vx *= 0.35;
  f.waitT = 0.5;
  f.tx = f.x;
  f.ty = water.y + water.h * 0.6;
  f.bubbleT = 1.5 + Math.random() * 3;
  w.sound.splash();
  burst(w.particles, 'splash', f.x, water.y, 16, 300);
}

/** The ghost's last minutes: a slow rise, wisps trailing, and gone past the top. */
function stepGhost(f: Fish, w: World, dt: number): void {
  f.ghostT += dt;
  f.vy += (-150 - f.vy) * Math.min(1, dt * 1.4);
  f.x += Math.sin(w.time * 2.2 + f.phase) * 18 * dt;
  f.y += f.vy * dt;
  f.phase += dt * 2.4;
  f.wispT -= dt;
  if (f.wispT <= 0) {
    f.wispT = 0.16;
    burst(w.particles, 'wisp', f.x, f.y + 6, 1, 10);
  }
  if (f.y < -70) {
    f.state = 'gone';
    f.goneT = 1;
  }
}
