// sprites.js — every picture in Comet Cup Kart GP is painted in code.
// Karts, item boxes, trees, billboards, grandstands and balloons are
// pre-rendered once to offscreen canvases, then blitted with perspective
// scale by the road renderer. No image files, nothing borrowed.

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
const rr = (g, x, y, w, h, r) => {
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
};
export const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

// One kart from behind: fat rear tyres, body shell, seat, driver with a
// striped helmet, rear wing, twin exhausts and a number roundel.
export function kartSprite(body, accent, number, lean = 0) {
  const [c, g] = canvas(240, 190);
  g.translate(120, 178); g.rotate(lean); g.translate(-120, -178);
  // shadow
  g.fillStyle = 'rgba(10,6,24,0.35)';
  g.beginPath(); g.ellipse(120, 176, 96, 13, 0, 0, Math.PI * 2); g.fill();
  // rear tyres
  for (const x of [26, 178]) {
    const grad = g.createLinearGradient(x, 0, x + 38, 0);
    grad.addColorStop(0, '#15151d'); grad.addColorStop(0.5, '#33333f'); grad.addColorStop(1, '#101018');
    g.fillStyle = grad; rr(g, x, 104, 38, 72, 12); g.fill();
    g.fillStyle = '#c8ccd8'; g.beginPath(); g.arc(x + 19, 146, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5a5e6e'; g.beginPath(); g.arc(x + 19, 146, 5, 0, Math.PI * 2); g.fill();
  }
  // front tyres peeking out
  for (const x of [52, 168]) { g.fillStyle = '#1b1b24'; rr(g, x, 96, 22, 44, 8); g.fill(); }
  // body shell
  const shell = g.createLinearGradient(0, 78, 0, 176);
  shell.addColorStop(0, shade(body, 1.25)); shell.addColorStop(0.55, body); shell.addColorStop(1, shade(body, 0.62));
  g.fillStyle = shell;
  g.beginPath();
  g.moveTo(48, 176); g.quadraticCurveTo(40, 118, 66, 102);
  g.quadraticCurveTo(88, 88, 120, 88); g.quadraticCurveTo(152, 88, 174, 102);
  g.quadraticCurveTo(200, 118, 192, 176); g.closePath(); g.fill();
  // centre stripe + side pods
  g.fillStyle = accent; rr(g, 108, 92, 24, 82, 9); g.fill();
  g.fillStyle = shade(body, 0.8); rr(g, 52, 138, 34, 30, 9); g.fill(); rr(g, 154, 138, 34, 30, 9); g.fill();
  // seat + driver torso
  g.fillStyle = '#22222e'; rr(g, 88, 62, 64, 52, 14); g.fill();
  g.fillStyle = shade(accent, 0.92); rr(g, 96, 66, 48, 44, 12); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)'; rr(g, 96, 92, 48, 7, 3); g.fill();
  // arms to the wheel
  g.strokeStyle = shade(accent, 0.85); g.lineWidth = 13; g.lineCap = 'round';
  g.beginPath(); g.moveTo(98, 80); g.lineTo(82, 104); g.moveTo(142, 80); g.lineTo(158, 104); g.stroke();
  // helmet with stripe and visor shadow
  const helm = g.createRadialGradient(106, 26, 6, 120, 44, 38);
  helm.addColorStop(0, '#ffffff'); helm.addColorStop(0.35, shade(body, 1.15)); helm.addColorStop(1, shade(body, 0.7));
  g.fillStyle = helm; g.beginPath(); g.arc(120, 44, 31, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.arc(120, 44, 31, 0, Math.PI * 2); g.clip();
  g.fillStyle = accent; g.fillRect(110, 10, 20, 70);
  g.fillStyle = 'rgba(20,16,40,0.28)'; g.fillRect(86, 58, 68, 18);
  g.restore();
  g.strokeStyle = 'rgba(15,10,30,0.35)'; g.lineWidth = 2;
  g.beginPath(); g.arc(120, 44, 31, 0, Math.PI * 2); g.stroke();
  // rear wing on struts
  g.fillStyle = '#23232f'; g.fillRect(84, 96, 7, 26); g.fillRect(149, 96, 7, 26);
  const wing = g.createLinearGradient(0, 78, 0, 100);
  wing.addColorStop(0, shade(accent, 1.2)); wing.addColorStop(1, shade(accent, 0.7));
  g.fillStyle = wing; rr(g, 52, 78, 136, 20, 8); g.fill();
  g.fillStyle = shade(accent, 0.75); rr(g, 46, 72, 14, 32, 5); g.fill(); rr(g, 180, 72, 14, 32, 5); g.fill();
  // exhausts + number roundel
  for (const x of [86, 142]) {
    g.fillStyle = '#9aa0b2'; rr(g, x, 158, 13, 14, 4); g.fill();
    g.fillStyle = '#2c2c38'; g.beginPath(); g.arc(x + 6.5, 165, 4.2, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#fffdf4'; g.beginPath(); g.arc(120, 140, 17, 0, Math.PI * 2); g.fill();
  g.strokeStyle = shade(body, 0.7); g.lineWidth = 3; g.stroke();
  g.fillStyle = '#241547'; g.font = '900 22px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(number), 120, 141);
  return c;
}

export function itemBoxSprite(t) {
  const [c, g] = canvas(120, 120);
  const bob = Math.sin(t * 3) * 5, s = 34, cx = 60, cy = 58 + bob;
  const spin = Math.cos(t * 2.4) * 0.55;
  g.fillStyle = 'rgba(255,210,90,0.30)';
  g.beginPath(); g.arc(cx, cy, 46 + Math.sin(t * 4) * 4, 0, Math.PI * 2); g.fill();
  const face = (pts, fill) => {
    g.fillStyle = fill; g.beginPath();
    pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2; g.stroke();
  };
  const dx = s * spin, dy = s * 0.42;
  face([[cx - s + dx, cy - dy], [cx + dx, cy - s], [cx + s + dx, cy - dy], [cx + dx, cy]], 'rgba(255,170,60,0.92)');
  face([[cx - s + dx, cy - dy], [cx + dx, cy], [cx + dx, cy + s], [cx - s + dx, cy + dy]], 'rgba(240,90,80,0.92)');
  face([[cx + s + dx, cy - dy], [cx + dx, cy], [cx + dx, cy + s], [cx + s + dx, cy + dy]], 'rgba(90,200,240,0.92)');
  g.fillStyle = '#fff7d6'; g.font = '900 34px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', cx + dx * 0.4, cy + 12);
  return c;
}

export function propSprite(kind, seed = 0) {
  if (kind === 'board') {
    const words = [['COMET', 'CUP'], ['TURBO', 'PEPPER'], ['DRIFT!', 'SHIFT'], ['BAY', 'GP']];
    const cols = ['#e23b3b', '#2e9e5b', '#3b6fe2', '#e28a2e'];
    const [c, g] = canvas(220, 170);
    g.fillStyle = '#3a3f52'; g.fillRect(58, 108, 12, 62); g.fillRect(150, 108, 12, 62);
    g.fillStyle = '#fffdf4'; rr(g, 8, 8, 204, 104, 12); g.fill();
    g.fillStyle = cols[seed % 4]; rr(g, 8, 8, 204, 104, 12); g.fill();
    g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = -2; i < 6; i++) { g.save(); g.translate(i * 52, 0); g.rotate(0.5); g.fillRect(0, -40, 22, 200); g.restore(); }
    g.restore();
    g.strokeStyle = '#241547'; g.lineWidth = 5; rr(g, 8, 8, 204, 104, 12); g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center';
    g.font = '900 44px system-ui, sans-serif'; g.fillText(words[seed % 4][0], 110, 56);
    g.font = '900 38px system-ui, sans-serif'; g.fillText(words[seed % 4][1], 110, 96);
    return c;
  }
  if (kind === 'stand') {
    const [c, g] = canvas(360, 220);
    g.fillStyle = '#4a3a6e'; g.fillRect(10, 196, 340, 24);
    for (let row = 0; row < 5; row++) {
      g.fillStyle = shade('#6a549e', 1 - row * 0.08);
      g.fillRect(18 + row * 7, 150 - row * 24, 324 - row * 14, 24);
      for (let i = 0; i < 34; i++) {
        const hue = (i * 47 + row * 31 + seed) % 360;
        g.fillStyle = `hsl(${hue} 75% 62%)`;
        const x = 30 + row * 7 + i * 9.2, y = 158 - row * 24;
        g.beginPath(); g.arc(x, y, 3.6, 0, Math.PI * 2); g.fill();
        g.fillRect(x - 3.4, y + 3, 6.8, 7);
      }
    }
    g.fillStyle = '#e23b3b'; rr(g, 6, 18, 348, 26, 8); g.fill();
    g.fillStyle = '#ffffff'; g.font = '900 21px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('★ COMET CUP GRANDSTAND ★', 180, 38);
    g.fillStyle = '#33255c'; g.fillRect(24, 44, 8, 30); g.fillRect(328, 44, 8, 30);
    return c;
  }
  if (kind === 'balloon') {
    const cols = ['#e23b3b', '#3b6fe2', '#2e9e5b', '#e2a63b', '#9b3be2'];
    const [c, g] = canvas(150, 230);
    const col = cols[seed % 5];
    const grad = g.createRadialGradient(58, 52, 8, 75, 78, 72);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.3, shade(col, 1.15)); grad.addColorStop(1, shade(col, 0.65));
    g.fillStyle = grad;
    g.beginPath(); g.ellipse(75, 76, 62, 70, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.ellipse(75, 76, 62, 70, 0, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(66, 0, 18, 160);
    g.restore();
    g.strokeStyle = 'rgba(30,20,50,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(52, 140); g.lineTo(64, 182); g.moveTo(98, 140); g.lineTo(86, 182); g.stroke();
    g.fillStyle = '#7a5230'; rr(g, 60, 182, 30, 24, 4); g.fill();
    g.fillStyle = '#5e3d22'; g.fillRect(60, 192, 30, 4);
    return c;
  }
  if (kind === 'cactus') {
    const [c, g] = canvas(130, 220);
    g.fillStyle = 'rgba(20,10,30,0.3)'; g.beginPath(); g.ellipse(65, 212, 44, 8, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2e8a5b';
    rr(g, 52, 26, 27, 186, 13); g.fill();
    rr(g, 14, 84, 20, 62, 10); g.fill(); rr(g, 14, 128, 44, 18, 9); g.fill();
    rr(g, 96, 60, 20, 70, 10); g.fill(); rr(g, 72, 112, 44, 18, 9); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(60, 36); g.lineTo(60, 202); g.moveTo(72, 36); g.lineTo(72, 202); g.stroke();
    g.fillStyle = '#ff7ab0'; g.beginPath(); g.arc(65, 22, 9, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffd166'; g.beginPath(); g.arc(65, 22, 4, 0, Math.PI * 2); g.fill();
    return c;
  }
  if (kind === 'pine') {
    const [c, g] = canvas(170, 260);
    g.fillStyle = 'rgba(8,20,16,0.35)'; g.beginPath(); g.ellipse(85, 250, 52, 9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5e3d22'; g.fillRect(76, 196, 18, 54);
    for (let i = 0; i < 4; i++) {
      const w = 150 - i * 30, y = 196 - i * 44;
      g.fillStyle = shade('#1e6b46', 0.85 + i * 0.13);
      g.beginPath(); g.moveTo(85 - w / 2, y); g.lineTo(85, y - 74); g.lineTo(85 + w / 2, y); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.beginPath(); g.moveTo(85 - w / 5, y - 52); g.lineTo(85, y - 74); g.lineTo(85 + w / 5, y - 52);
      g.quadraticCurveTo(85, y - 44, 85 - w / 5, y - 52); g.fill();
    }
    return c;
  }
  // palm (default, Sunset Bay)
  const [c, g] = canvas(200, 260);
  g.fillStyle = 'rgba(10,30,24,0.35)'; g.beginPath(); g.ellipse(96, 250, 56, 9, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#8a6238'; g.lineWidth = 15; g.lineCap = 'round';
  g.beginPath(); g.moveTo(92, 252); g.quadraticCurveTo(84, 160, 112, 84); g.stroke();
  g.strokeStyle = 'rgba(90,60,30,0.7)'; g.lineWidth = 3;
  for (let i = 0; i < 6; i++) { const y = 230 - i * 26; g.beginPath(); g.moveTo(88 - i, y); g.lineTo(104 - i * 0.4, y - 4); g.stroke(); }
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.95 + i * (Math.PI * 0.92 / 6);
    const ex = 112 + Math.cos(a) * 88, ey = 80 + Math.sin(a) * 46 + 34;
    g.strokeStyle = shade('#2e9e5b', 0.8 + (i % 3) * 0.16); g.lineWidth = 11;
    g.beginPath(); g.moveTo(112, 82);
    g.quadraticCurveTo(112 + Math.cos(a) * 52, 78 + Math.sin(a) * 40, ex, ey); g.stroke();
  }
  g.fillStyle = '#6e4a26';
  g.beginPath(); g.arc(102, 92, 9, 0, Math.PI * 2); g.arc(122, 94, 9, 0, Math.PI * 2); g.fill();
  return c;
}

// Item icons for the HUD slot and the standings tower.
export function itemIcon(kind) {
  const [c, g] = canvas(96, 96);
  g.translate(48, 48);
  if (kind === 'boost') {           // chili turbo
    g.rotate(0.6);
    g.fillStyle = '#e23b3b';
    g.beginPath(); g.moveTo(-8, -26); g.quadraticCurveTo(30, -14, 22, 22);
    g.quadraticCurveTo(14, 40, -16, 34); g.quadraticCurveTo(8, 16, 2, -8);
    g.quadraticCurveTo(-2, -20, -8, -26); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.ellipse(8, 2, 6, 16, 0.4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2e9e5b'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-8, -26); g.quadraticCurveTo(-16, -38, -26, -38); g.stroke();
  } else if (kind === 'shield') {   // soap bubble
    const grad = g.createRadialGradient(-14, -16, 4, 0, 0, 40);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.45, 'rgba(140,220,255,0.45)');
    grad.addColorStop(1, 'rgba(90,140,255,0.55)');
    g.fillStyle = grad; g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(200,240,255,0.95)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath(); g.ellipse(-15, -18, 10, 6, -0.7, 0, Math.PI * 2); g.fill();
  } else if (kind === 'seeker') {   // comet seeker
    g.rotate(-0.5);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['rgba(255,120,60,0.85)', 'rgba(255,180,60,0.8)', 'rgba(255,230,140,0.8)'][i];
      g.beginPath(); g.moveTo(-6, -8 + i * 8); g.lineTo(-44 - i * 4, i * 7 - 4); g.lineTo(-6, 4 + i * 7);
      g.closePath(); g.fill();
    }
    const grad = g.createRadialGradient(16, -8, 3, 18, 0, 24);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.5, '#ffd166'); grad.addColorStop(1, '#e2603f');
    g.fillStyle = grad; g.beginPath(); g.arc(18, 0, 21, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#241547';
    g.beginPath(); g.arc(24, -6, 3.4, 0, Math.PI * 2); g.arc(24, 7, 3.4, 0, Math.PI * 2); g.fill();
  } else if (kind === 'slick') {    // ink slick
    g.fillStyle = '#1c1c2e';
    g.beginPath();
    g.moveTo(-36, 14); g.quadraticCurveTo(-40, -16, -10, -14);
    g.quadraticCurveTo(2, -34, 20, -20); g.quadraticCurveTo(42, -12, 34, 14);
    g.quadraticCurveTo(16, 30, -8, 26); g.quadraticCurveTo(-28, 28, -36, 14); g.fill();
    g.fillStyle = 'rgba(160,190,255,0.55)';
    g.beginPath(); g.ellipse(-12, -4, 14, 6, -0.4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(16, 10, 9, 4, 0.3, 0, Math.PI * 2); g.fill();
  }
  return c;
}
