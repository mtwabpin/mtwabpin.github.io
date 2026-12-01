// The northern lights over a frozen lake, in the long twilight of a polar winter.
import { bake, copy, drawSun, fade, fir, heightAt, mix, noise1d, paintRange, range, sky, stars, sunAt, within, type FirLook, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

/**
 * Daylight is too bright for the lights, so the light looks are the twilight of a polar winter: deep blue
 * warming to rose in the morning, the pale blue of noon with the sun just under the horizon, indigo to
 * amber in the evening. The lights are faint in them, and only at full strength at night.
 */
const COLOURS: Record<
  Period,
  {
    sky: [string, string, string];
    /** Snow in the light and in the shade. */
    lit: string;
    shade: string;
    /** Firs far off and close by. */
    firs: [string, string];
    /** Clear ice out on the lake. */
    ice: string;
    /** The lights: green along their lower edge, turning violet, or rose, high up; and how bright they are. */
    lights: [string, string, string];
    strength: number;
  }
> = {
  morning: {
    sky: ['#3d5187', '#9aa0c4', '#f1c4b8'],
    lit: '#fbeee8',
    shade: '#a3a9c9',
    firs: ['#7a86a8', '#2f3c58'],
    ice: '#8590b4',
    lights: ['#6ee0a6', '#a98be6', '#e89ac0'],
    strength: 0.75,
  },
  day: {
    sky: ['#7f9cc6', '#b2c4dd', '#e9e7ea'],
    lit: '#f6f8fa',
    shade: '#a9b9d0',
    firs: ['#7f98a6', '#2b4550'],
    ice: '#9aaecb',
    lights: ['#5fd6a4', '#9e9be8', '#e0a0c8'],
    strength: 0.6,
  },
  evening: {
    sky: ['#30366f', '#8a7ca6', '#f2b888'],
    lit: '#f9e0cc',
    shade: '#9894bd',
    firs: ['#6f6c92', '#2c2c4c'],
    ice: '#74729c',
    lights: ['#72e6a6', '#c38be0', '#f29ab4'],
    strength: 0.8,
  },
  night: {
    sky: ['#050a18', '#0a142b', '#142340'],
    lit: '#5d72a0',
    shade: '#2a3962',
    firs: ['#1f2c48', '#08101f'],
    ice: '#0e1a33',
    lights: ['#62f5a8', '#a77cf2', '#f07aa8'],
    strength: 1,
  },
};

/**
 * The northern lights over a frozen lake: curtains of green light, violet and rose along their upper
 * edges, folding and drifting slowly across the sky above snowy peaks and a fir wood, and dimly mirrored
 * in the ice. Each curtain is a ribbon of narrow rays, every ray brightest at its lower edge and fading
 * upwards. The lights brighten as you breathe in.
 */
export function aurora(s: Stage): Scene {
  const { ctx, w, h, p, rand } = s;
  const look = COLOURS[s.period];
  const haze = look.sky[2];
  const span = Math.max(w, h * 1.3);

  // The sun or moon lights everything from its side.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const from = sunX > w / 2 ? 1 : -1;

  // Two ranges beyond the lake, lower than the snowfall's, to leave the sky to the lights.
  const ranges = [
    { points: range(w, h, h * 0.37, h * 0.17, h * 0.36, rand), floor: h * 0.42, pale: 0.4 },
    { points: range(w, h, h * 0.4, h * 0.085, h * 0.2, rand), floor: h * 0.44, pale: 0.14 },
  ];
  // In the twilight the sun only skims the peaks; at night the moon rides high among the lights.
  const skyline = Math.min(...ranges.map((r) => heightAt(r.points, sunX)));
  const sunY = p.dark ? h * (0.07 + rand() * 0.07) : skyline - sunR * (0.1 + rand() * 0.5);

  // Along the far shore, a fir wood in two rows, the farther paler, thinning out here and there.
  const shore = h * 0.44;
  const thicket = noise1d(rand, 3);
  const thicketOffset = rand() * 100;
  // The shore rises a little here and there under the wood (never down onto the ice), so where the wood
  // thins out the snow isn't a ruled band.
  const lay = noise1d(rand, 3);
  const layOffset = rand() * 100;
  const groundAt = (x: number, y: number) => y - h * 0.009 * lay(layOffset + (x / span) * 5);
  const rows = [
    { y: h * 0.418, tall: h * 0.03, pale: 0.4 },
    { y: h * 0.434, tall: h * 0.042, pale: 0.14 },
  ].map((row, r) => {
    const stand: { x: number; y: number; height: number }[] = [];
    for (let x = -12; x < w + 12; ) {
      const thick = thicket(thicketOffset + r * 9 + (x / span) * 7);
      const height = row.tall * (0.55 + thick * 0.75) * (0.8 + rand() * 0.4);
      if (thick > 0.3) stand.push({ x, y: groundAt(x, row.y) + rand() * h * 0.003, height });
      x += height * (0.2 + rand() * 0.24);
    }
    stand.sort((a, b) => a.y - b.y);
    return { ...row, stand };
  });
  const woodLook = (pale: number): FirLook => ({
    boughs: [mix(mix(look.firs[0], look.lit, 0.12), haze, pale), mix(look.firs[0], haze, pale)],
    snow: [mix(look.lit, haze, pale * 0.6), mix(look.shade, haze, pale * 0.6)],
    from,
  });

  // The near shore, a bank of snow across the foot of the lake, rising on the shaded side to a few
  // tall firs. Phones held upright get fewer.
  const bankNoise = noise1d(rand, 3);
  const bankOffset = rand() * 100;
  const tallest = h * (w > h ? 0.36 : 0.32);
  const slim = 0.36;
  const near: { x: number; y: number; height: number }[] = [];
  {
    const count = w > h * 0.9 ? 3 : 2;
    let edge = tallest * slim * 0.2;
    for (let i = 0; i < count; i++) {
      const height = tallest * (1 - i * 0.24) * (0.92 + rand() * 0.12);
      near.push({ x: from > 0 ? edge : w - edge, y: h * (0.6 - i * 0.025), height });
      edge += height * slim * (0.55 + rand() * 0.2);
    }
    near.reverse();
  }
  const reach = Math.max(...near.map((t) => (from > 0 ? t.x : w - t.x) + t.height * slim * 0.8));
  const bankAt = (x: number) => {
    // How far into the shaded side's rise this is: 1 under the near firs, 0 well clear of them.
    const into = Math.max(0, 1 - (from > 0 ? x : w - x) / (reach * 1.4));
    return h * (0.6 + 0.018 * (bankNoise(bankOffset + (x / span) * 3) - 0.5)) - h * 0.045 * into ** 1.5;
  };
  const bank: { x: number; y: number }[] = [];
  for (let x = -8; x <= w + 16; x += 16) bank.push({ x, y: bankAt(x) });
  const lakeBottom = Math.max(...bank.map((pt) => pt.y)) + 2;

  // The ice mirrors everything above it dimly, flattened towards the far shore.
  const squash = 0.42;

  // The ranges and the wood, standing in the snow of the far shore.
  const scenery = bake(s, (c) => {
    for (const r of ranges) paintRange(c, r.points, r.floor, r.pale, { lit: look.lit, shade: look.shade, haze, from }, rand);
    const lie = c.createLinearGradient(0, rows[0].y - h * 0.01, 0, shore);
    lie.addColorStop(0, mix(look.lit, haze, rows[0].pale));
    lie.addColorStop(1, mix(look.lit, haze, 0.25));
    for (const row of rows) {
      const firs = woodLook(row.pale);
      for (const tree of row.stand) fir(c, tree.x, tree.y, tree.height, 0.42, firs, rand);
      c.fillStyle = lie;
      c.beginPath();
      c.moveTo(-4, shore);
      for (let x = -4; x <= w + 8; x += 8) c.lineTo(x, groundAt(x, row.y) - row.tall * 0.04);
      c.lineTo(w + 8, shore);
      c.closePath();
      c.fill();
    }
    // The shore's lip of snow, in shade where it drops to the ice.
    c.fillStyle = mix(look.shade, haze, 0.2);
    c.fillRect(0, shore - h * 0.003, w, h * 0.003);
  });
  const sceneryTop = Math.min(...ranges[0].points.map((pt) => pt.y)) - 2;

  // Everything in front of the lights, painted once over a clear background: the scenery and its
  // reflection, snow drifted across the ice, and the near shore with its firs.
  const front = bake(s, (c) => {
    c.drawImage(scenery, 0, 0, w, h);
    // Their reflection in the ice.
    c.save();
    c.globalAlpha = p.dark ? 0.3 : 0.22;
    c.translate(0, shore);
    c.scale(1, -squash);
    c.drawImage(scenery, 0, -shore, w, h);
    c.restore();
    // A few long cracks across the ice, pale with the snow that has blown into them, wandering more
    // as they come closer.
    c.strokeStyle = fade(look.lit, p.dark ? 0.2 : 0.55);
    c.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const d = 0.1 + rand() * 0.9;
      const dir = rand() < 0.5 ? 1 : -1;
      let x = rand() * w;
      let y = shore + h * 0.006 + d * (lakeBottom - shore - h * 0.02);
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0, steps = 4 + Math.floor(rand() * 6); k < steps; k++) {
        x += dir * span * (0.015 + rand() * 0.03) * (0.4 + d);
        y += (rand() - 0.5) * h * 0.012 * d;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    // Long drifts of snow on the ice, wider and further apart as they come closer, each lit along its
    // top and in shade beneath.
    for (let i = 0; i < 11; i++) {
      const d = rand() ** 1.4;
      const y = shore + h * 0.008 + d * (lakeBottom - shore - h * 0.03);
      const long = span * (0.04 + d * 0.14) * (0.6 + rand() * 0.8);
      const thick = 0.8 + d * h * 0.006;
      const x = rand() * (w + long) - long / 2;
      const tone = mix(mix(look.lit, look.ice, 0.25), haze, 0.35 * (1 - d));
      c.fillStyle = tone;
      c.beginPath();
      c.moveTo(x - long / 2, y);
      c.quadraticCurveTo(x - from * long * 0.1, y - thick * 1.6, x + long / 2, y);
      c.closePath();
      c.fill();
      c.fillStyle = mix(look.shade, haze, 0.3 * (1 - d));
      c.beginPath();
      c.moveTo(x - long / 2, y);
      c.quadraticCurveTo(x, y + thick * 0.5, x + long / 2, y);
      c.closePath();
      c.fill();
    }
    // The near shore: a lip of shade where it drops to the ice, its snow paling towards you.
    const shape = new Path2D();
    shape.moveTo(-8, h);
    for (const pt of bank) shape.lineTo(pt.x, pt.y);
    shape.lineTo(w + 16, h);
    shape.closePath();
    const lying = c.createLinearGradient(0, Math.min(...bank.map((pt) => pt.y)), 0, h * 0.84);
    lying.addColorStop(0, look.lit);
    lying.addColorStop(1, mix(look.lit, look.shade, 0.45));
    c.fillStyle = mix(look.shade, look.sky[0], 0.15);
    c.save();
    c.translate(0, h * 0.006);
    c.fill(shape);
    c.restore();
    c.fillStyle = lying;
    c.save();
    c.translate(0, -h * 0.002);
    c.fill(shape);
    c.restore();
    const nearLook: FirLook = { boughs: [mix(look.firs[1], look.lit, 0.1), look.firs[1]], snow: [look.lit, look.shade], from };
    for (const tree of near) {
      const wide = tree.height * slim * 0.75;
      c.fillStyle = fade(look.shade, p.dark ? 0.85 : 0.7);
      c.beginPath();
      c.ellipse(tree.x - from * wide * 0.35, tree.y + tree.height * 0.012, wide, tree.height * 0.03, 0, 0, Math.PI * 2);
      c.fill();
      fir(c, tree.x, tree.y, tree.height, slim, nearLook, rand);
    }
  });

  // One ray's light in a unit square, which each ray stretches to its own size: brightest at its foot
  // (the bottom edge) and fading upwards, green turning violet or rose where it thins.
  const ray = (high: string) => {
    const g = ctx.createLinearGradient(0, 1, 0, 0);
    const low = look.lights[0];
    g.addColorStop(0, fade(low, 0.8));
    g.addColorStop(0.04, fade(low, 1));
    g.addColorStop(0.15, fade(low, 0.6));
    g.addColorStop(0.45, fade(mix(low, high, 0.6), 0.3));
    g.addColorStop(0.75, fade(high, 0.2));
    g.addColorStop(1, fade(high, 0));
    return g;
  };

  // Two curtains, the second fainter and higher, behind the first. Each hangs from a line across the sky,
  // low over the peaks at one end, where it is far off, and high overhead at the other, where it is near:
  // its rays and its folds grow with nearness. The folds drift along it, and slow swells of light run
  // through it, leaving it dark in places.
  const horizon = h * 0.42;
  const lowLeft = rand() < 0.5;
  const curtains = [
    { low: [0.27, 0.32], high: [0.11, 0.16], length: 0.5, strength: 1, top: look.lights[1], mirrored: true },
    // The farther curtain is too high for its reflection to show above the near shore.
    { low: [0.16, 0.2], high: [0.05, 0.09], length: 0.32, strength: 0.5, top: look.lights[2], mirrored: false },
  ].map((c) => {
    const n = Math.round((1.2 * w) / (span / 200));
    const across = w / span;
    const ends = [h * (c.low[0] + rand() * (c.low[1] - c.low[0])), h * (c.high[0] + rand() * (c.high[1] - c.high[0]))];
    if (!lowLeft) ends.reverse();
    return {
      light: ray(c.top),
      n,
      xs: new Float32Array(n + 1),
      ys: new Float32Array(n + 1),
      ends,
      bow: h * rand() * 0.06,
      length: c.length,
      strength: c.strength * look.strength,
      mirrored: c.mirrored,
      // Folds measured against the screen's longer side, so a phone sees fewer of them, not tighter ones.
      folds: [
        { amp: span * 0.09, k: Math.PI * 2 * (2.2 + rand()) * across, phase: rand() * 7, speed: 0.00011 },
        { amp: span * 0.035, k: Math.PI * 2 * (4.5 + rand() * 2) * across, phase: rand() * 7, speed: -0.00017 },
      ],
      wave: { amp: h * 0.012, k: Math.PI * 2 * (1.5 + rand()) * across, phase: rand() * 7 },
      // Every ray a little longer or shorter, brighter or dimmer than its neighbours.
      reach: Float32Array.from({ length: n }, () => 0.8 + rand() * 0.35),
      grain: Float32Array.from({ length: n }, () => 0.3 + 0.7 * rand() ** 1.5),
      swell: noise1d(rand, 3),
      offset: rand() * 100,
    };
  });

  // Each curtain is painted ray by ray, and again, flattened and dimmer, upside down in the ice.
  const dim = p.dark ? 0.4 : 0.45;
  const hang = (c: (typeof curtains)[number], now: number, breath: number) => {
    const { n, xs, ys } = c;
    const { dpr } = s;
    for (let i = 0; i <= n; i++) {
      const u = -0.1 + (1.2 * i) / n;
      const y = c.ends[0] + (c.ends[1] - c.ends[0]) * u - c.bow * 4 * u * (1 - u) + c.wave.amp * Math.sin(c.wave.k * u + c.wave.phase + now * 0.00007);
      const nearness = (horizon - y) / horizon;
      let x = u * w;
      for (const f of c.folds) x += f.amp * nearness * Math.sin(f.k * u + f.phase + f.speed * now);
      xs[i] = x;
      ys[i] = y;
    }
    const longer = c.length * (1 + 0.12 * breath);
    const brighter = (0.7 + 0.6 * breath) * c.strength;
    ctx.fillStyle = c.light;
    for (let i = 0; i < n; i++) {
      const a = xs[i];
      const b = xs[i + 1];
      const left = Math.min(a, b);
      const wide = Math.max(Math.abs(b - a), 0.8);
      if (left > w || left + wide < 0) continue;
      const u = -0.1 + (1.2 * (i + 0.5)) / n;
      const swell = c.swell(c.offset + u * 3 - now * 0.00004);
      const glow = Math.min(1, Math.max(0, (swell - 0.28) / 0.4));
      if (glow === 0) continue;
      const y = (ys[i] + ys[i + 1]) / 2;
      const tall = (horizon - y) * c.reach[i] * (0.7 + 0.5 * swell) * longer;
      // Where the curtain folds back, its far side shows through, dimmer.
      const alpha = Math.min(1, brighter * c.grain[i] * (b < a ? 0.55 : 1) * glow);
      ctx.globalAlpha = alpha;
      ctx.setTransform(wide * dpr, 0, 0, tall * dpr, left * dpr, (y - tall) * dpr);
      ctx.fillRect(0, 0, 1, 1);
      if (!c.mirrored) continue;
      ctx.globalAlpha = alpha * dim;
      ctx.setTransform(wide * dpr, 0, 0, -tall * squash * dpr, left * dpr, (shore + (shore - y + tall) * squash) * dpr);
      ctx.fillRect(0, 0, 1, 1);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
  };

  // Sky, stars, the sun or moon, and the bare ice, painted once, and last: the stars come out only at
  // some times of day, and drawing them after everything else leaves the rest of the scene the same in
  // either look.
  const backdrop = bake(s, (c) => {
    sky(c, w, { ...p, sky: look.sky }, shore, h);
    if (p.dark) stars(c, w, h, rand, shore * 0.9);
    else if (s.period !== 'day') {
      // The first stars, high up where the twilight is deepest.
      c.globalAlpha = 0.35;
      stars(c, w, h * 0.3, rand, h * 0.22);
      c.globalAlpha = 1;
    }
    c.globalAlpha = p.dark ? 0.9 : 0.6;
    drawSun(c, { x: sunX, y: sunY, r: sunR }, p, w);
    c.globalAlpha = 1;
    // The ice catches the horizon's colour by the far shore and deepens towards you.
    const ice = c.createLinearGradient(0, shore, 0, lakeBottom);
    ice.addColorStop(0, mix(look.ice, haze, 0.45));
    ice.addColorStop(0.4, look.ice);
    ice.addColorStop(1, mix(look.ice, look.sky[0], 0.35));
    c.fillStyle = ice;
    c.fillRect(0, shore, w, h - shore);
  });

  // The lights brighten as you breathe in. Everything else stays as it was painted.
  const band = { x: 0, y: 0, w, h: lakeBottom };
  const frontTop = Math.min(sceneryTop, ...near.map((t) => t.y - t.height)) - 2;
  const ahead = { x: 0, y: frontTop, w, h: lakeBottom - frontTop };
  const frame = within(s, 0, lakeBottom, (now, first) => {
    const breath = s.breath(now);
    copy(s, backdrop, first ? undefined : band);
    // The lights brighten the deep blue of the night and the twilight; the pale noon sky they can only tint.
    ctx.globalCompositeOperation = s.period === 'day' ? 'source-over' : 'screen';
    for (const c of curtains) hang(c, now, breath);
    ctx.globalCompositeOperation = 'source-over';
    copy(s, front, first ? undefined : ahead);
  });
  return { frame, interval: 33 };
}
