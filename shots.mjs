// shots.mjs — 4 entry screenshots + full-race playtest, headless Chrome/CDP.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const CHROME = '/home/hatch/.cache/puppeteer/chrome-headless-shell/linux-157.0.8103.78/chrome-headless-shell-linux64/chrome-headless-shell';
const DIR = '/home/hatch/workspace/makefun/best-kart-racer-game-20261222-1600-entry';
const BASE = 'http://127.0.0.1:8918/game/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox',
  '--remote-debugging-port=9334', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
async function target() {
  for (let i = 0; i < 40; i++) {
    try { const l = await (await fetch('http://127.0.0.1:9334/json/list')).json();
      const p = l.find((t) => t.type === 'page'); if (p) return p; } catch {}
    await sleep(400);
  } throw new Error('no CDP target');
}
const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id);
    m.error ? rej(new Error(m.error.message)) : res(m.result); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(JSON.stringify(m.params.exceptionDetails).slice(0, 300));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
};
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
async function go(url) { await send('Page.navigate', { url }); await sleep(1100); }
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  const buf = Buffer.from(r.data, 'base64');
  writeFileSync(`${DIR}/screenshots/${name}`, buf);
  console.log(name, buf.length, 'bytes');
}
for (const [name, q] of [['1-grid.jpg', 'grid'], ['2-race.jpg', 'race'], ['3-item.jpg', 'item'], ['4-finish.jpg', 'finish']]) {
  await go(`${BASE}?shot=${q}&seed=7`); await shot(name);
}
// ---- playtest: drive a whole 3-lap race through the real simulation
await go(BASE);
const result = await ev(`(() => {
  const g = window.__game, G = g.G, log = [];
  g.startRace(0);
  log.push('countdown state: ' + G.state);
  for (let i = 0; i < 240 && G.state === 'countdown'; i++) g.update(1/30);
  log.push('race started: ' + (G.state === 'race'));
  let itemsUsed = 0, maxPlace = 8, sawItem = false;
  for (let i = 0; i < 30 * 420 && G.state === 'race'; i++) {
    const p = G.player;
    // simple autopilot: hold throttle, steer to the racing line, drift hairpins
    const seg = G.track.segments[Math.floor(((p.progress % G.track.trackLength) + G.track.trackLength) % G.track.trackLength / 200)];
    const targetX = Math.max(-0.6, Math.min(0.6, -seg.curve * 0.11));
    g.setKeys({ ArrowUp: true,
      ArrowLeft: p.x > targetX + 0.06, ArrowRight: p.x < targetX - 0.06,
      ShiftLeft: Math.abs(seg.curve) >= 5 && p.speed > 6000 });
    if (p.item) { sawItem = true; g.useItem(p); itemsUsed++; }
    g.update(1/30);
    maxPlace = Math.min(maxPlace, p.place);
  }
  const s = g.summary();
  log.push('finished: ' + (G.state === 'finished') + ' place ' + s.player.place +
    ' time ' + s.player.finish.toFixed(1) + 's bestLap ' + G.player.bestLap.toFixed(1));
  log.push('items picked+used: ' + itemsUsed + ' sawItem ' + sawItem + ' best place reached ' + maxPlace);
  log.push('order: ' + s.order.join(','));
  // second circuit smoke test
  g.startRace(1);
  for (let i = 0; i < 240 && G.state === 'countdown'; i++) g.update(1/30);
  g.setKeys({ ArrowUp: true });
  for (let i = 0; i < 30 * 20; i++) g.update(1/30);
  log.push('canyon driving: progress ' + Math.round(G.player.progress) + ' speed ' + Math.round(G.player.speed));
  return log.join('\\n');
})()`);
console.log(result);
console.log('page errors:', errors.length ? errors : 'none');
chrome.kill();
process.exit(errors.length ? 1 : 0);
