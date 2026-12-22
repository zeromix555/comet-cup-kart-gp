// main.js — Comet Cup Kart GP: an original pseudo-3D kart racer.
// Eight karts, three circuits, item boxes with a chili turbo, a soap-bubble
// shield, a comet seeker and an ink slick, drifting with a release boost,
// a live standings tower, a minimap, lap timing and a chequered finish you
// can cross first. Keyboard and mouse, static files, no network.
import { TRACKS, buildTrack, findSegment, wrapZ, trackOutline, SEG_LEN, ROAD_W } from './track.js';
import { kartSprite, itemBoxSprite, propSprite, itemIcon, shade } from './sprites.js';
import { KartAudio } from './audio.js';

const W = 1280, H = 800;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const audio = new KartAudio();

let seed = parseInt(params.get('seed') || '7', 10) || 7;
const rng = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const overlap = (x1, w1, x2, w2, p = 1) => { const h1 = w1 * p / 2, h2 = w2 * p / 2; return !(x1 + h1 < x2 - h2 || x1 - h1 > x2 + h2); };
const fmtTime = (t) => {
  if (!isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');

const CAM_H = 1080, CAM_DEPTH = 0.84, PLAYER_Z = CAM_H * CAM_DEPTH;
const DRAW_DIST = 150, FOG_DENSITY = 4.6;
const MAX_SPEED = SEG_LEN * 62;               // world units / second
const CENTRIFUGAL = 0.30;

const RACER_DEFS = [
  { name: 'YOU', body: '#e23b3b', accent: '#ffd166', skill: 1 },
  { name: 'MIRA', body: '#3b6fe2', accent: '#ffffff', skill: 0.965 },
  { name: 'PIP', body: '#2e9e5b', accent: '#ffe9a8', skill: 0.945 },
  { name: 'JUNO', body: '#9b3be2', accent: '#7ef0d4', skill: 0.955 },
  { name: 'OTTO', body: '#e28a2e', accent: '#3b2a6e', skill: 0.925 },
  { name: 'SABLE', body: '#2b2b3d', accent: '#ff5c8a', skill: 0.95 },
  { name: 'WREN', body: '#27b8c9', accent: '#fff3cf', skill: 0.935 },
  { name: 'BASIL', body: '#7ac74f', accent: '#e23b3b', skill: 0.915 },
];
const ITEMS = {
  boost: { label: 'CHILI TURBO' }, shield: { label: 'BUBBLE SHIELD' },
  seeker: { label: 'COMET SEEKER' }, slick: { label: 'INK SLICK' },
};
const itemIcons = Object.fromEntries(Object.keys(ITEMS).map(k => [k, itemIcon(k)]));

const G = {
  state: 'title',           // title | countdown | race | finished
  paused: false, trackIdx: 0, track: null, outline: null,
  racers: [], player: null, position: 0, skyOffset: 0, hillOffset: 0,
  raceTime: 0, countdown: 0, message: '', messageT: 0,
  particles: [], seekers: [], slicks: [], shake: 0, demoZ: 0,
  keys: {}, mouseX: null, shot: params.get('shot'), time: 0,
  propCache: new Map(), kartCache: new Map(),
};

function kartImage(r, leanBucket) {
  const key = r.name + ':' + leanBucket;
  if (!G.kartCache.has(key)) {
    G.kartCache.set(key, kartSprite(r.body, r.accent, r.number, leanBucket * 0.06));
  }
  return G.kartCache.get(key);
}
function propImage(kind, seedN) {
  const key = kind + ':' + (seedN || 0);
  if (!G.propCache.has(key)) G.propCache.set(key, propSprite(kind, seedN || 0));
  return G.propCache.get(key);
}

function setupRace(trackIdx) {
  G.trackIdx = trackIdx;
  G.track = buildTrack(TRACKS[trackIdx], rng);
  G.outline = trackOutline(G.track);
  G.seekers = []; G.slicks = []; G.particles = [];
  G.raceTime = 0; G.message = ''; G.shake = 0;
  G.racers = RACER_DEFS.map((d, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    return {
      ...d, number: i + 1, isPlayer: i === 0,
      progress: -900 - row * 780, x: col === 0 ? -0.46 : 0.46,
      speed: 0, lap: 1, nextGate: 0, item: null, roulette: 0,
      boostT: 0, shieldT: 0, spinT: 0, driftT: 0, drifting: false, driftDir: 0,
      wander: rng() * Math.PI * 2, itemTimer: 6 + rng() * 10,
      finishTime: Infinity, lapStart: 0, lastLap: Infinity, bestLap: Infinity,
      place: i + 1, steerVis: 0,
    };
  });
  // Player starts at the back of the grid: seven karts to hunt down.
  const slots = [];
  for (let row = 0; row < 4; row++) for (const col of [-0.46, 0.46])
    slots.push({ progress: -900 - row * 780, x: col });
  const order = [1, 2, 3, 4, 5, 6, 7, 0];   // rivals fill the front rows
  order.forEach((racerIdx, slotIdx) => {
    G.racers[racerIdx].progress = slots[slotIdx].progress;
    G.racers[racerIdx].x = slots[slotIdx].x;
  });
  const p = G.racers[0];
  G.player = p;
  G.position = wrapZ(G.track, p.progress - PLAYER_Z);
  updatePlaces();
}

function updatePlaces() {
  const sorted = [...G.racers].sort((a, b) =>
    (a.finishTime !== Infinity || b.finishTime !== Infinity)
      ? a.finishTime - b.finishTime || b.progress - a.progress
      : b.progress - a.progress);
  sorted.forEach((r, i) => { r.place = i + 1; });
  return sorted;
}

function say(msg, dur = 2.2) { G.message = msg; G.messageT = dur; }

function grantItem(r) {
  const back = (r.place - 1) / 7;                    // comebacks live at the back
  const roll = rng();
  r.item = roll < 0.30 + back * 0.25 ? 'boost'
    : roll < 0.55 ? 'seeker'
    : roll < 0.80 ? 'shield' : 'slick';
  if (r.isPlayer) say(ITEMS[r.item].label + ' — SPACE!', 1.6);
}

function useItem(r) {
  if (!r.item || r.spinT > 0) return;
  const item = r.item; r.item = null;
  if (item === 'boost') { r.boostT = 2.6; if (r.isPlayer) audio.boost(); }
  if (item === 'shield') { r.shieldT = 8; if (r.isPlayer) audio.shield(); }
  if (item === 'seeker') {
    const ahead = G.racers.filter(o => o !== r && o.progress > r.progress + 200)
      .sort((a, b) => a.progress - b.progress)[0];
    G.seekers.push({ progress: r.progress + 500, x: r.x, owner: r, target: ahead || null, life: 9 });
    if (r.isPlayer) audio.launch();
  }
  if (item === 'slick') {
    G.slicks.push({ z: wrapZ(G.track, r.progress - 420), x: r.x, owner: r, age: 0 });
    if (r.isPlayer) audio.click();
  }
}

function spinOut(r, byPlayer) {
  if (r.shieldT > 0) { r.shieldT = 0; burst(r, '#9fe8ff', 16); return; }
  r.spinT = 1.5; r.boostT = 0;
  burst(r, '#ffd166', 18);
  if (r.isPlayer) { audio.hit(); G.shake = 10; say('SPUN OUT!', 1.4); }
  else if (byPlayer) say(r.name + ' SPUN!', 1.4);
}

function burst(r, colour, n) {
  // Screen-space sparkle near a racer we can roughly place; for the player
  // it is exact, for rivals it is a celebratory puff at their screen spot.
  const pos = r.isPlayer ? { x: W / 2, y: H - 190 } : (r.screenPos || { x: W / 2, y: H / 2 });
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = 60 + rng() * 260;
    G.particles.push({
      x: pos.x, y: pos.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90,
      life: 0.5 + rng() * 0.6, t: 0, colour, size: 3 + rng() * 5, grav: 420,
    });
  }
}
function confetti() {
  const cols = ['#e23b3b', '#ffd166', '#2e9e5b', '#3b6fe2', '#ff5c8a', '#7ef0d4'];
  for (let i = 0; i < 220; i++) {
    G.particles.push({
      x: rng() * W, y: -30 - rng() * 320, vx: (rng() - 0.5) * 130,
      vy: 90 + rng() * 190, life: 2.6 + rng() * 1.6, t: 0,
      colour: cols[i % cols.length], size: 5 + rng() * 6, grav: 60, spin: rng() * 9,
    });
  }
}

// ---------- simulation ----------
function stepRacer(r, dt) {
  const track = G.track, laps = track.def.laps;
  const seg = findSegment(track, wrapZ(track, r.progress));
  const speedFrac = r.speed / MAX_SPEED;

  if (!r.isPlayer) {
    // Rival brain: racing line from curvature, gentle wander, curve braking,
    // mild rubber-banding so the pack stays a race, occasional item use.
    const ahead = findSegment(track, wrapZ(track, r.progress + 2600));
    const lineX = clamp(-ahead.curve * 0.11, -0.62, 0.62) + Math.sin(G.raceTime * 0.35 + r.wander) * 0.22;
    r.x += clamp(lineX - r.x, -dt * 0.85, dt * 0.85);
    const gap = r.progress - G.player.progress;
    const rubber = clamp(1 - gap / 90000, 0.94, 1.045);
    let target = MAX_SPEED * (0.845 + r.skill * 0.115) * rubber;
    target *= 1 - Math.min(0.34, Math.abs(ahead.curve) * 0.045);
    if (r.boostT > 0) target = MAX_SPEED * 1.32;
    if (r.spinT > 0) target = MAX_SPEED * 0.16;
    r.speed += clamp(target - r.speed, -MAX_SPEED * dt * 0.55, MAX_SPEED * dt * 0.30);
    r.steerVis = clamp((lineX - r.x) * 2, -1, 1);
    r.itemTimer -= dt;
    if (r.itemTimer <= 0) {
      r.itemTimer = 9 + rng() * 12;
      if (!r.item && rng() < 0.8) grantItem(r);
      if (r.item) useItem(r);
    }
  }

  r.boostT = Math.max(0, r.boostT - dt);
  r.shieldT = Math.max(0, r.shieldT - dt);
  r.spinT = Math.max(0, r.spinT - dt);
  if (r.roulette > 0) {
    r.roulette -= dt;
    if (r.isPlayer && Math.random() < 0.5) audio.roulette();
    if (r.roulette <= 0) grantItem(r);
  }
  r.progress += r.speed * dt;

  // Checkpoint gates in order, then the lap itself.
  if (seg.checkpoint === r.nextGate) r.nextGate = (r.nextGate + 1) % 4;
  const lapNow = clamp(Math.floor(r.progress / track.trackLength) + 1, 1, laps);
  if (lapNow > r.lap) {
    r.lap = lapNow;
    const lapTime = G.raceTime - r.lapStart;
    r.lastLap = lapTime; r.bestLap = Math.min(r.bestLap, lapTime); r.lapStart = G.raceTime;
    if (r.isPlayer) {
      audio.lap(lapNow === laps);
      say(lapNow === laps ? 'FINAL LAP!' : `LAP ${lapNow} — ${fmtTime(lapTime)}`, 2.4);
    }
  }
  if (r.finishTime === Infinity && r.progress >= laps * track.trackLength) {
    r.finishTime = G.raceTime;
    if (r.isPlayer) finishRace();
  }

  // Item boxes and ink slicks on this segment.
  for (const box of seg.boxes) {
    if (box.taken <= 0 && !r.item && r.roulette <= 0 && Math.abs(box.offset - r.x) < 0.38 && r.speed > MAX_SPEED * 0.2) {
      box.taken = 6;
      r.roulette = 0.9;
      if (r.isPlayer) audio.pickup();
    }
  }
  for (const slick of G.slicks) {
    if (slick.owner !== r && slick.age > 0.8 && r.spinT <= 0) {
      let dz = Math.abs(wrapZ(track, r.progress) - slick.z);
      dz = Math.min(dz, track.trackLength - dz);
      if (dz < 260 && Math.abs(slick.x - r.x) < 0.4) {
        slick.age = -999; spinOut(r, slick.owner.isPlayer);
      }
    }
  }
  void speedFrac;
}

function stepPlayer(dt) {
  const r = G.player, track = G.track;
  const seg = findSegment(track, wrapZ(track, r.progress));
  const speedFrac = r.speed / MAX_SPEED;
  const left = G.keys.ArrowLeft || G.keys.KeyA;
  const right = G.keys.ArrowRight || G.keys.KeyD;
  const up = G.keys.ArrowUp || G.keys.KeyW;
  const down = G.keys.ArrowDown || G.keys.KeyS;
  const driftKey = G.keys.ShiftLeft || G.keys.ShiftRight;
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (steer === 0 && G.mouseX !== null && G.mouseSteer) {
    steer = clamp((G.mouseX - W / 2) / 320, -1, 1);
    if (Math.abs(steer) < 0.08) steer = 0;
  }
  r.steerVis = lerp(r.steerVis, steer, Math.min(1, dt * 9));

  const wasDrifting = r.drifting;
  r.drifting = driftKey && steer !== 0 && speedFrac > 0.42 && r.spinT <= 0;
  if (r.drifting) { r.driftDir = Math.sign(steer); r.driftT += dt; }
  if (wasDrifting && !r.drifting) {
    if (r.driftT > 0.75) { r.boostT = Math.max(r.boostT, 0.9 + Math.min(0.9, r.driftT * 0.4)); audio.boost(); say('DRIFT BOOST!', 0.9); }
    r.driftT = 0;
  }

  const dx = dt * (r.drifting ? 2.9 : 2.15) * Math.min(1, speedFrac * 1.6 + 0.12);
  if (r.spinT <= 0) r.x += steer * dx;
  r.x -= dx * speedFrac * seg.curve * CENTRIFUGAL * (r.drifting ? 0.45 : 1);
  r.x = clamp(r.x, -2.3, 2.3);

  const cap = r.boostT > 0 ? MAX_SPEED * 1.42 : MAX_SPEED;
  if (r.spinT > 0) r.speed += clamp(MAX_SPEED * 0.14 - r.speed, -MAX_SPEED * dt * 1.4, MAX_SPEED * dt);
  else if (up || G.autoAccel) r.speed += (cap - r.speed) * Math.min(1, dt * (r.boostT > 0 ? 1.5 : 0.62));
  else if (down) r.speed -= MAX_SPEED * dt * 1.15;
  else r.speed -= MAX_SPEED * dt * 0.16;
  if (Math.abs(r.x) > 1 && r.speed > MAX_SPEED * 0.34) {
    r.speed -= MAX_SPEED * dt * 0.85;                       // grass is slow
    if (Math.random() < 0.6) spawnDirt();
  }
  r.speed = clamp(r.speed, -MAX_SPEED * 0.16, MAX_SPEED * 1.45);

  // Kart-to-kart contact: a nudge, or a spin if you arrive boosted/shielded.
  for (const o of G.racers) {
    if (o === r) continue;
    const dz = o.progress - r.progress;
    if (Math.abs(dz) < 430 && overlap(r.x, 0.52, o.x, 0.52, 0.92)) {
      if ((r.boostT > 0 || r.shieldT > 0) && o.spinT <= 0 && dz > 0) spinOut(o, true);
      else if (o.boostT > 0 && dz < 0 && r.spinT <= 0) spinOut(r, false);
      else {
        r.speed = Math.min(r.speed, o.speed * 0.94 + MAX_SPEED * 0.05);
        r.x += (r.x < o.x ? -1 : 1) * dt * 1.5;
        o.x += (o.x < r.x ? -1 : 1) * dt * 0.7;
        if (Math.random() < 0.25) audio.bump();
      }
    }
  }
  if (r.drifting && Math.random() < 0.85) spawnSparks(r.driftT);
  if (r.boostT > 0) spawnFlames();
  audio.setEngine(clamp(speedFrac, 0, 1.4) / 1.4, r.drifting, r.boostT > 0);
}

function spawnSparks(charge) {
  const colour = charge > 1.4 ? '#ff5c8a' : charge > 0.75 ? '#ffb35c' : '#9fe8ff';
  for (const side of [-1, 1]) {
    G.particles.push({
      x: W / 2 + side * 92, y: H - 96, vx: side * (120 + rng() * 220),
      vy: -40 - rng() * 130, life: 0.35 + rng() * 0.3, t: 0, colour,
      size: 3 + rng() * 4, grav: 500,
    });
  }
}
function spawnFlames() {
  for (const side of [-1, 1]) {
    G.particles.push({
      x: W / 2 + side * 52, y: H - 92, vx: side * (20 + rng() * 60),
      vy: 260 + rng() * 320, life: 0.22 + rng() * 0.2, t: 0,
      colour: rng() < 0.5 ? '#ffb35c' : '#ff7a3c', size: 9 + rng() * 13, grav: -160,
    });
  }
}
function spawnDirt() {
  G.particles.push({
    x: W / 2 + (rng() - 0.5) * 200, y: H - 84, vx: (rng() - 0.5) * 260,
    vy: -120 - rng() * 220, life: 0.5, t: 0, colour: '#8a6238', size: 4 + rng() * 6, grav: 640,
  });
}

function stepSeekers(dt) {
  for (const s of G.seekers) {
    s.life -= dt;
    s.progress += MAX_SPEED * 1.55 * dt;
    if (s.target) s.x += clamp(s.target.x - s.x, -dt * 2.4, dt * 2.4);
    if (s.target && s.progress >= s.target.progress - 160) {
      spinOut(s.target, s.owner.isPlayer);
      s.life = 0;
    }
    if (Math.random() < 0.8) {
      const pos = screenPosOf(s.progress, s.x);
      if (pos) G.particles.push({
        x: pos.x, y: pos.y, vx: (rng() - 0.5) * 60, vy: 40 + rng() * 80,
        life: 0.4, t: 0, colour: '#ffb35c', size: 4 + rng() * 5, grav: 0,
      });
    }
  }
  G.seekers = G.seekers.filter(s => s.life > 0);
  for (const slick of G.slicks) slick.age += dt;
  G.slicks = G.slicks.filter(s => s.age > -100 && s.age < 26);
  for (const box of G.track.boxes) if (box.taken > 0) box.taken -= dt;
}

function finishRace() {
  updatePlaces();
  G.state = 'finished';
  audio.fanfare(); audio.stopEngine();
  confetti();
  say(G.player.place === 1 ? 'YOU WIN THE COMET CUP!' : `FINISH — ${ordinal(G.player.place)}`, 4);
}

function update(dt) {
  G.time += dt;
  if (G.messageT > 0) G.messageT -= dt;
  for (const p of G.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 0) * dt;
  }
  G.particles = G.particles.filter(p => p.t < p.life);
  G.shake = Math.max(0, G.shake - dt * 26);

  if (G.state === 'title') {
    G.demoZ = wrapZ(G.track, G.demoZ + MAX_SPEED * 0.52 * dt);
    G.position = G.demoZ;
    for (const r of G.racers) {
      r.progress += MAX_SPEED * (0.5 + r.skill * 0.06) * dt;
      if (r.progress - G.demoZ > G.track.trackLength * 0.6) r.progress -= G.track.trackLength * 0.6;
    }
    return;
  }
  if (G.paused) return;
  if (G.state === 'countdown') {
    const before = Math.ceil(G.countdown);
    G.countdown -= dt;
    const after = Math.ceil(G.countdown);
    if (after !== before && after >= 0) audio.countBeep(after === 0);
    if (G.countdown <= 0) { G.state = 'race'; say('GO!', 1.1); }
    G.position = wrapZ(G.track, G.player.progress - PLAYER_Z - 1500);
    return;
  }
  if (G.state === 'race' || G.state === 'finished') {
    if (G.state === 'race') G.raceTime += dt;
    stepPlayer(dt);
    for (const r of G.racers) stepRacer(r, dt);
    stepSeekers(dt);
    updatePlaces();
    const seg = findSegment(G.track, wrapZ(G.track, G.player.progress));
    G.skyOffset = (G.skyOffset + seg.curve * (G.player.speed / MAX_SPEED) * dt * 0.012) % 1;
    G.hillOffset = (G.hillOffset + seg.curve * (G.player.speed / MAX_SPEED) * dt * 0.05) % 1;
    G.position = wrapZ(G.track, G.player.progress - PLAYER_Z);
    if (G.state === 'finished' && Math.random() < dt * 0.7) confetti();
  }
}

// ---------- rendering ----------
function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}
function polygon(x1, y1, x2, y2, x3, y3, x4, y4, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}
function renderSegment(seg, def) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const c = seg.colour;
  ctx.fillStyle = c === 2 ? def.groundA : (c ? def.groundB : def.groundA);
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  const r1 = p1.w * 0.085, r2 = p2.w * 0.085;
  polygon(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y,
    c === 2 ? '#f4f1e6' : (c ? def.kerbB : def.kerbA));
  polygon(p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y,
    c === 2 ? '#f4f1e6' : (c ? def.kerbB : def.kerbA));
  if (c === 2) {
    // chequered start/finish tarmac
    const cols = 8;
    for (let i = 0; i < cols; i++) {
      const a1 = p1.x - p1.w + (2 * p1.w * i) / cols, a2 = p1.x - p1.w + (2 * p1.w * (i + 1)) / cols;
      const b1 = p2.x - p2.w + (2 * p2.w * i) / cols, b2 = p2.x - p2.w + (2 * p2.w * (i + 1)) / cols;
      polygon(a1, p1.y, a2, p1.y, b2, p2.y, b1, p2.y, (i + seg.index) % 2 ? '#23232f' : '#f7f4ea');
    }
    return;
  }
  polygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
    c ? def.roadB : def.roadA);
  if (c === 0) {
    const l1 = p1.w * 0.028, l2 = p2.w * 0.028;
    for (const f of [-1 / 3, 1 / 3]) {
      polygon(p1.x + p1.w * f - l1, p1.y, p1.x + p1.w * f + l1, p1.y,
        p2.x + p2.w * f + l2, p2.y, p2.x + p2.w * f - l2, p2.y, def.lane);
    }
  }
}
function drawSprite(img, scale, destX, destY, widthFrac, clipY) {
  // widthFrac is a fraction of the road half-width on screen
  const destW = widthFrac * scale * ROAD_W * W / 2;
  const destH = destW * img.height / img.width;
  const x = destX - destW / 2, y = destY - destH;
  const clipH = clipY ? Math.max(0, y + destH - clipY) : 0;
  if (clipH >= destH) return;
  ctx.drawImage(img, 0, 0, img.width, img.height * (1 - clipH / destH), x, y, destW, destH - clipH);
}
function screenPosOf(progress, xOff) {
  const track = G.track;
  let dz = wrapZ(track, progress) - G.position;
  if (dz < -track.trackLength / 2) dz += track.trackLength;
  if (dz < PLAYER_Z * 0.4 || dz > DRAW_DIST * SEG_LEN) return null;
  const seg = findSegment(track, wrapZ(track, progress));
  const scale = CAM_DEPTH / dz;
  const camX = G.player.x * ROAD_W;
  const baseSeg = findSegment(track, G.position);
  const pct = (G.position % SEG_LEN) / SEG_LEN;
  const playerY = lerp(baseSeg.p1.world.y, baseSeg.p2.world.y, pct);
  return {
    x: W / 2 + scale * (xOff * ROAD_W - camX) * W / 2,
    y: H / 2 - scale * (seg.p1.world.y - (playerY + CAM_H)) * H / 2,
    scale,
  };
}

function renderSky(def) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  def.sky.forEach((c, i) => grad.addColorStop(i / (def.sky.length - 1), c));
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // sun with a halo
  const sunX = W * 0.72 - G.skyOffset * 240, sunY = H * 0.30;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255,230,170,0.95)'); halo.addColorStop(0.25, 'rgba(255,190,110,0.45)');
  halo.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = halo; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = def.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 46, 0, Math.PI * 2); ctx.fill();
  // clouds drifting with the sky layer
  ctx.fillStyle = 'rgba(255,235,225,0.55)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 331 - G.skyOffset * W * 1.4) % (W + 360) + W + 360) % (W + 360) - 180;
    const cy = 52 + (i % 3) * 44;
    for (const [ox, oy, r] of [[0, 0, 34], [38, 6, 26], [-38, 8, 24], [12, -12, 24]]) {
      ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, r * 1.7, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  // two parallax hill ranges
  for (const [colour, base, amp, off] of [[def.hillsFar, H * 0.52, 66, G.hillOffset * 0.5], [def.hills, H * 0.585, 92, G.hillOffset]]) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 32) {
      const t = x / W + off;
      const y = base - Math.abs(Math.sin(t * 9.2) * amp + Math.sin(t * 23.7) * amp * 0.32);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * 0.62); ctx.closePath(); ctx.fill();
  }
}

function renderGantry(seg) {
  const p = seg.p1.screen, scale = seg.p1.screen.scale;
  const halfW = p.w * 1.28, postW = Math.max(3, p.w * 0.07);
  const topY = p.y - scale * 3400 * H / 2 * 0.62;
  ctx.fillStyle = '#2c2350';
  ctx.fillRect(p.x - halfW - postW, topY, postW, p.y - topY);
  ctx.fillRect(p.x + halfW, topY, postW, p.y - topY);
  const bh = Math.max(10, (p.y - topY) * 0.30);
  ctx.fillStyle = '#e23b3b'; ctx.fillRect(p.x - halfW - postW, topY, halfW * 2 + postW * 2, bh);
  // chequer strip under the banner
  const sq = bh * 0.42, n = Math.max(6, Math.floor((halfW * 2) / sq));
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? '#23232f' : '#f7f4ea';
    ctx.fillRect(p.x - halfW + i * sq, topY + bh, sq, sq * 0.8);
  }
  if (bh > 26) {
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${bh * 0.62}px system-ui, sans-serif`;
    ctx.fillText('★ COMET CUP ★', p.x, topY + bh / 2 + 1);
  }
}

function renderWorld() {
  const track = G.track, def = track.def;
  renderSky(def);
  const baseSeg = findSegment(track, G.position);
  const basePct = (G.position % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(track, wrapZ(track, G.player.progress));
  const playerPct = (wrapZ(track, G.player.progress) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  const maxY = H;
  let x = 0, dx = -(baseSeg.curve * basePct);
  const camX = G.player.x * ROAD_W;
  const boxImg = itemBoxSprite(G.time);

  // place racers / seekers into segments for this frame
  for (const seg of track.segments) seg.cars.length = 0;
  for (const r of G.racers) {
    if (r.isPlayer && G.state !== 'title') continue;
    findSegment(track, wrapZ(track, r.progress)).cars.push(r);
  }

  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.segments.length];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.exp(-FOG_DENSITY * Math.pow(n / DRAW_DIST, 2) * 2.2);
    seg.clip = maxY;
    const camZ = G.position - (seg.looped ? track.trackLength : 0);
    project(seg.p1, camX - x, playerY + CAM_H, camZ);
    project(seg.p2, camX - x - dx, playerY + CAM_H, camZ);
    x += dx; dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    drawn.push(seg);
  }
  let clipY = H;
  for (const seg of drawn) {           // near to far: clip against nearer road
    seg.clip = clipY;
    clipY = Math.min(clipY, seg.p1.screen.y);
  }
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    renderSegment(seg, def);
    if (seg.fog < 0.98) {
      ctx.fillStyle = `rgba(66,38,92,${(1 - seg.fog) * 0.55})`;
      ctx.fillRect(0, seg.p2.screen.y, W, seg.p1.screen.y - seg.p2.screen.y);
    }
  }
  // sprites, boxes, slicks, karts: far to near
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    const scale = seg.p1.screen.scale;
    for (const spr of seg.sprites) {
      const img = propImage(spr.kind, spr.seed);
      const destX = seg.p1.screen.x + scale * spr.offset * ROAD_W * W / 2;
      const widthFrac = (spr.kind === 'stand' ? 1.65 : spr.kind === 'board' ? 1.0 : spr.kind === 'balloon' ? 0.85 : 0.62) * spr.scale;
      drawSprite(img, scale, destX, seg.p1.screen.y, widthFrac, seg.clip);
    }
    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      const destX = seg.p1.screen.x + scale * box.offset * ROAD_W * W / 2;
      drawSprite(boxImg, scale, destX, seg.p1.screen.y - scale * 700 * H / 2, 0.34, seg.clip);
    }
    for (const slick of G.slicks) {
      if (Math.floor(slick.z / SEG_LEN) !== seg.index) continue;
      const destX = seg.p1.screen.x + scale * slick.x * ROAD_W * W / 2;
      const wpx = scale * ROAD_W * W / 2 * 0.55, hpx = wpx * 0.20;
      ctx.fillStyle = 'rgba(18,16,34,0.88)';
      ctx.beginPath(); ctx.ellipse(destX, seg.p1.screen.y, wpx / 2, Math.max(2, hpx / 2), 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(160,190,255,0.5)';
      ctx.beginPath(); ctx.ellipse(destX - wpx * 0.14, seg.p1.screen.y - hpx * 0.12, wpx * 0.16, Math.max(1, hpx * 0.14), -0.3, 0, Math.PI * 2); ctx.fill();
    }
    if (seg.isFinish) renderGantry(seg);
    for (const r of seg.cars) {
      const pct = (wrapZ(track, r.progress) % SEG_LEN) / SEG_LEN;
      const destX = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) +
        scale * r.x * ROAD_W * W / 2;
      const destY = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      r.screenPos = { x: destX, y: destY - 60 * scale * 60 };
      const lean = clamp(Math.round(r.steerVis * 2), -2, 2);
      const img = kartImage(r, lean);
      if (r.spinT > 0) {
        const wpx = 0.36 * scale * ROAD_W * W / 2;
        ctx.save(); ctx.translate(destX, destY - wpx * 0.4);
        ctx.rotate(Math.sin(G.time * 16) * 0.9);
        ctx.drawImage(img, -wpx / 2, -wpx * 0.4, wpx, wpx * img.height / img.width);
        ctx.restore();
      } else {
        drawSprite(img, scale, destX, destY, 0.36, seg.clip);
      }
      if (r.shieldT > 0) {
        const wpx = 0.36 * scale * ROAD_W * W / 2;
        ctx.strokeStyle = 'rgba(160,230,255,0.85)'; ctx.lineWidth = Math.max(1.5, wpx * 0.03);
        ctx.fillStyle = 'rgba(140,220,255,0.20)';
        ctx.beginPath(); ctx.ellipse(destX, destY - wpx * 0.42, wpx * 0.62, wpx * 0.52, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      // name plate when close enough to read
      const wpx = 0.36 * scale * ROAD_W * W / 2;
      if (wpx > 54) {
        ctx.font = `800 ${Math.min(19, wpx * 0.16)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        const label = `${r.place} ${r.name}`;
        const tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(20,12,44,0.62)';
        roundRect(destX - tw / 2, destY - wpx * 0.92 - 24, tw, 22, 7); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle';
        ctx.fillText(label, destX, destY - wpx * 0.92 - 12);
      }
    }
  }
  // seekers in flight
  for (const s of G.seekers) {
    const pos = screenPosOf(s.progress, s.x);
    if (!pos) continue;
    const size = clamp(pos.scale * 95000, 18, 112);
    ctx.drawImage(itemIcons.seeker, pos.x - size / 2, pos.y - size - 26, size, size);
  }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(x, y, w, h, alpha = 0.58) {
  ctx.fillStyle = `rgba(22,13,48,${alpha})`;
  roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(str, x, y, size, colour = '#ffffff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(16,8,36,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = colour; ctx.fillText(str, x, y);
}

function renderPlayerKart() {
  const r = G.player;
  const bounce = Math.abs(r.speed) > 100 ? Math.sin(G.time * 26) * 2.2 * Math.min(1, Math.abs(r.speed) / MAX_SPEED) : 0;
  const offroad = Math.abs(r.x) > 1 && Math.abs(r.speed) > MAX_SPEED * 0.2;
  const shakeY = offroad ? (Math.random() - 0.5) * 7 : 0;
  const wpx = 318, hpx = wpx * 190 / 240;
  const cx = W / 2 + r.steerVis * 26, cy = H - 66 + bounce + shakeY;
  ctx.save();
  ctx.translate(cx, cy - hpx / 2);
  if (r.spinT > 0) ctx.rotate(Math.sin(G.time * 15) * 1.05);
  else ctx.rotate(r.steerVis * 0.045 + (r.drifting ? r.driftDir * 0.16 : 0));
  const lean = clamp(Math.round(r.steerVis * 2), -2, 2);
  ctx.drawImage(kartImage(r, lean), -wpx / 2, -hpx / 2, wpx, hpx);
  ctx.restore();
  if (r.shieldT > 0) {
    ctx.strokeStyle = 'rgba(160,230,255,0.9)'; ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(140,220,255,0.16)';
    ctx.beginPath(); ctx.ellipse(cx, cy - hpx / 2, wpx * 0.60, hpx * 0.66, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(cx - wpx * 0.30, cy - hpx * 0.92, 34, 15, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  if (r.spinT > 0) {
    ctx.font = '900 30px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = G.time * 7 + i * 2.1;
      ctx.fillStyle = '#ffd166';
      ctx.fillText('★', cx + Math.cos(a) * 74, cy - hpx - 16 + Math.sin(a) * 13);
    }
  }
}

function renderMinimap() {
  const { pts, minX, maxX, minY, maxY } = G.outline;
  const bw = 196, bh = 158, bx = 26, by = H - bh - 24;
  panel(bx - 8, by - 8, bw + 16, bh + 16, 0.5);
  const sx = bw / Math.max(1, maxX - minX), sy = bh / Math.max(1, maxY - minY);
  const s = Math.min(sx, sy);
  const ox = bx + (bw - (maxX - minX) * s) / 2, oy = by + (bh - (maxY - minY) * s) / 2;
  const mapPt = (z) => {
    const zz = wrapZ(G.track, z);
    let lo = pts[0], hi = pts[pts.length - 1];
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].z <= zz) lo = pts[i];
      if (pts[i].z >= zz) { hi = pts[i]; break; }
    }
    const t = hi.z > lo.z ? (zz - lo.z) / (hi.z - lo.z) : 0;
    return { x: ox + (lerp(lo.x, hi.x, t) - minX) * s, y: oy + (lerp(lo.y, hi.y, t) - minY) * s };
  };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7;
  ctx.beginPath();
  pts.forEach((p, i) => { const x = ox + (p.x - minX) * s, y = oy + (p.y - minY) * s; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#4b4f63'; ctx.lineWidth = 4; ctx.stroke();
  const start = mapPt(0);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(start.x - 5, start.y - 5, 10, 10);
  ctx.fillStyle = '#23232f'; ctx.fillRect(start.x - 5, start.y - 5, 5, 5); ctx.fillRect(start.x, start.y, 5, 5);
  for (const r of G.racers) {
    if (r.isPlayer) continue;
    const p = mapPt(r.progress);
    ctx.fillStyle = r.body; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  const pp = mapPt(G.player.progress);
  ctx.fillStyle = '#e23b3b'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(pp.x, pp.y, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  text(G.track.def.name.toUpperCase(), bx + bw / 2, by - 20, 13, '#ffe9a8', 'center');
}

function renderHUD() {
  const r = G.player, def = G.track.def;
  // position + lap, top left
  panel(24, 22, 252, 104, 0.74);
  text(ordinal(r.place), 44, 62, 56, r.place === 1 ? '#ffd166' : '#ffffff');
  text('/ 8', 44 + ctx.measureText(ordinal(r.place)).width + 34, 78, 24, '#cbb8ff');
  text(`LAP ${r.lap}/${def.laps}`, 44, 108, 25, '#7ef0d4');
  panel(24, 136, 252, 62, 0.46);
  text(`TIME ${fmtTime(G.raceTime)}`, 40, 156, 19);
  text(`BEST ${fmtTime(r.bestLap)}`, 40, 180, 17, '#cbb8ff');
  // standings tower, top right
  const sorted = updatePlaces();
  panel(W - 252, 22, 228, 34 + sorted.length * 30, 0.74);
  text('STANDINGS', W - 138, 42, 16, '#ffe9a8', 'center');
  sorted.forEach((o, i) => {
    const y = 72 + i * 30;
    if (o.isPlayer) { ctx.fillStyle = 'rgba(255,209,102,0.28)'; roundRect(W - 244, y - 13, 212, 26, 7); ctx.fill(); }
    text(String(i + 1), W - 232, y, 18, '#cbb8ff');
    ctx.fillStyle = o.body; roundRect(W - 208, y - 8, 18, 16, 4); ctx.fill();
    text(o.name, W - 182, y, 18, o.isPlayer ? '#ffd166' : '#ffffff');
    const gap = o.isPlayer ? '' : (o.finishTime !== Infinity ? fmtTime(o.finishTime)
      : ((o.progress - r.progress) / MAX_SPEED).toFixed(1) + 's');
    if (gap) text(gap, W - 40, y, 15, '#cbb8ff', 'right', 700);
  });
  renderMinimap();
  // speedometer, bottom right
  const kmh = Math.round(Math.abs(r.speed) / MAX_SPEED * 148);
  panel(W - 252, H - 148, 228, 124, 0.52);
  const cx = W - 138, cy = H - 62, rad = 62;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  ctx.strokeStyle = r.boostT > 0 ? '#ff7a3c' : '#7ef0d4';
  ctx.beginPath();
  ctx.arc(cx, cy, rad, Math.PI * 0.85, Math.PI * 0.85 + Math.PI * 1.3 * clamp(kmh / 210, 0, 1));
  ctx.stroke();
  text(String(kmh), cx, cy - 8, 42, '#ffffff', 'center');
  text('km/h', cx, cy + 22, 15, '#cbb8ff', 'center');
  // item slot above the speedometer
  const ix = W - 252, iy = H - 268;
  panel(ix, iy, 228, 104, 0.58);
  if (r.roulette > 0) {
    const kinds = Object.keys(ITEMS);
    const k = kinds[Math.floor(G.time * 14) % kinds.length];
    ctx.drawImage(itemIcons[k], ix + 18, iy + 14, 76, 76);
    text('ROLLING…', ix + 108, iy + 52, 19, '#ffe9a8');
  } else if (r.item) {
    ctx.drawImage(itemIcons[r.item], ix + 18, iy + 14, 76, 76);
    text(ITEMS[r.item].label, ix + 104, iy + 40, 17, '#ffd166');
    text('SPACE / CLICK', ix + 104, iy + 66, 14, '#cbb8ff');
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 7]); roundRect(ix + 22, iy + 18, 68, 68, 12); ctx.stroke(); ctx.setLineDash([]);
    text('?', ix + 56, iy + 52, 34, 'rgba(255,255,255,0.5)', 'center');
    text('ITEM BOX', ix + 104, iy + 40, 17, '#cbb8ff');
    text('drive through one', ix + 104, iy + 66, 14, '#9d8fd0');
  }
  if (r.drifting) {
    const charge = clamp(r.driftT / 1.4, 0, 1);
    panel(W / 2 - 150, H - 300, 300, 40, 0.5);
    ctx.fillStyle = r.driftT > 1.4 ? '#ff5c8a' : r.driftT > 0.75 ? '#ffb35c' : '#9fe8ff';
    roundRect(W / 2 - 138, H - 288, 276 * charge, 16, 8); ctx.fill();
    text('DRIFT', W / 2, H - 312, 15, '#ffe9a8', 'center');
  }
  if (G.messageT > 0 && G.message) {
    const scale = 1 + Math.max(0, G.messageT - 1.9) * 0.7;
    ctx.save(); ctx.translate(W / 2, 128); ctx.scale(scale, scale);
    text(G.message, 0, 0, 46, '#ffd166', 'center', 900);
    ctx.restore();
  }
}

function renderCountdown() {
  const n = Math.ceil(G.countdown);
  // start lights
  panel(W / 2 - 118, 54, 236, 76, 0.66);
  for (let i = 0; i < 3; i++) {
    const on = G.countdown <= 3 - i;
    ctx.fillStyle = on ? (n === 0 ? '#2e9e5b' : '#e23b3b') : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(W / 2 - 64 + i * 64, 92, 24, 0, Math.PI * 2); ctx.fill();
    if (on) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(W / 2 - 72 + i * 64, 84, 8, 0, Math.PI * 2); ctx.fill();
    }
  }
  text(n > 0 ? String(n) : 'GO!', W / 2, 196, 92, '#ffd166', 'center', 900);
  text(`${G.track.def.name} — ${G.track.def.laps} laps, 8 karts`, W / 2, 252, 24, '#ffffff', 'center');
  text('Hold ↑ to launch. First to the chequered line wins the Comet Cup.', W / 2, 284, 19, '#cbb8ff', 'center', 700);
}

function renderTitle() {
  ctx.fillStyle = 'rgba(18,9,42,0.42)'; ctx.fillRect(0, 0, W, H);
  text('COMET CUP', W / 2, 108, 96, '#ffd166', 'center', 900);
  text('K A R T   G P', W / 2, 172, 52, '#ffffff', 'center', 900);
  text('Eight karts. Three circuits. One chequered line to cross first.', W / 2, 218, 23, '#e8ddff', 'center', 700);
  TRACKS.forEach((t, i) => {
    const x = W / 2 - 492 + i * 336, y = 262, w = 312, h = 196;
    const sel = i === G.trackIdx;
    panel(x, y, w, h, sel ? 0.82 : 0.58);
    if (sel) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; roundRect(x, y, w, h, 14); ctx.stroke(); }
    const grad = ctx.createLinearGradient(0, y + 14, 0, y + 104);
    t.sky.forEach((c, j) => grad.addColorStop(j / (t.sky.length - 1), c));
    ctx.fillStyle = grad; roundRect(x + 14, y + 14, w - 28, 88, 10); ctx.fill();
    ctx.fillStyle = t.groundA; ctx.fillRect(x + 14, y + 78, w - 28, 24);
    ctx.fillStyle = t.roadA;
    ctx.beginPath(); ctx.moveTo(x + w / 2 - 16, y + 102); ctx.lineTo(x + w / 2 - 52, y + 78);
    ctx.lineTo(x + w / 2 + 52, y + 78); ctx.lineTo(x + w / 2 + 16, y + 102); ctx.closePath(); ctx.fill();
    text(t.name, x + w / 2, y + 128, 22, sel ? '#ffd166' : '#ffffff', 'center');
    ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = '#cbb8ff'; ctx.textAlign = 'center';
    wrapText(t.blurb, x + w / 2, y + 156, w - 36, 19);
    text(`${t.laps} LAPS`, x + w / 2, y + h - 16, 14, '#7ef0d4', 'center');
  });
  text('← → choose circuit · ENTER race', W / 2, 512, 24, '#ffffff', 'center');
  panel(W / 2 - 470, 544, 940, 168, 0.55);
  const lines = [
    '↑ / W accelerate    ↓ / S brake    ← → / A D steer    SHIFT drift (release for boost)',
    'SPACE / click use item    P pause    M mute    R restart',
    'Drive through ? boxes: chili turbo, bubble shield, comet seeker, ink slick.',
    'Drift the hairpins, guard the racing line, and cross the finish first.',
  ];
  lines.forEach((l, i) => text(l, W / 2, 578 + i * 34, 20, i < 2 ? '#ffffff' : '#cbb8ff', 'center', 700));
}
function wrapText(str, x, y, maxW, lh) {
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); line = ''; yy += lh; }
    line += w + ' ';
  }
  ctx.fillText(line.trim(), x, yy);
}

function renderResults() {
  const sorted = updatePlaces();
  ctx.fillStyle = 'rgba(18,9,42,0.45)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 330, 92, 660, 560, 0.85);
  text(G.player.place === 1 ? '🏆 COMET CUP CHAMPION' : `FINISH — ${ordinal(G.player.place).toUpperCase()}`, W / 2, 146, 42, '#ffd166', 'center', 900);
  text(`${G.track.def.name} · your time ${fmtTime(G.player.finishTime)} · best lap ${fmtTime(G.player.bestLap)}`, W / 2, 188, 20, '#e8ddff', 'center', 700);
  sorted.forEach((o, i) => {
    const y = 240 + i * 44;
    if (o.isPlayer) { ctx.fillStyle = 'rgba(255,209,102,0.30)'; roundRect(W / 2 - 296, y - 19, 592, 38, 9); ctx.fill(); }
    text(ordinal(i + 1), W / 2 - 262, y, 24, i === 0 ? '#ffd166' : '#cbb8ff');
    ctx.fillStyle = o.body; roundRect(W / 2 - 196, y - 11, 26, 22, 5); ctx.fill();
    text(o.name, W / 2 - 156, y, 24, o.isPlayer ? '#ffd166' : '#ffffff');
    text(o.finishTime !== Infinity ? fmtTime(o.finishTime) : 'racing…', W / 2 + 262, y, 21, '#cbb8ff', 'right', 700);
  });
  text('R race again · T title · ENTER next circuit', W / 2, 614, 21, '#ffffff', 'center');
}

function renderParticles() {
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
    ctx.fillStyle = p.colour;
    if (p.spin) {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.t * p.spin);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function render() {
  ctx.save();
  if (G.shake > 0) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  renderWorld();
  if (G.state !== 'title') renderPlayerKart();
  renderParticles();
  ctx.restore();
  if (G.state === 'title') renderTitle();
  else {
    renderHUD();
    if (G.state === 'countdown') renderCountdown();
    if (G.state === 'finished') renderResults();
    if (G.paused) {
      ctx.fillStyle = 'rgba(18,9,42,0.55)'; ctx.fillRect(0, 0, W, H);
      text('PAUSED', W / 2, H / 2 - 30, 64, '#ffd166', 'center', 900);
      text('P resume · R restart · T title', W / 2, H / 2 + 30, 24, '#ffffff', 'center');
    }
  }
}

// ---------- flow + input ----------
function startRace(trackIdx) {
  audio.ensure();
  setupRace(trackIdx);
  G.state = 'countdown'; G.countdown = 3.4; G.paused = false;
  audio.countBeep(false);
}
function toTitle() {
  setupRace(G.trackIdx);
  G.state = 'title'; G.paused = false;
  G.demoZ = 0;
  for (const r of G.racers) { r.progress = 1400 + r.number * 620; r.x = (r.number % 3 - 1) * 0.5; }
  audio.stopEngine();
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  G.keys[e.code] = true;
  audio.ensure();
  if (e.code === 'KeyM') { audio.muted = !audio.muted; say(audio.muted ? 'MUTED' : 'SOUND ON', 1); }
  if (G.state === 'title') {
    if (e.code === 'ArrowLeft') { G.trackIdx = (G.trackIdx + TRACKS.length - 1) % TRACKS.length; setupRace(G.trackIdx); toTitleKeep(); }
    if (e.code === 'ArrowRight') { G.trackIdx = (G.trackIdx + 1) % TRACKS.length; setupRace(G.trackIdx); toTitleKeep(); }
    if (e.code === 'Enter' || e.code === 'Space') startRace(G.trackIdx);
    return;
  }
  if (e.code === 'Space' || e.code === 'KeyE') useItem(G.player);
  if (e.code === 'KeyP' || e.code === 'Escape') G.paused = !G.paused;
  if (e.code === 'KeyR') startRace(G.trackIdx);
  if (e.code === 'KeyT') toTitle();
  if (G.state === 'finished' && e.code === 'Enter') startRace((G.trackIdx + 1) % TRACKS.length);
});
window.addEventListener('keyup', (e) => { G.keys[e.code] = false; });
function toTitleKeep() {
  G.state = 'title'; G.demoZ = 0;
  for (const r of G.racers) { r.progress = 1400 + r.number * 620; r.x = (r.number % 3 - 1) * 0.5; }
}
canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  G.mouseX = (e.clientX - rect.left) / rect.width * W;
  G.mouseSteer = e.pointerType === 'mouse' && e.buttons > 0;
});
canvas.addEventListener('pointerdown', (e) => {
  audio.ensure();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) / rect.width * W;
  const my = (e.clientY - rect.top) / rect.height * H;
  if (G.state === 'title') {
    for (let i = 0; i < 3; i++) {
      const x = W / 2 - 492 + i * 336;
      if (mx >= x && mx <= x + 312 && my >= 262 && my <= 458) {
        if (i === G.trackIdx) startRace(i);
        else { G.trackIdx = i; setupRace(i); toTitleKeep(); }
        return;
      }
    }
    startRace(G.trackIdx);
    return;
  }
  if (G.state === 'finished') { startRace(G.trackIdx); return; }
  G.mouseSteer = true;
  useItem(G.player);
});
canvas.addEventListener('pointerup', () => { G.mouseSteer = false; });

// ---------- screenshot staging (real renders of the real game) ----------
function stageShot(kind) {
  setupRace(0);
  const track = G.track;
  if (kind === 'grid') {
    G.state = 'countdown'; G.countdown = 2.2;
  } else if (kind === 'race') {
    G.state = 'race'; G.raceTime = 74.6;
    const at = track.trackLength * 0.34;
    G.player.progress = at; G.player.x = -0.28; G.player.speed = MAX_SPEED * 1.18;
    G.player.boostT = 2; G.player.lap = 2; G.player.item = 'seeker';
    G.racers[1].progress = at + 1500; G.racers[1].x = 0.34;
    G.racers[2].progress = at + 2900; G.racers[2].x = -0.5;
    G.racers[3].progress = at - 1700; G.racers[3].x = 0.55;
    G.racers[4].progress = at + 4600; G.racers[4].x = 0.05;
    G.racers[5].progress = at - 3400; G.racers[5].x = -0.2;
    G.racers[6].progress = at + 6400; G.racers[6].x = -0.62;
    G.racers[7].progress = at - 5600; G.racers[7].x = 0.3;
    for (let i = 0; i < 26; i++) spawnFlames();
    say('LAP 2 — 0:38.4', 2.4);
  } else if (kind === 'item') {
    G.state = 'race'; G.raceTime = 118.2;
    const at = track.trackLength * 0.58;
    G.player.progress = at; G.player.x = 0.18; G.player.speed = MAX_SPEED * 0.96;
    G.player.shieldT = 6; G.player.lap = 3; G.player.item = 'boost';
    G.racers[1].progress = at + 2300; G.racers[1].x = -0.3;
    G.racers[2].progress = at + 5200; G.racers[2].x = 0.42;
    G.racers[3].progress = at - 1500; G.racers[3].x = -0.55;
    G.racers[4].progress = at + 8600; G.racers[4].x = 0.1;
    G.racers[5].progress = at - 3900; G.racers[5].x = 0.5;
    G.racers[6].progress = at - 7000; G.racers[6].x = -0.15;
    G.racers[7].progress = at - 9800; G.racers[7].x = 0.25;
    G.seekers.push({ progress: at + 1250, x: -0.05, owner: G.player, target: G.racers[1], life: 9 });
    G.slicks.push({ z: wrapZ(track, at + 3400), x: 0.3, owner: G.racers[2], age: 3 });
    say('FINAL LAP!', 2.4);
  } else if (kind === 'finish') {
    G.state = 'race'; G.raceTime = 161.8;
    const at = 3 * track.trackLength - 2600;
    G.player.progress = at; G.player.x = 0; G.player.speed = MAX_SPEED * 1.22;
    G.player.boostT = 1.6; G.player.lap = 3;
    G.racers[1].progress = at - 2100; G.racers[1].x = 0.48;
    G.racers[2].progress = at - 4300; G.racers[2].x = -0.5;
    G.racers[3].progress = at - 6800; G.racers[3].x = 0.2;
    G.racers[4].progress = at - 9900; G.racers[4].x = -0.3;
    G.racers[5].progress = at - 12800; G.racers[5].x = 0.55;
    G.racers[6].progress = at - 15900; G.racers[6].x = -0.1;
    G.racers[7].progress = at - 19600; G.racers[7].x = 0.35;
    confetti();
    for (let i = 0; i < 20; i++) spawnFlames();
    say('FINISH — 1st!', 3);
  }
  // A fresh item-box row just ahead, as a race in progress would have.
  if (kind === 'race' || kind === 'item') {
    const segIdx = Math.floor(wrapZ(track, G.player.progress + 2100) / SEG_LEN);
    for (const off of [-0.55, 0, 0.55]) {
      const box = { segment: segIdx, offset: off, taken: 0 };
      track.segments[segIdx].boxes.push(box); track.boxes.push(box);
    }
  }
  for (const r of G.racers) if (!r.isPlayer) r.speed = MAX_SPEED * 0.92;
  updatePlaces();
  G.position = wrapZ(track, G.player.progress - PLAYER_Z - (kind === 'grid' ? 1500 : 0));
  for (let i = 0; i < 40; i++) for (const p of G.particles) { p.t += 0.03; p.x += p.vx * 0.03; p.y += p.vy * 0.03; p.vy += (p.grav || 0) * 0.03; }
  G.particles = G.particles.filter(p => p.t < p.life);
  G.frozen = true;
}

setupRace(0);
toTitle();
if (G.shot) stageShot(G.shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!G.frozen) update(dt);
  else G.time += dt * 0.25;
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Playtest hooks: drive the real simulation headlessly.
window.__game = {
  G, startRace, toTitle, useItem, update, render,
  setKeys(k) { G.keys = { ...k }; },
  summary() {
    return {
      state: G.state, raceTime: +G.raceTime.toFixed(1),
      player: { place: G.player.place, lap: G.player.lap, item: G.player.item,
        progress: Math.round(G.player.progress), finish: G.player.finishTime },
      order: updatePlaces().map(r => r.name),
    };
  },
};
