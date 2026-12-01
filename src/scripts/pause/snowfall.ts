// Snow falling on a valley in winter, in colours of its own for each time of day.
import { bake, copy, drawSun, fade, fir, heightAt, mistStrip, mix, noise1d, paintRange, range, sky, sunAt, within, type FirLook, type Point, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

/** A heavy sky that's darkest overhead, where the snow comes from, and the valley under it. */
const COLOURS: Record<
  Period,
  {
    sky: [string, string, string];
    /** Snow in the light and in the shade. */
    lit: string;
    shade: string;
    /** Firs far off and close by. */
    firs: [string, string];
    /** The stream, dark against the snow. */
    stream: string;
    /** The falling flakes. */
    flake: string;
  }
> = {
  morning: {
    sky: ['#aab4c6', '#d4d2db', '#efdfd6'],
    lit: '#fbf3ec',
    shade: '#b6c0d4',
    firs: ['#7c8fa8', '#31475a'],
    stream: '#4a5f73',
    flake: '#ffffff',
  },
  day: {
    sky: ['#a2b2c1', '#cdd6dc', '#eaedeb'],
    lit: '#f8f9f6',
    shade: '#adbfcd',
    firs: ['#83a09f', '#2d4b46'],
    stream: '#435e68',
    flake: '#ffffff',
  },
  evening: {
    sky: ['#8d90ae', '#c5aebb', '#ecc7b4'],
    lit: '#f8e8de',
    shade: '#a6a2c2',
    firs: ['#7b7697', '#353553'],
    stream: '#44435f',
    flake: '#fff8f2',
  },
  night: {
    sky: ['#121a30', '#202a46', '#323f60'],
    lit: '#7080a6',
    shade: '#38456b',
    firs: ['#26324f', '#0b1325'],
    stream: '#080e1d',
    flake: '#dfe6f3',
  },
};

/**
 * Snow falling on a valley in winter: angular snowy ranges, each peak lit on one side and in shade on the
 * other, with cloud drifting low at their feet, a fir wood across the valley and a dark stream winding out
 * of it, and tall firs close by. The snow falls at three depths, the farthest only in front of the ranges,
 * and it slows as you breathe in.
 */
export function snowfall(s: Stage): Scene {
  const { ctx, w, h, p, rand } = s;
  const snow = COLOURS[s.period];
  const haze = snow.sky[2];
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);

  // The sun or moon, faint behind the snow cloud, lights everything from its side.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const from = sunX > w / 2 ? 1 : -1;

  // Two ranges, the farther higher and paler.
  const ranges = [
    { points: range(w, h, h * 0.36, h * 0.25, h * 0.38, rand), floor: h * 0.43, pale: 0.38 },
    { points: range(w, h, h * 0.395, h * 0.12, h * 0.22, rand), floor: h * 0.46, pale: 0.12 },
  ];

  // Low on the sky: resting on the ranges morning and evening, higher by day and at night.
  const skyline = Math.min(...ranges.map((r) => heightAt(r.points, sunX)));
  const sunY = p.low ? skyline - sunR * (0.3 + rand() * 0.7) : Math.min(skyline - sunR * 2.5, h * (0.1 + rand() * 0.1));

  // Across the valley, a fir wood in two rows, the farther paler; it thins out in places into clearings.
  const valley = noise1d(rand, 3);
  const valleyOffset = rand() * 100;
  const groundAt = (x: number, y: number) => y + h * 0.012 * (valley(valleyOffset + (x / span) * 4) - 0.5) * 2;
  const thicket = noise1d(rand, 3);
  const thicketOffset = rand() * 100;
  const rows = [
    { y: h * 0.405, tall: h * 0.034, pale: 0.4 },
    { y: h * 0.43, tall: h * 0.05, pale: 0.12 },
  ].map((row, r) => {
    const stand: { x: number; y: number; height: number }[] = [];
    for (let x = -12; x < w + 12; ) {
      const thick = thicket(thicketOffset + r * 9 + (x / span) * 7);
      const height = row.tall * (0.55 + thick * 0.75) * (0.8 + rand() * 0.4);
      if (thick > 0.3) stand.push({ x, y: groundAt(x, row.y) + rand() * h * 0.004, height });
      x += height * (0.2 + rand() * 0.24);
    }
    stand.sort((a, b) => a.y - b.y);
    return { ...row, stand };
  });
  const woodLook = (pale: number): FirLook => ({
    boughs: [mix(mix(snow.firs[0], snow.lit, 0.12), haze, pale), mix(snow.firs[0], haze, pale)],
    snow: [mix(snow.lit, haze, pale * 0.6), mix(snow.shade, haze, pale * 0.6)],
    from,
  });
  const woodTop = Math.min(...rows.flatMap((row) => row.stand.map((t) => t.y - t.height)));
  const valleyFloor = rows[1].y;

  // The stream comes out of the wood and winds towards you, its bends and its width growing with
  // nearness, as they would on flat ground seen from a little above.
  const horizon = valleyFloor - h * 0.03;
  const streamX = w * (from > 0 ? 0.36 + rand() * 0.34 : 0.3 + rand() * 0.34);
  const phase = rand() * Math.PI * 2;
  const bendDir = rand() < 0.5 ? 1 : -1;
  const streamAt = (y: number) => {
    const d = (y - horizon) / (h - horizon);
    const z = 1 / d;
    return {
      x: streamX + d * w * (0.16 * Math.sin(z * 0.85 + phase) + bendDir * 0.1),
      half: d * Math.min(w, h) * 0.07,
    };
  };
  const stream = new Path2D();
  const banks: Point[][] = [[], []];
  for (let y = valleyFloor + 1; y <= h + 8; y += 3) {
    const { x, half } = streamAt(y);
    banks[0].push({ x: x - half, y });
    banks[1].push({ x: x + half, y });
  }
  banks[0].forEach((pt, i) => (i ? stream.lineTo(pt.x, pt.y) : stream.moveTo(pt.x, pt.y)));
  [...banks[1]].reverse().forEach((pt) => stream.lineTo(pt.x, pt.y));
  stream.closePath();

  // Close by, on the shaded side, a few tall firs on a bank of snow. Phones held upright get fewer.
  const near: { x: number; y: number; height: number }[] = [];
  const tallest = h * (w > h ? 0.44 : 0.4);
  const slim = 0.36;
  {
    const count = w > h * 0.9 ? 3 : 2;
    let edge = tallest * slim * 0.18;
    for (let i = 0; i < count; i++) {
      const height = tallest * (1 - i * 0.24) * (0.92 + rand() * 0.12);
      const x = edge;
      near.push({ x: from > 0 ? x : w - x, y: h * (0.62 - i * 0.04), height });
      edge += height * slim * (0.55 + rand() * 0.2);
    }
    near.reverse();
  }
  const nearLook: FirLook = {
    boughs: [mix(snow.firs[1], snow.lit, 0.1), snow.firs[1]],
    snow: [snow.lit, snow.shade],
    from,
  };

  // Everything behind the wood, painted once: sky, the sun or moon through the cloud, the ranges.
  const backdrop = bake(s, (c) => {
    sky(c, w, { ...p, sky: snow.sky }, h * 0.45, h);
    c.globalAlpha = p.dark ? 0.75 : 0.42;
    drawSun(c, { x: sunX, y: sunY, r: sunR }, p, w);
    c.globalAlpha = 1;
    for (const r of ranges) paintRange(c, r.points, r.floor, r.pale, { lit: snow.lit, shade: snow.shade, haze, from }, rand);
  });

  // The wood, the valley's snow, the stream and the near firs, painted once over a clear background.
  const front = bake(s, (c) => {
    // The valley's snow, one gradation from the far edge of the wood towards you, so where the near row
    // thins out the snow behind it carries on without a seam.
    const lie = c.createLinearGradient(0, rows[0].y - h * 0.012, 0, h * 0.8);
    lie.addColorStop(0, mix(snow.lit, haze, rows[0].pale));
    lie.addColorStop(0.1, mix(snow.lit, haze, rows[1].pale));
    lie.addColorStop(1, mix(snow.lit, snow.shade, 0.55));
    rows.forEach((row, r) => {
      const look = woodLook(row.pale);
      for (const tree of row.stand) fir(c, tree.x, tree.y, tree.height, 0.42, look, rand);
      // The snow the row stands in, rising a little to bury the trunks.
      const ground = new Path2D();
      ground.moveTo(-4, h);
      for (let x = -4; x <= w + 8; x += 8) ground.lineTo(x, groundAt(x, row.y) - row.tall * 0.05);
      ground.lineTo(w + 8, h);
      ground.closePath();
      c.fillStyle = lie;
      c.fill(ground);
      if (!r) return;
      // Under the near row, its shade on the snow: one flat pool, however many trees it gathers.
      const pool = new Path2D();
      for (const tree of row.stand) {
        const wide = tree.height * 0.42 * 0.7;
        pool.moveTo(tree.x + wide, tree.y);
        pool.ellipse(tree.x - from * wide * 0.2, tree.y, wide, tree.height * 0.1, 0, 0, Math.PI * 2);
      }
      c.save();
      c.clip(ground);
      c.fillStyle = fade(snow.shade, p.dark ? 0.6 : 0.45);
      c.fill(pool);
      c.restore();
    });
    // The stream: the sky caught pale where it's far off, deepening as it comes closer.
    const water = c.createLinearGradient(0, valleyFloor, 0, h * 0.72);
    water.addColorStop(0, mix(snow.stream, haze, 0.3));
    water.addColorStop(0.2, snow.stream);
    c.fillStyle = water;
    c.fill(stream);
    c.save();
    c.clip(stream);
    // Faint streaks of reflected sky along it.
    c.strokeStyle = fade(haze, p.dark ? 0.12 : 0.28);
    c.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const y = valleyFloor + (h * 0.8 - valleyFloor) * rand() ** 1.6;
      const { x, half } = streamAt(y);
      const len = half * (0.3 + rand() * 0.6);
      const at = x + (rand() - 0.5) * half;
      c.beginPath();
      c.moveTo(at - len / 2, y);
      c.lineTo(at + len / 2, y);
      c.stroke();
    }
    c.restore();
    // Snow overhanging the banks, catching the light on one side and in shade on the other.
    c.lineWidth = 1.4;
    banks.forEach((bank, side) => {
      c.strokeStyle = (side === 0) === from < 0 ? snow.lit : snow.shade;
      c.beginPath();
      bank.forEach((pt, i) => (i ? c.lineTo(pt.x, pt.y - 0.6) : c.moveTo(pt.x, pt.y - 0.6)));
      c.stroke();
    });

    // The near firs' bank of snow, and the firs on it, farthest first.
    const bank = new Path2D();
    const outer = from > 0 ? -10 : w + 10;
    const reach = near.reduce((most, t) => Math.max(most, Math.abs(t.x - outer) + t.height * slim * 0.9), 0);
    const inner = outer + from * reach;
    const rise = near[near.length - 1].y - h * 0.012;
    bank.moveTo(outer, h);
    bank.lineTo(outer, rise);
    bank.lineTo(outer + (inner - outer) * 0.55, rise + h * 0.02);
    bank.lineTo(inner, rise + h * 0.06);
    bank.lineTo(inner + from * reach * 0.3, h * 0.84);
    bank.lineTo(inner + from * reach * 0.3, h);
    bank.closePath();
    const lying = c.createLinearGradient(0, rise, 0, h * 0.84);
    lying.addColorStop(0, snow.lit);
    lying.addColorStop(1, mix(snow.lit, snow.shade, 0.45));
    c.fillStyle = lying;
    c.fill(bank);
    // The bank's slope down to the valley, turned from the light.
    c.save();
    c.clip(bank);
    const slope = c.createLinearGradient(inner - from * reach * 0.1, 0, inner + from * reach * 0.3, 0);
    slope.addColorStop(0, fade(snow.shade, 0));
    slope.addColorStop(1, fade(snow.shade, p.dark ? 0.8 : 0.6));
    c.fillStyle = slope;
    c.fill(bank);
    c.restore();
    for (const tree of near) {
      // Its shadow on the snow, a flat blue pool cast away from the light.
      const wide = tree.height * slim * 0.75;
      c.fillStyle = fade(snow.shade, p.dark ? 0.85 : 0.7);
      c.beginPath();
      c.ellipse(tree.x - from * wide * 0.35, tree.y + tree.height * 0.012, wide, tree.height * 0.03, 0, 0, Math.PI * 2);
      c.fill();
      fir(c, tree.x, tree.y, tree.height, slim, nearLook, rand);
    }
  });
  const frontTop = Math.min(woodTop, ...near.map((t) => t.y - t.height)) - 2;

  // Cloud lying low at the foot of the nearer range, drifting along the valley.
  const wind = rand() < 0.5 ? 1 : -1;
  const mistTop = h * 0.3;
  const mistHeight = valleyFloor - mistTop;
  const mist = mistStrip(s, mistHeight, haze, p.mist + 0.15, rand);
  const drift = wind * 0.004;

  // The snow, at three depths. Far flakes are small and slow and fall only as far as the wood; near ones
  // are larger and quicker. Each sways on its own, and the wind leans them all one way.
  const size = Math.min(1.4, Math.max(0.8, Math.sqrt(Math.min(w, h) / 800)));
  const layers = [
    { per: 1300, r: [0.55, 1.05], speed: h / 22000, sway: 5, alpha: 0.75, bottom: valleyFloor },
    { per: 5500, r: [1, 1.8], speed: h / 12000, sway: 11, alpha: 0.88, bottom: foot },
    { per: 20000, r: [1.9, 3.2], speed: h / 7000, sway: 20, alpha: 0.96, bottom: foot },
  ].map((layer) => {
    const margin = layer.r[1] * size + layer.sway + 2;
    const flakes = Array.from({ length: Math.round((w * layer.bottom) / layer.per) }, () => ({
      x: rand() * (w + margin * 2),
      y: rand() * (layer.bottom + margin * 2),
      r: (layer.r[0] + rand() * (layer.r[1] - layer.r[0])) * size,
      speed: layer.speed * (0.85 + rand() * 0.3),
      sway: layer.sway * (0.5 + rand() * 0.5),
      rate: 0.0005 + rand() * 0.0007,
      phase: rand() * Math.PI * 2,
    }));
    return { ...layer, margin, flakes };
  });
  const fall = (layer: (typeof layers)[number], clock: number) => {
    const across = w + layer.margin * 2;
    const down = layer.bottom + layer.margin * 2;
    // A slow gust now and then, carrying the nearer flakes further.
    const gust = wind * h * 0.03 * Math.sin(clock * 0.00008);
    ctx.fillStyle = snow.flake;
    ctx.globalAlpha = layer.alpha;
    ctx.beginPath();
    for (const f of layer.flakes) {
      const y = ((((f.y + f.speed * clock) % down) + down) % down) - layer.margin;
      const sideways = wind * f.speed * clock * 0.3 + gust * (layer.speed / layers[2].speed) + f.sway * Math.sin(clock * f.rate + f.phase);
      const x = ((((f.x + sideways) % across) + across) % across) - layer.margin;
      ctx.moveTo(x + f.r, y);
      ctx.arc(x, y, f.r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  // The snow keeps a clock of its own, which runs slower the fuller the breath.
  let clock = 0;
  let last: number | undefined;
  const band = { x: 0, y: 0, w, h: foot };
  const ahead = { x: 0, y: frontTop, w, h: foot - frontTop };
  const frame = within(s, 0, foot, (now, first) => {
    const breath = s.breath(now);
    if (last !== undefined) clock += Math.min(now - last, 100) * (1 - 0.6 * breath);
    last = now;
    copy(s, backdrop, first ? undefined : band);
    const shift = (((now * drift) % w) + w) % w;
    const x = Math.round((shift - w) * s.dpr) / s.dpr;
    ctx.globalAlpha = 0.8 + 0.2 * breath;
    ctx.drawImage(mist, x, mistTop, w, mistHeight);
    ctx.drawImage(mist, x + w, mistTop, w, mistHeight);
    ctx.globalAlpha = 1;
    fall(layers[0], clock);
    copy(s, front, first ? undefined : ahead);
    fall(layers[1], clock);
    fall(layers[2], clock);
  });
  return { frame, interval: 33 };
}
