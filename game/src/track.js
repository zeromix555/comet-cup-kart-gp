// track.js — the three Comet Cup circuits as pseudo-3D segment roads.
// A track is a loop of segments; each segment knows its curve, its height,
// its colours, the item boxes and roadside props that sit on it, and the
// checkpoint gates that prove a lap was really driven.

export const SEG_LEN = 200;          // world units per segment
export const RUMBLE = 3;             // segments per kerb stripe
export const ROAD_W = 2100;          // half-width of the tarmac
export const LANES = 3;

const LENGTH = { none: 0, short: 25, medium: 50, long: 100 };
const CURVE = { none: 0, easy: 2, medium: 4, hard: 6 };

export const TRACKS = [
  {
    id: 'sunset', name: 'Sunset Bay Circuit', laps: 3,
    blurb: 'Palm straights, a lighthouse hairpin and a downhill run to the gantry.',
    sky: ['#2b1a52', '#7a2e6d', '#e2603f', '#ffb35c'], sun: '#ffd98a',
    hills: '#4a2560', hillsFar: '#65306e',
    groundA: '#1e7a5a', groundB: '#1a6d50', roadA: '#4b4f63', roadB: '#45495c',
    kerbA: '#f4f1e6', kerbB: '#e23b3b', lane: '#f7e8b0', prop: 'palm',
    sections: [
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.none, 0],
      [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.easy, 12],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, 28],
      [LENGTH.long, LENGTH.long, LENGTH.long, CURVE.none, -18],
      [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.hard, 8],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, 34],
      [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.hard, -26],
      [LENGTH.long, LENGTH.medium, LENGTH.long, CURVE.easy, 0],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, 16],
      [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.medium, -34],
      [LENGTH.medium, LENGTH.long, LENGTH.medium, CURVE.none, 0],
    ],
  },
  {
    id: 'canyon', name: 'Neon Canyon Run', laps: 3,
    blurb: 'Tight S-bends between glowing mesas; drift or go home.',
    sky: ['#0d1030', '#33205e', '#8a2f63', '#ff7a59'], sun: '#ffe9b0',
    hills: '#3a1c4e', hillsFar: '#52255c',
    groundA: '#8a4a34', groundB: '#7d4230', roadA: '#3f4257', roadB: '#393d50',
    kerbA: '#27e0d4', kerbB: '#f4f1e6', lane: '#ffd166', prop: 'cactus',
    sections: [
      [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.medium, 6],
      [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.hard, 20],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.none, -10],
      [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.hard, 30],
      [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.medium, -22],
      [LENGTH.long, LENGTH.long, LENGTH.long, CURVE.easy, 0],
      [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.hard, 14],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, -30],
      [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.hard, 10],
      [LENGTH.long, LENGTH.medium, LENGTH.long, CURVE.none, 0],
    ],
  },
  {
    id: 'pine', name: 'Pine Peak Climb', laps: 3,
    blurb: 'A mountain climb, a blind crest, then the long fall to the finish.',
    sky: ['#12224d', '#2c4a7c', '#7fb2c9', '#ffe3ae'], sun: '#fff3cf',
    hills: '#1d3a3a', hillsFar: '#2a4f4a',
    groundA: '#256b46', groundB: '#205f3e', roadA: '#50545f', roadB: '#484c57',
    kerbA: '#f4f1e6', kerbB: '#2e9e5b', lane: '#ffffff', prop: 'pine',
    sections: [
      [LENGTH.long, LENGTH.long, LENGTH.long, CURVE.easy, 44],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, 30],
      [LENGTH.short, LENGTH.short, LENGTH.short, CURVE.hard, -8],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.none, -46],
      [LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.hard, -12],
      [LENGTH.long, LENGTH.long, LENGTH.long, CURVE.medium, 18],
      [LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, -28],
      [LENGTH.long, LENGTH.medium, LENGTH.long, CURVE.none, 0],
    ],
  },
];

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
const lastY = (segs) => (segs.length === 0 ? 0 : segs[segs.length - 1].p2.world.y);

// buildTrack(def, rng) -> { segments, trackLength, gates, boxes }
export function buildTrack(def, rng) {
  const segments = [];
  const addSegment = (curve, y) => {
    const n = segments.length;
    segments.push({
      index: n, curve,
      p1: { world: { y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [], boxes: [], slicks: [], cars: [],
      colour: Math.floor(n / RUMBLE) % 2,
      fog: 0, clip: 0, looped: false, checkpoint: -1,
    });
  };
  const addRoad = (enter, hold, leave, curve, y) => {
    const startY = lastY(segments);
    const endY = startY + y * SEG_LEN;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  };

  for (const s of def.sections) addRoad(s[0], s[1], s[2], s[3], s[4]);
  // Close the loop: a final straight that eases the height back to zero.
  const drop = -lastY(segments) / SEG_LEN;
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, 0, drop);

  const N = segments.length;
  // Start/finish straight is painted as chequered tarmac for 6 segments.
  for (let n = 0; n < 6; n++) segments[n].colour = 2;
  segments[2].isFinish = true;

  // Four checkpoint gates around the loop; a lap only counts in order.
  const gates = [0, Math.floor(N * 0.25), Math.floor(N * 0.5), Math.floor(N * 0.75)];
  gates.forEach((g, i) => { segments[g].checkpoint = i; });

  // Item boxes: rows of three, every ~90 segments, never on the grid.
  const boxes = [];
  for (let n = 70; n < N - 20; n += 88) {
    for (const off of [-0.55, 0, 0.55]) {
      const box = { segment: n, offset: off, taken: 0 };
      segments[n].boxes.push(box); boxes.push(box);
    }
  }

  // Roadside dressing: props both sides, billboards on the straights,
  // grandstands and balloons near the finish.
  for (let n = 10; n < N; n += 2) {
    const seg = segments[n];
    if (rng() < 0.82) seg.sprites.push({ kind: def.prop, offset: -(1.6 + rng() * 2.6), scale: 0.8 + rng() * 0.7 });
    if (rng() < 0.82) seg.sprites.push({ kind: def.prop, offset: 1.6 + rng() * 2.6, scale: 0.8 + rng() * 0.7 });
    if (n % 46 === 0 && n > 80 && n < N - 80) seg.sprites.push({ kind: 'board', offset: (n % 92 === 0 ? -1 : 1) * 1.45, scale: 1, seed: Math.floor(rng() * 4) });
    if (n % 130 === 0) seg.sprites.push({ kind: 'balloon', offset: (rng() < 0.5 ? -1 : 1) * (3.4 + rng() * 2), scale: 1, seed: Math.floor(rng() * 5) });
  }
  for (const n of [N - 26, N - 14, 14, 26]) {
    if (segments[n]) segments[n].sprites.push({ kind: 'stand', offset: n < N / 2 ? 3.0 : -3.0, scale: 1.15, seed: n });
  }

  return { def, segments, trackLength: N * SEG_LEN, gates, boxes };
}

export const findSegment = (track, z) =>
  track.segments[Math.floor(z / SEG_LEN) % track.segments.length];

export const wrapZ = (track, z) => ((z % track.trackLength) + track.trackLength) % track.trackLength;

// A 2D outline of the loop for the minimap: integrate heading from curvature.
export function trackOutline(track) {
  const pts = [];
  let x = 0, y = 0, heading = -Math.PI / 2;
  for (const seg of track.segments) {
    heading += (Math.PI * 2) / track.segments.length + seg.curve * 0.0009;
    x += Math.cos(heading) * 2.2; y += Math.sin(heading) * 2.2;
    if (seg.index % 4 === 0) pts.push({ x, y, z: seg.index * SEG_LEN });
  }
  // Recentring drift so the loop closes visually.
  const dx = x / pts.length, dy = y / pts.length;
  pts.forEach((p, i) => { p.x -= dx * i; p.y -= dy * i; });
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  return { pts, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
