// The page starts here: a stage with a dispenser, a playground and a tank, a contraption you draw on it,
// and a loop that will fill it with fish.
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
import { Snowfall } from './particles';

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
let tool: Tool = 'wall';

const ui = new Ui({
  onTool: (t) => {
    tool = t;
    ui.setTool(t);
    ui.hidePicker();
  },
  onUndo: () => level.undo(),
  onClear: () => level.clear(),
  onMute: (muted) => {
    sound.setMuted(muted);
    ui.setMuted(muted);
  },
});
ui.setTool(tool);

function applyZones(next: Zones): void {
  const prev = zones;
  zones = next;
  // The contraption lives in screen pixels; when the window changes shape, stretch it along.
  const sx = next.playground.w / Math.max(1, prev.playground.w);
  const sy = next.playground.h / Math.max(1, prev.playground.h);
  if (Math.abs(sx - 1) > 0.002 || Math.abs(sy - 1) > 0.002) level.scale(sx, sy);
  snowfall.resize(next.w, next.h);
  ui.positionToolbar(next.orientation === 'landscape', next.tank.h);
}

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  applyZones(computeZones(w, h, dpr));
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- drawing input

type Drag =
  | { mode: 'stroke'; points: Point[]; startX: number; startY: number; moved: boolean }
  | { mode: 'rotate'; hoop: Hoop }
  | { mode: 'erase'; erased: Set<Item> };

let drag: Drag | null = null;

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

function eraseAt(p: Point, erased: Set<Item>): void {
  for (const item of level.eraseAt(p.x, p.y)) {
    level.removeItem(item);
    erased.add(item);
  }
}

canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  const p = pos(e);
  if (ui.pickerOpen) {
    ui.hidePicker();
    return;
  }
  if (inRect(zones.dispenser, p.x, p.y, 4)) return; // the machine itself: launches come with the fish
  if (!inRect(zones.playground, p.x, p.y)) return;
  canvas.setPointerCapture(e.pointerId);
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
    const erased = new Set<Item>();
    eraseAt(p, erased);
    drag = { mode: 'erase', erased };
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (drag === null) return;
  const p = pos(e);
  if (drag.mode === 'stroke') {
    const last = drag.points[drag.points.length - 1];
    if (last === undefined || Math.hypot(p.x - last.x, p.y - last.y) > 3.5) drag.points.push(p);
    if (Math.hypot(p.x - drag.startX, p.y - drag.startY) > 4) drag.moved = true;
  } else if (drag.mode === 'rotate') {
    drag.hoop.angle = Math.atan2(p.y - drag.hoop.y, p.x - drag.hoop.x);
  } else {
    eraseAt(p, drag.erased);
  }
});

function endDrag(e: PointerEvent): void {
  if (drag === null) return;
  if (drag.mode === 'stroke') {
    let len = 0;
    for (let i = 1; i < drag.points.length; i++) {
      const a = drag.points[i - 1];
      const b = drag.points[i];
      if (a !== undefined && b !== undefined) len += Math.hypot(b.x - a.x, b.y - a.y);
    }
    if (drag.points.length >= 2 && len > 10) level.addWall(drag.points, WALL_WIDTH);
  } else if (drag.mode === 'erase') {
    level.recordRemoval([...drag.erased]);
  }
  drag = null;
  void e;
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

window.addEventListener('keydown', (e) => {
  if (e.key >= '1' && e.key <= '4') {
    const tools: Tool[] = ['wall', 'hoop', 'bell', 'erase'];
    const t = tools[Number(e.key) - 1];
    if (t !== undefined) {
      tool = t;
      ui.setTool(t);
    }
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    level.undo();
  } else if (e.key === 'Escape') {
    ui.hidePicker();
  }
});

// ---------------------------------------------------------------- the loop

let time = 0;
let last = performance.now();

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  time += dt;
  stepLevel(level, dt);
  snowfall.step(dt, zones.w, zones.h);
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
  drawDispenser();
  drawTank();
  drawLevel(ctx, level, time, liveStroke(), tool);
}

// The dispenser column: warm wood, a brass edge towards the playground, and rivets to prove it.
function drawDispenser(): void {
  const { dispenser: d } = zones;
  const wood = ctx.createLinearGradient(d.x, 0, d.x + d.w, 0);
  wood.addColorStop(0, '#241708');
  wood.addColorStop(0.75, '#3d2a14');
  wood.addColorStop(1, '#4a3419');
  ctx.fillStyle = wood;
  ctx.fillRect(d.x, d.y, d.w, d.h);

  // Plank seams.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  const seam = zones.orientation === 'landscape' ? 46 : 34;
  ctx.beginPath();
  if (zones.orientation === 'landscape') {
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

  // The brass edge facing the playground.
  ctx.strokeStyle = '#c99a3c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (zones.orientation === 'landscape') {
    ctx.moveTo(d.x + d.w - 1.5, d.y);
    ctx.lineTo(d.x + d.w - 1.5, d.y + d.h);
  } else {
    ctx.moveTo(d.x, d.y + d.h - 1.5);
    ctx.lineTo(d.x + d.w, d.y + d.h - 1.5);
  }
  ctx.stroke();

  // Rivets along the brass edge.
  ctx.fillStyle = '#e2b455';
  const step = 64;
  if (zones.orientation === 'landscape') {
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

// The tank: glass, water, a rim, and light from above. Minimal zen — nothing else lives in it.
function drawTank(): void {
  const { tank: t, water } = zones;

  ctx.save();
  roundRectPath(ctx, t, 12);
  ctx.fillStyle = 'rgba(120, 180, 220, 0.07)';
  ctx.fill();
  ctx.clip();

  // The water inside.
  const wg = ctx.createLinearGradient(0, water.y, 0, water.y + water.h);
  wg.addColorStop(0, 'rgba(64, 156, 196, 0.34)');
  wg.addColorStop(1, 'rgba(20, 78, 116, 0.5)');
  ctx.fillStyle = wg;
  ctx.fillRect(water.x, water.y, water.w, water.h);

  // Two soft light shafts from the open top.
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

  // The waterline, a hair of light where air meets water.
  ctx.strokeStyle = 'rgba(214, 240, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(water.x, water.y + 1);
  ctx.lineTo(water.x + water.w, water.y + 1);
  ctx.stroke();
  ctx.restore();

  // The glass edges, over everything.
  roundRectPath(ctx, t, 12);
  ctx.strokeStyle = 'rgba(178, 216, 244, 0.4)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // A highlight down one corner, the way glass catches a lamp.
  ctx.strokeStyle = 'rgba(230, 246, 255, 0.22)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(t.x + 7, t.y + 22);
  ctx.lineTo(t.x + 7, t.y + t.h - 16);
  ctx.stroke();
}

requestAnimationFrame(frame);