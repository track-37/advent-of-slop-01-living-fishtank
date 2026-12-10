// The contraption you draw: snowy walls for guppies to slide on, brass hoops that fling them,
// and bells that tinkle as they pass. Everything lives in screen pixels.

export type Point = { x: number; y: number };

export type Tool = 'wall' | 'hoop' | 'bell' | 'erase' | 'thumb';

export type Wall = { kind: 'wall'; id: number; points: Point[]; width: number };
export type Hoop = { kind: 'hoop'; id: number; x: number; y: number; r: number; angle: number; flash: number };
export type Bell = { kind: 'bell'; id: number; x: number; y: number; note: number; swing: number; phase: number };
export type Item = Wall | Hoop | Bell;

/** A thick segment — one piece of a wall stroke, for the fish to slide along. */
export type Segment = { ax: number; ay: number; bx: number; by: number; r: number };

export type Note = { name: string; freq: number };

/** One octave and a fifth of C major — whatever the player stacks, it rings together. */
export const NOTES: Note[] = [
  { name: 'C', freq: 261.63 },
  { name: 'D', freq: 293.66 },
  { name: 'E', freq: 329.63 },
  { name: 'F', freq: 349.23 },
  { name: 'G', freq: 392.0 },
  { name: 'A', freq: 440.0 },
  { name: 'B', freq: 493.88 },
  { name: 'C5', freq: 523.25 },
];

export const WALL_WIDTH = 13;
export const HOOP_RADIUS = 38;
/** How close the eraser path must pass to cut a wall stroke. */
export const ERASE_RADIUS = 16;

type Action =
  | { kind: 'add'; item: Item }
  | { kind: 'replace'; removed: Item[]; added: Item[] };

/** The closest point on segment ab to (px, py), and the distance to it. */
export function closestOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { x: number; y: number; d: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx;
  const y = ay + t * dy;
  return { x, y, d: Math.hypot(px - x, py - y) };
}

export class Level {
  items: Item[] = [];
  private undoStack: Action[] = [];
  private nextId = 1;
  private segs: Segment[] | null = null;

  addWall(points: Point[], width: number): void {
    const wall: Wall = { kind: 'wall', id: this.nextId++, points, width };
    this.items.push(wall);
    this.undoStack.push({ kind: 'add', item: wall });
    this.segs = null;
  }

  addHoop(x: number, y: number): Hoop {
    const hoop: Hoop = { kind: 'hoop', id: this.nextId++, x, y, r: HOOP_RADIUS, angle: 0, flash: 0 };
    this.items.push(hoop);
    this.undoStack.push({ kind: 'add', item: hoop });
    return hoop;
  }

  addBell(x: number, y: number, note: number): Bell {
    const bell: Bell = { kind: 'bell', id: this.nextId++, x, y, note, swing: 0, phase: 0 };
    this.items.push(bell);
    this.undoStack.push({ kind: 'add', item: bell });
    return bell;
  }

  undo(): void {
    const action = this.undoStack.pop();
    if (action === undefined) return;
    if (action.kind === 'add') {
      const i = this.items.indexOf(action.item);
      if (i >= 0) this.items.splice(i, 1);
    } else {
      // Undo a replace by inverting it: the fragments out, the originals back in.
      for (const item of action.added) {
        const i = this.items.indexOf(item);
        if (i >= 0) this.items.splice(i, 1);
      }
      this.items.push(...action.removed);
    }
    this.segs = null;
  }

  clear(): void {
    if (this.items.length === 0) return;
    this.undoStack.push({ kind: 'replace', removed: [...this.items], added: [] });
    this.items = [];
    this.segs = null;
  }

  /** Cut a wall around a point: the surviving runs become new walls. */
  private cutWall(wall: Wall, x: number, y: number): Wall[] {
    const runs: Point[][] = [];
    let run: Point[] = [];
    for (const p of wall.points) {
      if (Math.hypot(p.x - x, p.y - y) <= ERASE_RADIUS) {
        if (run.length >= 2) runs.push(run);
        run = [];
      } else {
        run.push(p);
      }
    }
    if (run.length >= 2) runs.push(run);
    return runs.map((points) => ({ kind: 'wall' as const, id: this.nextId++, points, width: wall.width }));
  }

  /** Apply an erase live: originals out, fragments in. */
  applyErase(removed: Item[], added: Item[]): void {
    for (const item of removed) {
      const i = this.items.indexOf(item);
      if (i >= 0) this.items.splice(i, 1);
    }
    this.items.push(...added);
    this.segs = null;
  }

  /** Record everything one erase drag touched as a single undoable action. */
  recordErase(removed: Item[], added: Item[]): void {
    if (removed.length === 0 && added.length === 0) return;
    this.undoStack.push({ kind: 'replace', removed, added });
  }

  /** The thick segments of every wall, cached until the level changes. */
  get segments(): Segment[] {
    if (this.segs === null) {
      const out: Segment[] = [];
      for (const item of this.items) {
        if (item.kind !== 'wall') continue;
        const r = item.width / 2;
        for (let i = 0; i + 1 < item.points.length; i++) {
          const a = item.points[i];
          const b = item.points[i + 1];
          if (a !== undefined && b !== undefined) out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, r });
        }
      }
      this.segs = out;
    }
    return this.segs;
  }

  hitWallAt(wall: Wall, x: number, y: number): boolean {
    for (let i = 0; i + 1 < wall.points.length; i++) {
      const a = wall.points[i];
      const b = wall.points[i + 1];
      if (a === undefined || b === undefined) continue;
      const c = closestOnSegment(x, y, a.x, a.y, b.x, b.y);
      if (c.d <= wall.width / 2 + 10) return true;
    }
    return wall.points.length === 1 && Math.hypot(wall.points[0]!.x - x, wall.points[0]!.y - y) <= wall.width / 2 + 10;
  }

  hitWall(x: number, y: number): Wall | null {
    for (const item of this.items) {
      if (item.kind === 'wall' && this.hitWallAt(item, x, y)) return item;
    }
    return null;
  }

  hitHoop(x: number, y: number): Hoop | null {
    for (const item of this.items) {
      if (item.kind !== 'hoop') continue;
      const d = Math.hypot(x - item.x, y - item.y);
      if (Math.abs(d - item.r) <= 17) return item;
    }
    return null;
  }

  hitBell(x: number, y: number): Bell | null {
    for (const item of this.items) {
      if (item.kind !== 'bell') continue;
      if (Math.hypot(x - item.x, y - item.y) <= 24) return item;
    }
    return null;
  }

  /** Everything under a point for the eraser: bells and hoops whole, walls cut where it passes. */
  eraseAt(x: number, y: number): { removed: Item[]; added: Item[] } {
    const removed: Item[] = [];
    const added: Item[] = [];
    const bell = this.hitBell(x, y);
    if (bell !== null) removed.push(bell);
    const hoop = this.hitHoop(x, y);
    if (hoop !== null) removed.push(hoop);
    for (const wall of [...this.items]) {
      if (wall.kind !== 'wall') continue;
      if (!this.hitWallAt(wall, x, y)) continue;
      removed.push(wall);
      added.push(...this.cutWall(wall, x, y));
    }
    return { removed, added };
  }

  /** Scale the whole contraption when the window changes shape. */
  scale(sx: number, sy: number): void {
    for (const item of this.items) {
      if (item.kind === 'wall') {
        for (const p of item.points) {
          p.x *= sx;
          p.y *= sy;
        }
      } else {
        item.x *= sx;
        item.y *= sy;
      }
    }
    this.segs = null;
  }
}

/** Swing and flash decay — called once per frame. */
export function stepLevel(level: Level, dt: number): void {
  for (const item of level.items) {
    if (item.kind === 'hoop') {
      item.flash *= Math.exp(-4 * dt);
    } else if (item.kind === 'bell') {
      item.phase += dt;
      item.swing *= Math.exp(-2.2 * dt);
      if (item.swing < 0.01) item.swing = 0;
    }
  }
}

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

function tracePath(ctx: CanvasRenderingContext2D, points: Point[], dx: number, dy: number): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p === undefined) continue;
    if (i === 0) ctx.moveTo(p.x + dx, p.y + dy);
    else ctx.lineTo(p.x + dx, p.y + dy);
  }
}

function drawWall(ctx: CanvasRenderingContext2D, wall: Wall, time: number, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pts = wall.points;
  if (pts.length < 2) {
    const p = pts[0];
    if (p !== undefined) {
      ctx.fillStyle = '#e8f1fb';
      ctx.beginPath();
      ctx.arc(p.x, p.y, wall.width / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  // The cool shadow packed snow casts on itself.
  tracePath(ctx, pts, 0, 2.5);
  ctx.strokeStyle = 'rgba(146, 176, 212, 0.8)';
  ctx.lineWidth = wall.width;
  ctx.stroke();
  // The body.
  tracePath(ctx, pts, 0, 0);
  ctx.strokeStyle = '#e8f1fb';
  ctx.lineWidth = wall.width;
  ctx.stroke();
  // A highlight along the top, the way moonlight sits on a ridge.
  tracePath(ctx, pts, 0, -wall.width * 0.22);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = wall.width * 0.34;
  ctx.stroke();
  // Glints that twinkle, planted deterministically along the stroke.
  ctx.lineWidth = 1.2;
  for (let i = 0; i < pts.length; i += 4) {
    const p = pts[i];
    if (p === undefined) continue;
    const h = hash(p.x * 0.7 + p.y * 1.3 + i * 7.7);
    if (h > 0.4) continue;
    const tw = 0.5 + 0.5 * Math.sin(time * 2.2 + h * 40);
    const s = 2 + h * 3;
    const gy = p.y - 2;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.3 + 0.5 * tw})`;
    ctx.beginPath();
    ctx.moveTo(p.x - s, gy);
    ctx.lineTo(p.x + s, gy);
    ctx.moveTo(p.x, gy - s);
    ctx.lineTo(p.x, gy + s);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHoop(ctx: CanvasRenderingContext2D, hoop: Hoop, time: number, showHandles: boolean): void {
  const { x, y, r, angle } = hoop;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  ctx.save();
  if (hoop.flash > 0.02) {
    ctx.shadowColor = `rgba(255, 214, 120, ${Math.min(1, hoop.flash)})`;
    ctx.shadowBlur = 24 * hoop.flash;
  }
  // The band: a darker rim under a brighter one, like polished brass.
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#96702c';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#e3b45c';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Wrapping stitches around the band.
  ctx.strokeStyle = 'rgba(84, 56, 18, 0.65)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a = angle + Math.PI / 4 + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 4.5), y + Math.sin(a) * (r - 4.5));
    ctx.lineTo(x + Math.cos(a) * (r + 4.5), y + Math.sin(a) * (r + 4.5));
    ctx.stroke();
  }
  // Two chevrons pointing the way the hoop throws.
  const glow = 0.7 + 0.3 * Math.sin(time * 3);
  ctx.strokeStyle = `rgba(255, 224, 150, ${glow})`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  for (const off of [-0.3, 0.36]) {
    const cx = x + ca * r * off;
    const cy = y + sa * r * off;
    const px = -sa;
    const py = ca;
    const s = 8.5;
    ctx.beginPath();
    ctx.moveTo(cx - ca * s + px * s * 0.85, cy - sa * s + py * s * 0.85);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx - ca * s - px * s * 0.85, cy - sa * s - py * s * 0.85);
    ctx.stroke();
  }
  // Knobs on the sides when the hoop tool is out: these are what you drag to swing the hoop around.
  if (showHandles) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (const s of [1, -1]) {
      ctx.beginPath();
      ctx.arc(x + ca * r * s, y + sa * r * s, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBell(ctx: CanvasRenderingContext2D, bell: Bell): void {
  const note = NOTES[bell.note];
  ctx.save();
  ctx.translate(bell.x, bell.y);
  // A ripple in the air while it swings.
  if (bell.swing > 0.04) {
    ctx.strokeStyle = `rgba(255, 226, 150, ${bell.swing * 0.5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + (1 - bell.swing) * 30, 0, Math.PI * 2);
    ctx.stroke();
  }
  // No hook above the dome: the round bell reads as centred on the point it was placed at,
  // not as hanging from it.
  // The body, swinging from its own centre.
  const swingAngle = Math.sin(bell.phase * 15) * bell.swing * 0.4;
  ctx.rotate(swingAngle);
  const g = ctx.createLinearGradient(-11, 0, 11, 0);
  g.addColorStop(0, '#a97c2f');
  g.addColorStop(0.45, '#e7c169');
  g.addColorStop(1, '#b98a34');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-11.5, 9);
  ctx.quadraticCurveTo(-11, -4, -4.5, -9.5);
  ctx.quadraticCurveTo(0, -13.5, 4.5, -9.5);
  ctx.quadraticCurveTo(11, -4, 11.5, 9);
  ctx.quadraticCurveTo(0, 12.5, -11.5, 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(70, 45, 12, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // The clapper.
  ctx.fillStyle = '#7c5a22';
  ctx.beginPath();
  ctx.arc(0, 11.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // A highlight, the way brass catches a lamp.
  ctx.strokeStyle = 'rgba(255, 244, 214, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-3, -2, 6.5, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();
  ctx.rotate(-swingAngle);
  // The note it is tuned to, cut small under the bell.
  if (note !== undefined) {
    ctx.fillStyle = 'rgba(207, 227, 255, 0.6)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(note.name, 0, 27);
  }
  ctx.restore();
}

export function drawLevel(
  ctx: CanvasRenderingContext2D,
  level: Level,
  time: number,
  live: Wall | null,
  tool: Tool,
): void {
  for (const item of level.items) {
    if (item.kind === 'wall') drawWall(ctx, item, time);
    else if (item.kind === 'hoop') drawHoop(ctx, item, time, tool === 'hoop');
    else drawBell(ctx, item);
  }
  if (live !== null) drawWall(ctx, live, time, 0.85);
}