// The day-1 thumbnail, round 2: built to the user's paper sketch — a zoomed-in, dramatic
// close-up: a huge scared guppy diving at a huge struck bell, snowflake corners, slide below.
// Standalone artwork; nothing here is part of the game.
import { writeFileSync } from 'node:fs';

const mulberry32 = (a) => {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const rnd = mulberry32(20261201);

const dots = [];
for (let i = 0; i < 26; i++) {
  dots.push(
    `<circle cx="${Math.round(rnd() * 1200)}" cy="${Math.round(rnd() * 630)}" r="${(0.8 + rnd() * 1.5).toFixed(1)}" fill="#e2eefc" opacity="${(0.06 + rnd() * 0.14).toFixed(2)}"/>`,
  );
}

const flake = (x, y, s, o, rot) => {
  const spokes = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + rot;
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    spokes.push(`<path d="M0 0 L${(cx * s).toFixed(1)} ${(cy * s).toFixed(1)}"/>`);
    const bx = cx * s * 0.62;
    const by = cy * s * 0.62;
    for (const t of [a + 0.55, a - 0.55]) {
      spokes.push(
        `<path d="M${bx.toFixed(1)} ${by.toFixed(1)} l${(Math.cos(t) * s * 0.24).toFixed(1)} ${(Math.sin(t) * s * 0.24).toFixed(1)}"/>`,
      );
    }
  }
  return `<g transform="translate(${x},${y})" stroke="#eaf3ff" stroke-width="3" stroke-linecap="round" fill="none" opacity="${o}">${spokes.join('')}</g>`;
};

const flakes = [
  flake(85, 85, 44, 0.55, 0.2),
  flake(178, 162, 28, 0.4, 0.9),
  flake(58, 205, 22, 0.32, 0.5),
  flake(1115, 75, 46, 0.55, 0.4),
  flake(1028, 152, 28, 0.4, 1.1),
  flake(1152, 182, 22, 0.32, 0.7),
].join('\n  ');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0e2233"/><stop offset="0.55" stop-color="#0a1826"/><stop offset="1" stop-color="#060f1a"/>
    </linearGradient>
    <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f59a4b"/><stop offset="0.55" stop-color="#e8842c"/><stop offset="1" stop-color="#b95f16"/>
    </linearGradient>
    <linearGradient id="brass" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#a97c2f"/><stop offset="0.45" stop-color="#e7c169"/><stop offset="1" stop-color="#b98a34"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#ffd678" stop-opacity="0.2"/><stop offset="1" stop-color="#ffd678" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="vig" cx="0.5" cy="0.46" r="0.75">
      <stop offset="0.55" stop-color="#02060a" stop-opacity="0"/><stop offset="1" stop-color="#02060a" stop-opacity="0.5"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  ${dots.join('\n  ')}
  <ellipse cx="900" cy="320" rx="360" ry="280" fill="url(#glow)"/>

  <!-- snowflake corners, per the sketch -->
  ${flakes}

  <!-- the snowy slide, under the rider -->
  <path d="M40 470 C 280 545, 560 520, 780 445" fill="none" stroke="rgba(146,176,212,0.8)" stroke-width="30" stroke-linecap="round" transform="translate(0,8)"/>
  <path d="M40 470 C 280 545, 560 520, 780 445" fill="none" stroke="#e8f1fb" stroke-width="30" stroke-linecap="round"/>
  <path d="M40 470 C 280 545, 560 520, 780 445" fill="none" stroke="#ffffff" stroke-width="9" stroke-linecap="round" opacity="0.85" transform="translate(0,-7)"/>

  <!-- speed streaks behind the tail -->
  <g stroke="#cfe0f2" stroke-width="4" stroke-linecap="round" opacity="0.32">
    <path d="M-10 170 L150 230"/>
    <path d="M-20 250 L140 310"/>
    <path d="M0 330 L160 385"/>
    <path d="M-15 410 L130 455"/>
  </g>

  <!-- the big struck bell, ringing -->
  <g stroke="#ffd678" fill="none" stroke-linecap="round">
    <path d="M730 240 Q660 320 730 400" stroke-width="6" opacity="0.5"/>
    <path d="M670 205 Q580 320 670 435" stroke-width="5" opacity="0.3"/>
    <path d="M1070 240 Q1140 320 1070 400" stroke-width="6" opacity="0.5"/>
    <path d="M1130 205 Q1220 320 1130 435" stroke-width="5" opacity="0.3"/>
  </g>
  <g transform="translate(900,320)">
    <circle cx="0" cy="-140" r="26" fill="none" stroke="#b98a34" stroke-width="10"/>
    <path d="M-110 90 C-105 -20 -70 -70 -30 -95 C-12 -135 12 -135 30 -95 C70 -70 105 -20 110 90 C40 115 -40 115 -110 90 Z" fill="url(#brass)" stroke="rgba(70,45,12,0.5)" stroke-width="4"/>
    <ellipse cx="0" cy="100" rx="114" ry="20" fill="none" stroke="#8a6a2f" stroke-width="8"/>
    <circle cx="0" cy="130" r="16" fill="#7c5a22"/>
    <path d="M-60 -20 A 60 60 0 0 1 -12 -78" fill="none" stroke="#fff4d6" stroke-width="8" opacity="0.6" stroke-linecap="round"/>
  </g>

  <!-- the scared rider, huge, mid-dive -->
  <g transform="translate(400,310) rotate(-6)">
    <path d="M-170 0 C-230 -40 -290 -95 -330 -120 C-300 -40 -300 40 -330 120 C-290 95 -230 40 -170 0 Z" fill="#f2a35c" opacity="0.95"/>
    <g stroke="#d97a24" stroke-width="4" opacity="0.5" stroke-linecap="round">
      <path d="M-180 0 L-315 -85"/>
      <path d="M-180 0 L-325 0"/>
      <path d="M-180 0 L-315 85"/>
    </g>
    <path d="M-175 0 C-215 -26 -255 -60 -285 -78 C-265 -26 -265 26 -285 78 C-255 60 -215 26 -175 0 Z" fill="#f7c08a" opacity="0.6"/>
    <path d="M-40 -105 C-10 -168 40 -162 70 -100 Z" fill="#d97a24" opacity="0.9"/>
    <path d="M-90 95 C-70 142 -30 142 -10 100 Z" fill="#d97a24" opacity="0.75"/>
    <ellipse cx="0" cy="0" rx="200" ry="115" fill="url(#body)"/>
    <path d="M-60 -80 Q-78 0 -60 80" fill="none" stroke="#8a4a12" stroke-width="8" opacity="0.22"/>
    <path d="M10 -95 Q-10 0 10 95" fill="none" stroke="#8a4a12" stroke-width="8" opacity="0.22"/>
    <path d="M120 -55 A 70 70 0 0 1 120 55" fill="none" stroke="#8a4a12" stroke-width="6" opacity="0.3"/>
    <ellipse cx="10" cy="58" rx="46" ry="22" fill="#f7b06a" opacity="0.85" transform="rotate(25 10 58)"/>
    <circle cx="95" cy="-45" r="46" fill="#f2f9ff"/>
    <circle cx="108" cy="-45" r="15" fill="#16222e"/>
    <circle cx="90" cy="-58" r="9" fill="#ffffff"/>
    <ellipse cx="185" cy="25" rx="40" ry="52" fill="#5a2c0c"/>
    <ellipse cx="185" cy="25" rx="27" ry="39" fill="#381906"/>
  </g>

  <rect width="1200" height="630" fill="url(#vig)"/>
</svg>
`;

writeFileSync(new URL('../public/preview.svg', import.meta.url), svg);
console.log('thumbnail.svg written (round 2)');