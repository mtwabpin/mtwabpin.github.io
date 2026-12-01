// A summer meadow below far hills and a wood, with fireflies in the grass after dusk, in colours of its
// own for each time of day.
import { bake, copy, drawSun, facets, fade, mix, noise1d, sky, stars, sunAt, within, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

/** A clear summer sky, and the meadow under it turning from green to plum and indigo as the light goes. */
const COLOURS: Record<
  Period,
  {
    sky: [string, string, string];
    /** What everything far off pales into. */
    haze: string;
    /** The far hills, and the wood's crowns in the light and in the shade. */
    hill: string;
    wood: [string, string];
    /** The meadow far off and close by. */
    meadow: [string, string];
    /** The nearest grass, and the seed heads on it, in the light and in the shade. */
    grass: [string, string];
    seed: [string, string];
    /** What floats in the grass: fireflies after dusk, and by day seeds and pollen catching the light. */
    spark: string;
  }
> = {
  morning: {
    sky: ['#c3d5e4', '#e7e0e2', '#f8dcc6'],
    haze: '#f5e6da',
    hill: '#a9b5c6',
    wood: ['#8e9f98', '#62786f'],
    meadow: ['#cdd0b2', '#8b9c6a'],
    grass: ['#a2b272', '#5c7350'],
    seed: ['#e6d2a2', '#ad9672'],
    spark: '#fff3dc',
  },
  day: {
    sky: ['#a5c9e0', '#cde2e8', '#eef1e0'],
    haze: '#eef2e4',
    hill: '#9dbabd',
    wood: ['#80a283', '#52745b'],
    meadow: ['#d3d79e', '#92a75b'],
    grass: ['#a7bf60', '#5a7a45'],
    seed: ['#ecdaa2', '#bca36c'],
    spark: '#ffffff',
  },
  evening: {
    sky: ['#636c98', '#c99ba8', '#f3c08f'],
    haze: '#eac3b2',
    hill: '#8f7f9b',
    wood: ['#6a5c78', '#4a4262'],
    meadow: ['#86737f', '#463e58'],
    grass: ['#655466', '#342e49'],
    seed: ['#d2a088', '#7d6072'],
    spark: '#f2f29c',
  },
  night: {
    sky: ['#0a1124', '#141f3b', '#223355'],
    haze: '#2c3d60',
    hill: '#1f2c4a',
    wood: ['#1c2843', '#121b31'],
    meadow: ['#1b2642', '#0e1628'],
    grass: ['#1f2c47', '#0c1424'],
    seed: ['#3a4867', '#1a2541'],
    spark: '#dcf58e',
  },
};

/** Adds a flat polygon to a path, always wound the same way round, so that overlapping ones never cancel out. */
function polygon(path: Path2D, points: number[]) {
  let area = 0;
  for (let i = 0; i < points.length; i += 2) {
    const j = (i + 2) % points.length;
    area += points[i] * points[j + 1] - points[j] * points[i + 1];
  }
  const n = points.length / 2;
  for (let k = 0; k < n; k++) {
    const i = (area < 0 ? n - 1 - k : k) * 2;
    if (k) path.lineTo(points[i], points[i + 1]);
    else path.moveTo(points[i], points[i + 1]);
  }
  path.closePath();
}

/** Where a blade or stem standing at (x, y) is kinked, and where its tip is. */
const kink = (x: number, y: number, height: number, bend: number) => ({
  mx: x + bend * height * 0.3,
  my: y - height * 0.55,
  tx: x + bend * height,
  ty: y - height,
});

/**
 * Adds a blade of grass standing at (x, y): two straight lengths with a kink between them, split down the
 * middle into a face in the light, on the side `from` (-1 the left, 1 the right), and one in the shade.
 */
function blade(lit: Path2D, shade: Path2D, x: number, y: number, height: number, width: number, bend: number, from: number) {
  const { mx, my, tx, ty } = kink(x, y, height, bend);
  const half = width / 2;
  polygon(from < 0 ? lit : shade, [x - half, y, mx - half * 0.6, my, tx, ty, mx, my, x, y]);
  polygon(from < 0 ? shade : lit, [x, y, mx, my, tx, ty, mx + half * 0.6, my, x + half, y]);
}

/** Adds a seed head at (x, y) pointing along `angle`: a long, narrow shape split along its length. */
function head(lit: Path2D, shade: Path2D, x: number, y: number, angle: number, length: number, width: number, from: number) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const along = (u: number, v: number) => [x + dx * length * u - dy * width * v, y + dy * length * u + dx * width * v];
  const side = (v: number) => [...along(0, v * 0.3), ...along(0.4, v), ...along(0.8, v * 0.7)];
  const tip = along(1, 0);
  const base = along(0, 0);
  // Which side of its length faces the light.
  const toLight = -dy * from >= 0 ? 1 : -1;
  polygon(lit, [...base, ...side(toLight), ...tip]);
  polygon(shade, [...base, ...side(-toLight), ...tip]);
}

/** A soft glow, painted once: a small bright core in a halo that fades quickly and then lingers. */
function glowSprite(dpr: number, radius: number, core: number, colour: string, halo: number) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = Math.ceil(radius * 2 * dpr);
  const c = sprite.getContext('2d')!;
  c.scale(dpr, dpr);
  const g = c.createRadialGradient(radius, radius, 0, radius, radius, radius);
  g.addColorStop(0, fade(colour, halo));
  g.addColorStop(0.1, fade(colour, halo * 0.7));
  g.addColorStop(0.3, fade(colour, halo * 0.25));
  g.addColorStop(0.6, fade(colour, halo * 0.07));
  g.addColorStop(1, fade(colour, 0));
  c.fillStyle = g;
  c.fillRect(0, 0, radius * 2, radius * 2);
  c.fillStyle = mix(colour, '#ffffff', 0.5);
  c.beginPath();
  c.arc(radius, radius, core, 0, Math.PI * 2);
  c.fill();
  return { sprite, radius };
}

/**
 * A summer meadow: tall grasses and seed heads standing as flat shapes against the sky, and the meadow
 * running back to a wood under far hills. After dusk, fireflies hover and drift among the grass; by day
 * seeds and pollen drift there instead, catching the light. As you breathe in they all glow brighter
 * together, and dim as you breathe out, and the grass sways a little.
 */
export function fireflies(s: Stage): Scene {
  const { ctx, w, h, p, dpr, rand } = s;
  const field = COLOURS[s.period];
  const haze = field.haze;
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);
  const horizon = h * (0.38 + rand() * 0.02);

  // The sun or moon lights everything from its side.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const from = sunX > w / 2 ? 1 : -1;

  // Two ranges of far hills, long and low, in straight lengths; the farther one higher and paler.
  const step = span * 0.05;
  const hills = [
    { rise: 0.05, swell: 0.09, scale: 1.6, pale: 0.5 },
    { rise: 0.012, swell: 0.05, scale: 2.6, pale: 0.25 },
  ].map(({ rise, swell, scale, pale }) => {
    const n = noise1d(rand, 3);
    const offset = rand() * 100;
    const line: number[] = [];
    for (let x = -step; x <= w + step * 2; x += step) line.push(horizon - h * (rise + swell * n(offset + (x / span) * scale) ** 1.5));
    return { line, pale };
  });
  const hillAt = (x: number) => {
    const u = (x + step) / step;
    const i = Math.min(hills[0].line.length - 2, Math.max(0, Math.floor(u)));
    return Math.min(...hills.map(({ line }) => line[i] + (line[i + 1] - line[i]) * (u - i)));
  };

  // The wood along the far edge of the meadow: broad crowns crowding together, the taller ones behind,
  // each lit on one side, and thinning out in places into open meadow.
  const wood = noise1d(rand, 3);
  const woodOffset = rand() * 100;
  const crowns: { x: number; tall: number; wide: number; points: number[] }[] = [];
  for (let x = -20; x < w + 20; ) {
    const thick = wood(woodOffset + (x / span) * 5);
    const tall = h * (0.012 + 0.05 * thick ** 1.5) * (0.7 + rand() * 0.6);
    if (thick > 0.32) {
      const wide = tall * (0.8 + rand() * 0.5);
      const points: number[] = [];
      for (let k = 0; k < 9; k++) {
        const a = ((k + rand() * 0.4) / 9) * Math.PI * 2;
        const r = 0.92 + rand() * 0.14;
        points.push(x + Math.cos(a) * wide * 0.5 * r, horizon - tall * 0.5 + Math.sin(a) * tall * 0.5 * r);
      }
      crowns.push({ x, tall, wide, points });
    }
    x += tall * (0.4 + rand() * 0.4);
  }
  crowns.sort((a, b) => b.tall - a.tall);
  const skyline = (x: number) => Math.min(hillAt(x), ...crowns.filter((t) => Math.abs(t.x - x) < t.wide / 2).map((t) => horizon - t.tall));

  // Low in the morning and evening, resting on the wood or the hills; high by day and at night.
  const sunY = p.low ? skyline(sunX) - sunR * (0.2 + rand() * 0.6) : h * (0.1 + rand() * 0.08);
  const sun = { x: sunX, y: sunY, r: sunR };

  // The grass, in three rows. Each tuft is a few blades fanned out from one root, leaning a little with
  // the wind; here and there a stem stands above them with a seed head, a spike or a drooping plume.
  const wind = rand() < 0.5 ? 1 : -1;
  const thicket = noise1d(rand, 3);
  const thicketOffset = rand() * 100;
  interface Group {
    lit: Path2D;
    shade: Path2D;
    seedLit: Path2D;
    seedShade: Path2D;
    rate: number;
    phase: number;
  }
  const group = (): Group => ({
    lit: new Path2D(),
    shade: new Path2D(),
    seedLit: new Path2D(),
    seedShade: new Path2D(),
    rate: 0.0004 + rand() * 0.0004,
    phase: rand() * Math.PI * 2,
  });
  // The highest any of it reaches.
  let highest = h;
  const tuft = (g: { lit: Path2D; shade: Path2D }, x: number, y: number, tall: number, width: number) => {
    const blades = 3 + Math.floor(rand() * 4);
    const lean = wind * 0.08 + (rand() - 0.5) * 0.15;
    for (let k = 0; k < blades; k++) {
      const spread = ((k + 0.5) / blades - 0.5) * 0.9;
      const height = tall * (0.55 + rand() * 0.5);
      blade(g.lit, g.shade, x + spread * width * 2, y, height, width * (0.7 + rand() * 0.5), lean + spread + (rand() - 0.5) * 0.15, from);
      highest = Math.min(highest, y - height);
    }
  };
  const stem = (g: Group, x: number, y: number, tall: number, width: number, size: number) => {
    const bend = wind * 0.05 + (rand() - 0.5) * 0.12;
    const { mx, my, tx, ty } = kink(x, y, tall, bend);
    highest = Math.min(highest, ty - size * 1.5);
    const thin = width / 2;
    polygon(g.shade, [x - thin, y, mx - thin * 0.8, my, tx - thin * 0.5, ty, tx + thin * 0.5, ty, mx + thin * 0.8, my, x + thin, y]);
    const up = Math.atan2(ty - my, tx - mx);
    // A plume droops to one side; a spike carries on straight up the stem.
    if (rand() < 0.4) {
      const side = rand() < 0.5 ? -1 : 1;
      head(g.seedLit, g.seedShade, tx, ty, up + side * (0.5 + rand() * 0.5), size * 1.5, size * 0.24, from);
    } else head(g.seedLit, g.seedShade, tx, ty, up, size, size * 0.14, from);
  };
  // Thickest at the sides, and in clumps where the thicket noise rises, so the middle opens onto the meadow.
  const dense = (x: number, offset: number) =>
    Math.max(Math.max(0, thicket(thicketOffset + offset + (x / span) * 5) - 0.45) / 0.55, Math.abs((2 * x) / w - 1) ** 1.6);

  // Far off, short tufts all over the meadow, smaller and paler towards the wood, in four bands of distance.
  const farBands = Array.from({ length: 4 }, () => ({ lit: new Path2D(), shade: new Path2D() }));
  for (let n = 0, count = Math.round(w / (span * 0.005)); n < count; n++) {
    const d = rand();
    const y = horizon + h * 0.006 + d ** 1.5 * (h * 0.6 - horizon);
    const band = farBands[Math.min(3, Math.floor(d * 4))];
    tuft(band, rand() * w, y, h * (0.008 + 0.04 * d ** 1.5) * (0.6 + rand() * 0.6), span * (0.0009 + 0.0022 * d));
  }

  // The middle row: tufts across the meadow, and a few seed heads.
  const middle = Array.from({ length: 2 }, group);
  const middleBase = h * 0.56;
  for (let n = 0, count = Math.round(w / (span * 0.008)); n < count; n++) {
    const x = rand() * (w + 40) - 20;
    if (rand() > 0.35 + 0.65 * dense(x, 30)) continue;
    const g = middle[n % 2];
    const y = middleBase + (rand() - 0.7) * h * 0.08;
    tuft(g, x, y, h * (0.06 + rand() * 0.06), span * (0.002 + rand() * 0.0015));
    if (rand() < 0.2) stem(g, x + (rand() - 0.5) * 10, y, h * (0.1 + rand() * 0.06), span * 0.0012, span * 0.01);
  }

  // The nearest row: tall grasses rising out of the veil, standing thickest at the sides.
  const near = Array.from({ length: 3 }, group);
  const nearBase = h * 0.86;
  for (let n = 0, count = Math.round(w / (span * 0.007)); n < count; n++) {
    const x = rand() * (w + 80) - 40;
    if (rand() > 0.08 + 0.92 * dense(x, 60)) continue;
    const g = near[n % 3];
    const y = nearBase - rand() * h * 0.08;
    tuft(g, x, y, h * (0.3 + rand() * 0.2), span * (0.005 + rand() * 0.004));
    if (rand() < 0.3) stem(g, x + (rand() - 0.5) * 16, y, h * (0.44 + rand() * 0.14), span * 0.003, span * (0.016 + rand() * 0.012));
  }

  // The shades of each row: the near grass and seed heads, and the middle row a little paler.
  const shades = (pale: number, top: number, bottom: number) => {
    const grade = (colour: string) => {
      const g = ctx.createLinearGradient(0, top, 0, bottom);
      g.addColorStop(0, mix(colour, haze, pale));
      g.addColorStop(1, mix(mix(colour, field.meadow[1], 0.4), haze, pale));
      return g;
    };
    return {
      lit: grade(field.grass[0]),
      shade: grade(field.grass[1]),
      seed: [mix(field.seed[0], haze, pale), mix(field.seed[1], haze, pale)],
    };
  };
  const middleShades = shades(0.3, middleBase - h * 0.14, middleBase);
  const nearShades = shades(0, h * 0.3, h * 0.75);

  // Everything that never moves, painted once: sky, sun or moon, the hills, the wood and the meadow.
  const backdrop = bake(s, (c) => {
    sky(c, w, { ...p, sky: field.sky }, horizon, h);
    if (p.dark) stars(c, w, h, rand, horizon * 0.85);
    drawSun(c, sun, p, w);
    for (const { line, pale } of hills) {
      const crest = Math.min(...line);
      const shade = c.createLinearGradient(0, crest, 0, horizon);
      shade.addColorStop(0, mix(field.hill, haze, pale));
      shade.addColorStop(1, mix(field.hill, haze, pale + 0.35));
      c.fillStyle = shade;
      c.beginPath();
      c.moveTo(-step, horizon + 2);
      line.forEach((y, k) => c.lineTo(-step + k * step, y));
      c.lineTo(-step + (line.length - 1) * step, horizon + 2);
      c.closePath();
      c.fill();
    }
    const tones: [string, string] = [mix(mix(field.wood[0], field.wood[1], 0.25), haze, 0.38), mix(field.wood[1], haze, 0.38)];
    for (const t of crowns) {
      const crown = new Path2D();
      polygon(crown, t.points);
      c.fillStyle = facets(c, t.x + from * t.wide * 0.08, from, tones);
      c.fill(crown);
    }
    const meadow = c.createLinearGradient(0, horizon, 0, h * 0.75);
    meadow.addColorStop(0, mix(field.meadow[0], haze, 0.2));
    meadow.addColorStop(1, field.meadow[1]);
    c.fillStyle = meadow;
    c.fillRect(0, horizon, w, h - horizon);
    farBands.forEach((band, k) => {
      const pale = 0.6 * (1 - k / 3) + 0.1;
      c.fillStyle = mix(mix(field.grass[0], field.meadow[0], 0.3), haze, pale);
      c.fill(band.lit);
      c.fillStyle = mix(field.grass[1], haze, pale);
      c.fill(band.shade);
    });
  });

  // The fireflies or motes, at three depths: far ones small and dim by the wood, near ones larger.
  const dusk = s.period === 'evening' || s.period === 'night';
  const sprites = [0.55, 1, 1.5].map((k) =>
    glowSprite(dpr, span * (dusk ? 0.015 : 0.01) * k, (dusk ? 1.7 : 1.9) * Math.sqrt(k), field.spark, dusk ? 0.8 : 0.9),
  );
  const sparkCount = Math.max(dusk ? 24 : 16, Math.round((w * h) / (p.dark ? 22000 : dusk ? 28000 : 32000)));
  const sparks = Array.from({ length: sparkCount }, () => {
    const depth = rand() < 0.35 ? 0 : rand() < 0.5 ? 1 : 2;
    const [top, bottom] = [
      [horizon - h * 0.015, horizon + h * 0.06],
      [horizon - h * 0.05, h * 0.58],
      [h * (p.dark ? 0.2 : 0.28), h * 0.6],
    ][depth];
    const reach = span * (0.012 + 0.02 * depth);
    return {
      depth,
      x: rand() * w,
      y: top + rand() * (bottom - top),
      // Two slow swings across and two up and down, so each wanders in curves that never quite repeat.
      ax: reach * (0.6 + rand() * 0.8),
      ay: reach * (0.25 + rand() * 0.35),
      fx: 0.00025 + rand() * 0.0003,
      fy: 0.0003 + rand() * 0.0004,
      phases: [rand(), rand(), rand(), rand()].map((v) => v * Math.PI * 2),
      // Each glows a little brighter and dimmer on its own, slowly.
      pulse: 0.0008 + rand() * 0.0012,
    };
  });
  const drawSparks = (depth: number, now: number, glow: number) => {
    const { sprite, radius } = sprites[depth];
    const size = radius * (0.85 + 0.3 * glow);
    for (const f of sparks) {
      if (f.depth !== depth) continue;
      const [a, b, c, d] = f.phases;
      const x = f.x + f.ax * (Math.sin(now * f.fx + a) * 0.7 + Math.sin(now * f.fx * 2.3 + b) * 0.3);
      const y = f.y + f.ay * (Math.sin(now * f.fy + c) * 0.7 + Math.sin(now * f.fy * 1.7 + d) * 0.3);
      ctx.globalAlpha = glow * (0.7 + 0.3 * Math.sin(now * f.pulse + a + c)) * (0.75 + 0.125 * depth);
      ctx.drawImage(sprite, x - size, y - size, size * 2, size * 2);
    }
    ctx.globalAlpha = 1;
  };

  // A row of grass leaning from its roots: swaying a little on its own and further with the breath. `reach` is
  // how far it moves at 40% of the screen's height above them.
  const sway = (rows: Group[], base: number, reach: number, shade: ReturnType<typeof shades>, now: number, breath: number) => {
    for (const g of rows) {
      const dx = reach * (0.5 * Math.sin(now * g.rate + g.phase) + wind * breath);
      const k = dx / (h * 0.4);
      ctx.setTransform(dpr, 0, -k * dpr, dpr, k * base * dpr, 0);
      ctx.fillStyle = shade.shade;
      ctx.fill(g.shade);
      ctx.fillStyle = shade.lit;
      ctx.fill(g.lit);
      ctx.fillStyle = shade.seed[1];
      ctx.fill(g.seedShade);
      ctx.fillStyle = shade.seed[0];
      ctx.fill(g.seedLit);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  // What moves lies between the tallest grass, or the highest firefly, and the foot of the veil.
  const top = Math.min(highest, ...sparks.map((f) => f.y - f.ay - sprites[2].radius * 1.2)) - 2;
  const band = { x: 0, y: top, w, h: foot - top };
  const frame = within(s, top, foot, (now, first) => {
    const breath = s.breath(now);
    // Held still, they're caught glowing.
    const glow = s.still ? 0.8 : 0.3 + 0.7 * breath ** 0.8;
    copy(s, backdrop, first ? undefined : band);
    drawSparks(0, now, glow);
    sway(middle, middleBase, span * 0.003, middleShades, now, breath);
    drawSparks(1, now, glow);
    sway(near, nearBase, span * 0.007, nearShades, now, breath);
    drawSparks(2, now, glow);
  });
  return {
    frame,
    interval: 33,
    // Birds cross the sky while it's light, keeping above most of the grass.
    sky: p.dark ? undefined : { top: h * 0.05, bottom: Math.max(h * 0.14, Math.min(h * 0.24, highest - h * 0.02)), glow: { y: sun.y, reach: sun.r * 3 } },
  };
}
