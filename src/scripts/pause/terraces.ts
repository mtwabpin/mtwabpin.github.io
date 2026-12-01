// Rice terraces stepping down a hillside, their water holding the sky, in colours of their own for each
// time of day.
import { bake, copy, drawSun, facets, fade, heightAt, mistStrip, mix, noise1d, sky, stars, sunAt, within, type Point, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

const COLOURS: Record<
  Period,
  {
    /** Ridges far beyond the terraces, the farther first. */
    ridges: [string, string];
    /** The terraces' earth walls, in the light and in the shade. */
    wall: [string, string];
    /** The grass on the hilltop, the trees on it, and the thatch of the hut, each in the light and in the shade. */
    grass: [string, string];
    trees: [string, string];
    thatch: [string, string];
    /** What the water pales the sky it holds towards. */
    water: string;
  }
> = {
  morning: {
    ridges: ['#b9c3d6', '#97a9bf'],
    wall: ['#a39b7e', '#6f7472'],
    grass: ['#a5b68b', '#7e927d'],
    trees: ['#71896f', '#4d6456'],
    thatch: ['#c9ae8a', '#8f7e72'],
    water: '#ffffff',
  },
  day: {
    ridges: ['#a9c2cf', '#86a8ae'],
    wall: ['#9ba375', '#5f7263'],
    grass: ['#9dbb7d', '#73966c'],
    trees: ['#5f8a5e', '#3e6449'],
    thatch: ['#cdb88f', '#908371'],
    water: '#ffffff',
  },
  evening: {
    ridges: ['#bba4b8', '#94839e'],
    wall: ['#a98f79', '#675e70'],
    grass: ['#ae9f80', '#7a7180'],
    trees: ['#6e6878', '#4a4760'],
    thatch: ['#d6aa88', '#8a7280'],
    water: '#fff4ec',
  },
  night: {
    ridges: ['#243457', '#1b2947'],
    wall: ['#2b3651', '#141c30'],
    grass: ['#26344d', '#18223a'],
    trees: ['#17213b', '#0c1428'],
    thatch: ['#3b4663', '#1f2840'],
    water: '#8796b8',
  },
};

/**
 * Rice terraces on a hillside: a hill stepped all the way round into flat pools that follow its contours,
 * each holding the sky a little paler above a thin earth wall, lit on the side turned to the sun and in
 * shade on the other. A hut and a few trees stand on the hilltop, and mist drifts between it and the
 * ridges paling behind. As you breathe in, the sky's sheen on the water brightens.
 */
export function terraces(s: Stage): Scene {
  const { ctx, w, h, p, rand } = s;
  const look = COLOURS[s.period];
  const haze = p.haze;
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);

  // The sun or moon, right of centre, lights the terraces from its side; the hill rises on the other.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const from = sunX > w / 2 ? 1 : -1;

  // Two far ridges, sharpened into peaks and saddles, each paling into the haze towards its foot.
  const ridge = (base: number, high: number, across: number) => {
    const n = noise1d(rand, 4);
    const offset = rand() * 100;
    const step = span / 40;
    const points: Point[] = [];
    for (let x = -step; x <= w + step * 2; x += step) {
      points.push({ x, y: base - high * Math.max(0, n(offset + (x / span) * across) - 0.2) ** 1.3 * 1.8 });
    }
    return points;
  };
  const ridges = [
    { points: ridge(h * 0.36, h * 0.2, 2.4), floor: h * 0.48, colour: look.ridges[0] },
    { points: ridge(h * 0.42, h * 0.13, 3.2), floor: h * 0.54, colour: look.ridges[1] },
  ];

  // Low in the morning and evening, resting on the ridges; higher by day and at night.
  const skyline = Math.min(...ridges.map((r) => heightAt(r.points, sunX)));
  const sunY = p.low ? skyline - sunR * (0.2 + rand() * 0.5) : Math.min(skyline - sunR * 2.5, h * (0.1 + rand() * 0.07));

  // The terraced hill, seen from above: a stack of tiers, each a level contour round a rounded hill, an
  // equal step lower than the one above and so wide apart on its gentle top and foot and close together
  // on its steeper sides. Its spurs and gullies bend every contour alike, twisting slowly from one to the
  // next, and it leans a little to one side.
  const tiers = 20;
  const summit = { x: w * (from > 0 ? 0.12 + rand() * 0.1 : 0.78 + rand() * 0.1), y: h * (0.22 + rand() * 0.03) };
  const tall = h * 0.3;
  const reach = span * 0.34;
  // The near side of each contour is opened out, as if seen from high up, so the pools show; the far side,
  // which is the hill's outline at that height, stays low enough to hide behind the tier above.
  const tilt = 0.45;
  const behind = 0.1;
  const lean = (rand() - 0.5) * 0.3;
  const waves = [2, 3, 5, 7].map((m) => ({ m, size: (0.16 / m) * (0.6 + rand() * 0.8), phase: rand() * Math.PI * 2, twist: (rand() - 0.5) * 0.14 }));
  const sides = 56;
  const contours = Array.from({ length: tiers + 1 }, (_, j) => {
    const t = j / tiers;
    const level = 0.95 - t * 0.92;
    const rx = reach * Math.sqrt(-Math.log(level));
    const centre = { x: summit.x + lean * rx, y: summit.y + tall * (1 - level) };
    const points = Array.from({ length: sides + 1 }, (_, k) => {
      const theta = (k / sides) * Math.PI * 2;
      const bend = 1 + waves.reduce((sum, wave) => sum + wave.size * Math.sin(wave.m * theta + wave.phase + j * wave.twist), 0);
      return { x: centre.x + rx * bend * Math.cos(theta), y: centre.y + rx * (k <= sides / 2 ? tilt : behind) * bend * Math.sin(theta) };
    });
    return { t, rx, centre, points, front: points.slice(0, sides / 2 + 1), back: points.slice(sides / 2) };
  });
  // Each tier's wall drops to the pool below it, most of the step between them.
  const wall = (tall * 0.92 * 0.7) / tiers;

  const shape = (points: Point[]) => {
    const path = new Path2D();
    points.forEach((pt, i) => (i ? path.lineTo(pt.x, pt.y) : path.moveTo(pt.x, pt.y)));
    path.closePath();
    return path;
  };
  // A band along part of a contour, `down` deep, starting `at` below it.
  const band = (along: Point[], at: number, down: number) =>
    shape([...along.map((pt) => ({ x: pt.x, y: pt.y + at })), ...[...along].reverse().map((pt) => ({ x: pt.x, y: pt.y + at + down }))]);
  // Which lengths of a wall face the light: those turned towards its side, on the hill as seen from above.
  const litLengths = (front: Point[]) => {
    const path = new Path2D();
    for (let k = 0; k < front.length - 1; k++) {
      const [a, b] = [front[k], front[k + 1]];
      const along = { x: b.x - a.x, y: (b.y - a.y) / tilt };
      if (along.y * from <= 0.2 * Math.hypot(along.x, along.y)) continue;
      path.moveTo(a.x, a.y);
      path.lineTo(b.x, b.y);
      path.lineTo(b.x, b.y + wall);
      path.lineTo(a.x, a.y + wall);
      path.closePath();
    }
    return path;
  };

  // The water holds the sky: the farthest pools the pale sky near the horizon, nearer ones and the fields
  // on the valley floor, nearer still, the sky higher up, as you look down into them more steeply.
  const waterAt = (t: number) => {
    const held = t < 0.6 ? mix(p.sky[2], p.sky[1], t / 0.6) : mix(p.sky[1], p.sky[0], ((t - 0.6) / 0.4) * 0.5);
    return mix(held, look.water, p.dark ? 0.06 : 0.08);
  };
  // The far tiers are a little hazed.
  const hazed = (colour: string, t: number) => mix(colour, haze, (1 - t) * 0.3);

  // The hilltop: a grassy knoll above the highest terrace, with a hut and a few trees on it.
  const top = contours[0];
  const dome = top.rx * 0.3;
  const knoll = shape(
    top.points.map((pt) => {
      const below = pt.y - top.centre.y;
      return { x: pt.x, y: below > 0 ? pt.y : top.centre.y + below * (1 + dome / (top.rx * behind)) };
    }),
  );
  const unit = span / 1440;
  const standing = Array.from({ length: 3 + Math.floor(rand() * 3) }, () => {
    const u = (rand() * 2 - 1) * 0.75;
    const rim = Math.sqrt(1 - u * u);
    const y = top.centre.y - (top.rx * behind + dome) * rim * (0.15 + rand() * 0.45);
    return { x: top.centre.x + u * top.rx, y, size: unit * (14 + rand() * 10) };
  });
  const hut = { x: top.centre.x + (rand() - 0.5) * top.rx * 0.5, y: top.centre.y - (top.rx * behind + dome) * 0.35, size: unit * 15 };

  const paintTree = (c: CanvasRenderingContext2D, x: number, y: number, size: number) => {
    c.fillStyle = look.trees[1];
    c.fillRect(x - size * 0.05, y - size * 0.4, size * 0.1, size * 0.4);
    const crown = Array.from({ length: 6 }, (_, k) => {
      const angle = ((k + (rand() - 0.5) * 0.4) / 6) * Math.PI * 2;
      return { x: x + Math.cos(angle) * size * 0.34, y: y - size * 0.62 + Math.sin(angle) * size * 0.36 };
    });
    c.fillStyle = facets(c, x, from, look.trees);
    c.fill(shape(crown));
  };
  const paintHut = (c: CanvasRenderingContext2D) => {
    const { x, y, size } = hut;
    c.fillStyle = mix(look.wall[1], '#000000', 0.15);
    c.fillRect(x - size * 0.4, y - size * 0.42, size * 0.8, size * 0.42);
    // A steep thatched roof, one slope in the light and one away.
    const roof = shape([
      { x: x - size * 0.62, y: y - size * 0.36 },
      { x: x - size * 0.22, y: y - size * 0.95 },
      { x: x + size * 0.22, y: y - size * 0.95 },
      { x: x + size * 0.62, y: y - size * 0.36 },
    ]);
    c.fillStyle = facets(c, x, from, look.thatch);
    c.fill(roof);
  };

  // The valley floor at the hill's foot is paddies too, flooded and holding the sky, below a shore lost in
  // the mist; the low banks between its fields lie nearly level, further apart as they come closer.
  const shore = h * 0.47;
  const banks = new Path2D();
  for (let k = 1; k < 14; k++) {
    const y = shore + (h - shore) * (k / 14) ** 1.7;
    const thick = 0.6 + k * 0.12;
    for (let x = -rand() * w * 0.2; x < w; ) {
      const long = w * (0.1 + rand() * 0.3);
      const rise = (rand() - 0.5) * long * 0.04;
      banks.moveTo(x, y);
      banks.lineTo(x + long, y + rise);
      banks.lineTo(x + long, y + rise + thick);
      banks.lineTo(x, y + thick);
      banks.closePath();
      x += long + w * (0.01 + rand() * 0.06);
    }
  }

  // Behind the mist: the sky, the sun or moon, the far ridges and the valley floor.
  const back = bake(s, (c) => {
    sky(c, w, p, h * 0.46, h);
    if (p.dark) stars(c, w, h, rand, h * 0.4);
    drawSun(c, { x: sunX, y: sunY, r: sunR }, p, w);
    for (const r of ridges) {
      const outline = new Path2D();
      outline.moveTo(r.points[0].x, h);
      for (const pt of r.points) outline.lineTo(pt.x, pt.y);
      outline.lineTo(r.points[r.points.length - 1].x, h);
      outline.closePath();
      const crest = Math.min(...r.points.map((pt) => pt.y));
      const shade = c.createLinearGradient(0, crest, 0, r.floor);
      shade.addColorStop(0, r.colour);
      shade.addColorStop(0.5, mix(r.colour, haze, 0.2));
      shade.addColorStop(1, mix(r.colour, haze, 0.75));
      c.fillStyle = shade;
      c.fill(outline);
    }
    const floor = c.createLinearGradient(0, shore, 0, h);
    floor.addColorStop(0, mix(waterAt(0.7), haze, 0.15));
    floor.addColorStop(0.4, waterAt(0.85));
    floor.addColorStop(1, waterAt(1));
    c.fillStyle = floor;
    c.fillRect(0, shore, w, h - shore);
    c.fillStyle = fade(look.wall[1], p.dark ? 0.5 : 0.3);
    c.fill(banks);
  });

  // The terraced hill, from its lowest tier up, each higher one laid over the back of the one below: the
  // wall, then the pool behind it, with the bank along its far edge and the wall above reflected in it.
  const front = bake(s, (c) => {
    for (let j = tiers; j >= 0; j--) {
      const contour = contours[j];
      c.fillStyle = hazed(look.wall[1], contour.t);
      c.fill(band(contour.front, 0, wall));
      c.fillStyle = hazed(look.wall[0], contour.t);
      c.fill(litLengths(contour.front));
      if (!j) break;
      const pool = shape(contour.points);
      c.fillStyle = waterAt(contour.t * 0.85);
      c.fill(pool);
      c.fillStyle = hazed(look.wall[0], contour.t);
      c.fill(band(contour.back, 0, Math.max(1, wall * 0.3)));
      c.save();
      c.clip(pool);
      c.fillStyle = fade(look.wall[1], p.dark ? 0.3 : 0.16);
      c.fill(band(contours[j - 1].front, wall, wall * 0.8));
      c.restore();
    }
    // The knoll, its side away from the light in shade down a slanting fold from its top.
    const crown = top.centre.y - top.rx * behind - dome;
    c.fillStyle = hazed(look.grass[0], 0);
    c.fill(knoll);
    c.save();
    c.clip(knoll);
    c.fillStyle = hazed(look.grass[1], 0);
    c.beginPath();
    c.moveTo(top.centre.x - from * top.rx * 0.1, crown);
    c.lineTo(top.centre.x - from * top.rx * 2, crown);
    c.lineTo(top.centre.x - from * top.rx * 2, top.centre.y + top.rx);
    c.lineTo(top.centre.x + from * top.rx * 0.35, top.centre.y + top.rx);
    c.closePath();
    c.fill();
    c.restore();
    const things = [...standing.map((tree) => ({ ...tree, hut: false })), { ...hut, hut: true }].sort((m, n) => m.y - n.y);
    for (const thing of things) {
      if (thing.hut) paintHut(c);
      else paintTree(c, thing.x, thing.y, thing.size);
    }
  });

  // The sky's sheen on the water: only the pools and the flooded fields, brightest under the sun or moon,
  // laid over them as fully as the breath is in.
  const shine = p.dark ? mix(p.sun, p.glow, 0.5) : mix(p.sun, '#ffffff', 0.6);
  const sheen = bake(s, (c) => {
    const glow = c.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 16; i++) {
      const x = (i / 16) * w;
      glow.addColorStop(i / 16, fade(shine, (p.dark ? 0.25 : 0.55) + (p.dark ? 0.4 : 0.45) * Math.exp(-(((x - sunX) / (w * 0.2)) ** 2))));
    }
    c.fillStyle = glow;
    c.fillRect(0, shore, w, h - shore);
    for (let j = tiers; j >= 0; j--) {
      const contour = contours[j];
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000000';
      c.fill(band(contour.front, 0, wall));
      if (!j) {
        c.fill(knoll);
        break;
      }
      c.globalCompositeOperation = 'source-over';
      c.fillStyle = glow;
      c.fill(shape(contour.points));
    }
  });

  // Mist lying between the hill and the ridges, and a thinner band of it over the lower terraces, the
  // nearer drifting a little faster.
  const wind = rand() < 0.5 ? 1 : -1;
  const mists = [
    { top: h * 0.29, height: h * 0.17, strip: mistStrip(s, h * 0.17, haze, p.mist + 0.15, rand), drift: wind * 0.003 },
    { top: h * 0.4, height: h * 0.2, strip: mistStrip(s, h * 0.2, haze, p.mist * 0.8, rand), drift: wind * 0.0045 },
  ];
  const drifting = (mist: (typeof mists)[number], now: number, breath: number) => {
    // Two copies of the strip end to end, shifted by the drift; whole device pixels only, so the seam
    // between them never shows.
    const shift = (((now * mist.drift) % w) + w) % w;
    const x = Math.round((shift - w) * s.dpr) / s.dpr;
    ctx.globalAlpha = 0.8 + 0.2 * breath;
    ctx.drawImage(mist.strip, x, mist.top, w, mist.height);
    ctx.drawImage(mist.strip, x + w, mist.top, w, mist.height);
    ctx.globalAlpha = 1;
  };

  const moving = { x: 0, y: mists[0].top, w, h: foot - mists[0].top };
  const frame = within(s, mists[0].top, foot, (now, first) => {
    const breath = s.breath(now);
    copy(s, back, first ? undefined : moving);
    drifting(mists[0], now, breath);
    copy(s, front, first ? undefined : moving);
    ctx.globalAlpha = breath;
    copy(s, sheen, first ? undefined : moving);
    ctx.globalAlpha = 1;
    drifting(mists[1], now, breath);
  });
  return { frame, interval: 100, sky: { top: h * 0.05, bottom: h * 0.22, glow: { y: sunY, reach: sunR * 3 } } };
}
