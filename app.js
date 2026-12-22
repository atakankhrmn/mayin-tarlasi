{
'use strict';
const $ = id => document.getElementById(id);
const SIZES = {
  kolay:   { name: 'Kolay',   w: 11, h: 17, m: 24 },
  orta:    { name: 'Orta',    w: 13, h: 24, m: 52 },
  zor:     { name: 'Zor',     w: 16, h: 28, m: 86 },
  uzman:   { name: 'Uzman',   w: 20, h: 38, m: 155 },
  okyanus: { name: 'Okyanus', w: 30, h: 56, m: 340 },
  ozel:    { name: 'Özel',    w: 24, h: 40, m: 180 }
};
const MODES = {
  klasik: { name: 'Klasik',   note: 'Tek hata oyunu bitirir. Süre tutulur, acele yok.' },
  hiz:    { name: 'Hız turu', note: 'Saliseli süre. Her çeyrekte rekoruna göre farkını görürsün.' },
  can:    { name: 'Üç can',   note: 'İki mayını atlatırsın, üçüncüsü oyunu bitirir.' }
};
const calm = matchMedia('(prefers-reduced-motion:reduce)');

/* ---------- Kayıt ---------- */
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('mt.' + k)); return v === null ? d : v; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('mt.' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('mt.' + k); } catch {} }
};
/* Kayıttan okunan hiçbir şeye güvenme: yalnızca bilinen adlar ve sayılar içeri girer,
   çünkü bunların bir kısmı ekrana HTML olarak yazılıyor. */
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const whole = (v, lo, hi, d) => Number.isInteger(v) && v >= lo && v <= hi ? v : d;
const times = a => Array.isArray(a) ? a.filter(v => typeof v === 'number' && Number.isFinite(v) && v >= 0) : [];
function cleanPrefs(o) {
  o = o && typeof o === 'object' ? o : {};
  return {
    mode: has(MODES, o.mode) ? o.mode : 'klasik', size: has(SIZES, o.size) ? o.size : 'orta',
    pure: o.pure !== false, sound: o.sound !== false,
    cw: whole(o.cw, 8, 40, 24), ch: whole(o.ch, 8, 70, 40), cd: whole(o.cd, 10, 25, 19)
  };
}
function cleanRecords(o) {
  const out = {};
  for (const m in MODES) for (const z in SIZES) {
    const k = m + '.' + z, v = o && has(o, k) ? o[k] : null;
    if (!v || typeof v !== 'object') continue;
    out[k] = { t: times(v.t).sort((a, b) => a - b).slice(0, 5), played: whole(v.played, 0, 1e9, 0), won: whole(v.won, 0, 1e9, 0) };
    const p = times(v.splits); if (p.length === 4) out[k].splits = p;
  }
  return out;
}
const prefs = cleanPrefs(store.get('prefs', null));
const savePrefs = () => store.set('prefs', prefs);
let records = cleanRecords(store.get('rec', null));
// Kolay ve Orta büyüdü: eski, daha küçük haritaların süreleri yenileriyle yarışmasın.
if (store.get('boy', 1) < 2) {
  for (const k in records) if (/\.(kolay|orta)$/.test(k)) { records[k].t = []; delete records[k].splits; }
  store.set('rec', records); store.set('boy', 2);
}
const recKey = (mode, size) => mode + '.' + size;
const best = (mode, size) => { const r = records[recKey(mode, size)]; return r && r.t && r.t.length ? r.t[0] : null; };

function sizeOf(id) {
  if (id !== 'ozel') return SIZES[id];
  return { name: 'Özel', w: prefs.cw, h: prefs.ch, m: Math.round(prefs.cw * prefs.ch * prefs.cd / 100) };
}
function fmt(ms, fine) {
  const cs = Math.floor(ms / 10), s = Math.floor(cs / 100), h = Math.floor(s / 3600);
  const two = n => String(n).padStart(2, '0');
  const base = (h ? h + ':' + two(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + two(s % 60);
  return fine ? base + ',' + two(cs % 100) : base;
}
const fmtDelta = ms => (ms < 0 ? '−' : '+') + (Math.abs(ms) < 60000 ? (Math.abs(ms) / 1000).toFixed(1).replace('.', ',') : fmt(Math.abs(ms)));

/* ---------- Ses ---------- */
let ac = null;
function tone(freq, dur, type, vol, delay, slide) {
  const t = ac.currentTime + (delay || 0), o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
/* iPhone sesi ancak bir dokunuşun içinde başlatır, bu yüzden her dokunuşta denenir.
   'playback' olmazsa telefon sessizdeyken oyun da susar. */
function wakeSound() {
  if (!prefs.sound) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state !== 'running') ac.resume().catch(() => {});
  } catch {}
}
function restSound() {
  try {
    if (ac) ac.suspend().catch(() => {});
    if (navigator.audioSession) navigator.audioSession.type = 'auto';
  } catch {}
}
for (const t of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(t, wakeSound, true);
function play(what) {
  if (!prefs.sound) return;
  wakeSound();
  try {
    if (what === 'open') tone(520, .06, 'sine', .12, 0, 380);
    if (what === 'flood') [300, 380, 480].forEach((f, i) => tone(f, .12, 'sine', .1, i * .05, f * 1.3));
    if (what === 'flag') tone(760, .07, 'triangle', .13, 0, 980);
    if (what === 'unflag') tone(700, .07, 'triangle', .1, 0, 480);
    if (what === 'boom') { tone(130, .5, 'sawtooth', .22, 0, 32); tone(70, .7, 'sine', .4, 0, 28); }
    if (what === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, .28, 'triangle', .16, i * .1));
  } catch {}
}

/* ---------- Oyun durumu ---------- */
const COVER = 0, OPEN = 1, FLAG = 2, BOOM = 3;
let G = null, NB = null, num = null;
let ticking = 0, since = 0;

function blank(mode, size) {
  const z = sizeOf(size), n = z.w * z.h;
  return { mode, size, w: z.w, h: z.h, m: z.m, pure: prefs.pure, mines: null, st: new Uint8Array(n),
    opened: 0, lives: mode === 'can' ? 3 : 1, ms: 0, splits: [], over: '' };
}
function adopt(g) {
  G = g; NB = Engine.neighbours(g.w, g.h);
  num = g.mines ? count(g.mines) : null;
  fx.open = new Float64Array(g.w * g.h); fx.flag = new Float64Array(g.w * g.h); fx.until = 0;
  cursor = -1; face(faceOf(g));
}
const count = mines => Uint8Array.from(NB, a => a.reduce((s, j) => s + mines[j], 0));
const pack = g => ({ ...g, mines: Array.from(g.mines).join(''), st: Array.from(g.st).join(''), ms: elapsed() });
function unpack(o) {
  try {
    const w = whole(o.w, 8, 40, 0), h = whole(o.h, 8, 70, 0), n = w * h;
    if (!n || !has(MODES, o.mode) || !has(SIZES, o.size) || o.over) return null;
    if (!/^[01]+$/.test(o.mines) || !/^[0-3]+$/.test(o.st) || o.mines.length !== n || o.st.length !== n) return null;
    const mines = Uint8Array.from(o.mines), st = Uint8Array.from(o.st);
    // Sayılar kayıttan değil, haritanın kendisinden çıkarılır.
    let m = 0, opened = 0, booms = 0;
    for (let i = 0; i < n; i++) { m += mines[i]; opened += st[i] === OPEN; booms += st[i] === BOOM; if (mines[i] && st[i] === OPEN) return null; }
    const lives = (o.mode === 'can' ? 3 : 1) - booms;
    if (!m || lives < 1 || opened >= n - m) return null;
    return { mode: o.mode, size: o.size, w, h, m, pure: o.pure !== false, mines, st, opened, lives,
      ms: times([o.ms])[0] || 0, splits: times(o.splits).slice(0, 4), over: '' };
  } catch { return null; }
}
let saveT = 0;
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveNow, 250); }
function saveNow() {
  clearTimeout(saveT);
  if (G && G.mines) { if (G.over) store.del('game'); else store.set('game', pack(G)); }
}

/* Süre: sekme ya da telefon kilitlenince durur. */
const elapsed = () => G ? G.ms + (since ? performance.now() - since : 0) : 0;
function clockOn() {
  if (since || !G || !G.mines || G.over) return;
  since = performance.now();
  ticking = setInterval(paintTime, G.mode === 'hiz' ? 33 : 200);
}
function clockOff() {
  if (G && since) G.ms += performance.now() - since;
  since = 0; clearInterval(ticking);
}
const paintTime = () => { $('time').textContent = fmt(elapsed(), G.mode === 'hiz'); };

/* ---------- Hamleler ---------- */
function begin(i) {
  const g = Engine.generate(G.w, G.h, G.m, i, G.pure);
  G.mines = g.mines; num = count(G.mines);
  const k = recKey(G.mode, G.size), r = records[k] = records[k] || { t: [], played: 0, won: 0 };
  r.played++; store.set('rec', records);
  clockOn();
}
function reveal(list, from) {
  const now = performance.now(), queue = [], seen = new Set();
  let hits = [], n = 0;
  for (const i of list) if (G.st[i] === COVER) { queue.push([i, 0]); seen.add(i); }
  for (let q = 0; q < queue.length; q++) {
    const [i, d] = queue[q];
    if (G.mines[i]) { hits.push(i); continue; }
    G.st[i] = OPEN; G.opened++; n++;
    fx.open[i] = calm.matches ? 0 : now + Math.min(d * 22, 600);
    fx.until = Math.max(fx.until, fx.open[i] + 200);
    if (!num[i]) for (const j of NB[i]) if (G.st[j] === COVER && !seen.has(j)) { seen.add(j); queue.push([j, d + 1]); }
  }
  for (const i of hits) {
    if (G.over) break;
    G.st[i] = BOOM; G.lives--; fx.flag[i] = now; fx.until = Math.max(fx.until, now + POP + 50);
    play('boom');
    if (G.lives <= 0) return finish('lost', i);
  }
  if (!hits.length && n) play(n > 6 ? 'flood' : 'open');
  splits();
  if (G.opened === G.w * G.h - G.m) finish('won', from);
}
function dig(i) {
  if (G.over) return;
  if (!G.mines) begin(i);
  if (G.st[i] === COVER) reveal([i], i);
  else if (G.st[i] === OPEN && num[i]) {
    const known = NB[i].filter(j => G.st[j] === FLAG || G.st[j] === BOOM).length;
    const rest = NB[i].filter(j => G.st[j] === COVER);
    if (known === num[i] && rest.length) reveal(rest, i);
  }
  after();
}
function mark(i) {
  if (G.over || !G.mines) return;
  if (G.st[i] === COVER) { G.st[i] = FLAG; play('flag'); }
  else if (G.st[i] === FLAG) { G.st[i] = COVER; play('unflag'); }
  else return;
  fx.flag[i] = performance.now(); fx.until = Math.max(fx.until, fx.flag[i] + 220);
  after();
}
function act(i, swap) {
  if (i < 0 || !G || G.over) return;
  if (G.st[i] === OPEN) { if (!swap) dig(i); return; }
  if (G.st[i] === BOOM) return;
  const wantFlag = (tool === 'flag') !== swap && !!G.mines;
  if (wantFlag) mark(i); else if (G.st[i] !== FLAG) dig(i); else if (swap) mark(i);
}
function splits() {
  const safe = G.w * G.h - G.m, t = elapsed();
  while (G.splits.length < 4 && G.opened >= safe * (G.splits.length + 1) / 4) G.splits.push(t);
}
function finish(how, at) {
  clockOff();
  G.over = how;
  const z = SIZES[G.size];
  G.ranked = G.size !== 'ozel' && G.w === z.w && G.h === z.h && G.m === z.m;
  const k = recKey(G.mode, G.size), r = records[k] = records[k] || { t: [], played: 1, won: 0 };
  let old = null, first = false;
  if (how === 'won') {
    for (let i = 0; i < G.st.length; i++) if (G.mines[i] && G.st[i] === COVER) G.st[i] = FLAG;
    old = best(G.mode, G.size); first = old === null;
    r.won++;
    if (G.ranked) {
      if (first || G.ms < old) r.splits = G.splits.slice();
      r.t = [...r.t, G.ms].sort((a, b) => a - b).slice(0, 5);
    }
    play('win');
  } else {
    // Mayınlar, basılan yerden dışa doğru görünür.
    const now = performance.now(), cx = at % G.w, cy = Math.floor(at / G.w);
    for (let i = 0; i < G.st.length; i++) if (G.mines[i]) {
      const d = Math.hypot(i % G.w - cx, Math.floor(i / G.w) - cy);
      fx.open[i] = calm.matches ? 0 : now + 150 + Math.min(d * 35, 1200);
      fx.until = Math.max(fx.until, fx.open[i] + 250);
    }
  }
  G.at = how === 'lost' ? at : -1;
  store.set('rec', records);
  G.old = old; G.first = first;
}
function after() { paintHud(); saveSoon(); draw(); }

/* ---------- Üst ve alt çubuk ---------- */
let tool = 'dig';
function setTool(t) {
  tool = t;
  $('dig').setAttribute('aria-checked', t === 'dig'); $('flag').setAttribute('aria-checked', t === 'flag');
}
function paintHud() {
  let known = 0;
  for (const s of G.st) if (s === FLAG || s === BOOM) known++;
  $('left').lastElementChild.textContent = G.m - known;
  $('lives').innerHTML = G.mode === 'can' ? [2, 1, 0].map(k => `<i class="${G.lives > k ? '' : 'off'}"></i>`).join('') : '';
  $('lives').setAttribute('aria-label', G.mode === 'can' ? G.lives + ' can' : '');
  paintTime();
  $('splits').hidden = G.mode !== 'hiz';
  if (G.mode === 'hiz') {
    const pb = G.over ? G.pb : (records[recKey(G.mode, G.size)] || {}).splits;
    if (!G.over) G.pb = pb;
    $('splits').innerHTML = [0, 1, 2, 3].map(k => {
      const t = G.splits[k], p = pb && pb[k];
      if (t === undefined) return `<div><span>%${(k + 1) * 25}</span><span>${p ? fmt(p) : ''}</span></div>`;
      return `<div class="on ${p ? (t <= p ? 'fast' : 'slow') : ''}"><span>${fmt(t)}</span><b>${p ? fmtDelta(t - p) : ''}</b></div>`;
    }).join('');
  }
  $('tools').hidden = !!G.over; $('end').hidden = !G.over;
  if (G.over && !$('end').firstChild) paintEnd();
  if (!G.over) $('end').textContent = '';
}
function paintEnd() {
  const fine = G.mode === 'hiz', z = SIZES[G.size].name, won = G.over === 'won';
  const pct = Math.floor(100 * G.opened / (G.w * G.h - G.m));
  let line;
  if (won) line = !G.ranked ? `${G.w} × ${G.h}, ${G.m} mayın`
    : G.first ? 'İlk rekorun kaydedildi'
    : G.ms < G.old ? `Yeni rekor, ${fmtDelta(G.ms - G.old)} sn` : `Rekorun ${fmt(G.old, fine)}`;
  $('end').innerHTML = won
    ? `<h2>${z} temizlendi</h2><div class="score"><strong>${fmt(G.ms, fine)}</strong><span>${line}</span></div>`
    : `<div class="hit">${mineSvg(faceOf(G))}<div><h2>Mayına bastın</h2><p>Haritanın %${pct} kadarı açıldı, süre ${fmt(G.ms, fine)}</p></div></div>`;
  $('end').insertAdjacentHTML('beforeend', `<div class="go"><button class="big alt" id="toMenu">Menü</button><button class="big" id="again">${won ? 'Yeni harita' : 'Tekrar dene'}</button></div>`);
  $('toMenu').onclick = goHome; $('again').onclick = () => newGame(G.mode, G.size);
}

/* ---------- Çizim ---------- */
const cv = $('board'), cx = cv.getContext('2d');
const POP = 950; // Basılan mayının fırlama süresi (ms)
const fx = { open: new Float64Array(0), flag: new Float64Array(0), until: 0 };
const cam = { x: 0, y: 0, z: 34, vx: 0, vy: 0 };
let W = 0, H = 0, dpr = 1, frame = 0, press = -1, cursor = -1;
const LIGHT = { deep: '#12475c', tide: '#1b5a72', cover: '#3a9cc0', cover2: '#3494b8', seam: '#2880a2', edge: '#63b8d5', open: '#ffffff', shade: ['#fff', '#eef8fb', '#dff1f6', '#cfe9f1', '#c0e1ec', '#b1d9e7', '#a5d2e2', '#99cbdd', '#8dc4d8'],
  grid: '#c7dde4', flagBg: '#f3da92', pole: '#14323d', flag: '#b01e68', mine: '#14323d', boom: '#e0306f', frameA: '#fff', frameB: '#14323d',
  n: ['', '#1560b0', '#1a7338', '#c01f2a', '#5b2a91', '#8f4300', '#00686a', '#14323d', '#4c555a'] };
const DARK = { deep: '#071a23', tide: '#0b2430', cover: '#27718d', cover2: '#236a85', seam: '#18536a', edge: '#3c8ba7', open: '#0c2029', shade: ['#0c2029', '#0f2731', '#112c38', '#13323f', '#153746', '#173c4d', '#194254', '#1b475b', '#1d4c62'],
  grid: '#1c3946', flagBg: '#4a4228', pole: '#f4ecd2', flag: '#ff6fb2', mine: '#f4ecd2', boom: '#c2245f', frameA: '#cfe0e6', frameB: '#1f4351',
  n: ['', '#79bdff', '#7fdc9d', '#ff8f8b', '#cdaaff', '#f5b36e', '#5fdcd5', '#eef6f8', '#b4c1c7'] };
const media = matchMedia('(prefers-color-scheme:dark)');
const palette = () => { const t = document.documentElement.dataset.theme; return (t ? t === 'dark' : media.matches) ? DARK : LIGHT; };

function resize() {
  const r = $('stage').getBoundingClientRect();
  if (!r.width) return;
  const first = !W, dw = r.width - W, dh = r.height - H;
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  W = r.width; H = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (!first) { cam.x += dw / 2; if (G && G.h * cam.z < H) cam.y += dh / 2; }
  if (G && G.over === 'lost' && G.at >= 0) { // Alt panel açılınca basılan mayın görünür kalsın.
    const y = cam.y + (Math.floor(G.at / G.w) + .5) * cam.z;
    if (y > H - 70) cam.y -= y - (H - 70);
  }
  clamp(); render();
}
const fitZ = () => Math.min((W - 28) / G.w, (H - 28) / G.h);
function clamp() {
  if (!G) return;
  const pad = 26;
  for (const [k, view, size] of [['x', W, G.w * cam.z], ['y', H, G.h * cam.z]]) {
    if (size + 2 * 14 <= view) cam[k] = (view - size) / 2;
    else cam[k] = Math.min(pad, Math.max(view - size - pad, cam[k]));
  }
}
function zoomAt(z, px, py) {
  z = Math.min(64, Math.max(Math.min(fitZ(), 26), z));
  const k = z / cam.z;
  cam.x = px - (px - cam.x) * k; cam.y = py - (py - cam.y) * k; cam.z = z;
  clamp(); draw();
}
function home() { // Başlangıç: ene sığdır, ama parmakla vurulamayacak kadar küçültme.
  const z = (W - 28) / G.w;
  cam.z = Math.min(z < 28 ? 34 : z, 48); cam.vx = cam.vy = 0;
  cam.x = (W - G.w * cam.z) / 2; cam.y = (H - G.h * cam.z) / 2;
  clamp();
}
const draw = () => { if (!frame) frame = requestAnimationFrame(render); };

function drawFlag(c, x, y, s, grow) {
  cx.save(); cx.translate(x + s / 2, y + s / 2); cx.scale(grow, grow);
  cx.strokeStyle = c.pole; cx.lineWidth = Math.max(1.2, s * .08); cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(-s * .17, -s * .29); cx.lineTo(-s * .17, s * .3); cx.stroke();
  cx.fillStyle = c.flag; cx.beginPath(); cx.moveTo(-s * .14, -s * .3); cx.lineTo(s * .3, -s * .1); cx.lineTo(-s * .14, s * .1); cx.fill();
  cx.restore();
}
function drawMine(c, x, y, s, grow, col) {
  cx.save(); cx.translate(x + s / 2, y + s / 2); cx.scale(grow, grow);
  cx.strokeStyle = cx.fillStyle = col; cx.lineWidth = Math.max(1.2, s * .09); cx.lineCap = 'round';
  cx.beginPath();
  for (let a = 0; a < 8; a++) { const t = a * Math.PI / 4; cx.moveTo(Math.cos(t) * s * .2, Math.sin(t) * s * .2); cx.lineTo(Math.cos(t) * s * .34, Math.sin(t) * s * .34); }
  cx.stroke(); cx.beginPath(); cx.arc(0, 0, s * .23, 0, 7); cx.fill();
  cx.restore();
}
// Seçilen zorluğun mayını; resim hazır olana kadar sade simge çizilir.
function drawFace(c, x, y, z, size) {
  const img = face(faceOf(G));
  if (img) cx.drawImage(img, x + (z - size) / 2, y + (z - size) / 2, size, size);
  else drawMine(c, x, y, z, 1, '#fff');
}
function render() {
  frame = 0;
  if (!G || $('game').hidden || !W) return;
  const now = performance.now(), c = palette(), z = cam.z;
  if (cam.vx || cam.vy) {
    cam.x += cam.vx; cam.y += cam.vy; cam.vx *= .94; cam.vy *= .94;
    if (Math.hypot(cam.vx, cam.vy) < .15) cam.vx = cam.vy = 0;
    clamp();
  }
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.fillStyle = c.deep; cx.fillRect(0, 0, W, H);

  // Deniz haritalarındaki kenar cetveli: her karede bir açık, bir koyu.
  const bw = G.w * z, bh = G.h * z, t = 5;
  cx.fillStyle = c.frameA; cx.fillRect(cam.x - t - 2, cam.y - t - 2, bw + 2 * t + 4, bh + 2 * t + 4);
  cx.fillStyle = c.frameB;
  for (let i = 0; i < G.w; i += 2) { cx.fillRect(cam.x + i * z, cam.y - t - 1, z, t - 1); cx.fillRect(cam.x + i * z, cam.y + bh + 2, z, t - 1); }
  for (let i = 0; i < G.h; i += 2) { cx.fillRect(cam.x - t - 1, cam.y + i * z, t - 1, z); cx.fillRect(cam.x + bw + 2, cam.y + i * z, t - 1, z); }
  cx.fillStyle = c.grid; cx.fillRect(cam.x, cam.y, bw, bh);

  const x0 = Math.max(0, Math.floor(-cam.x / z)), x1 = Math.min(G.w - 1, Math.floor((W - cam.x) / z));
  const y0 = Math.max(0, Math.floor(-cam.y / z)), y1 = Math.min(G.h - 1, Math.floor((H - cam.y) / z));
  const near = press >= 0 && G.st[press] === OPEN && num && num[press] ? new Set(NB[press]) : null;
  const hits = [], gap = z > 18 ? 1 : .5, lost = G.over === 'lost';
  cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
  cx.font = `italic 750 ${z * .68}px "Sofia Sans Semi Condensed",-apple-system,sans-serif`;

  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
    const i = yy * G.w + xx, x = cam.x + xx * z, y = cam.y + yy * z, s = G.st[i];
    const age = now - fx.open[i];
    if (s === OPEN) {
      const v = num[i];
      cx.fillStyle = c.shade[v]; cx.fillRect(x, y, z - gap, z - gap);
      if (v && age > 40) { cx.fillStyle = c.n[v]; cx.fillText(v, x + z / 2 - z * .02, y + z * .735); }
      if (age < 180) {
        const k = age < 0 ? 1 : 1 - age / 180, q = z * k;
        cx.fillStyle = c.cover; cx.fillRect(x + (z - q) / 2, y + (z - q) / 2, q, q);
      }
      continue;
    }
    if (s === BOOM) {
      cx.fillStyle = c.boom; cx.fillRect(x, y, z - gap, z - gap);
      hits.push([i, x, y]);
      continue;
    }
    const shown = lost && G.mines[i] && age >= 0;
    if (shown && s === COVER) {
      cx.fillStyle = c.tide; cx.fillRect(x, y, z - gap, z - gap);
      drawFace(c, x, y, z, z * 1.04 * Math.min(1, .3 + age / 200));
      continue;
    }
    const down = !G.over && (i === press || (near && near.has(i) && s === COVER));
    cx.fillStyle = c.seam; cx.fillRect(x, y, z, z);
    cx.fillStyle = s === FLAG ? c.flagBg : down ? c.edge : (xx + yy) % 2 ? c.cover : c.cover2;
    cx.fillRect(x, y, z - gap, z - gap);
    if (s === COVER && !down && z > 16) { cx.fillStyle = c.edge; cx.fillRect(x, y, z - gap, Math.max(1, z * .055)); }
    if (s === FLAG) {
      drawFlag(c, x, y, z, 1 + .8 * Math.max(0, 1 - (now - fx.flag[i]) / 180));
      if (lost && !G.mines[i]) { // Yanlış işaret
        cx.strokeStyle = c.pole; cx.lineWidth = Math.max(1.5, z * .08); cx.beginPath();
        cx.moveTo(x + z * .2, y + z * .2); cx.lineTo(x + z * .8, y + z * .8); cx.moveTo(x + z * .8, y + z * .2); cx.lineTo(x + z * .2, y + z * .8); cx.stroke();
      }
    }
  }
  // Basılan mayın önce büyüyerek fırlar, sonra karesine oturur.
  for (const [i, x, y] of hits) {
    const t = calm.matches ? 1 : Math.min(1, (now - fx.flag[i]) / POP), big = Math.max(130, z * 2.5), end = z * 1.3;
    const size = t < .25 ? z * .5 + (big - z * .5) * Math.sin(t / .25 * Math.PI / 2) : t < .6 ? big : big + (end - big) * (1 - Math.pow(1 - (t - .6) / .4, 3));
    const shake = t < .6 ? Math.sin(t * 90) * 4 * (1 - t / .6) : 0;
    // Büyükken ekranın dışına taşmasın.
    const half = size / 2, X = x + z / 2, Y = y + z / 2, k = t < .6 ? 1 : 1 - (t - .6) / .4;
    const inX = Math.min(W - half - 4, Math.max(half + 4, X)), inY = Math.min(H - half - 4, Math.max(half + 4, Y));
    drawFace(c, X + (inX - X) * k + shake - z / 2, Y + (inY - Y) * k - z / 2, z, size);
  }
  if (cursor >= 0) {
    cx.strokeStyle = c.flag; cx.lineWidth = 3;
    cx.strokeRect(cam.x + cursor % G.w * z + 1, cam.y + Math.floor(cursor / G.w) * z + 1, z - 3, z - 3);
  }
  if (now < fx.until || cam.vx || cam.vy) draw();
}

/* ---------- Dokunma ---------- */
const HOLD = 260, SLOP = 9;
const fingers = new Map();
let gesture = '', holdT = 0, origin = null, pinch = null, lastMove = 0, fling = [0, 0];
const cellAt = (px, py) => {
  const x = Math.floor((px - cam.x) / cam.z), y = Math.floor((py - cam.y) / cam.z);
  return x < 0 || y < 0 || x >= G.w || y >= G.h ? -1 : y * G.w + x;
};
const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
const cancelPress = () => { clearTimeout(holdT); if (press >= 0) { press = -1; draw(); } };

cv.addEventListener('pointerdown', e => {
  if (!G) return;
  const p = pos(e);
  try { cv.setPointerCapture(e.pointerId); } catch {}
  fingers.set(e.pointerId, p); cursor = -1;
  if (fingers.size === 1) {
    const moving = Math.hypot(cam.vx, cam.vy) > 1.5;
    cam.vx = cam.vy = 0; origin = p; gesture = moving ? 'stop' : 'tap';
    if (e.button === 2) { gesture = 'done'; const i = cellAt(p.x, p.y); if (i >= 0 && G.st[i] !== OPEN) mark(i); return; }
    if (moving) return;
    press = cellAt(p.x, p.y); draw();
    holdT = setTimeout(() => {
      if (gesture !== 'tap') return;
      gesture = 'done'; const i = press; press = -1; act(i, true); draw();
    }, HOLD);
  } else if (fingers.size === 2) {
    cancelPress(); gesture = 'pinch';
    const [a, b] = [...fingers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: cam.z };
  }
});
cv.addEventListener('pointermove', e => {
  const old = fingers.get(e.pointerId);
  if (!old || !G) return;
  const p = pos(e); fingers.set(e.pointerId, p);
  if (gesture === 'pinch' && fingers.size >= 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    cam.x += mx - pinch.x; cam.y += my - pinch.y; pinch.x = mx; pinch.y = my;
    zoomAt(pinch.z * d / pinch.d, mx, my);
    return;
  }
  if ((gesture === 'tap' || gesture === 'stop') && Math.hypot(p.x - origin.x, p.y - origin.y) > SLOP) { cancelPress(); gesture = 'pan'; }
  if (gesture === 'pan') {
    const now = performance.now(), dt = Math.max(4, now - lastMove); lastMove = now;
    const dx = p.x - old.x, dy = p.y - old.y;
    cam.x += dx; cam.y += dy;
    // Hızı ayrı tut: harita ancak parmak kalkınca kendi kendine kayar.
    fling = [fling[0] * .5 + dx / dt * 8, fling[1] * .5 + dy / dt * 8];
    clamp(); draw();
  }
});
function lift(e) {
  if (!fingers.delete(e.pointerId) || !G) return;
  clearTimeout(holdT);
  if (fingers.size) { gesture = 'pinch-end'; return; }
  const i = press; press = -1;
  if (e.type === 'pointerup' && gesture === 'tap') act(i, false);
  if (gesture === 'pan' && performance.now() - lastMove < 60 && !calm.matches) [cam.vx, cam.vy] = fling;
  fling = [0, 0]; gesture = ''; draw();
}
cv.addEventListener('pointerup', lift);
cv.addEventListener('pointercancel', lift);
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
cv.addEventListener('wheel', e => {
  e.preventDefault(); if (!G) return;
  const p = pos(e); zoomAt(cam.z * Math.exp(-e.deltaY * .0015), p.x, p.y);
}, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());

cv.addEventListener('keydown', e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (d) {
    if (cursor < 0) cursor = Math.floor(G.h / 2) * G.w + Math.floor(G.w / 2);
    else {
      const x = Math.min(G.w - 1, Math.max(0, cursor % G.w + d[0])), y = Math.min(G.h - 1, Math.max(0, Math.floor(cursor / G.w) + d[1]));
      cursor = y * G.w + x;
    }
    const px = cam.x + (cursor % G.w) * cam.z, py = cam.y + Math.floor(cursor / G.w) * cam.z;
    if (px < 0 || px + cam.z > W) cam.x += W / 2 - px;
    if (py < 0 || py + cam.z > H) cam.y += H / 2 - py;
    clamp(); draw();
  } else if (e.key === 'Enter' || e.key === ' ') { if (cursor >= 0 && G.st[cursor] !== FLAG) dig(cursor); }
  else if (e.key.toLowerCase() === 'f') { if (cursor >= 0) mark(cursor); }
  else return;
  e.preventDefault();
});

/* ---------- Ekranlar ---------- */
/* Ana ekrandan açılınca iPhone pencereyi durum çubuğu kadar kısa verebiliyor. O zaman
   alttaki güvenli boşluk zaten pencerenin dışında kalır, ikinci kez bırakılmaz. */
function measureGap() {
  const app = navigator.standalone === true || matchMedia('(display-mode:standalone)').matches;
  const under = parseFloat(getComputedStyle($('probe')).paddingTop) > 20;
  const gap = app && under && innerHeight > innerWidth ? Math.max(0, Math.max(screen.height, screen.width) - innerHeight) : 0;
  document.documentElement.style.setProperty('--gap', Math.min(gap, 100) + 'px');
}
addEventListener('resize', measureGap); measureGap();
function show(game) {
  document.documentElement.classList.toggle('playing', game);
  $('home').hidden = game; $('game').hidden = !game;
  if (game) resize();
}
function newGame(mode, size) {
  clockOff(); store.del('game'); clearTimeout(saveT);
  adopt(blank(mode, size)); setTool('dig');
  show(true); $('end').textContent = ''; paintHud(); resize(); home(); render();
}
function resumeGame(g) {
  clockOff(); adopt(g); setTool('dig');
  show(true); paintHud(); resize(); home(); render(); clockOn();
}
function goHome() { clockOff(); saveNow(); G = null; show(false); paintHome(); }

function pick(box, list, key, draw1) {
  box.innerHTML = Object.keys(list).map(k => `<button role="radio" data-s="${k}">${draw1(list[k], k)}</button>`).join('');
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    prefs[key] = b.dataset.s; savePrefs(); paintHome();
    if (b.dataset.s === 'ozel') { paintCustom(); $('dlgCustom').showModal(); }
  });
}
function paintHome() {
  for (const [id, key] of [['modes', 'mode'], ['sizes', 'size']])
    for (const b of $(id).children) b.setAttribute('aria-checked', b.dataset.s === prefs[key]);
  paintBigMine();
  $('modeNote').textContent = MODES[prefs.mode].note;
  const z = sizeOf(prefs.size), t = best(prefs.mode, prefs.size);
  $('sizeNote').textContent = `${z.w} × ${z.h}, ${z.m} mayın`;
  $('bestNote').innerHTML = prefs.size === 'ozel' ? 'Rekor tutulmaz' : t === null ? 'Rekor yok' : `Rekor <b>${fmt(t, prefs.mode === 'hiz')}</b>`;
  $('pure').checked = prefs.pure; $('sound').checked = prefs.sound;
  const s = unpack(store.get('game', null));
  $('resume').hidden = !s;
  if (s) $('resume').innerHTML = `Devam et<small>${SIZES[s.size].name}, %${Math.floor(100 * s.opened / (s.w * s.h - s.m))}</small>`;
}
function paintCustom() {
  for (const [id, key, unit] of [['cw', 'cw', ' kare'], ['ch', 'ch', ' kare'], ['cd', 'cd', '']]) {
    $(id).value = prefs[key]; $(id + 'v').textContent = key === 'cd' ? '%' + prefs.cd : prefs[key] + unit;
  }
  const z = sizeOf('ozel');
  $('customNote').textContent = `Toplam ${z.w * z.h} kare, ${z.m} mayın`;
}
function paintRecords() {
  let played = 0, won = 0;
  $('recBody').innerHTML = Object.keys(SIZES).filter(s => s !== 'ozel').map(s => `<tr><th>${SIZES[s].name}</th>` + Object.keys(MODES).map(m => {
    const t = best(m, s), r = records[recKey(m, s)];
    return `<td>${t === null ? '–' : fmt(t, m === 'hiz')}${r ? `<small>${r.won}/${r.played} kazandın</small>` : ''}</td>`;
  }).join('') + '</tr>').join('');
  for (const r of Object.values(records)) { played += r.played; won += r.won; }
  $('recNote').textContent = played ? `Toplam ${played} oyun, ${won} galibiyet.` : 'Bir haritayı bitirince süren burada görünür.';
}

/* Ana ekrandaki deniz haritası */
function paintChart() {
  const mine = (x, y, r) => `<g transform="translate(${x} ${y})"><path d="M0 ${r}C${r * .5} ${r * 2.2} ${-r * .5} ${r * 3} 0 ${r * 4.4}" fill="none" stroke="var(--deep)" stroke-width="2" stroke-dasharray="4 3"/>` +
    [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<g transform="rotate(${a})"><path d="M0 ${-r * .9}V${-r * 1.28}" stroke="var(--deep)" stroke-width="${r * .2}"/><circle cy="${-r * 1.3}" r="${r * .15}" fill="#ff6fb2"/></g>`).join('') +
    `<circle r="${r}" fill="var(--deep)"/><path d="M${-r * .62} ${-r * .3}A${r * .7} ${r * .7} 0 0 1 ${-r * .1} ${-r * .68}" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="${r * .12}" stroke-linecap="round"/></g>`;
  const rings = [0, 1, 2, 3, 4].map(k => `<path d="M${285 - k * 34} ${120}C${290 - k * 32} ${55 - k * 26} ${350 + k * 26} ${50 - k * 24} ${372 + k * 32} ${112}S${350 + k * 20} ${205 + k * 22} ${318 - k * 6} ${196 + k * 20}S${282 - k * 34} ${165 + k * 9} ${285 - k * 34} ${120}Z" fill="#fff" fill-opacity=".055" stroke="#fff" stroke-opacity=".32"/>`).reverse().join('');
  const depth = [[38, 92, 24], [92, 128, 31], [150, 84, 27], [202, 160, 18], [58, 158, 22], [232, 60, 15], [250, 238, 6], [372, 212, 9], [214, 236, 8], [140, 40, 36], [24, 44, 41]]
    .map(([x, y, n]) => `<text x="${x}" y="${y}">${n}</text>`).join('');
  $('chart').innerHTML = `<g transform="translate(0 38)">${rings}</g><g fill="#fff" fill-opacity=".62" font-size="15" font-style="italic" font-weight="600" text-anchor="middle">${depth}</g>${mine(222, 196, 13)}${mine(172, 142, 9)}
    <path d="M318 185C330 215 306 240 318 300" fill="none" stroke="var(--deep)" stroke-width="2.5" stroke-dasharray="5 4"/>
    <g transform="translate(318 164)"><g id="bigMine"></g></g>
    <path d="M0 292C50 276 88 296 140 284S228 262 282 272S350 262 393 246V330H0Z" fill="var(--shoal)"/>
    <path d="M0 308C54 292 92 312 146 300S236 280 288 290S354 280 393 266V330H0Z" fill="var(--land)"/>`;
  $('water').innerHTML = `<path d="M0 9Q25 3 50 9T100 9T150 9T200 9T250 9T300 9T350 9T400 9T450 9T500 9T550 9T600 9V119H0Z" fill="var(--w1)"/>
    <path d="M0 48Q75 40 150 48T300 48T450 48T600 48V119H0Z" fill="var(--w2)"/><path d="M0 84Q75 76 150 84T300 84T450 84T600 84V119H0Z" fill="var(--w3)"/>`;
  // Deniz tabanı Kolay'dan Okyanus'a doğru iner, Özel'de yeniden yükselir.
  $('floor').innerHTML = `<path d="M0 66C40 62 70 68 100 76S170 82 200 89S270 94 300 101S370 104 400 112S470 117 495 114S520 90 550 88S585 90 600 86V122H0Z" fill="var(--land2)"/>
    <path d="M0 78C40 74 70 80 100 88S170 94 200 100S270 104 300 110S370 113 400 119S470 122 500 121S525 102 552 99S588 101 600 97V122H0Z" fill="var(--land)"/>`;
}

/* Zorluk mayınları: gövde yarıçapı 20, merkez (0,0). Zorlaştıkça diken, renk ve surat değişir. */
const fan = (n, f, off = 0) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${off + i * 360 / n})">${f(i)}</g>`).join('');
const horn = (len, w, c, tip, r) => () => `<path d="M0 -16V${-len}" stroke="${c}" stroke-width="${w}"/><circle cy="${-len}" r="${r}" fill="${tip}"/>`;
const thorn = (len, w, c) => () => `<path d="M${-w} -17L0 ${-len}L${w} -17Z" fill="${c}"/>`;
const ball = (c, dark) => `<circle r="20" fill="${dark}"/><path d="M-20 0A20 20 0 0 1 20 0A20 20 0 0 1 9 15A26 26 0 0 1 -20 0Z" fill="${c}"/>`;
const shine = '<path d="M-14 -7A16 16 0 0 1 -6 -14.500" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.600" stroke-linecap="round"/>';
const ART = {
  // Uyuyan, zararsız
  kolay: fan(6, horn(23, 6, '#d99a26', '#fff1c2', 3.6)) + ball('#ffd866', '#eebb3f') + shine +
    '<g fill="none" stroke="#5b3a08" stroke-width="2.200" stroke-linecap="round"><path d="M-10.500 0Q-7 3.500 -3.500 0M3.500 0Q7 3.500 10.500 0M-3 7Q0 10 3 7"/></g><g fill="#ff8f6b" fill-opacity=".75"><circle cx="-12" cy="5.500" r="2.600"/><circle cx="12" cy="5.500" r="2.600"/></g>',
  // Uyanık, seni süzüyor
  orta: fan(8, horn(25, 5.5, '#a8451a', '#ffd0b0', 3.4)) + ball('#ff9350', '#e06f2c') + shine +
    '<g fill="#fff"><circle cx="-7" cy="-1" r="5"/><circle cx="7" cy="-1" r="5"/></g><g fill="#3a1505"><circle cx="-5" cy="0" r="2.500"/><circle cx="9" cy="0" r="2.500"/></g><path d="M-4 9.500H5" stroke="#3a1505" stroke-width="2.300" stroke-linecap="round"/>',
  // Kızgın
  zor: fan(10, horn(26.5, 5, '#7a0f45', '#ffb0d2', 3.2)) + ball('#e23b88', '#b81f68') + shine +
    '<g fill="#fff"><circle cx="-7" cy="1" r="5"/><circle cx="7" cy="1" r="5"/></g><g fill="#33041c"><circle cx="-5.500" cy="2" r="2.500"/><circle cx="5.500" cy="2" r="2.500"/></g><g stroke="#33041c" stroke-width="3.200" stroke-linecap="round" fill="none"><path d="M-13 -7L-3 -2.500M13 -7L3 -2.500"/><path d="M-5.500 12.500Q0 8 5.500 12.500" stroke-width="2.300"/></g>',
  // Çatlamış, dişlerini sıkıyor
  uzman: fan(12, thorn(31, 4.6, '#c7a8ff')) + ball('#7440b8', '#54288f') + shine +
    '<path d="M15 -13L10 -9.500L12.500 -6L8 -4" fill="none" stroke="#2a0d52" stroke-width="1.800"/><g fill="#ffe14d"><path d="M-13.500 -5.500L-2.500 -.5Q-4 4.500 -8.500 4Q-13 3 -13.500 -5.500Z"/><path d="M13.500 -5.500L2.500 -.5Q4 4.500 8.500 4Q13 3 13.500 -5.500Z"/></g><g fill="#2a0d52"><circle cx="-7.500" cy=".8" r="1.700"/><circle cx="7.500" cy=".8" r="1.700"/></g><rect x="-9" y="7" width="18" height="6.500" rx="2.500" fill="#fff"/><path d="M-9 10.200H9M-5 7V13.500M-1.500 7V13.500M2 7V13.500M5.500 7V13.500" stroke="#2a0d52" stroke-width="1.200"/>',
  // Derin deniz canavarı: kendi fenerini taşır
  okyanus: '<circle r="33" fill="#5ff2dc" fill-opacity=".16"/>' + fan(16, i => thorn(i % 2 ? 27 : 33, 3.8, i % 2 ? '#2b7f86' : '#0a1920')()) +
    '<circle r="20.800" fill="#5ff2dc"/><circle r="19.600" fill="#0b1c25"/><path d="M-3 -18C-6 -36 -24 -36 -25 -24" fill="none" stroke="#5ff2dc" stroke-width="2.200" stroke-linecap="round"/><circle cx="-25" cy="-21" r="8" fill="#eaffb0" fill-opacity=".35"/><circle cx="-25" cy="-21" r="4.300" fill="#f3ffc4"/>' +
    '<g fill="#5ff2dc"><path d="M-15 -8.500L-3 -3Q-4.500 2.500 -9 1.500Q-14 0 -15 -8.500Z"/><path d="M15 -8.500L3 -3Q4.500 2.500 9 1.500Q14 0 15 -8.500Z"/></g><g fill="#0b1c25"><ellipse cx="-8" cy="-2.200" rx="1.200" ry="3"/><ellipse cx="8" cy="-2.200" rx="1.200" ry="3"/></g>' +
    '<path d="M-14 5Q0 11 14 5Q11 17 0 17Q-11 17 -14 5Z" fill="#c4246f"/><path d="M-12.500 5.600L-9.500 12L-7 7.300L-3.500 14L0 8L3.500 14L7 7.300L9.500 12L12.500 5.600Q0 11 -12.500 5.600Z" fill="#fff"/>',
  // Boş kalıp: kendin doldur
  ozel: '<g fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round">' + fan(8, () => '<path d="M0 -21V-26"/>') +
    '<circle r="19" fill="#fff" fill-opacity=".14" stroke-dasharray="6.500 5.440"/><path d="M-7 0H7M0 -7V7" stroke-width="3.400"/></g>'
};
// Özel haritada mayın, yoğunluğa göre seçilir.
function faceOf(g) {
  if (g.size !== 'ozel') return g.size;
  const d = g.m / (g.w * g.h);
  return d < .15 ? 'kolay' : d < .18 ? 'orta' : d < .2 ? 'zor' : d < .22 ? 'uzman' : 'okyanus';
}
const REACH = { kolay: 27.5, orta: 29.5, zor: 30.5, uzman: 32, okyanus: 34 };
const mineSvg = k => `<svg xmlns="http://www.w3.org/2000/svg" width="288" height="288" viewBox="${-REACH[k]} ${-REACH[k]} ${2 * REACH[k]} ${2 * REACH[k]}" aria-hidden="true">${ART[k]}</svg>`;
const faces = {};
function face(k) {
  if (!(k in faces)) {
    faces[k] = null;
    const img = new Image();
    img.onload = () => { // Bir kez resme çevir; yüzlerce mayın akıcı çizilsin.
      const b = document.createElement('canvas'); b.width = b.height = 288;
      b.getContext('2d').drawImage(img, 0, 0, 288, 288); faces[k] = b; draw();
    };
    img.src = 'data:image/svg+xml,' + encodeURIComponent(mineSvg(k));
  }
  return faces[k];
}
// Seçicide her mayının büyüklüğü ve derinliği [ölçek, y]
const SPOT = { kolay: [.72, 34], orta: [.8, 41], zor: [.88, 49], uzman: [.92, 58], okyanus: [1.02, 68], ozel: [.8, 48] };
let shownMine = '';
function paintBigMine() {
  if (shownMine === prefs.size) return;
  const g = $('bigMine'), k = { kolay: 1.45, orta: 1.5, zor: 1.55, uzman: 1.55, okyanus: 1.6, ozel: 1.5 }[prefs.size];
  g.innerHTML = `<g transform="scale(${k})">${ART[prefs.size]}</g>`;
  if (shownMine) { g.classList.remove('rise'); g.getBoundingClientRect(); g.classList.add('rise'); }
  shownMine = prefs.size;
}

pick($('modes'), MODES, 'mode', m => m.name);
pick($('sizes'), SIZES, 'size', (z, k) => `<svg aria-hidden="true"><path d="M0 ${SPOT[k][1]}V118" stroke="#0b2a36" stroke-opacity=".6" stroke-width="2" stroke-dasharray="4 3"/><g class="bob"><g transform="translate(0 ${SPOT[k][1]}) scale(${SPOT[k][0]})">${ART[k]}</g></g></svg><span>${z.name}</span>`);
$('pure').onchange = e => { prefs.pure = e.target.checked; savePrefs(); };
$('sound').onchange = e => { prefs.sound = e.target.checked; savePrefs(); if (prefs.sound) play('flag'); else restSound(); };
for (const k of ['cw', 'ch', 'cd']) $(k).oninput = e => { prefs[k] = +e.target.value; savePrefs(); paintCustom(); paintHome(); };
let pending = null;
const askNew = (mode, size) => { pending = [mode, size]; $('dlgNew').showModal(); };
$('start').onclick = () => $('resume').hidden ? newGame(prefs.mode, prefs.size) : askNew(prefs.mode, prefs.size);
$('resume').onclick = () => { const g = unpack(store.get('game', null)); if (g) resumeGame(g); else paintHome(); };
$('back').onclick = goHome;
$('dig').onclick = () => setTool('dig'); $('flag').onclick = () => setTool('flag');
$('fit').onclick = () => {
  const z = fitZ();
  if (cam.z > z * 1.05) { cam.z = z; clamp(); draw(); } else home(), draw();
};
$('restart').onclick = () => {
  // Hız turunda hemen yeniden başlar; diğerlerinde ilerleme varsa sorar.
  if (G.mines && !G.over && G.mode !== 'hiz') askNew(G.mode, G.size); else newGame(G.mode, G.size);
};
$('confirmNew').onclick = () => { $('dlgNew').close(); newGame(...pending); };
$('openRec').onclick = () => { paintRecords(); $('dlgRec').showModal(); };
$('openHelp').onclick = () => $('dlgHelp').showModal();
document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); }));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clockOff(); saveNow(); restSound(); } else if (!$('game').hidden) clockOn();
});
addEventListener('pagehide', () => { clockOff(); saveNow(); });
media.addEventListener('change', draw);
const themeWatch = new MutationObserver(draw); themeWatch.observe(document.documentElement, { attributeFilter: ['data-theme'] });
const stageWatch = new ResizeObserver(resize); stageWatch.observe($('stage'));
if (document.fonts) document.fonts.load('italic 750 20px "Sofia Sans Semi Condensed"').then(draw, () => {});

paintChart(); setTool('dig'); paintHome();
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => G && G.mines && !G.over ? { game: pack(G) } : {});
const boot = d => { const g = d && d.game && unpack(d.game); if (g) resumeGame(g); };
if (hot && hot.ready) hot.ready(boot); else if (hot) boot(hot.data);

if ('serviceWorker' in navigator && self === top && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
