// One large tree on a grassy rise: a cherry in blossom in spring, or a maple turning in autumn, in
// colours of their own for each time of day.
import { bake, copy, drawSun, fade, heightAt, mistStrip, mix, noise1d, sky, stars, sunAt, within, type Point, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

type Tree = 'blossom' | 'maple';

interface Look {
  /** Hills from the farthest to the nearest, in the light. Their sides away from it lean towards `shadow`. */
  hills: [string, string, string];
  shadow: string;
  /** The grass of the rise, in the light and in the shade. */
  grass: [string, string];
  /** Bark in the light and in the shade. */
  bark: [string, string];
  /** The crown's tones from the deepest to the palest, each in the light and in the shade; what falls from it takes the same ones. */
  crown: [string, string][];
}

const COLOURS: Record<Tree, Record<Period, Look>> = {
  // Pale pink over fresh green hills.
  blossom: {
    morning: {
      hills: ['#bcc6d8', '#a2b6bd', '#8daa96'],
      shadow: '#6f7f9e',
      grass: ['#a9c295', '#86a487'],
      bark: ['#86706f', '#54474f'],
      crown: [
        ['#f6cfd9', '#d6a0b6'],
        ['#fbe2e7', '#e2b5c6'],
        ['#fdeeee', '#e9c4cf'],
      ],
    },
    day: {
      hills: ['#b2c9d2', '#94b9aa', '#7aa882'],
      shadow: '#557a86',
      grass: ['#a5c584', '#80a672'],
      bark: ['#7d6763', '#4b3f43'],
      crown: [
        ['#f9d0db', '#dea1b7'],
        ['#fce4ea', '#e8b4c5'],
        ['#fff1f2', '#edc8d2'],
      ],
    },
    evening: {
      hills: ['#c6aab6', '#a58e9c', '#858085'],
      shadow: '#6a5f84',
      grass: ['#b2aa86', '#837f7b'],
      bark: ['#755a5c', '#463a4b'],
      crown: [
        ['#f8c7c4', '#ca8ea8'],
        ['#fdd9d2', '#d59eb2'],
        ['#ffe7dd', '#dfb1bf'],
      ],
    },
    night: {
      hills: ['#2a3a5e', '#212f4e', '#1a2740'],
      shadow: '#0a1020',
      grass: ['#27364f', '#19243a'],
      bark: ['#262c45', '#12172a'],
      crown: [
        ['#8f90bd', '#545a88'],
        ['#9fa3c8', '#5f6592'],
        ['#b3b6d6', '#6d73a0'],
      ],
    },
  },
  // Red, orange and gold over hills gone ochre and russet.
  maple: {
    morning: {
      hills: ['#c0c5d7', '#b2acb0', '#a39782'],
      shadow: '#6f7896',
      grass: ['#c0b58b', '#9a917b'],
      bark: ['#6e5852', '#43373c'],
      crown: [
        ['#e8735a', '#b84f4b'],
        ['#f09a5c', '#c76f4c'],
        ['#f3c36e', '#cf9356'],
      ],
    },
    day: {
      hills: ['#b5c8d1', '#a7b196', '#959d6a'],
      shadow: '#5c7480',
      grass: ['#bcb779', '#939363'],
      bark: ['#6a5149', '#3f3233'],
      crown: [
        ['#e0583f', '#ad3b35'],
        ['#ee8c43', '#c3632f'],
        ['#f2bd4c', '#c98f34'],
      ],
    },
    evening: {
      hills: ['#c7a9b1', '#a98e93', '#907b70'],
      shadow: '#6b5a80',
      grass: ['#c4a67f', '#8e7b77'],
      bark: ['#6a4d4c', '#3f3243'],
      crown: [
        ['#ee6a52', '#b0434d'],
        ['#f5975e', '#c0614f'],
        ['#f7c773', '#cb8c5c'],
      ],
    },
    night: {
      hills: ['#2a3a5e', '#222f4d', '#1c2840'],
      shadow: '#0a1020',
      grass: ['#2b3650', '#1b243a'],
      bark: ['#262a42', '#12162a'],
      crown: [
        ['#8a5a72', '#523556'],
        ['#987070', '#5b4258'],
        ['#a38f7c', '#625560'],
      ],
    },
  },
};

/** A cherry petal, pointing up and about a unit long: rounded, with a small notch at its tip. */
const PETAL: Point[] = [
  { x: 0, y: 0.5 },
  { x: 0.3, y: 0.28 },
  { x: 0.4, y: -0.08 },
  { x: 0.3, y: -0.38 },
  { x: 0.11, y: -0.5 },
  { x: 0, y: -0.4 },
  { x: -0.11, y: -0.5 },
  { x: -0.3, y: -0.38 },
  { x: -0.4, y: -0.08 },
  { x: -0.3, y: 0.28 },
];

/** A maple leaf, pointing up and about a unit long: five pointed lobes, the notches between them, and its stalk. */
const LEAF: Point[] = [
  [-90, 0.55],
  [-62, 0.24],
  [-28, 0.5],
  [2, 0.22],
  [32, 0.36],
  [62, 0.16],
  [90, 0.34],
  [118, 0.16],
  [148, 0.36],
  [178, 0.22],
  [208, 0.5],
  [242, 0.24],
].map(([degrees, r]) => ({ x: r * Math.cos((degrees * Math.PI) / 180), y: r * Math.sin((degrees * Math.PI) / 180) }));

interface Shape {
  /** The crown's width against the cherry's, how far down the screen its top is, and how far below its middle it hangs. */
  wide: number;
  top: number;
  under: number;
  /** Its limbs; and its clusters, how large against its width, and how closely they gather. */
  limbs: number;
  clusters: number;
  cluster: number;
  packing: number;
  /** What falls, and its length in pixels on a wide screen. */
  outline: Point[];
  size: number;
  /** How many fall from the crown at a time, drift by far off and close by, and lie on the grass, on a wide screen. */
  falling: number;
  far: number;
  near: number;
  lying: number;
}

const SHAPES: Record<Tree, Shape> = {
  blossom: {
    wide: 1,
    top: 0.07,
    under: 0.45,
    limbs: 5,
    clusters: 40,
    cluster: 0.14,
    packing: 0.6,
    outline: PETAL,
    size: 7.5,
    falling: 26,
    far: 16,
    near: 5,
    lying: 170,
  },
  maple: {
    wide: 0.84,
    top: 0.06,
    under: 0.7,
    limbs: 4,
    clusters: 44,
    cluster: 0.15,
    packing: 0.55,
    outline: LEAF,
    size: 11,
    falling: 16,
    far: 9,
    near: 4,
    lying: 110,
  },
};

/**
 * Adds one petal or leaf to `path` at (x, y): `size` long, turned by `spin`, narrowed by `turn` as it tumbles,
 * and squashed upright by `flat` as it lies on the grass.
 */
function addShape(path: Path2D, outline: Point[], x: number, y: number, size: number, spin: number, turn: number, flat = 1) {
  const cos = Math.cos(spin) * size;
  const sin = Math.sin(spin) * size;
  outline.forEach((pt, i) => {
    const u = pt.x * turn;
    const px = x + u * cos - pt.y * sin;
    const py = y + (u * sin + pt.y * cos) * flat;
    if (i) path.lineTo(px, py);
    else path.moveTo(px, py);
  });
  path.closePath();
}

const bend = (a: Point, m: Point, b: Point, t: number) => ({
  x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * m.x + t * t * b.x,
  y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * m.y + t * t * b.y,
});

/**
 * A trunk or limb along `line`, its half-width at each point given by `widths`: the whole of it, and
 * the half of it on the side the light comes from.
 */
function limb(line: Point[], widths: number[], light: Point) {
  const edges = [1, -1].map((k) =>
    line.map((pt, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: pt.x - ((b.y - a.y) / len) * widths[i] * k, y: pt.y + ((b.x - a.x) / len) * widths[i] * k };
    }),
  );
  const whole = new Path2D();
  edges[0].forEach((pt, i) => (i ? whole.lineTo(pt.x, pt.y) : whole.moveTo(pt.x, pt.y)));
  [...edges[1]].reverse().forEach((pt) => whole.lineTo(pt.x, pt.y));
  whole.closePath();
  // The first edge lies along the normal (-dy, dx) of the limb's overall direction.
  const first = line[0];
  const last = line[line.length - 1];
  const lit = edges[-(last.y - first.y) * light.x + (last.x - first.x) * light.y >= 0 ? 0 : 1];
  const half = new Path2D();
  lit.forEach((pt, i) => (i ? half.lineTo(pt.x, pt.y) : half.moveTo(pt.x, pt.y)));
  [...line].reverse().forEach((pt) => half.lineTo(pt.x, pt.y));
  half.closePath();
  return { whole, lit: half };
}

/** A petal or leaf on its way down. */
interface Faller {
  x: number;
  y: number;
  /** How far it falls before it begins again, and where in that fall it starts. */
  fall: number;
  start: number;
  /** Pixels a millisecond down, and sideways for every pixel down. */
  speed: number;
  drift: number;
  size: number;
  /** Its swing from side to side, its tumbling, and its slow turn as it falls. */
  sway: number;
  rate: number;
  phase: number;
  tumble: number;
  spin: number;
  twirl: number;
  tone: number;
}

/**
 * The tree scene: hills paling into the distance with mist at their feet, a grassy rise, and on it, away
 * from the sun, one large tree whose crown is a dome of faceted clusters over a trunk and a few limbs.
 * What falls from it drifts down and across the scene, tumbling, and lies scattered on the grass beneath.
 */
function tree(s: Stage, name: Tree): Scene {
  const { ctx, w, h, p, rand } = s;
  const look = COLOURS[name][s.period];
  const shape = SHAPES[name];
  const haze = p.haze;
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);
  // Small things are sized against a wide screen's, and a smaller screen holds fewer of them.
  const unit = span / 1440;
  const many = (n: number) => Math.round(n * Math.sqrt((w * h) / (1440 * 900)));

  // The sun or moon lights everything from its side, from above and across; the wind blows the same
  // way, out over the open side of the scene.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const from = sunX > w / 2 ? 1 : -1;
  const light = { x: from * 0.6, y: -0.8 };
  const wind = from;

  // Three lines of broad rolling hills, each broken into straight lengths, the farther higher and paler.
  const rolling = (base: number, high: number, across: number) => {
    const n = noise1d(rand, 2);
    const offset = rand() * 100;
    const step = span / 16;
    const points: Point[] = [];
    for (let x = -step; x < w + step * 2; x += step * (0.7 + rand() * 0.6)) {
      points.push({ x, y: base - high * Math.min(1, Math.max(0, (n(offset + (x / span) * across) - 0.25) / 0.5)) });
    }
    return points;
  };
  const hills = [
    { points: rolling(h * 0.42, h * 0.13, 2.2), floor: h * 0.48, pale: 0.36, low: 0.75 },
    { points: rolling(h * 0.475, h * 0.085, 2.8), floor: h * 0.54, pale: 0.16, low: 0.5 },
    { points: rolling(h * 0.525, h * 0.06, 3.2), floor: h, pale: 0.04, low: 0.3 },
  ];
  const paintHill = (c: CanvasRenderingContext2D, points: Point[], floor: number, colour: string, pale: number, low: number) => {
    const outline = new Path2D();
    outline.moveTo(points[0].x, floor);
    for (const pt of points) outline.lineTo(pt.x, pt.y);
    outline.lineTo(points[points.length - 1].x, floor);
    outline.closePath();
    c.save();
    c.clip(outline);
    c.fillStyle = mix(colour, haze, pale);
    c.fill(outline);
    // Each hill's side away from the light is in shade, from its top along to the dip beyond and down
    // the fold below that dip.
    c.fillStyle = mix(mix(colour, look.shadow, 0.16), haze, pale);
    for (let i = 1; i < points.length - 1; i++) {
      const top = points[i];
      if (top.y >= points[i - 1].y || top.y >= points[i + 1].y) continue;
      let dip = i;
      while (points[dip - from] && points[dip - from].y >= points[dip].y) dip -= from;
      const face = new Path2D();
      face.moveTo(top.x, top.y);
      for (let m = i - from; m !== dip - from; m -= from) face.lineTo(points[m].x, points[m].y);
      const across = points[dip].x - top.x;
      face.lineTo(points[dip].x - across * 0.25, floor);
      face.lineTo(top.x + across * (0.5 + rand() * 0.2), floor);
      face.closePath();
      c.fill(face);
    }
    // Paling into the haze towards its foot.
    const crest = Math.min(...points.map((pt) => pt.y));
    const fading = c.createLinearGradient(0, crest, 0, floor);
    fading.addColorStop(0, fade(haze, 0));
    fading.addColorStop(1, fade(haze, low));
    c.fillStyle = fading;
    c.fill(outline);
    c.restore();
  };

  // Low in the morning and evening, resting on the far hills; higher by day and at night.
  const skyline = Math.min(...hills.map((hill) => heightAt(hill.points, sunX)));
  const sunY = p.low ? skyline - sunR * (0.2 + rand() * 0.6) : Math.min(skyline - sunR * 2.5, h * (0.1 + rand() * 0.08));

  // The tree's crown fills much of the sky on the side away from the sun. On a phone, where it can't
  // keep clear of the sun, it is a little smaller and moves out towards the edge, but keeps most of itself
  // in view.
  const a = Math.min(span * 0.17, w * 0.36) * shape.wide;
  const size = a * shape.cluster;
  const b = h * 0.17 - size * 0.4;
  const cy = h * shape.top + size * 0.8 + b;
  const clear = sunX - from * (sunR * 2.5 + a + size);
  const cx = from > 0 ? Math.max(w * 0.2, Math.min(w * 0.27, clear)) : Math.min(w * 0.8, Math.max(w * 0.73, clear));
  const baseY = h * (0.565 + rand() * 0.02);
  const tw = a * 0.1;
  const fork = { x: cx + from * a * 0.04, y: cy + b * shape.under + size * 0.9 };
  const base = { x: cx - from * a * (0.04 + rand() * 0.06), y: baseY };

  // The rise it stands on: highest just behind the tree, falling away on its open side.
  const crest = { x: base.x + from * a * 0.15, y: baseY - h * 0.014 };
  const rise: Point[] = [crest];
  for (let x = -span / 14; x < w + span / 7; x += span / 14) {
    const d = (x - crest.x) / span;
    if (Math.abs(x - crest.x) > span / 40) rise.push({ x, y: crest.y + h * 0.3 * d * d * (d * from > 0 ? 1 : 0.4) + (rand() - 0.5) * h * 0.004 });
  }
  rise.sort((m, n) => m.x - n.x);

  // The trunk, flared at its foot, and limbs from its fork reaching up and out into the crown, each with
  // a twig or two off its outer half.
  const trunkLine = [base, { x: base.x, y: base.y - tw * 1.2 }, bend(base, { x: base.x, y: fork.y }, fork, 0.55), fork];
  const trunk = limb(trunkLine, [tw * 1.45, tw * 1.02, tw * 0.9, tw * 0.78], light);
  const limbs: ReturnType<typeof limb>[] = [];
  for (let j = 0; j < shape.limbs; j++) {
    const angle = Math.PI * (1.08 + ((j + 0.5 + (rand() - 0.5) * 0.6) / shape.limbs) * 0.84);
    const reach = 0.6 + rand() * 0.25;
    const tip = { x: cx + Math.cos(angle) * a * reach, y: cy + Math.sin(angle) * b * reach };
    // The outer limbs leave the trunk a little below the fork.
    const out = Math.abs(Math.cos(angle));
    const start = { x: fork.x + Math.cos(angle) * tw * 0.5, y: fork.y + out * tw * (1 + rand() * 2.5) };
    const len = Math.hypot(tip.x - start.x, tip.y - start.y);
    // Each reaches out first and then turns up.
    const mid = { x: start.x + (tip.x - start.x) * (0.55 + rand() * 0.15), y: start.y + (tip.y - start.y) * (0.2 + rand() * 0.15) };
    const thick = tw * (0.42 + rand() * 0.15);
    const line = [0, 0.25, 0.5, 0.75, 1].map((t) => bend(start, mid, tip, t));
    limbs.push(limb(line, [thick, thick * 0.78, thick * 0.58, thick * 0.4, thick * 0.2], light));
    for (let k = 0; k < 1 + Math.floor(rand() * 2); k++) {
      const t = 0.4 + rand() * 0.3;
      const root = bend(start, mid, tip, t);
      const off = angle + (k ? -1 : 1) * (0.5 + rand() * 0.4);
      const long = len * (0.3 + rand() * 0.2);
      const end = { x: root.x + Math.cos(off) * long, y: root.y + Math.sin(off) * long * 0.8 };
      // Never reaching out of the crown, to hang bare.
      const beyond = Math.hypot((end.x - cx) / a, (end.y - cy) / b) / 0.85;
      if (beyond > 1) {
        end.x = cx + (end.x - cx) / beyond;
        end.y = cy + (end.y - cy) / beyond;
      }
      const twig = thick * 0.5 * (1 - t * 0.5);
      limbs.push(limb([root, { x: (root.x + end.x) / 2, y: (root.y + end.y) / 2 - long * 0.06 }, end], [twig, twig * 0.6, twig * 0.25], light));
    }
  }

  // The crown: a broad dome of clusters, a darker mass of them at the back behind the limbs and the rest
  // in front, packed loosely enough for the limbs to show here and there between them. Each cluster is a
  // rough polygon split in two along a line square to the light, one facet turned to it and one away.
  // Those at the back are darker, and so are those low in the crown.
  const spots: { x: number; y: number; r: number; back: boolean }[] = [];
  const gather = (count: number, inset: number, scale: number, back: boolean) => {
    for (let tries = 0, made = 0; made < count && tries < count * 40; tries++) {
      const u = rand() * 2 - 1;
      const rim = Math.sqrt(1 - u * u);
      const v = -rim + rand() * rim * (1 + shape.under);
      const r = size * scale * (0.75 + rand() * 0.45) * (0.8 + 0.2 * rim);
      const spot = { x: cx + u * a * inset, y: cy + v * b * inset, r, back };
      if (spots.every((o) => o.back !== back || Math.hypot(o.x - spot.x, (o.y - spot.y) * 1.2) > (o.r + r) * shape.packing)) {
        spots.push(spot);
        made++;
      }
    }
  };
  gather(Math.round(shape.clusters * 0.25), 0.8, 1.4, true);
  gather(shape.clusters, 1, 1, false);
  const lightAngle = Math.atan2(light.y, light.x);
  const turnedFrom = (angle: number, target: number) => Math.abs(((((angle - target) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const clusters = spots
    .sort((m, n) => m.y - n.y)
    .map((spot) => {
      const n = 7 + Math.floor(rand() * 3);
      const turn = rand() * Math.PI * 2;
      const corners = Array.from({ length: n }, (_, k) => {
        const angle = turn + ((k + (rand() - 0.5) * 0.5) / n) * Math.PI * 2;
        const r = spot.r * (0.85 + rand() * 0.25);
        return { angle, x: spot.x + Math.cos(angle) * r, y: spot.y + Math.sin(angle) * r * 0.85 };
      });
      const nearest = (target: number) =>
        corners.reduce((best, corner, k) => (turnedFrom(corner.angle, target) < turnedFrom(corners[best].angle, target) ? k : best), 0);
      const first = nearest(lightAngle - Math.PI / 2);
      const last = nearest(lightAngle + Math.PI / 2);
      const middle = { x: spot.x + light.x * spot.r * (rand() * 0.3 - 0.2), y: spot.y + light.y * spot.r * (rand() * 0.3 - 0.2) };
      const whole = new Path2D();
      corners.forEach((pt, k) => (k ? whole.lineTo(pt.x, pt.y) : whole.moveTo(pt.x, pt.y)));
      whole.closePath();
      const lit = new Path2D();
      lit.moveTo(middle.x, middle.y);
      for (let k = first; ; k = (k + 1) % n) {
        lit.lineTo(corners[k].x, corners[k].y);
        if (k === last) break;
      }
      lit.closePath();
      // The palest or brightest tones gather towards the top, so the colours lie in patches, not confetti.
      const height = 0.5 + (0.4 * (cy - spot.y)) / b + (rand() - 0.5) * 0.4;
      const tone = Math.min(look.crown.length - 1, Math.max(0, Math.floor(height * look.crown.length)));
      const k = Math.min(1, Math.max(0, 0.55 + (0.45 * (cy - spot.y)) / b + (0.2 * from * (spot.x - cx)) / a - (spot.back ? 0.45 : 0)));
      const [bright, dim] = look.crown[tone];
      const deep = mix(dim, look.bark[1], 0.3);
      return { whole, lit, back: spot.back, corners, tones: [mix(dim, bright, 0.4 + 0.6 * k), mix(dim, deep, (spot.back ? 0.6 : 0.25) * (1 - k))] };
    });

  // The crown is painted once onto a canvas of its own, lined up with the screen's pixels, so that each
  // frame can sway it a little about the fork.
  const extent = [...clusters.flatMap((cl) => cl.corners), fork];
  const x0 = Math.floor((Math.min(...extent.map((pt) => pt.x)) - 4) * s.dpr) / s.dpr;
  const y0 = Math.floor((Math.min(...extent.map((pt) => pt.y)) - 4) * s.dpr) / s.dpr;
  const x1 = Math.max(...extent.map((pt) => pt.x)) + 4;
  const y1 = Math.max(...extent.map((pt) => pt.y), fork.y + tw * 4) + 4;
  const crown = document.createElement('canvas');
  crown.width = Math.ceil((x1 - x0) * s.dpr);
  crown.height = Math.ceil((y1 - y0) * s.dpr);
  {
    const c = crown.getContext('2d')!;
    c.setTransform(s.dpr, 0, 0, s.dpr, -x0 * s.dpr, -y0 * s.dpr);
    const cluster = (cl: (typeof clusters)[number]) => {
      c.fillStyle = cl.tones[1];
      c.fill(cl.whole);
      c.fillStyle = cl.tones[0];
      c.fill(cl.lit);
    };
    clusters.filter((cl) => cl.back).forEach(cluster);
    for (const part of limbs) {
      c.fillStyle = look.bark[1];
      c.fill(part.whole);
      c.fillStyle = look.bark[0];
      c.fill(part.lit);
    }
    clusters.filter((cl) => !cl.back).forEach(cluster);
  }
  const crownWidth = crown.width / s.dpr;
  const crownHeight = crown.height / s.dpr;
  const lift = fork.y - y0;

  // Petals or leaves lying on the grass: thick under the tree and blown out downwind, thinning away.
  const tones = look.crown;
  const lying = Array.from({ length: many(shape.lying) }, () => {
    const scattered = rand() < 0.2;
    const x = scattered ? rand() * w : base.x + (rand() + rand() + rand() - 1.5) * a * 0.9 + wind * a * 0.25;
    const y = heightAt(rise, x) + h * (0.003 + rand() ** 1.5 * (scattered ? 0.1 : 0.05));
    const tone = Math.floor(rand() * tones.length);
    return { x, y, near: (y - crest.y) / h, tone, face: rand() < 0.5 ? 0 : 1, spin: rand() * Math.PI * 2, turn: 0.5 + rand() * 0.5 };
  }).sort((m, n) => m.y - n.y);
  const lay = (c: CanvasRenderingContext2D, which: typeof lying) => {
    const paths = tones.map(() => [new Path2D(), new Path2D()]);
    for (const leaf of which) {
      addShape(paths[leaf.tone][leaf.face], shape.outline, leaf.x, leaf.y, shape.size * unit * (0.7 + leaf.near * 4), leaf.spin, leaf.turn, 0.45);
    }
    paths.forEach((pair, t) =>
      pair.forEach((path, face) => {
        c.fillStyle = mix(tones[t][face], look.grass[1], p.dark ? 0.35 : 0.1);
        c.fill(path);
      }),
    );
  };

  // Behind the mist: the sky, the sun or moon, and the far hills.
  const back = bake(s, (c) => {
    sky(c, w, p, h * 0.46, h);
    if (p.dark) stars(c, w, h, rand, h * 0.42);
    drawSun(c, { x: sunX, y: sunY, r: sunR }, p, w);
    const far = hills[0];
    paintHill(c, far.points, far.floor, look.hills[0], far.pale, far.low);
  });

  // In front of it: the nearer hills, the rise and what lies on it, the crown's shadow and the trunk.
  const front = bake(s, (c) => {
    hills.slice(1).forEach((hill, i) => paintHill(c, hill.points, hill.floor, look.hills[i + 1], hill.pale, hill.low));
    const ground = new Path2D();
    ground.moveTo(rise[0].x, h);
    for (const pt of rise) ground.lineTo(pt.x, pt.y);
    ground.lineTo(rise[rise.length - 1].x, h);
    ground.closePath();
    c.fillStyle = look.grass[0];
    c.fill(ground);
    // Its side away from the light is in shade, down a slanting fold from the crest.
    c.save();
    c.clip(ground);
    c.fillStyle = look.grass[1];
    c.beginPath();
    c.moveTo(crest.x, crest.y);
    c.lineTo(crest.x - from * span, crest.y);
    c.lineTo(crest.x - from * span, h);
    c.lineTo(crest.x - from * span * 0.12, h);
    c.closePath();
    c.fill();
    // The crown's shadow on the grass, cast away from the light, longer when the sun is low.
    c.fillStyle = fade(look.grass[1], p.dark ? 0.7 : 0.6);
    c.beginPath();
    c.ellipse(base.x - from * a * (p.low ? 0.4 : 0.15), baseY + h * 0.008, a * (p.low ? 1.15 : 0.9), h * 0.02, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    lay(c, lying.filter((leaf) => leaf.y < baseY));
    c.fillStyle = look.bark[1];
    c.fill(trunk.whole);
    c.fillStyle = look.bark[0];
    c.fill(trunk.lit);
    lay(c, lying.filter((leaf) => leaf.y >= baseY));
  });
  const frontTop = Math.min(fork.y, ...hills[1].points.map((pt) => pt.y)) - 2;

  // Mist lying at the feet of the far hills, drifting along with the wind.
  const mistTop = h * 0.34;
  const mistHeight = h * 0.15;
  const mist = mistStrip(s, mistHeight, haze, p.mist + 0.1, rand);
  const drift = wind * 0.003;

  // What falls: from the crown, down to the ground and then again from the crown; and, far off and close
  // by, drifting across the whole scene from trees out of sight.
  const faller = (where: Pick<Faller, 'x' | 'y' | 'fall' | 'start' | 'speed' | 'drift'>, scale: number): Faller => ({
    ...where,
    size: shape.size * unit * scale * (0.8 + rand() * 0.4),
    sway: h * 0.012 * scale * (0.5 + rand() * 0.5),
    rate: 0.0005 + rand() * 0.0006,
    phase: rand() * Math.PI * 2,
    tumble: 0.0015 + rand() * 0.002,
    spin: rand() * Math.PI * 2,
    twirl: (rand() - 0.5) * 0.0016,
    tone: Math.floor(rand() * tones.length),
  });
  const fallers = (count: number, make: () => Pick<Faller, 'x' | 'y' | 'fall' | 'start' | 'speed' | 'drift'>, scale: number) =>
    Array.from({ length: many(count) }, () => faller(make(), scale));
  // One from the crown, `start` of the way down its fall.
  const loose = (start: number) => {
    const x = cx + (rand() * 2 - 1) * a * 0.85;
    const y = cy + b * (rand() * 0.9 - 0.2);
    return { x, y, fall: foot + 20 - y, start, speed: h / 20000, drift: wind * (0.5 + rand() * 0.6) };
  };
  const fromCrown = fallers(shape.falling, () => loose(rand()), 1);
  // A breath out loosens a few more, which fall once; each is gone when it reaches the ground.
  const loosened: Faller[] = [];
  const across = (count: number, bottom: number, speed: number, scale: number) =>
    fallers(
      count,
      () => ({ x: rand() * w, y: rand() * bottom, fall: bottom, start: 0, speed: speed * (0.85 + rand() * 0.3), drift: wind * (0.8 + rand() * 0.5) }),
      scale,
    );
  const colours = (pale: number) => tones.map((pair) => pair.map((tone) => mix(tone, haze, pale)));
  const layers = [
    { fallers: across(shape.far, h * 0.6, h / 34000, 0.55), colours: colours(0.35), wraps: true },
    { fallers: fromCrown, colours: colours(0), wraps: false },
    { fallers: loosened, colours: colours(0), wraps: false },
    { fallers: across(shape.near, foot, h / 11000, 1.7), colours: colours(0), wraps: true },
  ];
  const fall = (layer: (typeof layers)[number], clock: number) => {
    const paths = tones.map(() => [new Path2D(), new Path2D()]);
    for (const f of layer.fallers) {
      let x: number;
      let y: number;
      let grow = 1;
      if (layer.wraps) {
        // Across the scene and round again, as the snow is.
        const margin = f.size + f.sway;
        const wide = w + margin * 2;
        const down = f.fall + margin * 2;
        y = ((((f.y + f.speed * clock) % down) + down) % down) - margin;
        x = ((((f.x + f.drift * f.speed * clock) % wide) + wide) % wide) - margin;
      } else {
        // Out of the crown, growing from nothing as it comes loose.
        const u = (f.start + (f.speed * clock) / f.fall) % 1;
        y = f.y + f.fall * u;
        x = f.x + f.drift * f.fall * u;
        grow = Math.min(1, u * 25);
      }
      x += f.sway * Math.sin(clock * f.rate + f.phase);
      // Tumbling, it shows its face and then its back, narrowing to an edge between them.
      const turn = Math.cos(clock * f.tumble + f.phase * 2);
      addShape(paths[f.tone][turn >= 0 ? 0 : 1], shape.outline, x, y, f.size * grow, f.spin + clock * f.twirl, Math.max(0.15, Math.abs(turn)));
    }
    paths.forEach((pair, t) =>
      pair.forEach((path, face) => {
        ctx.fillStyle = layer.colours[t][face];
        ctx.fill(path);
      }),
    );
  };

  // Everything that falls keeps a clock of its own, which runs slower the fuller the breath; the crown
  // sways on it too, and swells a little as you breathe in. As each breath turns to go out, a few more
  // come loose.
  let clock = 0;
  let last: number | undefined;
  let filling = false;
  let before = 0;
  const band = { x: 0, y: 0, w, h: foot };
  const ahead = { x: 0, y: frontTop, w, h: foot - frontTop };
  const frame = within(s, 0, foot, (now, first) => {
    const breath = s.breath(now);
    if (last !== undefined) clock += Math.min(now - last, 100) * (1 - 0.6 * breath);
    last = now;
    if (filling && breath < before) {
      for (let k = 2 + Math.floor(rand() * 3); k > 0; k--) {
        const where = loose(0);
        loosened.push(faller({ ...where, start: -(where.speed * clock) / where.fall }, 1));
      }
    }
    filling = breath > before;
    before = breath;
    for (let i = loosened.length - 1; i >= 0; i--) {
      if (loosened[i].start + (loosened[i].speed * clock) / loosened[i].fall >= 1) loosened.splice(i, 1);
    }
    copy(s, back, first ? undefined : band);
    const shift = (((now * drift) % w) + w) % w;
    const mx = Math.round((shift - w) * s.dpr) / s.dpr;
    ctx.globalAlpha = 0.8 + 0.2 * breath;
    ctx.drawImage(mist, mx, mistTop, w, mistHeight);
    ctx.drawImage(mist, mx + w, mistTop, w, mistHeight);
    ctx.globalAlpha = 1;
    copy(s, front, first ? undefined : ahead);
    fall(layers[0], clock);
    const sway = unit * 2.4 * (Math.sin(clock * 0.00041) * 0.7 + Math.sin(clock * 0.00017) * 0.3);
    const swell = 0.012 * breath;
    ctx.save();
    ctx.translate(fork.x, fork.y);
    ctx.transform(1 + swell * 0.6, 0, -sway / lift, 1 + swell, 0, 0);
    ctx.translate(-fork.x, -fork.y);
    ctx.drawImage(crown, x0, y0, crownWidth, crownHeight);
    ctx.restore();
    fall(layers[1], clock);
    fall(layers[2], clock);
    fall(layers[3], clock);
  });
  return { frame, interval: 33, sky: { top: h * 0.05, bottom: h * 0.25, glow: { y: sunY, reach: sunR * 3 } } };
}

/**
 * A cherry in full blossom on a grassy rise in spring, its pale pink crown a dome of facets in the light
 * and the shade, with green hills paling behind it and mist at their feet. Petals drift down from it and
 * across the scene, tumbling as they fall, and lie scattered on the grass beneath. They fall slower as you
 * breathe in, and the crown swells a little with each breath.
 */
export function blossom(s: Stage): Scene {
  return tree(s, 'blossom');
}

/**
 * A maple turning in autumn on a grassy rise, its crown in facets of red, orange and gold, with russet and
 * ochre hills paling behind it and mist at their feet. Leaves drift down from it and across the scene,
 * tumbling as they fall, and lie scattered on the grass beneath. They fall slower as you breathe in, and the
 * crown swells a little with each breath.
 */
export function maple(s: Stage): Scene {
  return tree(s, 'maple');
}
