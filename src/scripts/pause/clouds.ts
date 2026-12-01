// A sea of cloud seen from a summit, in colours of its own for each time of day.
import { bake, copy, drawSun, fade, heightAt, mix, paintRange, range, sky, stars, sunAt, within, type Point, type RangeLook, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

/** A high, clear sky, the cloud sea under it, and the rock and snow of the peaks that rise out of it. */
const COLOURS: Record<
  Period,
  {
    sky: [string, string, string];
    /** Cloud: the light caught along the tops of the billows, their tops, and their shaded undersides. */
    rim: string;
    top: string;
    under: string;
    /** Rock and snow, each in the light and in the shade. */
    rock: [string, string];
    snow: [string, string];
  }
> = {
  morning: {
    sky: ['#8fa6cf', '#d6c9db', '#fad3b7'],
    rim: '#fff1df',
    top: '#f9dccd',
    under: '#a3a8c8',
    rock: ['#b0928f', '#5f6582'],
    snow: ['#ffeadf', '#aab0cf'],
  },
  day: {
    sky: ['#6fa3d6', '#a9cbe6', '#e4eff3'],
    rim: '#ffffff',
    top: '#f4f7fa',
    under: '#b3c3d8',
    rock: ['#8b939c', '#56606f'],
    snow: ['#ffffff', '#b8c7d9'],
  },
  evening: {
    sky: ['#5f6aa3', '#c99aab', '#f6bd8d'],
    rim: '#ffe2b5',
    top: '#f5c6aa',
    under: '#958db4',
    rock: ['#b5826f', '#544f72'],
    snow: ['#ffdcc0', '#a297bd'],
  },
  night: {
    sky: ['#0a1124', '#152140', '#27385c'],
    rim: '#aebdde',
    top: '#6f7fa6',
    under: '#222b48',
    rock: ['#3d4868', '#1a2240'],
    snow: ['#8c9dc4', '#3b4870'],
  },
};

/** A generator that starts over from the same seed each time it's asked for, to paint a shape twice alike. */
const replay = (seed: number) => () => {
  let state = seed;
  return (): number => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

/**
 * A sea of cloud seen from a summit: a few peaks of rock and snow, each lit on one side and in shade on
 * the other, rise out of cloud that fills the valleys and stretches to the horizon, its billows catching
 * the light along their tops. The cloud drifts slowly sideways, the nearer layers faster, and rises a
 * little with each breath in, like a tide, settling back as you breathe out.
 */
export function clouds(s: Stage): Scene {
  const { ctx, w, h, p, rand } = s;
  const look = COLOURS[s.period];
  const haze = look.sky[2];
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);

  // The sun or moon lights everything from its side.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const from = sunX > w / 2 ? 1 : -1;

  // The cloud, in layers from the horizon towards you, each lower on the screen, with larger billows,
  // drifting faster and rising further with the breath.
  const count = 5;
  const bases = Array.from({ length: count }, (_, k) => h * (0.365 + 0.185 * (k / (count - 1)) ** 1.4));
  const horizon = bases[0];
  const wind = rand() < 0.5 ? 1 : -1;
  const edges = bases.map((base, k) => {
    const t = k / (count - 1);
    const r = span * (0.012 + 0.045 * t);
    // Billows of all sizes along the top, each overlapping the last, the layer's edge rising and falling
    // in slow swells that come round to where they began, so the layer wraps from one side to the other.
    const swells = [1, 2].map((n) => ({ n, phase: rand() * Math.PI * 2, amp: (r * 0.25) / n }));
    const billows: { x: number; y: number; rx: number; ry: number }[] = [];
    const first = rand() * r;
    for (let x = first; x < first + w; ) {
      const rx = r * (0.6 + rand() * 0.8);
      const swell = swells.reduce((sum, sw) => sum + sw.amp * Math.sin((2 * Math.PI * sw.n * x) / w + sw.phase), 0);
      billows.push({ x, y: base + swell + r * (rand() - 0.5) * 0.25, rx, ry: rx * (0.45 + rand() * 0.3) });
      // Close the last gap, where the billows come round to the first again, more tightly.
      x += Math.min(rx * (0.7 + rand() * 0.5), Math.max(rx * 0.4, (first + w - x) * 0.6));
    }
    // Laid end to end, three times over, so that the layer can be drawn shifted either way.
    const around = [-w, 0, w].flatMap((dx) => billows.map((b) => ({ ...b, x: b.x + dx })));
    return { t, r, around, crest: Math.min(...billows.map((b) => b.y - b.ry)) - 1, lowest: Math.max(...billows.map((b) => b.y)) };
  });
  const layers = edges.map(({ t, r, around, crest }, k) => {
    // Each layer reaches down as far as the next one always covers it; the nearest, to the foot.
    const rise = h * (0.003 + 0.014 * t);
    const bottom = k < count - 1 ? edges[k + 1].lowest + 2 : foot + rise;
    const tall = bottom - crest;
    const strip = document.createElement('canvas');
    strip.width = Math.ceil(w * s.dpr);
    strip.height = Math.ceil(tall * s.dpr);
    const c = strip.getContext('2d')!;
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, -crest * s.dpr);
    // The billows, and the body of the cloud below the line through their middles.
    const shape = new Path2D();
    around.forEach((b, i) => (i ? shape.lineTo(b.x, b.y) : shape.moveTo(b.x, b.y)));
    shape.lineTo(around[around.length - 1].x, bottom + 1);
    shape.lineTo(around[0].x, bottom + 1);
    shape.closePath();
    for (const b of around) {
      shape.moveTo(b.x + b.rx, b.y);
      shape.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
    }
    // Far layers pale into the haze. The light catches the side of every billow towards the sun or moon,
    // and a thin rim along its top; under it, each layer grades from its lit top to its shaded underside.
    const pale = (1 - t) * 0.55;
    c.fillStyle = mix(look.rim, haze, pale * 0.6);
    c.fill(shape);
    c.save();
    c.clip(shape);
    c.translate(-from * r * 0.18, r * 0.045);
    const body = c.createLinearGradient(0, crest, 0, bottom);
    body.addColorStop(0, mix(look.top, haze, pale));
    body.addColorStop(0.45, mix(mix(look.top, look.under, 0.5), haze, pale));
    body.addColorStop(1, mix(look.under, haze, pale * 0.7));
    c.fillStyle = body;
    c.fill(shape);
    c.restore();
    return { strip, crest, tall, rise, drift: wind * (0.0008 + 0.0045 * t) };
  });

  // Two ranges rising out of the cloud: the far one pale and blue with distance, between the first cloud
  // layers; the nearer one between the middle ones. Snow lies on their upper slopes, and their rock shows
  // below it.
  const ranges = [
    { points: range(w, h, h * 0.42, h * 0.17, h * 0.4, rand), pale: 0.5, behind: 1 },
    { points: range(w, h, h * 0.5, h * 0.3, h * 0.6, rand), pale: 0.12, behind: 2 },
  ];
  const paintPeaks = (c: CanvasRenderingContext2D, points: Point[], pale: number, behind: number) => {
    const cloud = bases[behind];
    const rock: RangeLook = { lit: look.rock[0], shade: look.rock[1], haze, from };
    const snow: RangeLook = { lit: look.snow[0], shade: look.snow[1], haze, from };
    // Each peak's snow ends in a ragged line where it gives way to rock.
    const caps = new Path2D();
    for (let i = 1; i < points.length - 1; i++) {
      const peak = points[i];
      if (peak.y >= points[i - 1].y || peak.y >= points[i + 1].y || peak.y >= cloud) continue;
      const depth = (cloud - peak.y) * (0.4 + rand() * 0.25);
      const line = peak.y + depth;
      // Down each side to the snow line, or only as far as the saddle, where one rises above it.
      const cross = (step: number) => {
        let j = i;
        while (points[j + step] && points[j + step].y < line && points[j + step].y >= points[j].y) j += step;
        const [a, b] = [points[j], points[j + step]];
        if (!b || b.y < a.y) return a.x;
        return a.x + ((b.x - a.x) * (line - a.y)) / (b.y - a.y);
      };
      const [left, right] = [cross(-1), cross(1)];
      caps.moveTo(left, line);
      caps.lineTo(peak.x, peak.y - 4);
      caps.lineTo(right, line);
      const teeth = 2 + Math.floor(rand() * 2);
      for (let k = teeth * 2 - 1; k > 0; k--) {
        const x = left + ((right - left) * k) / (teeth * 2) + (rand() - 0.5) * (right - left) * 0.08;
        caps.lineTo(x, line + depth * (k % 2 ? 0.08 + rand() * 0.14 : -0.12 - rand() * 0.12));
      }
      caps.closePath();
    }
    const again = replay(Math.floor(rand() * 4294967296));
    const floor = bases[behind + 1];
    paintRange(c, points, floor, pale, rock, again());
    c.save();
    c.clip(caps);
    paintRange(c, points, floor, pale, snow, again());
    c.restore();
  };

  // Low on the sky: resting on the cloud or a peak morning and evening, higher by day and at night.
  const skyline = Math.min(horizon - h * 0.012, ...ranges.map((r) => heightAt(r.points, sunX)));
  const sunY = p.low ? skyline - sunR * (0.3 + rand() * 0.6) : h * (0.09 + rand() * 0.1);

  // The summit you're standing on: a ridge of rock on the shaded side, falling away in steps towards
  // the cloud. It's cut into flat faces: snow on the flatter ones along the top, and below them rock,
  // turned to the light or away from it.
  const side = -from;
  const reach = Math.min(w * 0.45, span * 0.3);
  const at = (u: number) => (side < 0 ? u * reach : w - u * reach);
  const edge = side < 0 ? -4 : w + 4;
  const ridge: Point[] = [];
  const spine: Point[] = [];
  for (let k = 0; k <= 5; k++) {
    const u = k / 5;
    const y = h * (0.5 + 0.3 * u ** 1.8 + (k ? (rand() - 0.5) * 0.02 : 0));
    ridge.push({ x: k ? at(u) : edge, y });
    spine.push({ x: k ? at(u * 0.8) : edge, y: y + h * (0.05 + rand() * 0.05) });
  }
  const summit = (c: CanvasRenderingContext2D) => {
    const face = (points: Point[], colour: string) => {
      c.fillStyle = colour;
      c.beginPath();
      points.forEach((pt, i) => (i ? c.lineTo(pt.x, pt.y) : c.moveTo(pt.x, pt.y)));
      c.closePath();
      c.fill();
    };
    // Everything below the spine is in shade.
    face([...spine, { x: at(1.1), y: h + 4 }, { x: edge, y: h + 4 }], look.rock[1]);
    face([spine[5], ridge[5], { x: at(1.1), y: h + 4 }], mix(look.rock[0], look.rock[1], 0.55));
    for (let k = 0; k < 5; k++) {
      const [a, b] = [ridge[k], ridge[k + 1]];
      const flat = Math.abs(b.y - a.y) / Math.abs(b.x - a.x) < 0.35;
      face([a, b, spine[k]], flat ? look.snow[0] : look.rock[0]);
      face([b, spine[k + 1], spine[k]], rand() < 0.5 ? mix(look.rock[0], look.rock[1], 0.4) : mix(look.rock[0], look.rock[1], 0.7));
    }
  };

  // Sky, stars, the sun or moon and the far range never move; nor do the nearer range and the summit,
  // each painted once onto a layer of its own to be laid between the cloud. The stars, which only the
  // night has, are scattered by a generator of their own, so the rest of the scene is the same in
  // either look.
  const scatter = replay(Math.floor(rand() * 4294967296));
  const backdrop = bake(s, (c) => {
    sky(c, w, { ...p, sky: look.sky }, horizon, h);
    if (p.dark) stars(c, w, h, scatter(), horizon * 0.9);
    drawSun(c, { x: sunX, y: sunY, r: sunR }, p, w);
    paintPeaks(c, ranges[0].points, ranges[0].pale, ranges[0].behind);
  });
  const peaks = bake(s, (c) => paintPeaks(c, ranges[1].points, ranges[1].pale, ranges[1].behind));
  const rock = bake(s, summit);
  const rockTop = Math.min(...ridge.map((pt) => pt.y)) - 2;

  // The light of the sun or moon lying across the cloud below it, strongest when the sun is low.
  const shine = (() => {
    const reachX = Math.max(w * 0.3, sunR * 14);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, reachX);
    const strength = p.dark ? 0.12 : p.low ? 0.45 : 0.25;
    g.addColorStop(0, fade(p.glow, strength));
    g.addColorStop(0.5, fade(p.glow, strength * 0.35));
    g.addColorStop(1, fade(p.glow, 0));
    return { g, reach: reachX, y: horizon + h * 0.02 };
  })();

  const top = Math.min(...layers.map((l) => l.crest - l.rise)) - 2;
  const band = { x: 0, y: top, w, h: foot - top };
  const frame = within(s, top, foot, (now, first) => {
    copy(s, backdrop, first ? undefined : band);
    layers.forEach((layer, k) => {
      if (k === ranges[1].behind) copy(s, peaks, first ? undefined : { x: 0, y: top, w, h: bases[k + 1] - top });
      // The breath reaches each nearer layer a moment later, like a tide coming in.
      const dy = -layer.rise * s.breath(now - k * 250);
      const shift = (((now * layer.drift) % w) + w) % w;
      const x = Math.round((shift - w) * s.dpr) / s.dpr;
      ctx.drawImage(layer.strip, x, layer.crest + dy, w, layer.tall);
      ctx.drawImage(layer.strip, x + w, layer.crest + dy, w, layer.tall);
    });
    ctx.save();
    ctx.translate(sunX, shine.y);
    ctx.scale(1, 0.25);
    ctx.fillStyle = shine.g;
    ctx.fillRect(-shine.reach, -shine.reach, shine.reach * 2, shine.reach * 2);
    ctx.restore();
    copy(s, rock, first ? undefined : { x: 0, y: rockTop, w, h: foot - rockTop });
  });
  return { frame, interval: 100, sky: { top: h * 0.07, bottom: h * 0.3, glow: { y: sunY, reach: sunR * 3 } } };
}
