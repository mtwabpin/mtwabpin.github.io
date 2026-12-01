// What every pause scene draws with: noise for natural lines, colours, the sky, the sun and moon,
// mist, firs, and the ways a scene paints what never moves once and only repaints what does.
import type { Palette, Period } from './scenes';

export type Rand = () => number;

/** Smooth 1D value noise with a few octaves: gentle ridgelines and treelines. */
export function noise1d(rand: Rand, octaves: number) {
  const tables = Array.from({ length: octaves }, () => Array.from({ length: 256 }, rand));
  return (x: number) => {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      const f = x * 2 ** o;
      const i = Math.floor(f);
      const t = f - i;
      const s = (1 - Math.cos(t * Math.PI)) / 2;
      const table = tables[o];
      sum += amp * (table[i & 255] * (1 - s) + table[(i + 1) & 255] * s);
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
}

export const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** `a`, taken `t` of the way towards `b`. */
export const mix = (a: string, b: string, t: number) => {
  const pb = channels(b);
  return `#${channels(a)
    .map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0'))
    .join('')}`;
};

/** A colour at some opacity. At zero it's still the same colour, so fading to it never greys. */
export const fade = (hex: string, alpha: number) => `rgba(${channels(hex).join(', ')}, ${alpha})`;

/** How full the scene's breath is at a moment (in performance.now() time): 0 = empty, 1 = full. */
export type BreathAt = (now: number) => number;

export interface Scene {
  /** Draws one frame. */
  frame: (now: number) => void;
  /** Milliseconds between frames: drifting ridges need few, falling rain more. */
  interval: number;
  /** The band of sky birds keep to, in scenes that have one, and where the sun or moon is. */
  sky?: { top: number; bottom: number; glow: { y: number; reach: number } };
}

export interface Stage {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
  p: Palette;
  /** The time of day the palette is for, for scenes that keep colours of their own. */
  period: Period;
  rand: Rand;
  breath: BreathAt;
  still: boolean;
}

/** Paints what never moves once, at full resolution, to be copied into every frame. */
export function bake(s: Stage, draw: (ctx: CanvasRenderingContext2D) => void) {
  const layer = document.createElement('canvas');
  layer.width = s.ctx.canvas.width;
  layer.height = s.ctx.canvas.height;
  const ctx = layer.getContext('2d')!;
  ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  draw(ctx);
  return layer;
}

export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Copies a baked layer into the frame: all of it, or only the area given, in whole device pixels. */
export function copy(s: Stage, layer: HTMLCanvasElement, area?: Area) {
  s.ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (!area) s.ctx.drawImage(layer, 0, 0);
  else {
    const x = Math.max(0, Math.floor(area.x * s.dpr));
    const y = Math.max(0, Math.floor(area.y * s.dpr));
    const w = Math.min(layer.width, Math.ceil((area.x + area.w) * s.dpr)) - x;
    const h = Math.min(layer.height, Math.ceil((area.y + area.h) * s.dpr)) - y;
    if (w > 0 && h > 0) s.ctx.drawImage(layer, x, y, w, h, x, y, w, h);
  }
  s.ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
}

/**
 * Wraps a frame so that, after the first, it only repaints the band where anything moves; above
 * and below it the canvas keeps what the first frame drew.
 */
export function within(s: Stage, top: number, bottom: number, draw: (now: number, first: boolean) => void) {
  let first = true;
  return (now: number) => {
    s.ctx.save();
    if (!first) {
      s.ctx.beginPath();
      s.ctx.rect(0, Math.floor(top), s.w, Math.ceil(bottom - top));
      s.ctx.clip();
    }
    draw(now, first);
    first = false;
    s.ctx.restore();
  };
}

/** The sky, graded down to the horizon; below the horizon, wherever it shows, the horizon's colour. */
export function sky(ctx: CanvasRenderingContext2D, w: number, p: Palette, horizon: number, bottom = horizon) {
  const g = ctx.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, p.sky[0]);
  g.addColorStop(0.55, p.sky[1]);
  g.addColorStop(1, p.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, bottom);
}

export interface Sun {
  x: number;
  y: number;
  r: number;
}

/** A low sun looks larger. It sits right of centre, away from the words. */
export function sunAt(w: number, h: number, p: Palette, rand: Rand) {
  return { x: w * (0.58 + rand() * 0.28), r: Math.min(w, h) * (p.low ? 0.042 : 0.032) };
}

export function drawSun(ctx: CanvasRenderingContext2D, { x, y, r }: Sun, p: Palette, w: number) {
  // Its light, spread wide across the sky around it, warmest low in the sky at either end of the day.
  const wide = Math.max(w * 0.2, r * 10);
  const strength = p.dark ? 0.16 : p.low ? 0.62 : 0.4;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(2.6, 1);
  const wash = ctx.createRadialGradient(0, 0, 0, 0, 0, wide);
  wash.addColorStop(0, fade(p.glow, strength));
  wash.addColorStop(0.4, fade(p.glow, strength * 0.35));
  wash.addColorStop(1, fade(p.glow, 0));
  ctx.fillStyle = wash;
  ctx.fillRect(-wide, -wide, wide * 2, wide * 2);
  ctx.restore();
  // A brighter halo close in, then the disc.
  const reach = r * 4.5;
  const halo = ctx.createRadialGradient(x, y, r, x, y, reach);
  const bright = p.dark ? 0.34 : 0.75;
  halo.addColorStop(0, fade(p.glow, bright));
  halo.addColorStop(0.3, fade(p.glow, bright * 0.4));
  halo.addColorStop(1, fade(p.glow, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, reach, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = p.sun;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (p.dark) {
    // The moon's darker seas, roughly where they are on the real one, faint enough to notice only
    // on a second look.
    ctx.save();
    ctx.clip();
    for (const [dx, dy, size] of MARIA) {
      const sea = ctx.createRadialGradient(x + dx * r, y + dy * r, 0, x + dx * r, y + dy * r, size * r);
      sea.addColorStop(0, fade('#7d8698', 0.2));
      sea.addColorStop(1, fade('#7d8698', 0));
      ctx.fillStyle = sea;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
  }
}

/** Where the moon's seas lie, and how large they are, in radii from its centre. */
const MARIA = [
  [-0.28, -0.3, 0.42],
  [0.2, -0.28, 0.3],
  [0.32, 0, 0.32],
  [-0.5, 0.1, 0.45],
  [-0.1, 0.45, 0.3],
  [0.5, 0.25, 0.22],
];

export function stars(ctx: CanvasRenderingContext2D, w: number, h: number, rand: Rand, maxY: number) {
  const count = Math.round((w * h) / 14000);
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = `rgba(214, 224, 245, ${0.15 + rand() * 0.5})`;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * maxY, rand() * 0.9 + 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Birds are silhouettes, darker than anything behind them, so they stand out most against the sun
 * or moon: the colour of the nearest hills, deepened, and a little more for nearer birds.
 */
export const birdColour = (p: Palette) => {
  const nearest = p.ridges[p.ridges.length - 1];
  return (depth: number) => mix(nearest, '#000000', (p.dark ? 0.3 : 0.12) + depth * 0.3);
};

/**
 * A band of valley mist, thicker in places and thinner in others, baked into a strip as wide as the
 * screen whose two ends match, so laid end to end it can drift sideways for ever.
 */
export function mistStrip(s: Stage, height: number, colour: string, thickness: number, rand: Rand) {
  const strip = document.createElement('canvas');
  strip.width = Math.ceil(s.w * s.dpr);
  strip.height = Math.ceil(height * s.dpr);
  const c = strip.getContext('2d')!;
  c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  // Rising from the valley floor.
  const rising = c.createLinearGradient(0, 0, 0, height);
  rising.addColorStop(0, fade(colour, 0));
  rising.addColorStop(1, fade(colour, thickness));
  c.fillStyle = rising;
  c.fillRect(0, 0, s.w, height);
  // Then thin it in patches: a few slow waves, each a whole number of cycles across the strip.
  const waves = [1, 2, 3, 5].map((k) => ({ k, phase: rand() * Math.PI * 2, weight: 1 / k }));
  const total = waves.reduce((sum, wave) => sum + wave.weight, 0);
  const across = c.createLinearGradient(0, 0, s.w, 0);
  for (let i = 0; i <= 48; i++) {
    const u = i / 48;
    const v = waves.reduce((sum, wave) => sum + wave.weight * Math.sin(2 * Math.PI * wave.k * u + wave.phase), 0) / total;
    across.addColorStop(u, `rgba(0, 0, 0, ${(0.78 + 0.22 * v).toFixed(3)})`);
  }
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = across;
  c.fillRect(0, 0, s.w, height);
  return strip;
}

export interface Point {
  x: number;
  y: number;
}

/** Where a line through `points`, left to right, crosses `x`. */
export function heightAt(points: Point[], x: number) {
  const found = points.findIndex((pt) => pt.x >= x);
  const i = found < 0 ? points.length - 1 : Math.max(1, found);
  const [a, b] = [points[i - 1], points[i] ?? points[i - 1]];
  return b.x === a.x ? a.y : a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}

/**
 * The skyline of a range of angular peaks across a screen `w` wide, rising up to `high` above `base`
 * and about `apart` from one another. Each peak is two straight slopes meeting at a point, as if cut
 * from paper, and leans against its neighbours; a few shoulders break up the longer slopes.
 */
export function range(w: number, h: number, base: number, high: number, apart: number, rand: Rand): Point[] {
  const count = Math.max(2, Math.round(w / apart) + 1);
  const peaks = Array.from({ length: count }, (_, k) => ({
    x: -apart * 0.3 + ((k + 0.2 + rand() * 0.6) / count) * (w + apart * 0.6),
    y: base - high * (0.35 + rand() * 0.65),
    slopes: [0.5 + rand() * 0.4, 0.5 + rand() * 0.4],
  }));
  const at = (x: number) => Math.min(base, ...peaks.map((pk) => pk.y + (x < pk.x ? pk.slopes[0] : pk.slopes[1]) * Math.abs(x - pk.x)));
  const xs = peaks.map((pk) => pk.x);
  // Where each peak's slope meets the next one's.
  for (let k = 0; k + 1 < peaks.length; k++) {
    const [a, b] = [peaks[k], peaks[k + 1]];
    xs.push((b.y - a.y + a.slopes[1] * a.x + b.slopes[0] * b.x) / (a.slopes[1] + b.slopes[0]));
  }
  const sharp = new Set(xs.map((x) => Math.round(x)));
  const step = apart / 3;
  for (let x = -step * 2; x <= w + step * 2; x += step) xs.push(x + (rand() - 0.5) * step * 0.5);
  return xs
    .sort((a, b) => a - b)
    .map((x) => ({ x, y: at(x) - (sharp.has(Math.round(x)) ? 0 : rand() * h * 0.012) }));
}

export interface RangeLook {
  /** Its snow, or rock, in the light and in the shade. */
  lit: string;
  shade: string;
  /** What it pales into with distance, and towards its foot. */
  haze: string;
  /** The side the light comes from: -1 the left, 1 the right. */
  from: number;
}

/**
 * Paints a range from its skyline down to `floor`, paled `pale` of the way into the haze: every peak lit
 * on one side and in shade on the other, in flat facets.
 */
export function paintRange(c: CanvasRenderingContext2D, points: Point[], floor: number, pale: number, look: RangeLook, rand: Rand) {
  const { haze, from } = look;
  const shape = new Path2D();
  shape.moveTo(points[0].x, floor);
  for (const pt of points) shape.lineTo(pt.x, pt.y);
  shape.lineTo(points[points.length - 1].x, floor);
  shape.closePath();
  c.save();
  c.clip(shape);
  c.fillStyle = mix(look.lit, haze, pale);
  c.fill(shape);
  // Each peak's side away from the light is in shade: from the peak along the ridge to the next dip,
  // down the gully below that dip, and back up a spur from the peak, both kinked as real ones are. A
  // narrower face on the lit side, a little dimmer, turns half towards the light.
  const shade = mix(look.shade, haze, pale * 1.1);
  const half = mix(mix(look.lit, look.shade, 0.3), haze, pale);
  const kinked = (face: Path2D, top: Point, bottom: Point, ts: number[]) => {
    for (const t of ts) {
      const y = top.y + (bottom.y - top.y) * t;
      face.lineTo(top.x + (bottom.x - top.x) * t + (rand() - 0.5) * (bottom.y - top.y) * 0.1, y);
    }
  };
  for (let i = 1; i < points.length - 1; i++) {
    const peak = points[i];
    if (peak.y >= points[i - 1].y || peak.y >= points[i + 1].y) continue;
    for (const side of [-from, from]) {
      let dip = i;
      while (points[dip + side] && points[dip + side].y >= points[dip].y) dip += side;
      // The shaded face runs all the way along the ridge to the dip, the half-lit one half of the way.
      const lit = side === from;
      const end = lit ? i + side * Math.ceil(Math.abs(dip - i) / 2) : dip;
      if (end === i) continue;
      const face = new Path2D();
      face.moveTo(peak.x, peak.y);
      for (let m = i + side; m !== end + side; m += side) face.lineTo(points[m].x, points[m].y);
      const corner = points[end];
      const across = corner.x - peak.x;
      const gully = { x: corner.x - across * 0.2, y: floor };
      const spur = { x: peak.x + across * (lit ? 0.15 + rand() * 0.15 : rand() * 0.4 - 0.05), y: floor };
      kinked(face, corner, gully, [0.45]);
      face.lineTo(gully.x, gully.y);
      face.lineTo(spur.x, spur.y);
      kinked(face, peak, spur, [0.65, 0.3]);
      face.closePath();
      c.fillStyle = lit ? half : shade;
      c.fill(face);
    }
  }
  // Paling into the haze towards the foot.
  const crest = Math.min(...points.map((pt) => pt.y));
  const low = c.createLinearGradient(0, crest, 0, floor);
  low.addColorStop(0, fade(haze, 0));
  low.addColorStop(0.5, fade(haze, 0.2));
  low.addColorStop(1, fade(haze, 0.9));
  c.fillStyle = low;
  c.fill(shape);
  c.restore();
}

/**
 * Fills a shape in two flat tones split down the line at `x`, with no blend between them: `tones[0]` on
 * the side the light comes from (`from`: -1 the left, 1 the right), `tones[1]` on the other.
 */
export function facets(c: CanvasRenderingContext2D, x: number, from: number, tones: [string, string]) {
  const split = c.createLinearGradient(x - 0.5, 0, x + 0.5, 0);
  split.addColorStop(0, from < 0 ? tones[0] : tones[1]);
  split.addColorStop(1, from < 0 ? tones[1] : tones[0]);
  return split;
}

export interface FirLook {
  /** Boughs and the snow on them, each in the light and in the shade. */
  boughs: [string, string];
  snow: [string, string];
  from: number;
}

/**
 * A fir standing at (x, y): tiers of boughs, each a little wider than the one above and loaded with snow
 * along its top. Every tier is two flat facets, one turned to the light and one away from it.
 */
export function fir(c: CanvasRenderingContext2D, x: number, y: number, height: number, slim: number, look: FirLook, rand: Rand) {
  const width = height * slim * (0.9 + rand() * 0.2);
  const tiers = height < 14 ? 1 : height < 34 ? 3 : height < 90 ? 4 : 6;
  const crown = height * 0.93;
  const top = y - height;
  // Only the foot of the trunk shows, under the lowest boughs.
  c.fillStyle = look.boughs[1];
  c.fillRect(x - width * 0.035, y - height * 0.09, width * 0.07, height * 0.09);
  // From the bottom up, so each tier's skirt lies over the shoulders of the one below.
  for (let k = tiers - 1; k >= 0; k--) {
    const upper = top + crown * Math.max(0, (k - 0.55) / tiers);
    const lower = top + crown * ((k + 1) / tiers);
    const tall = lower - upper;
    const half = (width / 2) * (0.3 + 0.7 * ((k + 1) / tiers)) * (0.92 + rand() * 0.16);
    const lean = (rand() - 0.5) * half * 0.12;
    const droop = tall * (0.04 + rand() * 0.06);
    const apex = { x: x + lean * 0.3, y: upper };
    const left = { x: x - half + lean, y: lower + droop * (0.6 + rand() * 0.8) };
    const right = { x: x + half + lean, y: lower + droop * (0.6 + rand() * 0.8) };
    c.fillStyle = facets(c, x + lean * 0.5, look.from, look.boughs);
    c.beginPath();
    c.moveTo(apex.x, apex.y);
    c.lineTo(right.x, right.y);
    c.lineTo(x + half * 0.5, lower - tall * 0.08);
    c.lineTo(x, lower - tall * 0.02);
    c.lineTo(x - half * 0.5, lower - tall * 0.08);
    c.lineTo(left.x, left.y);
    c.closePath();
    c.fill();
    // The snow along its two upper edges, deepest by the trunk and thinning out towards the tips, its
    // underside a zigzag where it has slipped and settled.
    const along = (side: Point, u: number) => ({ x: apex.x + (side.x - apex.x) * u, y: apex.y + (side.y - apex.y) * u });
    const deep = tall * (tiers === 1 ? 0.42 : 0.34) * (0.85 + rand() * 0.3);
    const floor = lower - tall * 0.1;
    c.fillStyle = facets(c, x + lean * 0.5, look.from, look.snow);
    c.beginPath();
    const reach = 0.86 + rand() * 0.1;
    const tipL = along(left, reach);
    c.moveTo(tipL.x, tipL.y);
    c.lineTo(apex.x, apex.y);
    const tipR = along(right, reach);
    c.lineTo(tipR.x, tipR.y);
    const steps = [0.72, 0.5, 0.3, 0.12];
    for (const [side, us] of [
      [right, steps],
      [left, [...steps].reverse()],
    ] as const) {
      if (side === left) {
        const mid = { x: apex.x, y: Math.min(floor, apex.y + deep * (1.05 + rand() * 0.25)) };
        c.lineTo(mid.x, mid.y);
      }
      us.forEach((u, n) => {
        const edge = along(side, u);
        const sag = deep * (1 - u * 0.55) * (n % 2 ? 0.62 : 1) * (0.8 + rand() * 0.4);
        c.lineTo(edge.x + (rand() - 0.5) * half * 0.06, Math.min(floor, edge.y + sag));
      });
    }
    c.closePath();
    c.fill();
  }
}
