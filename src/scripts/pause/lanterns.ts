// Paper lanterns drifting down a still river, in colours of its own for each time of day.
import { bake, copy, drawSun, facets, fade, heightAt, mix, noise1d, paintRange, range, sky, stars, sunAt, within, type Point, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

/** The sky and the far hill, the land, its trees and reeds, the river, and the lanterns on it. */
const COLOURS: Record<
  Period,
  {
    sky: [string, string, string];
    /** The far hill in the light and in the shade. */
    hill: [string, string];
    /** The land along the river, far off and close by. */
    land: [string, string];
    /** Trees in the light and in the shade, and the reeds at the water's edge. */
    trees: [string, string];
    reeds: string;
    /** The river from far off to close by. */
    water: [string, string, string];
    /** A lantern's paper, its front and its side: at rest, and warmed by a full breath. */
    paper: [string, string];
    warm: [string, string];
    /** The wooden float it stands on. */
    float: string;
    /** The light it spreads, and how far that shows at this time of day. */
    glow: string;
    shine: number;
  }
> = {
  morning: {
    sky: ['#c3d3e4', '#e8dfe2', '#f8dcc6'],
    hill: ['#cfc3d0', '#a9a9c2'],
    land: ['#d7d2cf', '#8f9f98'],
    trees: ['#8d9f97', '#62777a'],
    reeds: '#6d7f79',
    water: ['#f4e0d3', '#c8d4dd', '#9db1c2'],
    paper: ['#fbf3e6', '#e6d5c2'],
    warm: ['#fff0d0', '#f4cf9c'],
    float: '#6e6764',
    glow: '#ffc47a',
    shine: 0.22,
  },
  day: {
    sky: ['#a7cae0', '#cfe3e7', '#eef1e0'],
    hill: ['#bfd2c8', '#97b3ad'],
    land: ['#cfdcbf', '#86a37a'],
    trees: ['#86a676', '#4e7a5e'],
    reeds: '#5f7f5c',
    water: ['#e4ede4', '#b6d1d6', '#8db4c0'],
    paper: ['#fcf4e2', '#e8d6bb'],
    warm: ['#ffeac2', '#f5c98e'],
    float: '#6a6257',
    glow: '#ffcd80',
    shine: 0.16,
  },
  evening: {
    sky: ['#7f81ad', '#d8a4a8', '#f5c296'],
    hill: ['#a98ca6', '#7d6d94'],
    land: ['#a28e9f', '#4f4867'],
    trees: ['#5f5776', '#3e3a58'],
    reeds: '#3b3653',
    water: ['#f2c7a1', '#a797b5', '#5c5a80'],
    paper: ['#f9d9aa', '#e6af7c'],
    warm: ['#ffe3a4', '#ffaa58'],
    float: '#3a2f3c',
    glow: '#ffb25c',
    shine: 0.6,
  },
  night: {
    sky: ['#0a1124', '#141e3a', '#22325a'],
    hill: ['#27365a', '#19243f'],
    land: ['#17203a', '#0a1122'],
    trees: ['#18233f', '#0c1429'],
    reeds: '#080e1c',
    water: ['#34476f', '#1b2849', '#0f1831'],
    paper: ['#f1c88e', '#d4975a'],
    warm: ['#ffe1a0', '#ffa44f'],
    float: '#120f18',
    glow: '#ffa24c',
    shine: 0.62,
  },
};

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** A tree or a clump of reeds on the bank, ready to paint: its shapes, where it stands, how far off. */
interface Growth {
  base: number;
  depth: number;
  shapes: { outline: Point[]; tones: [string, string]; split: number }[];
}

/**
 * Paper lanterns floating down a broad, still river at dusk. The river winds towards you out of a far wood
 * under a hill, between low banks with trees and reeds standing along them, all mirrored in the water.
 * The lanterns come out of the wood as small sparks and drift slowly nearer, each a little paper box on a
 * float with a candle inside, a soft light around it and its reflection trembling beneath; new ones keep
 * coming as the near ones pass out of view. They glow warmer and brighter as you breathe in. By day the
 * glow is faint, and they are mostly paper on the water.
 */
export function lanterns(s: Stage): Scene {
  const { ctx, w, h, p, rand } = s;
  const colours = COLOURS[s.period];
  const haze = colours.sky[2];
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);

  // The eye is one unit above the water, looking down the river to the horizon. Something one unit across
  // and one unit away looks `f` pixels across.
  const f = h * 0.3;
  const horizon = h * (0.32 + rand() * 0.03);
  const vanish = w * (0.42 + rand() * 0.12);
  const view = (x: number, z: number, y = 0) => ({ x: vanish + (f * x) / z, y: horizon + (f * (1 - y)) / z });
  // How far something `z` away has paled into the haze; at night, dark shapes keep more of themselves
  // against the sky.
  const paleAt = (z: number) => Math.min(0.85, 1 - Math.exp(-(z - 1) / 16)) * (p.dark ? 0.65 : 1);

  // The sun or moon lights things from its side.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const from = sunX > w / 2 ? 1 : -1;

  // The river is about as broad, a few units out, as a third of the screen is wide; it comes out of a wood
  // `wood` units away and winds towards you, running straight for the last stretch.
  const breadth = (3.4 * w) / h;
  const wood = 20 + rand() * 6;
  const bendPhase = rand() * Math.PI * 2;
  const lean = (rand() - 0.5) * 0.3;
  const middle = (z: number) => breadth * (lean + 0.45 * Math.sin(0.22 * z + bendPhase) * smooth((z - 1) / 6));
  const near = f / (h - horizon) * 0.9;
  const banks: { z: number; left: number; right: number }[] = [];
  for (let z = near; z < wood; z *= 1.12) {
    const centre = middle(z);
    banks.push({ z, left: centre - (breadth / 2) * (0.97 + rand() * 0.06), right: centre + (breadth / 2) * (0.97 + rand() * 0.06) });
  }
  const end = middle(wood);
  banks.push({ z: wood, left: end - breadth / 2, right: end + breadth / 2 });
  const river = new Path2D();
  banks.forEach((b, i) => {
    const pt = view(b.left, b.z);
    if (i) river.lineTo(pt.x, pt.y);
    else river.moveTo(pt.x, pt.y);
  });
  for (let i = banks.length - 1; i >= 0; i--) {
    const pt = view(banks[i].right, banks[i].z);
    river.lineTo(pt.x, pt.y);
  }
  river.closePath();
  const woodBase = horizon + f / wood;

  // The far hill, low and faceted, with the sun or moon resting on it morning and evening.
  const hill = range(w, h, horizon, h * 0.065, h * 0.62, rand);
  const skyline = heightAt(hill, sunX);
  const sunY = p.low ? skyline - sunR * (0.2 + rand() * 0.6) : Math.min(skyline - sunR * 2.5, h * (0.1 + rand() * 0.1));

  // The far wood along the horizon, where the river comes from: round crowns crowded together, taller in
  // places and low in others, each lit on one side.
  const crowns = noise1d(rand, 3);
  const crownsOffset = rand() * 100;
  const woodTrees: { x: number; tall: number; wide: number; bumps: number[] }[] = [];
  for (let x = -10; x < w + 10; ) {
    const tall = (f / wood) * (0.9 + 2.4 * crowns(crownsOffset + (x / span) * 5) ** 1.5) * (0.8 + rand() * 0.4);
    const wide = tall * (1.1 + rand() * 0.6);
    woodTrees.push({ x, tall, wide, bumps: Array.from({ length: 5 }, () => 0.9 + rand() * 0.2) });
    x += wide * (0.35 + rand() * 0.4);
  }

  // Trees standing along both banks, in clumps with gaps between, and reeds in the shallows close by. Each
  // is flat-shaded: lit on the sun's side and in shade on the other.
  const growths: Growth[] = [];
  const thicket = noise1d(rand, 3);
  const thicketOffset = rand() * 100;
  for (const side of [-1, 1]) {
    for (let z = 2.6 + rand(); z < wood; z *= 1.07 + rand() * 0.12) {
      if (thicket(thicketOffset + side * 17 + z * 0.4) < 0.36) continue;
      const bank = banks.find((b) => b.z >= z) ?? banks[banks.length - 1];
      const x = (side < 0 ? bank.left : bank.right) + side * (0.2 + rand() ** 1.5 * 3);
      const at = view(x, z);
      const pale = paleAt(z);
      const tones: [string, string] = [mix(colours.trees[0], haze, pale), mix(colours.trees[1], haze, pale)];
      const slim = rand() < 0.3;
      const tall = (f / z) * (slim ? 1.7 + rand() * 1.1 : 0.9 + rand() * 0.9);
      const outline: Point[] = [];
      if (slim) {
        // A poplar: tall and narrow, coming to a point.
        for (const [dx, dy] of [
          [0, -1],
          [0.1, -0.74],
          [0.13, -0.38],
          [0.07, -0.1],
          [-0.07, -0.1],
          [-0.12, -0.4],
          [-0.09, -0.76],
        ])
          outline.push({ x: at.x + tall * dx * (0.85 + rand() * 0.3), y: at.y + tall * dy * (dy === -1 ? 1 : 0.92 + rand() * 0.16) });
      } else {
        // A round crown of a few straight sides on a short trunk.
        const cy = at.y - tall * 0.58;
        const rx = tall * (0.36 + rand() * 0.12);
        const ry = tall * 0.4;
        const sides = 7;
        const turn = rand() * Math.PI;
        for (let k = 0; k < sides; k++) {
          const a = turn + (k / sides) * Math.PI * 2 + (rand() - 0.5) * 0.4;
          const r = 0.85 + rand() * 0.25;
          outline.push({ x: at.x + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r });
        }
      }
      const trunk = Math.max(0.6, tall * 0.035);
      const stem: Point[] = [
        { x: at.x - trunk, y: at.y },
        { x: at.x - trunk * 0.7, y: at.y - tall * 0.4 },
        { x: at.x + trunk * 0.7, y: at.y - tall * 0.4 },
        { x: at.x + trunk, y: at.y },
      ];
      growths.push({ base: at.y, depth: z, shapes: [{ outline: stem, tones: [tones[1], tones[1]], split: at.x }, { outline, tones, split: at.x }] });
    }
    // Reeds in the shallows along the nearer stretch of each bank.
    for (let z = near * 1.3; z < 9; z *= 1.1 + rand() * 0.25) {
      if (thicket(thicketOffset + side * 31 + z * 1.3) < 0.45) continue;
      const bank = banks.find((b) => b.z >= z) ?? banks[banks.length - 1];
      const x = (side < 0 ? bank.left : bank.right) - side * rand() * 0.25;
      const at = view(x, z);
      const pale = paleAt(z);
      const tones: [string, string] = [mix(mix(colours.reeds, colours.trees[0], 0.5), haze, pale), mix(colours.reeds, haze, pale)];
      const tall = (f / z) * (0.25 + rand() * 0.25);
      const shapes: Growth['shapes'] = [];
      const blades = 5 + Math.floor(rand() * 5);
      for (let k = 0; k < blades; k++) {
        const root = at.x + (rand() - 0.5) * tall * 0.5;
        const bend = (rand() - 0.5) * tall * 0.5;
        const length = tall * (0.5 + rand() * 0.5);
        const thick = Math.max(0.5, tall * 0.025);
        shapes.push({
          outline: [
            { x: root - thick, y: at.y },
            { x: root + bend * 0.4, y: at.y - length * 0.55 },
            { x: root + bend, y: at.y - length },
            { x: root + thick, y: at.y },
          ],
          tones: bend * from > 0 ? [tones[0], tones[0]] : [tones[1], tones[1]],
          split: root,
        });
      }
      growths.push({ base: at.y, depth: z, shapes });
    }
  }
  growths.sort((a, b) => b.depth - a.depth);
  const paintGrowth = (c: CanvasRenderingContext2D, g: Growth) => {
    for (const shape of g.shapes) {
      c.fillStyle = shape.tones[0] === shape.tones[1] ? shape.tones[0] : facets(c, shape.split, from, shape.tones);
      c.beginPath();
      shape.outline.forEach((pt, k) => (k ? c.lineTo(pt.x, pt.y) : c.moveTo(pt.x, pt.y)));
      c.closePath();
      c.fill();
    }
  };

  // The far hill and the wood, painted once onto a layer of their own, so the river can mirror them.
  const far = bake(s, (c) => {
    paintRange(c, hill, woodBase, 0.35, { lit: colours.hill[0], shade: colours.hill[1], haze, from }, rand);
    const pale = paleAt(wood);
    const tones: [string, string] = [mix(colours.trees[0], haze, pale), mix(colours.trees[1], haze, pale)];
    for (const { x, tall, wide, bumps } of woodTrees) {
      // A crown's top is half of a polygon of a few straight sides, on straight flanks down to the ground.
      const round = Math.min(wide / 2, tall * 0.6);
      const centre = woodBase - tall + round;
      c.fillStyle = facets(c, x, from, tones);
      c.beginPath();
      c.moveTo(x - wide / 2, woodBase + 1);
      bumps.forEach((r, k) => {
        const a = Math.PI * (1 - k / (bumps.length - 1));
        c.lineTo(x + Math.cos(a) * (wide / 2) * r, centre - Math.sin(a) * round * r);
      });
      c.lineTo(x + wide / 2, woodBase + 1);
      c.closePath();
      c.fill();
    }
  });

  // Everything that never moves, below the lanterns: sky, sun or moon, hill and wood, the land, and the
  // river with the banks and the sky mirrored in it.
  const backdrop = bake(s, (c) => {
    sky(c, w, { ...p, sky: colours.sky }, horizon, horizon + 1);
    if (p.dark) stars(c, w, h, rand, horizon * 0.85);
    drawSun(c, { x: sunX, y: sunY, r: sunR }, p, w);
    // The land, pale far off and deeper close by; the banks' edges are the same land, a shade lighter
    // where they face the light and a shade darker where they face away.
    const land = (toward: string, by: number) => {
      const shade = c.createLinearGradient(0, horizon, 0, h * 0.7);
      shade.addColorStop(0, mix(mix(colours.land[0], haze, 0.3), toward, by));
      shade.addColorStop(0.25, mix(colours.land[0], toward, by));
      shade.addColorStop(1, mix(colours.land[1], toward, by));
      return shade;
    };
    c.fillStyle = land(haze, 0);
    c.fillRect(0, horizon - 1, w, h - horizon + 1);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(far, 0, 0);
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    // The river holds the bright sky far off and darkens as it comes closer.
    const water = c.createLinearGradient(0, woodBase, 0, h * 0.75);
    water.addColorStop(0, colours.water[0]);
    water.addColorStop(0.18, colours.water[1]);
    water.addColorStop(1, colours.water[2]);
    c.fillStyle = water;
    c.fill(river);
    c.save();
    c.clip(river);
    // The hill, the wood and the trees and reeds on the banks, upside down in the still water.
    c.globalAlpha = p.dark ? 0.55 : 0.45;
    c.save();
    c.translate(0, woodBase * 2);
    c.scale(1, -1);
    c.drawImage(far, 0, 0, w, h);
    c.restore();
    for (const g of growths) {
      c.save();
      c.translate(0, g.base * 2);
      c.scale(1, -1);
      paintGrowth(c, g);
      c.restore();
    }
    c.globalAlpha = 1;
    // A faint column of light under the sun or moon, and faint streaks where the air stirs the water.
    const bottom = h * 0.62;
    const reach = (bottom - horizon) * 0.65;
    c.save();
    c.translate(sunX, horizon + (bottom - horizon) * 0.4);
    c.scale((sunR * 3) / reach, 1);
    const column = c.createRadialGradient(0, 0, 0, 0, 0, reach);
    column.addColorStop(0, fade(p.dark ? p.glow : p.sun, p.dark ? 0.12 : 0.4));
    column.addColorStop(1, fade(p.dark ? p.glow : p.sun, 0));
    c.fillStyle = column;
    c.fillRect(-reach, -reach, reach * 2, reach * 2);
    c.restore();
    c.lineWidth = 1;
    c.strokeStyle = p.dark ? fade(p.sun, 0.06) : 'rgba(255, 255, 255, 0.3)';
    for (let i = 0; i < 50; i++) {
      const y = woodBase + 4 + rand() ** 2 * (h * 0.6 - woodBase);
      const len = (10 + rand() * 50) * ((y - horizon) / (h * 0.2));
      const x = rand() * w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + len, y);
      c.stroke();
    }
    c.restore();
    // The low banks' edges: the one facing the light lit, the other in shade.
    for (const [key, lit] of [
      ['left', from > 0],
      ['right', from < 0],
    ] as const) {
      c.fillStyle = lit ? land(p.dark ? colours.water[0] : '#ffffff', 0.3) : land(colours.trees[1], 0.3);
      c.beginPath();
      banks.forEach((b, i) => {
        const pt = view(b[key], b.z);
        if (i) c.lineTo(pt.x, pt.y);
        else c.moveTo(pt.x, pt.y);
      });
      for (let i = banks.length - 1; i >= 0; i--) {
        const pt = view(banks[i][key], banks[i].z, 0.035);
        c.lineTo(pt.x, pt.y);
      }
      c.closePath();
      c.fill();
    }
  });

  // The trees and reeds, painted once over a clear background, in front of the lanterns.
  const standing = bake(s, (c) => {
    for (const g of growths) paintGrowth(c, g);
  });

  // The light a lantern spreads, painted once and drawn as large and as strong as each one needs.
  const glowSize = 64;
  const glow = document.createElement('canvas');
  glow.width = glow.height = glowSize * 2;
  {
    const g = glow.getContext('2d')!;
    const light = g.createRadialGradient(glowSize, glowSize, 0, glowSize, glowSize, glowSize);
    light.addColorStop(0, fade(colours.glow, 1));
    light.addColorStop(0.2, fade(colours.glow, 0.55));
    light.addColorStop(0.55, fade(colours.glow, 0.15));
    light.addColorStop(1, fade(colours.glow, 0));
    g.fillStyle = light;
    g.fillRect(0, 0, glowSize * 2, glowSize * 2);
  }
  // The paper from at rest to warmed through, in a few steps.
  const warmth = Array.from({ length: 12 }, (_, k) => [mix(colours.paper[0], colours.warm[0], k / 11), mix(colours.paper[1], colours.warm[1], k / 11)]);

  // The lanterns drift down the river at their own slightly different speeds, coming out of the wood and
  // passing out of view below, and each comes round again into a new place across the river. The river
  // runs slowly, and slower still as it nears you, so they linger in view: a lantern takes as long to come
  // from eight units away to four as from four to two.
  const gone = f / (h * 0.66 - horizon);
  const length = Math.log(wood / gone);
  const count = Math.round(18 + 8 * Math.min(1, w / h));
  const places = Array.from({ length: 29 }, () => (rand() - 0.5) * 1.3);
  const fleet = Array.from({ length: count }, (_, i) => ({
    start: rand() * length,
    speed: (length / 240000) * (0.85 + rand() * 0.3),
    place: i,
    wander: rand() * Math.PI * 2,
    shimmer: rand() * Math.PI * 2,
  }));
  const size = 0.22;

  const lantern = (now: number, x: number, y: number, z: number, breath: number, alpha: number, shimmer: number) => {
    const u = (f * size) / z;
    const [front, side] = warmth[Math.round(breath * 11)];
    // Its light on the water and the air around it.
    const radius = u * (2.6 + breath * 0.6);
    ctx.globalAlpha = alpha * colours.shine * (0.6 + 0.6 * breath);
    ctx.drawImage(glow, x - radius, y - u * 0.5 - radius, radius * 2, radius * 2);
    if (u < 2.5) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = front;
      ctx.fillRect(x - u * 0.4, y - u * 0.8, u * 0.8, u * 0.8);
      ctx.globalAlpha = 1;
      return;
    }
    // Its reflection, broken into slices that sway apart and back as the water trembles, and a longer
    // streak of its light below.
    ctx.globalAlpha = alpha * colours.shine * 0.5 * (0.6 + 0.6 * breath);
    ctx.drawImage(glow, x - radius * 0.35, y, radius * 0.7, radius * 1.6);
    ctx.fillStyle = front;
    for (let k = 0; k < 4; k++) {
      const sway = Math.sin(now * 0.0016 + shimmer + k * 1.9) * u * 0.1;
      ctx.globalAlpha = alpha * (0.55 - k * 0.12);
      ctx.fillRect(x - u * 0.42 + sway, y + u * (0.06 + k * 0.2), u * 0.84 * (1 - k * 0.12), u * 0.14);
    }
    // The float, then the paper box on it: its front, its side away from the light, and its open top
    // with the candle's glow inside.
    ctx.globalAlpha = alpha;
    const left = x - u * 0.44;
    const wide = u * 0.62;
    const deep = u * 0.26 * -from;
    const rise = u * 0.14;
    const bottom = y - u * 0.08;
    const top = bottom - u * 0.78;
    ctx.fillStyle = colours.float;
    ctx.fillRect(x - u * 0.55, y - u * 0.1, u * 1.1, u * 0.12);
    const edge = from < 0 ? left + wide : left;
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.moveTo(edge, bottom);
    ctx.lineTo(edge + deep, bottom - rise);
    ctx.lineTo(edge + deep, top - rise);
    ctx.lineTo(edge, top);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = front;
    ctx.fillRect(left, top, wide, bottom - top);
    ctx.fillStyle = colours.warm[1];
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(left + wide, top);
    ctx.lineTo(left + wide + deep, top - rise);
    ctx.lineTo(left + deep, top - rise);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  // Only the river moves, from just above the far wood's foot down to where the veil hides everything.
  const top = woodBase - (f / wood) * size * 4 - 2;
  const band = { x: 0, y: top, w, h: foot - top };
  const frame = within(s, top, foot, (now, first) => {
    const breath = s.breath(now);
    copy(s, backdrop, first ? undefined : band);
    const afloat = fleet.map((l) => {
      const travelled = l.start + l.speed * now;
      const round = Math.floor(travelled / length);
      const z = wood * Math.exp(round * length - travelled);
      const across = places[(l.place + round * 7) % places.length] + 0.06 * Math.sin(now * 0.00011 + l.wander);
      return { z, x: middle(z) + across * (breadth / 2), shimmer: l.shimmer };
    });
    afloat.sort((a, b) => b.z - a.z);
    for (const l of afloat) {
      const at = view(l.x, l.z);
      // Out of the wood as a spark that brightens, and gone again into the dusk at the foot of the view.
      lantern(now, at.x, at.y, l.z, breath, smooth((wood - l.z) / (wood * 0.12)) * smooth((l.z - gone) / (gone * 0.35)), l.shimmer);
    }
    copy(s, standing, first ? undefined : band);
  });
  return { frame, interval: 33 };
}
