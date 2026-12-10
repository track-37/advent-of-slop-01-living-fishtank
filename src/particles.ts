// The small physics of small things: snow puffs, splash droplets, bell sparks, ghost wisps,
// bubbles, and the seasonal snowfall that drifts behind the whole stage.

import type { Rect } from './layout';

export type ParticleKind = 'snow' | 'splash' | 'spark' | 'wisp' | 'bubble' | 'pop';

export type Particle = {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
};

const rand = (a: number, b: number): number => a + Math.random() * (b - a);

export function burst(ps: Particle[], kind: ParticleKind, x: number, y: number, n: number, speed: number): void {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const s = speed * rand(0.35, 1.1);
    const up = kind === 'splash' ? speed * 0.7 : 0;
    ps.push({
      kind,
      x: x + rand(-2, 2),
      y: y + rand(-2, 2),
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - up,
      life: 0,
      max: kind === 'wisp' ? rand(0.9, 1.4) : kind === 'bubble' ? rand(1.2, 2.2) : rand(0.4, 0.85),
      size: kind === 'wisp' ? rand(3, 6.5) : kind === 'bubble' ? rand(1.6, 3.6) : rand(1.4, 3),
    });
  }
}

export function stepParticles(ps: Particle[], dt: number, h: number): void {
  for (let i = ps.length - 1; i >= 0; i--) {
    const p = ps[i];
    if (p === undefined) continue;
    p.life += dt;
    if (p.life >= p.max || p.y > h + 60) {
      ps.splice(i, 1);
      continue;
    }
    switch (p.kind) {
      case 'snow':
        p.vy += 260 * dt;
        p.vx *= 1 - 1.6 * dt;
        break;
      case 'splash':
        p.vy += 950 * dt;
        break;
      case 'spark':
        p.vy -= 40 * dt;
        p.vx *= 1 - 2 * dt;
        break;
      case 'wisp':
        p.vy -= 30 * dt;
        p.vx += Math.sin(p.life * 6 + p.size) * 14 * dt;
        break;
      case 'bubble':
        p.vy = -46 - p.size * 6;
        p.vx = Math.sin(p.life * 5 + p.size * 3) * 16;
        break;
      case 'pop':
        p.vx *= 1 - 5 * dt;
        p.vy *= 1 - 5 * dt;
        break;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

export function drawParticles(ctx: CanvasRenderingContext2D, ps: Particle[]): void {
  for (const p of ps) {
    const t = Math.min(1, p.life / p.max);
    const fade = 1 - t;
    switch (p.kind) {
      case 'snow':
      case 'pop':
        ctx.fillStyle = `rgba(240, 247, 255, ${0.8 * fade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'pop' ? 1 + t : 1), 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'splash':
        ctx.fillStyle = `rgba(197, 228, 255, ${0.85 * fade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * fade + 0.6, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'spark': {
        ctx.fillStyle = `rgba(255, 214, 120, ${0.3 * fade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 236, 190, ${0.95 * fade})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'wisp':
        ctx.fillStyle = `rgba(206, 230, 255, ${0.3 * fade})`;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 0.7, p.size * (1 + t), 0, 0, Math.PI * 2);
        ctx.fill();
        break;
      case 'bubble':
        ctx.strokeStyle = `rgba(214, 238, 255, ${0.55 * fade})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 255, 255, ${0.5 * fade})`;
        ctx.beginPath();
        ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.35, p.size * 0.22, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
  }
}

/** The garnish: a slow snowfall drifting behind the stage, denser over the playground. */
export class Snowfall {
  private flakes: { x: number; y: number; v: number; s: number; ph: number }[] = [];

  resize(w: number, h: number): void {
    const n = Math.round(Math.min(110, Math.max(30, (w * h) / 16000)));
    this.flakes = [];
    for (let i = 0; i < n; i++) {
      this.flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        v: rand(14, 42),
        s: rand(0.8, 2.2),
        ph: rand(0, Math.PI * 2),
      });
    }
  }

  step(dt: number, w: number, h: number): void {
    for (const f of this.flakes) {
      f.ph += dt;
      f.y += f.v * dt;
      f.x += Math.sin(f.ph * 0.8) * 9 * dt;
      if (f.y > h + 4) {
        f.y = -4;
        f.x = Math.random() * w;
      }
      if (f.x < -4) f.x = w + 4;
      if (f.x > w + 4) f.x = -4;
    }
  }

  draw(ctx: CanvasRenderingContext2D, area: Rect): void {
    ctx.save();
    ctx.beginPath();
    ctx.rect(area.x, area.y, area.w, area.h);
    ctx.clip();
    ctx.fillStyle = 'rgba(226, 238, 252, 0.24)';
    for (const f of this.flakes) {
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}