// The page starts here: a stage with a dispenser, a playground and a tank, a contraption you draw on it,
// guppies that slip, slide, tinkle and splash, and a loop that runs the whole machine.
import { computeZones, inRect, roundRectPath, type Zones } from './layout';
import {
  drawLevel,
  stepLevel,
  Level,
  NOTES,
  WALL_WIDTH,
  type Bell,
  type Hoop,
  type Item,
  type Point,
  type Tool,
  type Wall,
} from './level';
import { Ui } from './ui';
import { Sound } from './audio';
import { Snowfall, burst, drawParticles, stepParticles, type Particle } from './particles';
import { drawFish, spawnFish, type Fish } from './fish';
import { stepFishes, type World } from './physics';
import { stepResident } from './tank';

const canvasEl = document.querySelector<HTMLCanvasElement>('#stage');
if (canvasEl === null) throw new Error('Missing #stage in index.html');
const canvas: HTMLCanvasElement = canvasEl;
const context = canvas.getContext('2d');
if (context === null) throw new Error('The canvas has no 2d context');
const ctx: CanvasRenderingContext2D = context;

let zones: Zones = computeZones(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);

const level = new Level();
const sound = new Sound();
const snowfall = new Snowfall();
const fishes: Fish[] = [];
const particles: Particle[] = [];
let tool: Tool = 'wall';
let launchAnim = 0;
let hintFade = 1;
let firstSplash = false;

const world: World = { zones, level, fishes, particles, sound, time: 0 };

const ui = new Ui({
  onTool: (t) => {
    tool = t;
    ui.setTool(t);
    ui.hidePicker();
  },
  onUndo: () => level.undo(),
  onClear: () => {
    if (level.items.length === 0) return;
    ui.askConfirm('Clear the whole contraption?', () => level.clear());
  },
  onMute: (muted) => {
    sound.setMuted(muted);
    ui.setMuted(muted);
  },
});
ui.setTool(tool);

// Three decorative guppies live in the hopper dome, swimming in slow circles.
const decoys: Fish[] = [0, 1, 2].map(() => {
  const f = spawnFish(0, 0, 40, 0);
  f.r = 6;
  return f;
});

function applyZones(next: Zones): void {
  const prev = zones;
  zones = next;
  // Everything lives in screen pixels; when the window changes shape, stretch the world along.
  const fx = next.w / Math.max(1, prev.w);
  const fy = next.h / Math.max(1, prev.h);
  if (Math.abs(fx - 1) > 0.002 || Math.abs(fy - 1) > 0.002) {
    const sx = next.playground.w / Math.max(1, prev.playground.w);
    const sy = next.playground.h / Math.max(1, prev.playground.h);
    level.scale(sx, sy);
    for (const f of fishes) {
      f.x *= fx;
      f.y *= fy;
      f.tx *= fx;
      f.ty *= fy;
    }
    for (const p of particles) {
      p.x *= fx;
      p.y *= fy;
    }
  }
  snowfall.resize(next.w, next.h);
  ui.positionToolbar(next.orientation === 'portrait');
}

function resize(): void {
  // The canvas's own rendered box is the one truth: backing store, world coordinates and
  // pointer maths all derive from it, so no browser's idea of 100vh can stretch the paint
  // away from the pointer. (On mobile, 100vh is the large viewport — bigger than what
  // window.innerHeight reports — and sizing by it silently scales everything vertically.)
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  applyZones(computeZones(w, h, dpr));
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
const vv = window.visualViewport;
if (vv !== null) {
  vv.addEventListener('resize', resize);
  vv.addEventListener('scroll', resize);
}
// And if anything else reshapes the canvas — a CSS change, a layout shift, a fold of the
// browser chrome — the backing store follows it, so paint and pointer never disagree.
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => resize()).observe(canvas);
}
resize();

// ---------------------------------------------------------------- the dispenser

function nozzle(): Point {
  const d = zones.dispenser;
  return zones.orientation === 'landscape'
    ? { x: d.w + 11, y: d.h * 0.34 }
    : { x: d.w * 0.5, y: d.h + 12 };
}

function launch(): void {
  const n = nozzle();
  const v =
    zones.orientation === 'landscape'
      ? { x: 125, y: -60 }
      : { x: -40 + Math.random() * 80, y: 75 };
  fishes.push(spawnFish(n.x, n.y, v.x, v.y));
  sound.pop();
  burst(particles, 'pop', n.x, n.y, 6, 90);
  launchAnim = 0.35;
}

function hopper(): { cx: number; cy: number; r: number } {
  const d = zones.dispenser;
  return zones.orientation === 'landscape'
    ? { cx: d.w * 0.5, cy: d.h * 0.15, r: Math.min(d.w * 0.33, 44) }
    : { cx: d.w * 0.13, cy: d.h * 0.5, r: Math.min(d.h * 0.33, 40) };
}

// ---------------------------------------------------------------- drawing input

type Drag =
  | { mode: 'stroke'; points: Point[]; startX: number; startY: number; moved: boolean }
  | { mode: 'rotate'; hoop: Hoop }
  | { mode: 'erase'; removed: Set<Item>; added: Set<Item>; last: Point }
  | { mode: 'thumb'; last: Point; lastT: number };

let drag: Drag | null = null;
let tapAt: { x: number; y: number; t: number } | null = null;
/** `?aim=1` draws a crosshair where the page believes your pointer is — for debugging offsets. */
const aim = new URLSearchParams(window.location.search).has('aim');
let aimAt: Point | null = null;

function pos(e: PointerEvent): Point {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function openBellPicker(bell: Bell): void {
  ui.showPicker(bell.x, bell.y - 16, bell.note, (note) => {
    bell.note = note;
    const n = NOTES[note];
    if (n !== undefined) sound.bell(n.freq);
  });
}

/** One erase step: cut everything under the path from `from` to `to`, live, and remember it. */
function eraseStep(from: Point | null, to: Point, removed: Set<Item>, added: Set<Item>): void {
  const steps = from === null ? 1 : Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 8));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from === null ? to.x : from.x + (to.x - from.x) * t;
    const y = from === null ? to.y : from.y + (to.y - from.y) * t;
    const cut = level.eraseAt(x, y);
    if (cut.removed.length === 0 && cut.added.length === 0) continue;
    level.applyErase(cut.removed, cut.added);
    for (const item of cut.removed) removed.add(item);
    for (const item of cut.added) added.add(item);
  }
}

/** A quick tap near a flying fish gives it a gentle push, away from the tap. */
function tryNudge(p: Point): void {
  let best: Fish | null = null;
  let bd = 48;
  for (const f of fishes) {
    if (f.state !== 'flying') continue;
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    if (d < bd) {
      bd = d;
      best = f;
    }
  }
  if (best === null) return;
  const dx = best.x - p.x;
  const dy = best.y - p.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  best.vx += (dx / d) * 250;
  best.vy += (dy / d) * 250 - 55;
  best.squashV -= 1.1;
  sound.blip();
  burst(particles, 'pop', p.x, p.y, 3, 60);
}

/** A pointing-hand cursor for the thumb tool, so the finger reads as a finger. */
const HAND_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 24 24">' +
    '<path d="M10 2.2a2 2 0 0 1 2 2V12h4.6a2 2 0 0 1 2 2.3l-.9 5.4a2.2 2.2 0 0 1-2.2 1.8H9.6a2.2 2.2 0 0 1-1.7-.9l-3.5-4.6a1.7 1.7 0 0 1 1.3-2.7c.5 0 1 .2 1.4.7l.9 1.1V4.2a2 2 0 0 1 2-2z" fill="#ffffff" stroke="#101418" stroke-width="1.4"/></svg>',
)}") 5 3, pointer`;

/** A swipe of the thumb: every guppy near the path gets pushed along it, and shooed away from the finger. */
function pushFishes(from: Point, to: Point): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len / 10));
  const stepLen = len / steps;
  const impulse = Math.min(stepLen, 34) * 1.2;
  const ux = len < 0.001 ? 0 : dx / len;
  const uy = len < 0.001 ? 0 : dy / len;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + dx * t;
    const y = from.y + dy * t;
    for (const f of fishes) {
      if (f.state !== 'flying' && f.state !== 'resident') continue;
      const d = Math.hypot(f.x - x, f.y - y);
      if (d > 44) continue;
      f.vx += ux * impulse;
      f.vy += uy * impulse;
      const inv = 1 / Math.max(8, d);
      f.vx += (f.x - x) * inv * 26;
      f.vy += (f.y - y) * inv * 26;
    }
  }
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  const p = pos(e);
  if (ui.pickerOpen) {
    ui.hidePicker();
    return;
  }
  if (inRect(zones.dispenser, p.x, p.y, 4)) {
    launch();
    return;
  }
  // The thumb pushes anywhere — the tank included; the other tools need the playground.
  if (tool === 'thumb') {
    drag = { mode: 'thumb', last: p, lastT: e.timeStamp };
    canvas.style.cursor = HAND_CURSOR;
    return;
  }
  if (!inRect(zones.playground, p.x, p.y)) return;
  // A pointer that is no longer active throws here; a killed gesture is worse than a skipped
  // capture, so the capture is a courtesy, not a requirement.
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* keep drawing without it */
  }
  aimAt = p;
  tapAt = { x: p.x, y: p.y, t: performance.now() };
  if (tool === 'wall') {
    drag = { mode: 'stroke', points: [p], startX: p.x, startY: p.y, moved: false };
  } else if (tool === 'hoop') {
    const hoop = level.hitHoop(p.x, p.y);
    if (hoop !== null) drag = { mode: 'rotate', hoop };
    else level.addHoop(p.x, p.y);
  } else if (tool === 'bell') {
    const bell = level.hitBell(p.x, p.y);
    if (bell !== null) openBellPicker(bell);
    else openBellPicker(level.addBell(p.x, p.y, 0));
  } else {
    const removed = new Set<Item>();
    const added = new Set<Item>();
    eraseStep(null, p, removed, added);
    drag = { mode: 'erase', removed, added, last: p };
  }
});

canvas.addEventListener('pointermove', (e) => {
  const p0 = pos(e);
  if (aim) aimAt = p0;
  if (drag === null) {
    if (tool === 'thumb') canvas.style.cursor = HAND_CURSOR;
    else canvas.style.cursor = inRect(zones.dispenser, p0.x, p0.y, 4) ? 'pointer' : 'crosshair';
    return;
  }
  const p = p0;
  if (drag.mode === 'stroke') {
    const last = drag.points[drag.points.length - 1];
    if (last === undefined || Math.hypot(p.x - last.x, p.y - last.y) > 3.5) drag.points.push(p);
    if (Math.hypot(p.x - drag.startX, p.y - drag.startY) > 4) drag.moved = true;
  } else if (drag.mode === 'rotate') {
    drag.hoop.angle = Math.atan2(p.y - drag.hoop.y, p.x - drag.hoop.x);
  } else if (drag.mode === 'thumb') {
    pushFishes(drag.last, p);
    drag.last = p;
    drag.lastT = e.timeStamp;
  } else {
    eraseStep(drag.last, p, drag.removed, drag.added);
    drag.last = p;
  }
});

function endDrag(e: PointerEvent): void {
  if (drag === null) return;
  const p = pos(e);
  const quick =
    tapAt !== null && performance.now() - tapAt.t < 300 && Math.hypot(p.x - tapAt.x, p.y - tapAt.y) < 7;
  if (drag.mode === 'stroke') {
    let len = 0;
    for (let i = 1; i < drag.points.length; i++) {
      const a = drag.points[i - 1];
      const b = drag.points[i];
      if (a !== undefined && b !== undefined) len += Math.hypot(b.x - a.x, b.y - a.y);
    }
    if (drag.points.length >= 2 && len > 10) level.addWall(drag.points, WALL_WIDTH);
    if (quick && !drag.moved) tryNudge(p);
  } else if (drag.mode === 'erase') {
    level.recordErase([...drag.removed], [...drag.added]);
    if (quick && drag.removed.size === 0 && drag.added.size === 0) tryNudge(p);
  }
  drag = null;
  tapAt = null;
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

window.addEventListener('keydown', (e) => {
  if (e.key >= '1' && e.key <= '5') {
    const tools: Tool[] = ['wall', 'hoop', 'bell', 'erase', 'thumb'];
    const t = tools[Number(e.key) - 1];
    if (t !== undefined) {
      tool = t;
      ui.setTool(t);
    }
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    level.undo();
  } else if (e.key === 'h' || e.key === '?') {
    ui.toggleHelp();
  } else if (e.key === 'Escape') {
    if (ui.askOpen) ui.hideAsk();
    else if (ui.pickerOpen) ui.hidePicker();
    else if (ui.helpOpen) ui.minimiseHelp();
  }
});

// ---------------------------------------------------------------- the loop

let time = 0;
let last = performance.now();
const params = new URLSearchParams(window.location.search);
/** `freeze` holds the fish still — the preview picture is made with the demo scene, frozen. */
const frozen = params.has('freeze');

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  time += dt;
  world.zones = zones;
  world.time = time;

  stepLevel(level, dt);
  if (!frozen) {
    stepFishes(world, dt);
    for (const f of fishes) {
      if (f.state === 'resident') stepResident(f, world, dt);
    }
    stepParticles(particles, dt, zones.h);
  }
  snowfall.step(dt, zones.w, zones.h);
  launchAnim = Math.max(0, launchAnim - dt);
  if (!firstSplash && fishes.some((f) => f.state === 'resident')) firstSplash = true;
  hintFade = Math.max(0, hintFade - dt * (firstSplash ? 0.5 : 0.055));

  draw();
  requestAnimationFrame(frame);
}

function liveStroke(): Wall | null {
  if (drag !== null && drag.mode === 'stroke') {
    return { kind: 'wall', id: -1, points: drag.points, width: WALL_WIDTH };
  }
  return null;
}

function draw(): void {
  ctx.setTransform(zones.dpr, 0, 0, zones.dpr, 0, 0);
  const { w, h } = zones;

  // The deep water-night the whole stage sits in.
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0e2233');
  bg.addColorStop(0.55, '#0a1826');
  bg.addColorStop(1, '#060f1a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  snowfall.draw(ctx, zones.playground);
  drawTankBack();
  drawLevel(ctx, level, time, liveStroke(), tool);
  for (const f of fishes) drawFish(ctx, f);
  drawParticles(ctx, particles);
  drawDispenser();
  drawTankFront();
  drawHint();
  drawAim();
}

/** The aim crosshair: where the page thinks your pointer is, in page coordinates. */
function drawAim(): void {
  if (!aim || aimAt === null) return;
  const { x, y } = aimAt;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 96, 96, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 14, y);
  ctx.lineTo(x + 14, y);
  ctx.moveTo(x, y - 14);
  ctx.lineTo(x, y + 14);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 128, 128, 0.95)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`(${Math.round(x)}, ${Math.round(y)})`, x + 12, y - 10);
  ctx.restore();
}

// ---------------------------------------------------------------- the scenery

function drawHint(): void {
  if (hintFade <= 0) return;
  const a = 0.55 * Math.min(1, hintFade);
  const parts = 'draw snowy walls  ·  place hoops & bells  ·  click the dispenser to release a guppy  ·  tap a fish to nudge it'.split('  ·  ');
  ctx.save();
  ctx.font = '500 12.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(207, 227, 255, ${a})`;
  const p = zones.playground;
  const cx = p.x + p.w / 2;
  const joined = parts.join('  ·  ');
  if (ctx.measureText(joined).width <= p.w - 24) {
    ctx.fillText(joined, cx, p.y + 24);
  } else {
    const mid = Math.ceil(parts.length / 2);
    ctx.fillText(parts.slice(0, mid).join('  ·  '), cx, p.y + 20);
    ctx.fillText(parts.slice(mid).join('  ·  '), cx, p.y + 38);
  }
  ctx.restore();
}

// The dispenser: warm wood, a glass hopper with guppies circling in it, a brass chute,
// and a nozzle that kicks when the machine fires.
function drawDispenser(): void {
  const { dispenser: d } = zones;
  const landscape = zones.orientation === 'landscape';
  const wood = ctx.createLinearGradient(d.x, 0, d.x + d.w, 0);
  wood.addColorStop(0, '#241708');
  wood.addColorStop(0.75, '#3d2a14');
  wood.addColorStop(1, '#4a3419');
  ctx.fillStyle = wood;
  ctx.fillRect(d.x, d.y, d.w, d.h);

  // Plank seams.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  const seam = landscape ? 46 : 34;
  ctx.beginPath();
  if (landscape) {
    for (let y = seam; y < d.h; y += seam) {
      ctx.moveTo(d.x, y);
      ctx.lineTo(d.x + d.w, y);
    }
  } else {
    for (let x = seam; x < d.w; x += seam) {
      ctx.moveTo(x, d.y);
      ctx.lineTo(x, d.y + d.h);
    }
  }
  ctx.stroke();

  // The hopper, with its three circling guppies.
  const hop = hopper();
  const kick = launchAnim > 0 ? Math.sin(launchAnim * 55) * 3.5 * (launchAnim / 0.35) : 0;
  ctx.save();
  ctx.translate(kick, 0);
  for (let i = 0; i < decoys.length; i++) {
    const df = decoys[i];
    if (df === undefined) continue;
    const a = time * (0.7 + i * 0.16) + i * 2.1;
    df.x = hop.cx + Math.cos(a) * hop.r * 0.45;
    df.y = hop.cy + Math.sin(a * 1.35) * hop.r * 0.5;
    df.facing = Math.sin(a) <= 0 ? 1 : -1;
    df.vx = Math.abs(Math.sin(a)) * 34;
    df.vy = 0;
    df.phase = time * 4 + i * 1.7;
    df.tilt = 0;
    df.squash = 0;
    drawFish(ctx, df);
  }
  ctx.beginPath();
  ctx.arc(hop.cx, hop.cy, hop.r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(150, 200, 235, 0.1)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(190, 220, 245, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hop.cx - hop.r * 0.3, hop.cy - hop.r * 0.32, hop.r * 0.52, Math.PI * 1.05, Math.PI * 1.6);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // The brass chute from the hopper down to the nozzle.
  const n = nozzle();
  const chuteFrom = { x: hop.cx, y: hop.cy + hop.r * 0.72 };
  const chuteTo = { x: n.x - (landscape ? 14 : 0), y: n.y - (landscape ? 0 : 14) };
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(chuteFrom.x, chuteFrom.y);
  ctx.lineTo(chuteTo.x, chuteTo.y);
  ctx.strokeStyle = '#7c5a22';
  ctx.lineWidth = 15;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(chuteFrom.x, chuteFrom.y);
  ctx.lineTo(chuteTo.x, chuteTo.y);
  ctx.strokeStyle = '#c99a3c';
  ctx.lineWidth = 9;
  ctx.stroke();

  // The nozzle itself, and a flash when it fires.
  ctx.beginPath();
  ctx.arc(n.x, n.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#241708';
  ctx.fill();
  ctx.strokeStyle = '#e3b45c';
  ctx.lineWidth = 3;
  ctx.stroke();
  if (launchAnim > 0.18) {
    ctx.beginPath();
    ctx.arc(n.x, n.y, 12 + (0.35 - launchAnim) * 34, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 224, 150, ${(launchAnim - 0.18) * 3})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // The brass edge facing the playground, with a slow inviting pulse.
  const pulse = 0.5 + 0.22 * Math.sin(time * 2);
  ctx.strokeStyle = '#c99a3c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (landscape) {
    ctx.moveTo(d.x + d.w - 1.5, d.y);
    ctx.lineTo(d.x + d.w - 1.5, d.y + d.h);
  } else {
    ctx.moveTo(d.x, d.y + d.h - 1.5);
    ctx.lineTo(d.x + d.w, d.y + d.h - 1.5);
  }
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 214, 120, ${pulse * 0.4})`;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Rivets along the brass edge.
  ctx.fillStyle = '#e2b455';
  const step = 64;
  if (landscape) {
    for (let y = 32; y < d.h; y += step) {
      ctx.beginPath();
      ctx.arc(d.x + d.w - 12, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let x = 24; x < d.w; x += step) {
      ctx.beginPath();
      ctx.arc(x, d.y + d.h - 12, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// The tank, behind the fish: glass tint, water, light shafts, the waterline, and the residents.
function drawTankBack(): void {
  const { tank: t, water } = zones;
  ctx.save();
  roundRectPath(ctx, t, 12);
  ctx.fillStyle = 'rgba(120, 180, 220, 0.07)';
  ctx.fill();
  ctx.clip();

  const wg = ctx.createLinearGradient(0, water.y, 0, water.y + water.h);
  wg.addColorStop(0, 'rgba(64, 156, 196, 0.34)');
  wg.addColorStop(1, 'rgba(20, 78, 116, 0.5)');
  ctx.fillStyle = wg;
  ctx.fillRect(water.x, water.y, water.w, water.h);

  ctx.fillStyle = 'rgba(190, 226, 255, 0.05)';
  for (const fx of [0.3, 0.62]) {
    ctx.beginPath();
    ctx.moveTo(water.x + water.w * fx - 8, water.y);
    ctx.lineTo(water.x + water.w * fx + 26, water.y);
    ctx.lineTo(water.x + water.w * fx + 52, water.y + water.h);
    ctx.lineTo(water.x + water.w * fx - 34, water.y + water.h);
    ctx.closePath();
    ctx.fill();
  }

  // The waterline, a hair of light where air meets water, breathing very slightly.
  ctx.strokeStyle = 'rgba(214, 240, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= water.w; x += 8) {
    const y = water.y + 1 + Math.sin(time * 1.6 + x * 0.06) * 1.1;
    if (x === 0) ctx.moveTo(water.x + x, y);
    else ctx.lineTo(water.x + x, y);
  }
  ctx.stroke();

  // The residents, kept inside the glass.
  ctx.save();
  ctx.beginPath();
  ctx.rect(water.x - 2, water.y - 2, water.w + 4, water.h + 4);
  ctx.clip();
  for (const f of fishes) {
    if (f.state === 'resident') drawFish(ctx, f);
  }
  ctx.restore();
  ctx.restore();
}

// The tank, in front of everything: the glass edges and the highlight down one corner.
function drawTankFront(): void {
  const { tank: t } = zones;
  roundRectPath(ctx, t, 12);
  ctx.strokeStyle = 'rgba(178, 216, 244, 0.4)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(230, 246, 255, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(t.x + 7, t.y + 22);
  ctx.lineTo(t.x + 7, t.y + t.h - 16);
  ctx.stroke();
}

requestAnimationFrame(frame);

// ---------------------------------------------------------------- the demo scene

// `?demo` seeds a small contraption already built, a few guppies in flight and three residents
// in the tank — the scene the preview picture is made of, and a way to see the page alive at once.
function seedDemo(): void {
  const p = zones.playground;
  const water = zones.water;

  // A wavy shelf across the upper playground.
  const shelf: Point[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    shelf.push({
      x: p.x + p.w * (0.06 + 0.44 * t),
      y: p.y + p.h * (0.3 + 0.1 * Math.sin(t * Math.PI * 2)),
    });
  }
  level.addWall(shelf, WALL_WIDTH);

  // A ramp sliding down towards the tank.
  const ramp: Point[] = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    ramp.push({ x: p.x + p.w * (0.48 + 0.4 * t), y: p.y + p.h * (0.42 + 0.34 * t) });
  }
  level.addWall(ramp, WALL_WIDTH);

  // A little catch shelf under the bells.
  const catch1: Point[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    catch1.push({ x: p.x + p.w * (0.62 + 0.24 * t), y: p.y + p.h * (0.16 + 0.05 * t) });
  }
  level.addWall(catch1, WALL_WIDTH);

  const hoopA = level.addHoop(p.x + p.w * 0.3, p.y + p.h * 0.62);
  hoopA.angle = -0.45;
  const hoopB = level.addHoop(p.x + p.w * 0.74, p.y + p.h * 0.28);
  hoopB.angle = 0.7;

  const bellSpots: [number, number, number][] = [
    [0.55, 0.2, 0],
    [0.68, 0.12, 2],
    [0.81, 0.2, 4],
    [0.42, 0.78, 5],
  ];
  for (const [fx, fy, note] of bellSpots) level.addBell(p.x + p.w * fx, p.y + p.h * fy, note);

  // Three residents, already at home.
  for (let i = 0; i < 3; i++) {
    const f = spawnFish(water.x + water.w * (0.25 + 0.25 * i), water.y + water.h * (0.35 + 0.15 * i), 24, 0);
    f.state = 'resident';
    f.waitT = 0.5 + i;
    fishes.push(f);
  }

  // Two on their way.
  fishes.push(spawnFish(p.x + p.w * 0.16, p.y + p.h * 0.12, 150, -50));
  fishes.push(spawnFish(p.x + p.w * 0.55, p.y + p.h * 0.55, 70, 130));
}

if (params.has('demo')) seedDemo();

// A small handle on the live machine: for the tests, and for anyone curious enough to open
// the console and ask `fishtank.level.items` where things really landed.
(window as unknown as { fishtank?: unknown }).fishtank = {
  level,
  fishes,
  particles,
  zones: (): Zones => zones,
};