// The guppies: generic, colourful, drawn in code — no two quite the same hue.
// A guppy is a body, a big flowy tail, a small dorsal fin and one round eye.

export type FishState = 'flying' | 'resident' | 'ghost' | 'gone';

export type Fish = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: number;
  /** -1..1, eased: the visual flip between facing left and facing right. */
  facing: number;
  tilt: number;
  phase: number;
  squash: number;
  squashV: number;
  /** Seconds since launch — the ghost clock. */
  age: number;
  grey: number;
  state: FishState;
  goneT: number;
  ghostT: number;
  wispT: number;
  /** Wander target and timers, for the residents of the tank. */
  tx: number;
  ty: number;
  waitT: number;
  bubbleT: number;
  lastHoopId: number;
  hoopCd: number;
  lastSoundT: number;
  /** The bells this fish is currently inside — it rings a bell when it enters one. */
  bellsIn: number[];
  /** Held by the thumb: no gravity, no collisions, no ghost clock — just carried. */
  held: boolean;
};

const HUES = [16, 42, 186, 205, 268, 322, 152];

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export function spawnFish(x: number, y: number, vx: number, vy: number): Fish {
  const h = HUES[Math.floor(Math.random() * HUES.length)] ?? 200;
  return {
    x,
    y,
    vx,
    vy,
    r: 10,
    hue: h + rand(-9, 9),
    facing: vx >= 0 ? 1 : -1,
    tilt: 0,
    phase: rand(0, Math.PI * 2),
    squash: 0,
    squashV: 0,
    age: 0,
    grey: 0,
    state: 'flying',
    goneT: 0,
    ghostT: 0,
    wispT: 0,
    tx: x,
    ty: y,
    waitT: 0,
    bubbleT: rand(2, 6),
    lastHoopId: -1,
    hoopCd: 0,
    lastSoundT: -99,
    bellsIn: [],
    held: false,
  };
}

/** Facing, tilt, the squash spring and the wiggle — shared by fliers and residents. */
export function updateAppearance(f: Fish, dt: number): void {
  const sp = Math.hypot(f.vx, f.vy);

  // Commit to a side only when clearly travelling that way; otherwise keep the current facing.
  const dir = f.vx > 26 ? 1 : f.vx < -26 ? -1 : f.facing >= 0 ? 1 : -1;
  f.facing += (dir - f.facing) * Math.min(1, dt * 9);

  // Tilt along the flight path, in the fish's own mirrored frame.
  let tiltT = 0;
  if (sp > 26) {
    const a = Math.atan2(f.vy, f.vx);
    const rel = dir >= 0 ? a : a - Math.PI;
    const wrapped = Math.atan2(Math.sin(rel), Math.cos(rel));
    const local = dir >= 0 ? wrapped : -wrapped;
    tiltT = Math.max(-0.55, Math.min(0.55, local)) * Math.min(1, sp / 170);
  }
  f.tilt += (tiltT - f.tilt) * Math.min(1, dt * 7);

  // The squash spring: impacts flatten the fish, and it wobbles back.
  f.squashV += (-170 * f.squash - 13 * f.squashV) * dt;
  f.squash += f.squashV * dt;
  f.squash = Math.max(-0.4, Math.min(0.4, f.squash));

  // The wiggle speeds up with motion.
  f.phase += dt * (3 + Math.min(9, sp * 0.05));
}

export function drawFish(ctx: CanvasRenderingContext2D, f: Fish): void {
  const ghost = f.state === 'ghost';
  let alpha = 1;
  if (f.state === 'gone') alpha = Math.max(0, 1 - f.goneT);
  if (ghost) alpha = 0.52;

  // Colours: a ghost is pale blue; a fish running out of time drains to grey.
  const hue = ghost ? 208 : f.hue;
  const sat = (ghost ? 32 : 78) * (1 - f.grey * 0.85);
  const col = (l: number, a: number, dl = 0, ds = 0): string => {
    const s = Math.max(0, Math.min(100, sat + ds));
    const ll = Math.max(0, Math.min(96, l + dl + (62 - l) * f.grey * 0.4));
    return `hsla(${hue}, ${Math.round(s)}%, ${Math.round(ll)}%, ${a})`;
  };

  const r = f.r;
  const bend = Math.sin(f.phase) * r * 0.16;
  const sp = Math.hypot(f.vx, f.vy);
  const tailAmp = r * (0.35 + Math.min(0.75, sp / 260)) * (ghost ? 1.5 : 1);
  const tw = Math.sin(f.phase - 0.7) * tailAmp;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(f.x, f.y);
  const fs = Math.abs(f.facing) < 0.2 ? (f.facing >= 0 ? 0.2 : -0.2) : f.facing;
  ctx.scale(fs * (1 + f.squash * 0.8), 1 - f.squash * 0.55);
  ctx.rotate(f.tilt);

  // The tail: a big flowing fan, swept by the wiggle.
  ctx.beginPath();
  ctx.moveTo(-0.95 * r, bend * 0.7);
  ctx.quadraticCurveTo(-1.6 * r, bend * 0.7 + tw * 0.35, -2.15 * r, -0.8 * r + tw);
  ctx.quadraticCurveTo(-1.7 * r, tw * 0.9, -2.15 * r, 0.9 * r + tw);
  ctx.quadraticCurveTo(-1.55 * r, bend * 0.7 + tw * 0.3, -0.95 * r, bend * 0.7);
  ctx.closePath();
  ctx.fillStyle = col(52, 0.88, 0, 10);
  ctx.fill();
  // An inner fan, lighter, the way a guppy's tail catches light.
  ctx.beginPath();
  ctx.moveTo(-1.0 * r, bend * 0.7);
  ctx.quadraticCurveTo(-1.5 * r, bend * 0.7 + tw * 0.3, -1.8 * r, -0.5 * r + tw * 0.7);
  ctx.quadraticCurveTo(-1.5 * r, tw * 0.7, -1.8 * r, 0.55 * r + tw * 0.7);
  ctx.closePath();
  ctx.fillStyle = col(64, 0.45, 0, 4);
  ctx.fill();

  // The body.
  ctx.beginPath();
  ctx.moveTo(1.28 * r, 0);
  ctx.quadraticCurveTo(0.9 * r, -0.62 * r + bend * 0.2, 0.1 * r, -0.66 * r + bend * 0.6);
  ctx.quadraticCurveTo(-0.6 * r, -0.66 * r + bend, -1.02 * r, bend * 0.7 - 0.1 * r);
  ctx.quadraticCurveTo(-0.6 * r, 0.66 * r + bend, 0.15 * r, 0.6 * r + bend * 0.5);
  ctx.quadraticCurveTo(0.95 * r, 0.5 * r, 1.28 * r, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -0.7 * r, 0, 0.7 * r);
  g.addColorStop(0, col(66, 0.97));
  g.addColorStop(0.55, col(56, 0.97));
  g.addColorStop(1, col(44, 0.97));
  ctx.fillStyle = g;
  ctx.fill();

  // The dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-0.42 * r, -0.5 * r + bend * 0.8);
  ctx.quadraticCurveTo(-0.05 * r, -1.12 * r + bend * 0.6, 0.3 * r, -0.52 * r + bend * 0.5);
  ctx.closePath();
  ctx.fillStyle = col(48, 0.85, 0, 6);
  ctx.fill();

  // The anal fin, its small cousin below.
  ctx.beginPath();
  ctx.moveTo(-0.5 * r, 0.48 * r + bend);
  ctx.quadraticCurveTo(-0.25 * r, 0.92 * r + bend * 0.8, 0.05 * r, 0.5 * r + bend * 0.6);
  ctx.closePath();
  ctx.fillStyle = col(48, 0.8, 0, 6);
  ctx.fill();

  // Stripes down the flank.
  ctx.strokeStyle = col(36, 0.22, 0, 6);
  ctx.lineWidth = r * 0.14;
  ctx.lineCap = 'round';
  for (const sx of [-0.45, -0.1, 0.25]) {
    ctx.beginPath();
    ctx.moveTo(sx * r, -0.48 * r + bend * 0.7);
    ctx.quadraticCurveTo((sx - 0.12) * r, 0, sx * r, 0.46 * r + bend * 0.6);
    ctx.stroke();
  }

  // The gill plate.
  ctx.beginPath();
  ctx.arc(0.52 * r, 0.02 * r, 0.4 * r, -0.9, 0.9);
  ctx.strokeStyle = col(38, 0.3);
  ctx.lineWidth = r * 0.09;
  ctx.stroke();

  // The pectoral fin, flapping.
  const flap = Math.sin(f.phase * 1.35) * 0.5;
  ctx.save();
  ctx.translate(0.3 * r, 0.3 * r);
  ctx.rotate(0.5 + flap);
  ctx.beginPath();
  ctx.ellipse(0.16 * r, 0, 0.3 * r, 0.13 * r, 0, 0, Math.PI * 2);
  ctx.fillStyle = col(66, 0.55);
  ctx.fill();
  ctx.restore();

  // One round eye, with a light in it.
  ctx.beginPath();
  ctx.arc(0.82 * r, -0.16 * r, 0.21 * r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(242, 249, 255, 0.95)';
  ctx.fill();
  const lookX = Math.max(-1, Math.min(1, f.vx / 240)) * 0.05 * r;
  ctx.beginPath();
  ctx.arc(0.86 * r + lookX, -0.16 * r, 0.11 * r, 0, Math.PI * 2);
  ctx.fillStyle = '#16222e';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.8 * r, -0.23 * r, 0.05 * r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();

  // A mouth, briefly surprised.
  ctx.beginPath();
  ctx.moveTo(1.22 * r, 0.1 * r);
  ctx.quadraticCurveTo(1.1 * r, 0.22 * r, 0.98 * r, 0.18 * r);
  ctx.strokeStyle = col(34, 0.5);
  ctx.lineWidth = r * 0.07;
  ctx.stroke();

  ctx.restore();
}