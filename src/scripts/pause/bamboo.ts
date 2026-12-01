// A bamboo grove with light slanting down through it, in colours of its own for each time of day.
import { bake, copy, drawSun, fade, mix, noise1d, sunAt, within, type Point, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

/** The grove's air, stalks and leaves, warmed by the low sun at either end of the day and blue under the moon. */
const COLOURS: Record<
  Period,
  {
    /** The air deep in the grove: under the leaves overhead, where the light comes through, and low down. */
    air: [string, string, string];
    /** What the farther stalks and leaves pale into. */
    haze: string;
    /** The nearest stalks in the light and in the shade, the rings at their nodes, and the pale bloom under each. */
    lit: string;
    shade: string;
    node: string;
    bloom: string;
    /** Leaves in the light and in the shade. */
    leaf: [string, string];
    /** The moss underfoot and the leaves fallen on it. */
    moss: string;
    litter: string;
    /** The light that falls in shafts. */
    shaft: string;
  }
> = {
  morning: {
    air: ['#b3c4b4', '#eae6d6', '#ece3d3'],
    haze: '#e6e4d4',
    lit: '#b0c682',
    shade: '#4e7258',
    node: '#3a5a48',
    bloom: '#d6e0c4',
    leaf: ['#a7c47a', '#577d5c'],
    moss: '#7f9168',
    litter: '#c9b58f',
    shaft: '#fff1d8',
  },
  day: {
    air: ['#a7c2a2', '#e8f0da', '#e9eedf'],
    haze: '#e1ead6',
    lit: '#b2cf78',
    shade: '#46724c',
    node: '#33583f',
    bloom: '#d8e6c2',
    leaf: ['#acd073', '#4f7e4e'],
    moss: '#76905e',
    litter: '#cfbb8c',
    shaft: '#fffbe8',
  },
  evening: {
    air: ['#aaa5a8', '#f0d4b6', '#eed7c2'],
    haze: '#eed8c6',
    lit: '#c2b07c',
    shade: '#5c5d68',
    node: '#48475a',
    bloom: '#e4d3b6',
    leaf: ['#bfae74', '#5f6260'],
    moss: '#827e64',
    litter: '#d4a87e',
    shaft: '#ffdaaa',
  },
  night: {
    air: ['#0f1a2a', '#23384c', '#1b2b3f'],
    haze: '#2b4057',
    lit: '#557583',
    shade: '#17293a',
    node: '#0f1c2b',
    bloom: '#3d5a6a',
    leaf: ['#4f707c', '#1a2e3e'],
    moss: '#1b2a37',
    litter: '#36424f',
    shaft: '#aac2e2',
  },
};

/** The rows of stalks, from the farthest to the nearest. The nearest two have leaves that flutter. */
const DEPTHS = 5;
const LIVE = DEPTHS - 2;

/** A leaf: where it hangs from, which way it points, how long it is, and which half faces up. */
interface Leaf {
  x: number;
  y: number;
  angle: number;
  length: number;
  up: number;
  /** Its flutter: how far it swings, how fast, and where in the swing it starts. */
  swing: number;
  rate: number;
  phase: number;
}

/** Adds a triangle to a path, always wound the same way round, so that overlapping ones never cancel out. */
function triangle(path: Path2D, ax: number, ay: number, bx: number, by: number, cx: number, cy: number) {
  path.moveTo(ax, ay);
  if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0) {
    path.lineTo(bx, by);
    path.lineTo(cx, cy);
  } else {
    path.lineTo(cx, cy);
    path.lineTo(bx, by);
  }
  path.closePath();
}

/** Adds a four-sided shape to a path, wound the same way round as the triangles. */
function quad(path: Path2D, [a, b, c, d]: Point[]) {
  triangle(path, a.x, a.y, b.x, b.y, c.x, c.y);
  triangle(path, a.x, a.y, c.x, c.y, d.x, d.y);
}

/**
 * Adds a narrow, pointed leaf to the paths of leaves in the light and in the shade: its two halves, split
 * along the midrib, the upper one turned to the light.
 */
function addLeaf(lit: Path2D, shaded: Path2D, x: number, y: number, angle: number, length: number, up: number) {
  const dx = Math.cos(angle) * length;
  const dy = Math.sin(angle) * length;
  // Widest a third of the way along.
  const mx = x + dx * 0.32;
  const my = y + dy * 0.32;
  const nx = -dy * 0.085 * up;
  const ny = dx * 0.085 * up;
  triangle(lit, x, y, mx + nx, my + ny, x + dx, y + dy);
  triangle(shaded, x, y, mx - nx, my - ny, x + dx, y + dy);
}

/**
 * A bamboo grove: tall straight stalks in five rows, the far ones thin and pale in the haze, the near ones
 * dark and broad, each lit on the side towards the sun or moon and ringed at its nodes. Sprays of narrow
 * leaves hang from the canopy and from thin branches, and shafts of light slant down between the stalks
 * from the sun or moon. The stalks lean together with the breath, the nearer ones further, and the
 * nearest leaves flutter on their own.
 */
export function bamboo(s: Stage): Scene {
  const { ctx, w, h, p, dpr, rand } = s;
  const grove = COLOURS[s.period];
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);

  // The sun or moon, deep in the grove when it's low and in a gap in the leaves when it's high.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const sun = { x: sunX, y: p.low ? h * (0.27 + rand() * 0.06) : h * (0.08 + rand() * 0.06), r: sunR };

  // The floor of the grove, rising and falling a little.
  const floor = noise1d(rand, 3);
  const floorOffset = rand() * 100;
  const groundAt = (x: number) => h * (0.497 + 0.007 * (floor(floorOffset + (x / span) * 5) - 0.5) * 2);
  // The moss is lost in the haze far off and deepens towards you.
  const mossAt = (y: number) => mix(grove.air[2], grove.moss, Math.min(1, Math.max(0, (y - h * 0.49) / (h * 0.31))));
  // The stalks run on above the top of the screen.
  const top = -h * 0.04;
  // The breath leans the grove one way for the whole visit, as if on a faint wind.
  const wind = rand() < 0.5 ? 1 : -1;

  const layers = Array.from({ length: DEPTHS }, (_, i) => {
    const t = i / (DEPTHS - 1);
    const pale = 0.8 * (1 - t) ** 1.25;
    const tone = (colour: string) => mix(colour, grove.haze, pale);
    const base = h * (0.515 + 0.37 * t ** 1.3);
    const girth = span * (0.0045 + 0.03 * t ** 1.5);
    const leafLength = span * (0.011 + 0.04 * t ** 1.3);
    const live = i >= LIVE;
    const lit = new Path2D();
    const shade = new Path2D();
    const nodes = new Path2D();
    const bloom = new Path2D();
    const leafLit = new Path2D();
    const leafShade = new Path2D();
    const leaves: Leaf[] = [];

    // A spray of leaves fanned out from one point, drooping away from the stalk.
    const spray = (x: number, y: number, side: number, count: number) => {
      const phase = rand() * Math.PI * 2;
      const rate = 0.0014 + rand() * 0.0012;
      for (let k = 0; k < count; k++) {
        const droop = 0.15 + ((k + rand() * 0.8) / count) * 1.35;
        const angle = side > 0 ? droop : Math.PI - droop;
        const length = leafLength * (0.7 + rand() * 0.5);
        const up = Math.cos(angle) > 0 ? -1 : 1;
        if (live) leaves.push({ x, y, angle, length, up, swing: 0.035 + rand() * 0.05, rate: rate * (0.85 + rand() * 0.3), phase: phase + rand() * 0.9 });
        else addLeaf(leafLit, leafShade, x, y, angle, length, up);
      }
    };
    // A thin branch reaching up and out from a node, with a leaf or two along it and a spray at its tip.
    const branch = (x: number, y: number, side: number, length: number, count: number) => {
      const bend = 0.55 + rand() * 0.5;
      const dx = side * Math.sin(bend) * length;
      const dy = -Math.cos(bend) * length;
      const thick = Math.max(0.7, girth * 0.05);
      quad(shade, [
        { x, y: y - thick },
        { x: x + dx, y: y + dy - thick * 0.4 },
        { x: x + dx, y: y + dy + thick * 0.4 },
        { x, y: y + thick },
      ]);
      if (rand() < 0.6) spray(x + dx * 0.55, y + dy * 0.55, side, 1 + Math.floor(rand() * 2));
      spray(x + dx, y + dy, side, count);
    };

    // Stalks stand closer together far off. They leave the sun or moon clear, and the nearest stand well
    // aside from it, so its light comes through.
    const gaps = [1.6 + t * 2.6, 2.4 + t * 9];
    for (let x = -rand() * girth * gaps[1]; x < w + girth * 2; x += girth * (gaps[0] + rand() * gaps[1])) {
      if (Math.abs(x - sunX) < (live ? sunR * 2.2 + girth : sunR * 1.15 + girth / 2)) continue;
      const r = (girth / 2) * (0.8 + rand() * 0.4);
      const y0 = base + (rand() - 0.5) * h * 0.02 * (0.4 + t);
      const lean = (rand() - 0.5) * 0.04;
      const at = (y: number) => x + lean * (y0 - y);
      // Two flat faces: the narrower one turned towards the sun or moon, the other away from it.
      const side = sunX > x ? 1 : -1;
      const split = (y: number) => at(y) + side * r * 0.2;
      quad(lit, [
        { x: split(top), y: top },
        { x: at(top) + side * r, y: top },
        { x: at(y0) + side * r, y: y0 },
        { x: split(y0), y: y0 },
      ]);
      quad(shade, [
        { x: at(top) - side * r, y: top },
        { x: split(top), y: top },
        { x: split(y0), y: y0 },
        { x: at(y0) - side * r, y: y0 },
      ]);
      // A ring at every node, a little proud of the stalk, with a pale band of bloom just under it.
      const internode = r * 2 * (3.4 + rand() * 1.6);
      const ring = Math.max(1, r * 0.14);
      for (let y = y0 - internode * (0.3 + rand() * 0.5); y > top; y -= internode * (0.92 + rand() * 0.16)) {
        nodes.rect(at(y) - r * 1.08, y - ring, r * 2.16, ring);
        if (t >= 0.5) bloom.rect(at(y) - r, y, r * 2, ring * 0.9);
        const out = rand() < 0.5 ? 1 : -1;
        if (i > 0 && y < h * 0.42 && rand() < 0.4) branch(at(y) + out * r, y, out, leafLength * (0.6 + rand() * 0.9), 3 + Math.floor(rand() * 3));
      }
      // The canopy: sprays hanging from branches above the top of the screen, thickest far off, and
      // thinned out where the sun or moon shows through.
      const overhead = i < 2 ? 3 + Math.floor(rand() * 3) : 1 + Math.floor(rand() * 2);
      for (let k = 0; k < overhead; k++) {
        const y = top + rand() * h * (0.2 - 0.06 * t);
        const out = rand() < 0.5 ? 1 : -1;
        const length = leafLength * (0.8 + rand() * 1.4);
        if (Math.hypot(at(y) + out * length * 0.6 - sun.x, y - sun.y) < sunR * 4 + leafLength) continue;
        branch(at(y) + out * r, y, out, length, 3 + Math.floor(rand() * 4));
      }
    }

    // Each face pales low down into the haze over the moss it stands in.
    const fills = (c: CanvasRenderingContext2D) => {
      const graded = (colour: string) => {
        const g = c.createLinearGradient(0, 0, 0, base);
        g.addColorStop(0, tone(colour));
        g.addColorStop(0.5, tone(colour));
        g.addColorStop(1, mix(tone(colour), mossAt(base), 0.75));
        return g;
      };
      return { lit: graded(grove.lit), shade: graded(grove.shade), node: graded(grove.node), bloom: graded(grove.bloom) };
    };
    return {
      base,
      // How far the top of the screen moves on a full breath: hardly at all far off, most close by.
      reach: span * 0.028 * t ** 1.5,
      fills,
      paths: { lit, shade, nodes, bloom, leafLit, leafShade },
      colours: { leaf: [tone(grove.leaf[0]), tone(grove.leaf[1])] },
      leaves,
    };
  });
  type Layer = (typeof layers)[number];

  const paintLayer = (c: CanvasRenderingContext2D, layer: Layer, fills: ReturnType<Layer['fills']>) => {
    const { paths, colours } = layer;
    c.fillStyle = fills.shade;
    c.fill(paths.shade);
    c.fillStyle = fills.lit;
    c.fill(paths.lit);
    c.fillStyle = fills.node;
    c.fill(paths.nodes);
    c.fillStyle = fills.bloom;
    c.fill(paths.bloom);
    c.fillStyle = colours.leaf[1];
    c.fill(paths.leafShade);
    c.fillStyle = colours.leaf[0];
    c.fill(paths.leafLit);
  };

  // Shafts of light slanting down through gaps in the leaves on the sun's or moon's side, more steeply
  // when it's high: flat bands, some brighter than others, each brightest overhead and gone by the floor.
  const from = sunX > w / 2 ? 1 : -1;
  const slant = -from * Math.tan((p.low ? 0.5 : 0.26) * (0.9 + rand() * 0.2));
  const fall = h * 0.66;
  const drop = slant * (fall - top);
  const shafts = [new Path2D(), new Path2D()];
  const gap = sun.x - from * span * 0.06;
  for (let x = gap - span * 0.12; x < gap + span * 0.12; ) {
    const wide = span * (0.012 + rand() * 0.03);
    quad(shafts[rand() < 0.4 ? 0 : 1], [
      { x, y: top },
      { x: x + wide, y: top },
      { x: x + wide + drop, y: fall },
      { x: x + drop, y: fall },
    ]);
    x += wide + span * (0.015 + rand() * 0.05);
  }
  const strength = p.dark ? 0.2 : 0.5;
  const light = ctx.createLinearGradient(0, top, 0, fall);
  light.addColorStop(0, fade(grove.shaft, strength * 0.7));
  light.addColorStop(0.3, fade(grove.shaft, strength));
  light.addColorStop(1, fade(grove.shaft, 0));

  // What never moves, painted once: the air, the sun or moon, the farthest stalks and the floor.
  const backdrop = bake(s, (c) => {
    const air = c.createLinearGradient(0, 0, 0, h * 0.5);
    air.addColorStop(0, grove.air[0]);
    air.addColorStop(Math.min(0.8, Math.max(0.45, sun.y / (h * 0.5))), grove.air[1]);
    air.addColorStop(1, grove.air[2]);
    c.fillStyle = air;
    c.fillRect(0, 0, w, h);
    c.globalAlpha = p.dark ? 1 : 0.75;
    drawSun(c, sun, p, w);
    c.globalAlpha = 1;
    paintLayer(c, layers[0], layers[0].fills(c));
    // The moss, rising a little to bury the far stalks' feet.
    const ground = new Path2D();
    ground.moveTo(-4, h);
    for (let x = -4; x <= w + 8; x += 8) ground.lineTo(x, groundAt(x));
    ground.lineTo(w + 8, h);
    ground.closePath();
    const moss = c.createLinearGradient(0, h * 0.49, 0, h * 0.8);
    moss.addColorStop(0, mossAt(h * 0.49));
    moss.addColorStop(1, mossAt(h * 0.8));
    c.fillStyle = moss;
    c.fill(ground);
    // Fallen leaves lying flat on it, larger and more of them close by.
    for (let n = 0; n < 160; n++) {
      const x = rand() * w;
      const d = rand() ** 0.7;
      const y = groundAt(x) + 4 + d * (foot - groundAt(x));
      const length = span * (0.004 + 0.016 * d) * (0.7 + rand() * 0.6);
      const angle = (rand() - 0.5) * 0.7 + (rand() < 0.5 ? 0 : Math.PI);
      const [litHalf, shadeHalf] = [new Path2D(), new Path2D()];
      addLeaf(litHalf, shadeHalf, x, y, angle, length, Math.cos(angle) > 0 ? -1 : 1);
      c.save();
      c.translate(0, y);
      c.scale(1, 0.45);
      c.translate(0, -y);
      c.fillStyle = mix(grove.litter, mossAt(y), 0.6 * (1 - d));
      c.fill(litHalf);
      c.fillStyle = mix(mix(grove.litter, grove.moss, 0.5), mossAt(y), 0.6 * (1 - d));
      c.fill(shadeHalf);
      c.restore();
    }
  });

  const onScreen = layers.map((layer) => layer.fills(ctx));
  const band = { x: 0, y: 0, w, h: foot };
  const frame = within(s, 0, foot, (now, first) => {
    copy(s, backdrop, first ? undefined : band);
    for (let i = 1; i < DEPTHS; i++) {
      const layer = layers[i];
      // The breath leans each row from its foot, reaching each nearer row a moment later.
      const breath = s.breath(now - i * 200);
      const k = (wind * layer.reach * breath) / layer.base;
      ctx.setTransform(dpr, 0, -k * dpr, dpr, k * layer.base * dpr, 0);
      paintLayer(ctx, layer, onScreen[i]);
      if (layer.leaves.length) {
        const [litHalves, shadeHalves] = [new Path2D(), new Path2D()];
        for (const leaf of layer.leaves) {
          const angle = leaf.angle + leaf.swing * Math.sin(now * leaf.rate + leaf.phase);
          addLeaf(litHalves, shadeHalves, leaf.x, leaf.y, angle, leaf.length, leaf.up);
        }
        ctx.fillStyle = layer.colours.leaf[1];
        ctx.fill(shadeHalves);
        ctx.fillStyle = layer.colours.leaf[0];
        ctx.fill(litHalves);
      }
      if (i === DEPTHS - 2) {
        // The light falls in front of the farther rows and behind the nearest, and brightens a little
        // with the breath.
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = light;
        ctx.globalAlpha = 0.8 + 0.2 * breath;
        ctx.fill(shafts[0]);
        ctx.globalAlpha *= 0.55;
        ctx.fill(shafts[1]);
        ctx.globalAlpha = 1;
      }
    }
  });
  return { frame, interval: 33 };
}
