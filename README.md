# Living fishtank — Advent of AI Slop, day 1

A guppy machine: a brass-and-oak dispenser on the left, a playground you draw on in the middle, and a
quiet glass tank on the right. Draw **snowy walls** for guppies to slip and slide along, place
**booster hoops** that fling them — or turn them tail-first if they fight the arrows — hang **bells
tuned to C major** that tinkle as fish pass, and click the dispenser to let guppies go. A fish that
loiters in the playground for more than a minute turns grey, becomes a ghost, and floats away; one
that makes it to the tank splashes in and stays as a resident, wandering the minimal zen. Tap a
flying fish to nudge it. One page, no dependencies — every picture and every sound computed live.

Play it: <https://track-37.github.io/advent-of-slop-01-living-fishtank/>

## Playing

- The toolbar (keys `1`–`5` too): `❄` **snow walls** — drag to draw slippery ridges; `◎`
  **booster hoops** — click to place, then drag the sides to rotate the arrows around it; `♪`
  **bells** — click to place and pick the note it rings (tap a placed bell to re-tune); the
  **eraser** — cut pieces off the snow, or take bells and hoops apart; the **thumb** — push
  guppies around with a swipe of the finger, even through the water; nothing gets drawn or broken.
  Plus undo `↶` (`Ctrl+Z`), clear `✕` — which asks first — and a sound toggle.
- A short **help** opens on a tab's first load and minimises to a `?` bubble; `H` brings it back.
- Click or tap the **dispenser**: it releases another guppy — as many as it gets clicked, each with
  a pop and minimal momentum.
- A quick tap near a flying fish (with the wall or eraser tool) gives it a gentle push.
- Fish that miss the tank fall off the bottom of the world and are gone. Fish out in the playground
  for over a minute grey over, then ghost up and away. Residents are safe forever.
- Landscape: dispenser left, tank right. Portrait (phones): dispenser on top, tank along the bottom
  sixth, playground between.

## How the machine works

- **Physics** runs in fixed substeps (240 Hz): gravity, light drag, circle-vs-thick-segment
  collisions against the snow strokes with a little bounce and a slight friction, a steady push
  inside each hoop along its arrows, bells with a 0.7 s re-ring cooldown, and a waterline that
  takes fish in — splash, and a resident from then on, wandering the tank and blowing bubbles.
- **Guppies** are drawn in canvas paths: body, flowy wagging tail, fins, flank stripes, one round
  eye with a light in it. Impacts drive a squash-and-stretch spring; facing eases through its flip;
  the wiggle speeds up with motion. After 60 seconds a fish greys over (~9 s), becomes a ghost, and
  rises trailing wisps.
- **Sound** is Web Audio only, no samples: struck-bell additive synthesis with inharmonic partials,
  squishes and splats from filtered noise with bending tones, a splash sweep with bubbles on the
  way up, the launcher's pop, the hoop's whoosh. The AudioContext wakes on the first click, as
  browsers insist.
- `?demo` seeds a built machine with fish in flight and residents at home; `?demo&freeze` also
  holds the fish still — that is the scene the preview picture was made of.

## Sources

Nothing external. Every picture and every sound is computed in the browser at runtime; the page
loads no external data, pictures or audio.

`public/preview.png` is the one exception, and it is a picture rather than a screenshot: a
stylised thumbnail — a scared guppy diving at a struck bell, snowflake corners and all — drawn as
standalone SVG by `tools/make-thumbnail.mjs` and rendered to PNG with a headless browser
(Playwright was used). It is the share picture; the page itself still draws everything live.

## How it was made

- Agent: [OpenCode](https://opencode.ai), in one session.
- Model: Qwen 4 (`qwen4-35b`), provider `strata`.
- Tokens, as of the final push of this entry: 108,424 in, 107,592 out, 202,264 reasoning,
  42,864,536 read from cache. (Counted from the session log; the numbers kept moving while this
  page was being rewritten.)

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```