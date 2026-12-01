// A coastline of cliffs over a calm sea, in colours of its own for each time of day.
import { bake, copy, drawSun, fade, mix, noise1d, sky, stars, sunAt, within, type Scene, type Stage } from './draw';
import type { Period } from './scenes';

/** The sky and the sea, the cliffs' stone and the grass along their tops, the foam, and a sail far out. */
const COLOURS: Record<
  Period,
  {
    sky: [string, string, string];
    /** The sea at the horizon, a little way out, and close by. */
    sea: [string, string, string];
    /** The swells' backs, catching the sky, and their faces, turned towards you. */
    crest: string;
    trough: string;
    /** Stone and grass, each in the light and in the shade. */
    rock: [string, string];
    grass: [string, string];
    foam: string;
    /** The sail in the light and in the shade, and the hull under it. */
    sail: [string, string];
    hull: string;
  }
> = {
  morning: {
    sky: ['#bed0e2', '#e5dde2', '#f8dccb'],
    sea: ['#f1dcd0', '#a9bccc', '#7a96ab'],
    crest: '#fbeee6',
    trough: '#5f7c94',
    rock: ['#f2cdb0', '#9d8da3'],
    grass: ['#c4c79a', '#71877f'],
    foam: '#ffffff',
    sail: ['#fffaf4', '#c9c3cf'],
    hull: '#6b6f86',
  },
  day: {
    sky: ['#a4c8df', '#cde2e7', '#eef1e2'],
    sea: ['#dbe9e4', '#8dbcc5', '#5a95a4'],
    crest: '#f4faf6',
    trough: '#3f7a8c',
    rock: ['#eed6ae', '#a6998c'],
    grass: ['#b2c886', '#62896b'],
    foam: '#ffffff',
    sail: ['#ffffff', '#c3d0d4'],
    hull: '#55666e',
  },
  evening: {
    sky: ['#9aa0c4', '#e3b7b4', '#f6cf9f'],
    sea: ['#f3d0aa', '#b6a2b6', '#7b7898'],
    crest: '#fde6cc',
    trough: '#5e5c80',
    rock: ['#f4bb91', '#87708f'],
    grass: ['#cdb784', '#62607c'],
    foam: '#fff6ec',
    sail: ['#fff0e0', '#b9a2b4'],
    hull: '#4f4a66',
  },
  night: {
    sky: ['#0b1226', '#17223f', '#28395e'],
    sea: ['#2b3c61', '#16223d', '#0d162b'],
    crest: '#5a6d96',
    trough: '#060b18',
    rock: ['#4b5679', '#1a2240'],
    grass: ['#33485e', '#141e36'],
    foam: '#c6d1e8',
    sail: ['#9aa6c4', '#3e4a6a'],
    hull: '#0b1222',
  },
};

interface Vec {
  x: number;
  y: number;
  z: number;
}

const sub = (a: Vec, b: Vec) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec, b: Vec) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: Vec) => {
  const length = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / length, y: a.y / length, z: a.z / length };
};

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * A coastline: cliffs on the left, cut in flat faces of warm stone with grass along their tops, running
 * away from you to a headland or two that fade into the haze, and a calm sea out to the horizon. Long low
 * swells roll in towards you, growing as they come, and break in a line of foam along the foot of the
 * cliffs; they surge in as you breathe in. A path of light lies on the water under the sun or moon, and a
 * sail far out crosses the horizon once an hour, so where it is tells the minute.
 */
export function coast(s: Stage): Scene {
  const { ctx, w, h, p, rand } = s;
  const colours = COLOURS[s.period];
  const haze = colours.sky[2];
  // The page's veil is solid from 84% of the way down; nothing below it is seen moving.
  const foot = Math.ceil(h * 0.84);
  const span = Math.max(w, h * 1.3);

  // The eye is one unit above the sea, looking out to the horizon. Something one unit across and one unit
  // away looks `f` pixels across, and everything far off gathers at the horizon left of the middle.
  const f = h * 0.3;
  const horizon = h * (0.29 + rand() * 0.03);
  const vanish = w * (w > h ? 0.36 + rand() * 0.06 : 0.46);
  const view = (pt: Vec) => ({ x: vanish + (f * pt.x) / pt.z, y: horizon + (f * (1 - pt.y)) / pt.z });
  const eye = { x: 0, y: 1, z: 0 };
  // How far something `z` away has paled into the haze.
  const paleAt = (z: number) => Math.min(0.88, 1 - Math.exp(-(z - 0.8) / 13));

  // The sun or moon: low in the morning and evening, sinking into the sea; higher by day and at night.
  const { x: sunX, r: sunR } = sunAt(w, h, p, rand);
  const sunY = p.low ? horizon - sunR * (0.15 + rand() * 0.75) : h * (0.1 + rand() * 0.08);
  const light = unit({ x: (sunX - vanish) / f, y: Math.max(0.2, (horizon - sunY) / f), z: 1 });

  // The plan of the coast, from close by to far off: how far away each point is, how far to the left of
  // your line of sight (in lengths that put the near cliff at the screen's left edge about 1.3 units
  // away), and how high the cliff top stands there. A cliff runs away from you; its end hides a bay, and
  // out of the bay a headland rises to a hill and falls to its point, then another, farther and fainter.
  const aside = (1.3 * vanish) / f;
  const end = 3 + rand();
  const tipA = end * (2 + rand() * 0.4);
  const tipB = tipA * (2.1 + rand() * 0.4);
  const plan = [
    { z: 0.6, out: -1.04, top: 2.3 },
    { z: end * 0.5, out: -1, top: 2 + rand() * 0.3 },
    { z: end, out: -0.92, top: 1.7 + rand() * 0.3 },
    { z: end * 1.25, out: -1.9, top: 1.3 },
    { z: tipA * 0.8, out: -0.8, top: 3.3 + rand() * 0.6 },
    { z: tipA, out: -0.42 - rand() * 0.1, top: 2.7 + rand() * 0.4 },
    { z: tipA * 1.1, out: -1.3, top: 2.2 },
    { z: tipA * 1.35, out: -1.8, top: 1.4 },
    { z: tipB * 0.85, out: -0.6, top: 3.4 + rand() * 0.8 },
    { z: tipB, out: -0.2 - rand() * 0.1, top: 2.9 + rand() * 0.5 },
    { z: tipB * 1.15, out: -1, top: 2 },
    { z: 150, out: -1, top: 1.8 },
  ];
  // Points along it a little farther apart the farther off they are, so each face looks about as wide;
  // between the plan's own points the shore wanders in and out a little.
  const shore: { x: number; z: number; top: number }[] = [];
  for (let k = 0; k + 1 < plan.length; k++) {
    const [a, b] = [plan[k], plan[k + 1]];
    const steps = Math.max(1, Math.round(Math.log(b.z / a.z) / Math.log(1.13)));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const z = a.z * (b.z / a.z) ** (t + (j ? (rand() - 0.5) * 0.4 / steps : 0));
      const wander = j ? (rand() - 0.5) * 0.07 * z : 0;
      shore.push({ x: (a.out + (b.out - a.out) * t) * aside + wander, z, top: a.top + (b.top - a.top) * t + (j ? (rand() - 0.5) * 0.18 : 0) });
    }
  }
  const last = plan[plan.length - 1];
  shore.push({ x: last.out * aside, z: last.z, top: last.top });

  // Each point of the shore is a column of the cliff in three tiers: a sheer foot, a steeper upper face set
  // a little back above a ledge, and a brow of grass set back further, each its own flat face. Every tier
  // steps back square to the shore, inland.
  const inland = shore.map((_, i) => {
    const [a, b] = [shore[Math.max(0, i - 1)], shore[Math.min(shore.length - 1, i + 1)]];
    const n = unit({ x: b.z - a.z, y: 0, z: -(b.x - a.x) });
    return { x: -n.x, z: -n.z, out: n };
  });
  const columns = shore.map((pt, i) => {
    const back = inland[i];
    const at = (y: number, by: number) => ({ x: pt.x + back.x * by, y, z: pt.z + back.z * by });
    const ledge = pt.top * (0.3 + rand() * 0.3);
    const brow = pt.top * (0.78 + rand() * 0.1);
    const b1 = ledge * rand() * 0.18;
    const b2 = b1 + (brow - ledge) * (0.05 + rand() * 0.35);
    const b3 = b2 + (pt.top - brow) * (0.5 + rand() * 0.6);
    return [at(0, 0), at(ledge, b1), at(brow, b2), at(pt.top, b3)];
  });

  // The faces, farthest first so nearer ones cover them, each one flat tone: lit by how squarely it
  // turns to the sun or moon and to the sky above, paling into the haze with distance. Faces turned away
  // from you are left out.
  const faces: { corners: Vec[]; colour: string }[] = [];
  for (let i = columns.length - 2; i >= 0; i--) {
    const outward = { x: shore[i + 1].z - shore[i].z, z: -(shore[i + 1].x - shore[i].x) };
    const pale = paleAt((shore[i].z + shore[i + 1].z) / 2);
    for (let t = 0; t < 3; t++) {
      const [a, b, c, d] = [columns[i][t], columns[i + 1][t], columns[i + 1][t + 1], columns[i][t + 1]];
      // Each tier between two columns is two triangles, split one way or the other.
      const halves = (i + t) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
      for (const corners of halves) {
        let n = unit(cross(sub(corners[1], corners[0]), sub(corners[2], corners[0])));
        if (n.x * outward.x + n.z * outward.z < 0) n = { x: -n.x, y: -n.y, z: -n.z };
        if (dot(n, sub(eye, corners[0])) <= 0) continue;
        const tone = smooth((dot(n, light) - 0.05) * 1.5 + 0.25 * n.y);
        const tones = t === 2 ? colours.grass : colours.rock;
        faces.push({ corners, colour: mix(mix(tones[1], tones[0], tone), haze, pale) });
      }
    }
  }
  const paintFaces = (c: CanvasRenderingContext2D, mirrored: boolean) => {
    c.lineJoin = 'round';
    c.lineWidth = 1;
    for (const face of faces) {
      // A face's reflection in the sea is the face turned upside down about the water.
      const pts = face.corners.map((pt) => view(mirrored ? { ...pt, y: -pt.y } : pt));
      const colour = mirrored ? mix(face.colour, colours.sea[1], 0.35) : face.colour;
      c.fillStyle = colour;
      c.strokeStyle = colour;
      c.beginPath();
      pts.forEach((pt, k) => (k ? c.lineTo(pt.x, pt.y) : c.moveTo(pt.x, pt.y)));
      c.closePath();
      c.fill();
      // Drawn a hair larger, so no seam shows between neighbouring faces.
      c.stroke();
    }
  };
  const land = bake(s, (c) => paintFaces(c, false));
  // The reflection is broken up by the swells, and lost altogether a little way out from the land.
  const reflection = bake(s, (c) => {
    paintFaces(c, true);
    const lost = c.createLinearGradient(0, horizon, 0, horizon + h * 0.16);
    lost.addColorStop(0, 'rgba(0, 0, 0, 1)');
    lost.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = lost;
    c.fillRect(0, 0, w, h);
  });
  // Where the farthest land ends along the horizon: the sail comes out from behind it.
  const landEnd = Math.max(...columns.map((col) => view(col[0]).x));

  // The swells: long low ridges of water, each a back that catches the sky and a face turned to you,
  // their crests a fixed distance apart. All of them bend the same way where the seabed turns them.
  const wavelength = 0.9;
  const across = Math.max(7, Math.round((w / span) * 12));
  const xs = Array.from({ length: across + 1 }, (_, k) => -8 + ((w + 16) * (k + (k && k < across ? (rand() - 0.5) * 0.4 : 0))) / across);
  const bend = noise1d(rand, 2);
  const bendOffset = rand() * 100;
  const lean = (rand() - 0.5) * 0.3;
  const bends = xs.map((x) => wavelength * (0.35 * (bend(bendOffset + (x / span) * 3) - 0.5) + lean * (x / w - 0.5)));
  const bendAt = (x: number) => {
    const k = Math.min(across - 1, Math.max(0, xs.findIndex((at) => at > x) - 1));
    const t = (x - xs[k]) / (xs[k + 1] - xs[k]);
    return bends[k] + (bends[k + 1] - bends[k]) * Math.min(1, Math.max(0, t));
  };
  // No two swells alike: each is a little higher or lower than the last, and each runs in from the cliffs
  // and dies away somewhere out on the open sea, some only part of the way across and some all of it.
  const sets = Array.from({ length: 16 }, () => {
    const height = 0.5 + rand() * 0.5;
    const end = w * (0.45 + rand() * 0.9);
    return { height, along: xs.map((x) => smooth((end - x) / (w * 0.35))) };
  });
  const setOf = (k: number) => sets[((k % 16) + 16) % 16];
  const nearest = f / (foot - horizon);
  const farthest = 12;
  // How far the swells have come in at a moment, in crests: one each breath on its own, and a surge in
  // as you breathe in, given back as you breathe out without ever turning them back.
  const swellAt = (now: number, breath: number) => now / 10000 + 0.28 * breath;
  // How far the swells have come at a point `z` away, where their crests bend by `bent`: a whole number
  // as a crest passes, the fraction rising as the next one comes.
  const course = (z: number, bent: number, tide: number) => (z - bent) / wavelength + tide;
  const swells = (tide: number, breath: number) => {
    const first = Math.ceil(nearest / wavelength - tide - 1);
    const lastK = Math.floor(farthest / wavelength - tide + 1);
    for (let k = lastK; k >= first; k--) {
      const z0 = wavelength * (k - tide);
      if (z0 <= 0) continue;
      const { height, along } = setOf(k);
      const strength = height * (0.75 + 0.5 * breath) * smooth((farthest - z0) / (farthest - 4));
      if (strength < 0.02) continue;
      const row = (dz: number) => xs.map((x, j) => ({ x, y: horizon + f / Math.max(0.05, z0 + bends[j] + dz * along[j]) }));
      const band = (fromDz: number, toDz: number, colour: string, alpha: number) => {
        const upper = row(toDz);
        const lower = row(fromDz);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = colour;
        ctx.beginPath();
        upper.forEach((pt, j) => (j ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        for (let j = lower.length - 1; j >= 0; j--) ctx.lineTo(lower[j].x, lower[j].y);
        ctx.closePath();
        ctx.fill();
      };
      band(0, wavelength * 0.42, colours.crest, strength * (p.dark ? 0.16 : 0.2));
      band(-wavelength * 0.24, 0, colours.trough, strength * (p.dark ? 0.16 : 0.12));
    }
    ctx.globalAlpha = 1;
  };

  // Foam along the foot of the cliffs: a thin line always, and where a swell breaks, a wash spreading out
  // from the rock that slowly sinks back. Far off it fades into the haze.
  const surf = columns.map((col, i) => {
    const base = view(col[0]);
    return { x: base.x, y: base.y, z: shore[i].z, out: inland[i].out, bend: bendAt(base.x), strength: 1 - paleAt(shore[i].z) };
  });
  // The point `by` out to sea from the foot of the cliff at shore point `i`.
  const seaward = (i: number, by: number) => view({ x: shore[i].x + surf[i].out.x * by, y: 0, z: shore[i].z + surf[i].out.z * by });
  const wash = (tide: number, breath: number) => {
    ctx.fillStyle = colours.foam;
    for (let i = 0; i + 1 < surf.length; i++) {
      const [a, b] = [surf[i], surf[i + 1]];
      if (Math.max(a.x, b.x) < -10 || Math.min(a.x, b.x) > w + 10) continue;
      const surge = (pt: typeof a) => {
        const q = course(pt.z, pt.bend, tide);
        const t = q - Math.floor(q);
        // Rising as the swell's face reaches the rock, at its fullest as the crest breaks, then sinking
        // back; a higher swell throws up more.
        const height = setOf(Math.floor(q) + (t > 0.82 ? 1 : 0)).height;
        return height * (t > 0.82 ? smooth((t - 0.82) / 0.18) : (1 - smooth(t / 0.55)) ** 1.5);
      };
      const [sa, sb] = [surge(a), surge(b)];
      const alpha = ((sa + sb) / 2) * (a.strength + b.strength) * 0.5 * (0.7 + 0.3 * breath);
      if (alpha < 0.02) continue;
      const outA = seaward(i, 0.05 + 0.2 * sa);
      const outB = seaward(i + 1, 0.05 + 0.2 * sb);
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(outB.x, outB.y);
      ctx.lineTo(outA.x, outA.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  // A path of light on the water below the sun or moon: short glints, narrow out by the horizon and
  // widening towards you, each slowly brightening and fading, brightest on the swells' backs.
  const pathBottom = h * 0.62;
  const glints: { x: number; y: number; z: number; bend: number; len: number; width: number; fade: number; rate: number; phase: number; sway: number }[] = [];
  for (let k = 0; k < 64; k++) {
    const d = (k / 63) ** 1.5;
    const y = horizon + 2 + d * (pathBottom - horizon - 2);
    const spread = sunR * (0.8 + d * 5);
    const count = (p.dark ? 2 : 3) + Math.floor(rand() * 2 + d * 1.5);
    for (let j = 0; j < count; j++) {
      const g = (rand() + rand() + rand() - 1.5) / 1.5;
      const x = sunX + g * spread;
      glints.push({
        x,
        y,
        z: f / (y - horizon),
        bend: bendAt(x),
        len: (3 + d * 22) * (0.6 + rand() * 0.8) * (p.dark ? 1 : 1.6),
        width: (p.dark ? 0.8 : 1.1) + d * 1.2,
        fade: (1 - Math.abs(g) * 0.7) * (1 - d * 0.55) * Math.min(1, 0.25 + d * 12),
        rate: 0.0006 + rand() * 0.0012,
        phase: rand() * Math.PI * 2,
        sway: 1 + d * 5,
      });
    }
  }
  const shine = (now: number, tide: number) => {
    ctx.strokeStyle = p.sun;
    ctx.lineCap = 'round';
    const strength = p.dark ? 0.6 : 1;
    for (const glint of glints) {
      const q = course(glint.z, glint.bend, tide);
      const on = q - Math.floor(q);
      const back = on < 0.45 ? Math.sin((on / 0.45) * Math.PI) : 0;
      const alpha = strength * glint.fade * (0.5 + 0.5 * Math.sin(now * glint.rate + glint.phase)) ** 1.5 * (0.45 + 0.55 * back);
      if (alpha < 0.02) continue;
      const x = glint.x + Math.sin(now * glint.rate * 0.6 + glint.phase * 2) * glint.sway;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = glint.width;
      ctx.beginPath();
      ctx.moveTo(x - glint.len / 2, glint.y);
      ctx.lineTo(x + glint.len / 2, glint.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
  };

  // A sail far out, crossing the horizon once an hour: out from behind the farthest headland at the turn
  // of the hour and off the other side by its end, or the other way.
  const tall = Math.max(9, h * 0.017);
  const heading = rand() < 0.5 ? 1 : -1;
  const sailLit = mix(colours.sail[heading === 1 ? 0 : 1], haze, 0.25);
  const sailShade = mix(colours.sail[heading === 1 ? 1 : 0], haze, 0.25);
  const hull = mix(colours.hull, haze, 0.3);
  const sail = () => {
    const date = new Date();
    const hour = (date.getMinutes() * 60 + date.getSeconds() + date.getMilliseconds() / 1000) / 3600;
    const from = landEnd - tall;
    const to = w + tall;
    const x = heading > 0 ? from + (to - from) * hour : to - (to - from) * hour;
    const y = horizon + tall * 0.04;
    // The mainsail behind the mast, the jib ahead of it, and the hull low on the water.
    ctx.fillStyle = sailLit;
    ctx.beginPath();
    ctx.moveTo(x, y - tall);
    ctx.lineTo(x, y - tall * 0.16);
    ctx.lineTo(x - heading * tall * 0.58, y - tall * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = sailShade;
    ctx.beginPath();
    ctx.moveTo(x + heading * tall * 0.05, y - tall * 0.86);
    ctx.lineTo(x + heading * tall * 0.05, y - tall * 0.16);
    ctx.lineTo(x + heading * tall * 0.44, y - tall * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(x - heading * tall * 0.62, y - tall * 0.13);
    ctx.lineTo(x + heading * tall * 0.6, y - tall * 0.13);
    ctx.lineTo(x + heading * tall * 0.42, y);
    ctx.lineTo(x - heading * tall * 0.5, y);
    ctx.closePath();
    ctx.fill();
  };

  // The sky, the sun or moon, the sea and the land's reflection in it never move: painted once.
  const backdrop = bake(s, (c) => {
    sky(c, w, { ...p, sky: colours.sky }, horizon, horizon + 1);
    if (p.dark) stars(c, w, h, rand, horizon * 0.85);
    drawSun(c, { x: sunX, y: sunY, r: sunR }, p, w);
    // The sea takes the pale sky out by the horizon and deepens as it comes closer.
    const depthAt = (z: number) => Math.min(1, f / z / (h - horizon));
    const sea = c.createLinearGradient(0, horizon, 0, h);
    sea.addColorStop(0, colours.sea[0]);
    sea.addColorStop(depthAt(14), mix(colours.sea[0], colours.sea[1], 0.65));
    sea.addColorStop(depthAt(4), colours.sea[1]);
    sea.addColorStop(depthAt(1.4), colours.sea[2]);
    sea.addColorStop(1, colours.sea[2]);
    c.fillStyle = sea;
    c.fillRect(0, horizon, w, h - horizon);
    c.globalAlpha = p.dark ? 0.5 : 0.35;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(reflection, 0, 0);
    c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    c.globalAlpha = 1;
    // A fine line of light along the horizon.
    c.fillStyle = fade(mix(colours.sea[0], '#ffffff', 0.5), p.dark ? 0.18 : 0.6);
    c.fillRect(0, horizon - 0.5, w, 1);
    // A faint column of light on the water under the sun or moon, for the glints to shimmer in.
    const mid = horizon + (pathBottom - horizon) * 0.4;
    const reach = (pathBottom - horizon) * 0.65;
    c.save();
    c.translate(sunX, mid);
    c.scale((sunR * 3) / reach, 1);
    const column = c.createRadialGradient(0, 0, 0, 0, 0, reach);
    column.addColorStop(0, fade(p.dark ? p.glow : p.sun, p.dark ? 0.11 : 0.4));
    column.addColorStop(1, fade(p.dark ? p.glow : p.sun, 0));
    c.fillStyle = column;
    c.beginPath();
    c.arc(0, 0, reach, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // The thin line of foam that always lies along the foot of the cliffs.
    c.fillStyle = colours.foam;
    for (let i = 0; i + 1 < surf.length; i++) {
      const [a, b] = [surf[i], surf[i + 1]];
      const outA = seaward(i, 0.05);
      const outB = seaward(i + 1, 0.05);
      c.globalAlpha = 0.8 * (a.strength + b.strength) * 0.5;
      c.beginPath();
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(outB.x, outB.y);
      c.lineTo(outA.x, outA.y);
      c.closePath();
      c.fill();
    }
    c.globalAlpha = 1;
  });

  // Only the sea moves, from the top of the sail down to where the veil hides everything.
  const top = horizon - tall * 1.1 - 2;
  const band = { x: 0, y: top, w, h: foot - top };
  const frame = within(s, top, foot, (now, first) => {
    const breath = s.breath(now);
    const tide = swellAt(now, breath);
    copy(s, backdrop, first ? undefined : band);
    swells(tide, breath);
    shine(now, tide);
    sail();
    wash(tide, breath);
    copy(s, land, first ? undefined : band);
  });
  return {
    frame,
    interval: 33,
    sky: { top: h * 0.05, bottom: horizon - h * 0.1, glow: { y: Math.min(sunY, horizon - h * 0.08), reach: sunR * 3 } },
  };
}
