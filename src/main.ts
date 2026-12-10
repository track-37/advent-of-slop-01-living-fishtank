// The page starts here: a stage with a dispenser, a playground and a tank, and a loop that will fill them.
import { computeZones, roundRectPath, type Zones } from './layout';

const canvasEl = document.querySelector<HTMLCanvasElement>('#stage');
if (canvasEl === null) throw new Error('Missing #stage in index.html');
const canvas: HTMLCanvasElement = canvasEl;
const context = canvas.getContext('2d');
if (context === null) throw new Error('The canvas has no 2d context');
const ctx: CanvasRenderingContext2D = context;

let zones: Zones = computeZones(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  zones = computeZones(w, h, dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  draw();
  requestAnimationFrame(frame);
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

  drawDispenser();
  drawTank();
}

// The dispenser column: warm wood, a brass edge towards the playground, and a soft glow from within.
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

  // The glass box.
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