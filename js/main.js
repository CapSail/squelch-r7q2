import { BANDS, DETENTS, BODIES, RARITY, SIZE, genome, sprite, silhouette } from './critters.js';
import * as A from './audio.js';

const $ = id => document.getElementById(id);
const app = $('app');
const KEY = 'squelch.v1';
const W = 1.7;          // tuning width (detents)
const SPAN = 48;        // detents across the waterfall
const PER_REV = 28;     // detents per full turn of the dial
const PER_BAND = [5, 4, 4, 4, 3, 4];
const TOTAL_SPECIES = BANDS.length * 9;

// ---------- save ----------
function fresh() { return { v: 1, caught: [], station: [], mutes: [], stats: { spoof: 0, boom: 0, stars: 0 }, bounty: {}, hints: {}, pos: [92, 100, 100, 100, 100, 100], band: 0, mute: false, seenBands: [0] }; }
function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return Object.assign(fresh(), s); } catch (e) {} return fresh(); }
let save = load();
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };
const vib = p => { if (save.mute || !navigator.vibrate || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; try { navigator.vibrate(p); } catch (e) {} };

// ---------- critter cache ----------
const cache = new Map();
function crit(seed, b, r = 0, sh = false, gr = false, fb = -1) {
  const k = `${seed}|${b}|${r}|${sh ? 1 : 0}|${gr ? 1 : 0}|${fb}`;
  let c = cache.get(k);
  if (!c) {
    const g = genome(seed, b, r, sh, gr, fb);
    const fr = sprite(g).map(px => toCanvas(px));
    c = { g, fr }; cache.set(k, c);
  }
  return c;
}
function toCanvas(px) {
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  cv.getContext('2d').putImageData(new ImageData(px, SIZE, SIZE), 0, 0);
  return cv;
}
const crOfSig = s => crit(s.seed, band, s.rar, s.shiny, s.kind === 'g', s.fb);
const crOfRec = r => crit(r.s, r.b, r.r, r.sh, r.gr, r.fb);
const speciesKey = (b, body, gr) => gr ? `g${b}` : `${b}:${body}`;
const recSpecies = r => speciesKey(r.b, crOfRec(r).g.body, r.gr);
const speciesName = (b, body, gr) => gr ? `${BANDS[b].name} Gremlin` : `${BANDS[b].name} ${BODIES[body]}`;

// ---------- helpers ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const unlocked = i => save.caught.length >= BANDS[i].need;
const isNight = () => { const h = new Date().getHours(); return h >= 21 || h < 5; };
const freqOf = (b, p) => { const B = BANDS[b]; return (B.lo + (p / DETENTS) * (B.hi - B.lo)).toFixed(B.dec); };
const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function toast(html, ms = 3800) {
  const t = $('toast'); t.innerHTML = html; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
}
function hintOnce(k, html, ms) { if (save.hints[k]) return false; save.hints[k] = 1; persist(); toast(html, ms); return true; }
function shake(big) { app.classList.remove('shake', 'bigshake'); void app.offsetWidth; app.classList.add(big ? 'bigshake' : 'shake'); }
function flash() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }

// ---------- state ----------
let band = save.band, pos = save.pos[band], vel = 0, dragging = false;
let T = 0, powered = false, view = 'tune', mode = 'tune', modeT = 0, modeSig = null, modeRec = null;
let lock = 0, lockId = 0, best = null, q = 0, near = 0, dist = 99, voiceSig = null;
let lastDet = Math.floor(pos), lastClick = 0, nextPulse = 0, lockPulse = 0, onAir = false;
let parts = [], gremBlip = 0, boomed = false;
const sigs = BANDS.map(() => null), nextSpawn = BANDS.map(() => 0);
let sigId = 1;

// ---------- daily wanted ----------
function bounty() {
  const k = dayKey();
  if (!save.bounty[k]) {
    let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const open = BANDS.map((_, i) => i).filter(unlocked);
    const b = open[h % open.length], body = (h >>> 8) % 8;
    save.bounty = { [k]: { b, body, done: false } };
    persist();
  }
  return save.bounty[k];
}

// ---------- signals ----------
function freeX(bi) {
  const list = sigs[bi] || [];
  for (let tries = 0; tries < 40; tries++) {
    const x = 8 + Math.random() * (DETENTS - 16);
    if (Math.abs(x - pos) < 5 && bi === band) continue;
    if (list.every(s => Math.abs(s.x - x) > 9)) return x;
  }
  return 8 + Math.random() * (DETENTS - 16);
}
function spawn(bi, o = {}) {
  const B = BANDS[bi], n = save.caught.length, boost = isNight() ? 2 : 1;
  const roll = Math.random();
  let rar = roll < 0.012 * boost ? 3 : roll < 0.08 * boost ? 2 : roll < 0.08 * boost + 0.24 ? 1 : 0;
  let kind = 'c';
  if (!o.first) { const k = Math.random(); if (n >= 2 && k < 0.13) kind = 's'; else if (n >= 5 && k < 0.2) kind = 'g'; }
  if (kind === 's') rar = Math.max(rar, 2);   // spoofs pose as rares: that is the bait
  if (kind === 'g') rar = Math.min(rar, 1);
  let fb = -1;
  const bt = bounty();
  if (kind === 'c' && !bt.done && bt.b === bi && Math.random() < 0.35) fb = bt.body;
  const life = B.beh === 'pass' ? 32 + Math.random() * 22 : 80 + Math.random() * 140;
  return {
    id: sigId++, seed: (Math.random() * 2 ** 31) | 0, rar, shiny: kind === 'c' && Math.random() < 1 / 60, kind, fb,
    x: o.x ?? freeX(bi), born: T - (o.age ?? 0), life, ph: Math.random() * 6.28, hopT: T + 2 + Math.random() * 2, duck: 0,
    dir: Math.random() < 0.5 ? -1 : 1,
  };
}
function ensure(bi) {
  if (!sigs[bi]) {
    sigs[bi] = [];
    const first = save.caught.length === 0 && bi === 0;
    if (first) sigs[bi].push(spawn(bi, { first: true, x: clamp(pos + 9, 4, DETENTS - 4), age: 3 }));
    while (sigs[bi].length < PER_BAND[bi]) sigs[bi].push(spawn(bi, { first, age: 2 + Math.random() * 40 }));
  }
  const list = sigs[bi];
  for (let i = list.length - 1; i >= 0; i--) if (T - list[i].born > list[i].life && list[i] !== modeSig) { list.splice(i, 1); nextSpawn[bi] = T + 2 + Math.random() * 4; }
  if (list.length < PER_BAND[bi] && T > nextSpawn[bi]) { list.push(spawn(bi)); nextSpawn[bi] = T + 4 + Math.random() * 5; }
  return list;
}
const beh = s => s.kind === 's' ? 'still' : s.kind === 'g' ? 'hop' : BANDS[band].beh;
function sx(s) {
  const age = T - s.born;
  switch (beh(s)) {
    case 'drift': return s.x + 3.4 * Math.sin(age * 0.33 + s.ph);
    case 'pass': return s.x + s.dir * ((age / s.life) * 14 - 7);
    default: return s.x;
  }
}
function sstr(s) {
  const age = T - s.born;
  const a = Math.max(0, Math.min(1, age / 2, (s.life - age) / 3));
  if (s.kind === 's') return a * 0.95;
  let m = 1;
  const b = beh(s);
  if (b === 'fade') m = 0.1 + 0.9 * Math.pow(0.5 + 0.5 * Math.sin(age * 1.0 + s.ph), 1.6);
  if (b === 'pass') m = Math.sin(Math.PI * clamp(age / s.life, 0, 1));
  if (b === 'shy' && T < s.duck) m = 0.04;
  return a * [1, 0.9, 0.8, 0.72][s.rar] * m;
}

// ---------- tuning ----------
function move(dd) {
  const np = clamp(pos + dd, 0, DETENTS);
  if ((np === 0 || np === DETENTS) && np !== pos) { A.click(true); vib(25); vel = 0; }
  pos = np;
  const det = Math.floor(pos);
  if (det !== lastDet) {
    lastDet = det;
    if (T - lastClick > 0.03) { lastClick = T; A.click(det % 10 === 0); vib(det % 10 === 0 ? 9 : 4); }
  }
}
function setBand(i) {
  if (i === band) return;
  if (!unlocked(i)) { toast(`<b>${BANDS[i].full}</b> is still locked. Catch <b>${BANDS[i].need - save.caught.length}</b> more critters.`); A.blip(40, 0.12); vib(30); return; }
  save.pos[band] = pos; band = i; pos = save.pos[i]; lastDet = Math.floor(pos); vel = 0; lock = 0; lockId = 0;
  save.band = i; persist();
  A.whoosh(); vib(15); applyBandLook(); clearWF(); renderBands();
  hintOnce('band' + i, `<b>${BANDS[i].full}</b>: ${BANDS[i].tip}`, 5000);
}
function applyBandLook() {
  const B = BANDS[band];
  app.style.setProperty('--band', `hsl(${B.hue} 100% 62%)`);
  $('unit').textContent = B.lo < 30 ? 'MHz SW' : 'MHz';
}

// ---------- the loop ----------
let last = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000); last = ts; T += dt;
  if (powered) {
    if (view === 'tune') { update(dt); drawCRT(dt); drawWF(); drawScale(); drawUI(); }
    else { A.setStatic(0); A.setVoice(0, 400); }
  }
  if (view === 'station') drawStation(dt);
  A.pump();
  requestAnimationFrame(frame);
}

function update(dt) {
  const list = ensure(band);
  if (!dragging && Math.abs(vel) > 0.05) { move(vel * dt); vel *= Math.exp(-dt * 3.2); if (Math.abs(vel) < 0.3) vel = 0; }
  // hops and spooks
  for (const s of list) {
    if (beh(s) === 'hop' && T > s.hopT && s !== modeSig) {
      s.x = clamp(s.x + (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 5), 4, DETENTS - 4);
      s.hopT = T + 1.9 + Math.random() * 1.8;
      if (Math.abs(sx(s) - pos) < 10) { A.blip(88 + Math.floor(Math.random() * 6), 0.04, 'square', 0.06); }
    }
    if (beh(s) === 'shy' && T > s.duck && Math.abs(sx(s) - pos) < 7 && Math.abs(vel) + (dragging ? Math.abs(dragV) : 0) > 9) {
      s.duck = T + 2.6; if (!save.hints.shy) hintOnce('shy', 'You <b>spooked</b> it. Ham critters duck if you spin fast near them. Go slow.');
    }
  }
  // nearest
  best = null; dist = 99;
  for (const s of list) { const d = Math.abs(sx(s) - pos); if (d < dist) { dist = d; best = s; } }
  const str = best ? sstr(best) : 0;
  q = best ? str * Math.max(0, 1 - dist / W) : 0;
  near = best ? str * Math.max(0, 1 - dist / 9) : 0;
  voiceSig = near > 0.01 ? best : null;
  // gentle magnet when you're close and still
  if (best && mode === 'tune' && !dragging && Math.abs(vel) < 0.5 && dist < W * 0.7 && str > 0.3) {
    const d = sx(best) - pos; move(Math.sign(d) * Math.min(Math.abs(d), 0.7 * dt));
  }
  if (mode === 'tune') {
    if (best && q > 0.5) {
      if (lockId !== best.id) { lockId = best.id; lock = Math.min(lock, 0.15); }
      const lt = (1.5 + best.rar * 0.35) * (beh(best) === 'hop' ? 0.7 : 1);
      lock += dt / lt;
      if (T > lockPulse) { lockPulse = T + 0.11; vib(9); }
      if (lock >= 1) { resolve(best); }
    } else lock = Math.max(0, lock - dt * 0.7);
    if (near > 0.12 && lock < 0.05 && T > nextPulse) { vib(Math.round(5 + 22 * near)); nextPulse = T + 0.8 - 0.62 * near; }
    if (near > 0.3 && !dragging) hintOnce('near', 'Hear that? Put the <b>red needle</b> on the glowing line and hold still to <b>LOCK</b> it.', 5000);
    A.setStatic(1 - 0.88 * q, 1100 + 1800 * q);
    A.setVoice(voiceSig ? Math.pow(near, 1.4) * 0.28 + q * 0.42 : 0, 320 + 5200 * q * q);
  } else {
    A.setStatic(mode === 'card' ? 0.05 : 0.12, 900);
    A.setVoice(0, 400);
  }
  modeT += dt;
  if (mode === 'catch' && modeT > 1.35) { mode = 'card'; openCard(modeRec, { isNew: true }); }
  if (mode === 'spoof' && modeT > 2.1) { mode = 'tune'; }
  if (mode === 'grem') {
    if (!boomed && T > gremBlip) { A.blip(90 + (modeT * 8 | 0), 0.05, 'square', 0.12); vib(15); gremBlip = T + Math.max(0.05, 0.2 - modeT * 0.15); }
    if (!boomed && modeT > 1.05) { boomed = true; explode(); }
    if (modeT > 2.4) { mode = 'card'; openCard(modeRec, { isNew: true }); }
  }
}

// ---------- resolving a lock ----------
function resolve(s) {
  lock = 0; lockId = 0; modeT = 0; modeSig = s;
  const list = sigs[band]; const i = list.indexOf(s); if (i >= 0) list.splice(i, 1);
  nextSpawn[band] = T + 3 + Math.random() * 4;
  vel = 0;
  if (s.kind === 's') {
    mode = 'spoof'; save.stats.spoof++; persist();
    A.spoofSound(); vib([60, 40, 60, 40, 220]); shake();
    setTimeout(() => {
      if (!hintOnce('spoof', 'That was a <b>SPOOF</b>: a fake posing as a rare. Real critters <b>wobble and sparkle</b> on the waterfall. Spoofs are a <b>thin, hard, perfectly steady</b> line.', 7000))
        if (save.stats.spoof % 3 === 0) toast(`Spoofed again (${save.stats.spoof}). Too clean = fake.`);
    }, 900);
    return;
  }
  const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), s: s.seed, b: band, r: s.rar, sh: s.shiny, gr: s.kind === 'g', fb: s.fb, f: freqOf(band, sx(s)), t: Date.now() };
  const sk = recSpecies(rec);
  rec.newSp = !save.caught.some(r => recSpecies(r) === sk);
  save.caught.push(rec);
  if (save.station.length < 8) save.station.push(rec.id);
  modeRec = rec;
  if (s.kind === 'g') { mode = 'grem'; boomed = false; gremBlip = T; save.stats.boom++; }
  else {
    mode = 'catch'; flash(); vib([25, 40, 25, 40, 90]);
    A.jingle(crOfRec(rec).g.song, BANDS[band].wave);
  }
  const bt = bounty();
  if (!bt.done && !rec.gr && bt.b === rec.b && crOfRec(rec).g.body === bt.body) {
    bt.done = true; save.stats.stars++; rec.bounty = true;
  }
  persist(); renderTop();
}
function explode() {
  flash(); shake(true); A.boom(); vib([220, 60, 320]);
  const H = crt.height;
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, sp = 30 + Math.random() * 130;
    parts.push({ x: 80, y: H / 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.6 + Math.random() * 1.2, c: ['#fff6c8', '#ffd23f', '#ff7b25', '#ff3b3b', '#7a7a7a'][i % 5], s: 1 + (Math.random() * 3 | 0) });
  }
}
function afterCard(rec) {
  mode = 'tune';
  const n = save.caught.length;
  // unlocks
  BANDS.forEach((B, i) => {
    if (!save.seenBands.includes(i) && unlocked(i)) {
      save.seenBands.push(i); persist(); renderBands();
      setTimeout(() => { A.fanfare(); vib([40, 50, 40, 50, 120]); toast(`<b>NEW BAND: ${B.full}</b> unlocked. Tap <b>${B.name}</b> up top of the dial.`, 5000); }, 250);
    }
  });
  if (rec && rec.bounty) setTimeout(() => { A.fanfare(); toast(`<b>WANTED: caught!</b> Today's bounty is yours. ★ ${save.stats.stars}`, 4500); }, 700);
  if (n === 1) {
    setTimeout(() => toast('It moved into your <b>STATION</b>. Catch <b>3</b> to open <b>AIRBAND</b>. Keep listening.', 5200), 300);
    pingTab('station');
  }
}
function pingTab(v) { const b = document.querySelector(`.tabs button[data-v="${v}"]`); b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping'); }

// ---------- CRT ----------
const crt = $('crt'), cx = crt.getContext('2d');
const snowCv = document.createElement('canvas'), sx2 = snowCv.getContext('2d');
let snowImg, snow32;
function sizeCRT() {
  const r = $('crtWrap').getBoundingClientRect();
  if (r.width < 10) return;
  crt.width = 160; crt.height = Math.max(90, Math.round(160 * r.height / r.width));
  snowCv.width = 160; snowCv.height = crt.height;
  snowImg = sx2.createImageData(160, crt.height); snow32 = new Uint32Array(snowImg.data.buffer);
}
function drawSnow(amt) {
  if (amt <= 0.01) return;
  const H = crt.height, roll = (T * 40) % (H + 30) - 15;
  const a0 = Math.round(Math.min(1, amt) * 235);
  for (let y = 0, i = 0; y < H; y++) {
    const bar = Math.abs(y - roll) < 8 ? 40 : 0;
    for (let x = 0; x < 160; x++, i++) {
      const v = Math.min(255, (Math.random() * 230 | 0) + bar);
      snow32[i] = (a0 << 24) | (v << 16) | (v << 8) | v;
    }
  }
  sx2.putImageData(snowImg, 0, 0);
  cx.drawImage(snowCv, 0, 0);
}
function drawSprite(c, cxp, cyp, scale, alpha, jitter, frameIx) {
  const fr = c.fr[frameIx ?? (((T * 1000 + c.g.seed % 3000) % 3300) < 130 ? 1 : 0)];
  cx.globalAlpha = clamp(alpha, 0, 1);
  const sz = SIZE * scale, x0 = Math.round(cxp - sz / 2), y0 = Math.round(cyp - sz / 2);
  for (let row = 0; row < SIZE; row++) {
    const off = jitter ? Math.round((Math.random() - 0.5) * jitter * (Math.random() < 0.25 ? 2.2 : 0.35)) : 0;
    cx.drawImage(fr, 0, row, SIZE, 1, x0 + off, y0 + row * scale, sz, scale);
  }
  cx.globalAlpha = 1;
}
function osd(text, x, y, color = '#7dff9a', align = 'left', size = 8) {
  cx.font = `bold ${size}px ui-monospace, Menlo, Consolas, monospace`; cx.textAlign = align; cx.textBaseline = 'top';
  cx.fillStyle = '#000'; cx.fillText(text, x + 1, y + 1);
  cx.fillStyle = color; cx.fillText(text, x, y);
}
function drawCRT(dt) {
  const B = BANDS[band], H = crt.height, cy = H / 2 + 2;
  cx.imageSmoothingEnabled = false;
  cx.fillStyle = `hsl(${B.hue} 35% 6%)`; cx.fillRect(0, 0, 160, H);
  let snowAmt = 1;
  const bob = Math.round(Math.sin(T * 4) * 2);
  if (mode === 'tune') {
    if (best && (q > 0.01 || lock > 0)) {
      const c = crOfSig(best);
      const a = Math.min(1, q * (0.45 + 0.75 * lock) * 1.35);
      drawSprite(c, 80, cy + bob, 3, a, (1 - q) * 16 + (1 - lock) * 3);
    }
    snowAmt = 1 - q * 0.72 - lock * 0.22;
    drawSnow(snowAmt);
    osd(`${B.name} ${freqOf(band, pos)}`, 6, 5);
    if (lock > 0.02) osd(`LOCK ${Math.round(lock * 100)}%`, 154, 5, '#ffcf6b', 'right');
    else if (isNight()) osd('NIGHT SKIP', 154, 5, '#d9a2ff', 'right');
  } else if (mode === 'catch' || mode === 'card') {
    const c = crOfRec(modeRec), t = modeT;
    for (let i = 0; i < 10; i++) { // sparkles
      const a = i / 10 * 6.28 + T * 1.5, r = 34 + Math.sin(T * 5 + i) * 6;
      cx.fillStyle = i % 2 ? `hsl(${B.hue} 100% 70%)` : '#fff7c2';
      cx.fillRect(Math.round(80 + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.8), 2, 2);
    }
    const hop = mode === 'catch' ? -Math.abs(Math.sin(t * 9)) * 8 * Math.max(0, 1 - t / 1.35) : bob;
    drawSprite(c, 80, cy + hop, 3, 1, 0);
    drawSnow(mode === 'catch' ? Math.max(0, 0.5 - t) : 0.04);
    if ((T * 4 | 0) % 2 === 0 || mode === 'card') osd(modeRec.gr ? 'DEFUSED' : 'CAUGHT!', 80, 5, modeRec.gr ? '#ff7b25' : `hsl(${B.hue} 100% 70%)`, 'center', 11);
  } else if (mode === 'spoof') {
    const c = crOfSig(modeSig), t = modeT;
    if (t < 0.45) { drawSprite(c, 80, cy + bob, 3, 1, 0); drawSnow(0.1); }
    else {
      drawSprite(c, 80 + (Math.random() - 0.5) * 10, cy - (t - 0.45) * 50, 3, Math.max(0, 1 - (t - 0.45) * 1.4), 20);
      cx.fillStyle = 'rgba(255,40,60,0.22)'; cx.fillRect(0, 0, 160, H);
      drawSnow(0.35);
      const s = 1 + Math.min(1, (t - 0.45) * 5) * 0.2;
      osd('SPOOFED', 80, cy - 22, '#ff4d5e', 'center', Math.round(18 * s));
      osd('>:P', 80, cy + 4, '#ffffff', 'center', 16);
      osd('fake signal', 80, cy + 26, '#ffb3ba', 'center', 8);
    }
  } else if (mode === 'grem') {
    const c = crOfRec(modeRec), t = modeT;
    if (!boomed) {
      const sc = 3 + Math.floor(t * 1.5);
      drawSprite(c, 80 + (Math.random() - 0.5) * t * 10, cy + (Math.random() - 0.5) * t * 8, sc, 1, t * 6);
      if ((T * 10 | 0) % 2) { cx.fillStyle = 'rgba(255,0,0,0.25)'; cx.fillRect(0, 0, 160, H); }
      osd('!! UNSTABLE !!', 80, 5, '#ff4d5e', 'center', 9);
      drawSnow(0.1);
    } else {
      cx.fillStyle = `rgba(255,${120 + Math.random() * 80 | 0},40,${Math.max(0, 0.6 - (t - 1.05))})`; cx.fillRect(0, 0, 160, H);
      drawSnow(0.15);
      osd('KA-BOOM', 80, 6, '#ffd23f', 'center', 16);
      osd('gremlin defused', 80, H - 16, '#ffffff', 'center', 8);
    }
  }
  // particles
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.vy += 120 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98;
    cx.fillStyle = p.c; cx.fillRect(p.x | 0, p.y | 0, p.s, p.s);
  }
}

// ---------- waterfall ----------
const wf = $('wf'), wx = wf.getContext('2d');
const wfBuf = document.createElement('canvas'), wbx = wfBuf.getContext('2d');
let wfRow, wfRow32, lastWfPos = pos, LUT = null, LUTnight = null;
function makeLUT(night) {
  const stops = night
    ? [[0, 6, 2, 14], [0.25, 40, 10, 90], [0.5, 160, 40, 220], [0.75, 255, 120, 200], [1, 255, 240, 255]]
    : [[0, 2, 6, 18], [0.25, 8, 40, 120], [0.5, 30, 200, 240], [0.75, 250, 230, 70], [1, 255, 255, 255]];
  const L = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const v = i / 255; let k = 0; while (k < stops.length - 2 && v > stops[k + 1][0]) k++;
    const [a, ar, ag, ab] = stops[k], [b, br, bg, bb] = stops[k + 1], f = (v - a) / (b - a);
    const r = ar + (br - ar) * f, g = ag + (bg - ag) * f, bl = ab + (bb - ab) * f;
    L[i] = (255 << 24) | ((bl | 0) << 16) | ((g | 0) << 8) | (r | 0);
  }
  return L;
}
function clearWF() { wx.fillStyle = '#02060f'; wx.fillRect(0, 0, wf.width, wf.height); lastWfPos = pos; }
function drawWF() {
  if (!wfRow) { wfRow = wx.createImageData(wf.width, 1); wfRow32 = new Uint32Array(wfRow.data.buffer); LUT = makeLUT(false); LUTnight = makeLUT(true); clearWF(); }
  const Wd = wf.width, shift = (pos - lastWfPos) / SPAN * Wd; lastWfPos = pos;
  wfBuf.width = Wd; wfBuf.height = wf.height;
  wbx.drawImage(wf, 0, 0);
  wx.fillStyle = '#02060f'; wx.fillRect(0, 0, Wd, wf.height);
  wx.drawImage(wfBuf, Math.round(-shift), 1);
  const L = isNight() ? LUTnight : LUT;
  const list = sigs[band] || [];
  const vis = list.map(s => ({ s, x: sx(s), st: sstr(s) })).filter(v => Math.abs(v.x - pos) < SPAN / 2 + 4);
  for (let px = 0; px < Wd; px++) {
    const d = pos - SPAN / 2 + (px + 0.5) * SPAN / Wd;
    let p = Math.random() * 0.2 + 0.03;
    for (const v of vis) {
      if (v.s.kind === 's') { const ds = (d - v.x) / 0.42; p += v.st * Math.exp(-ds * ds) * 0.98; }
      else {
        const ds = (d - v.x - 0.18 * Math.sin(T * 9 + v.s.ph)) / (0.75 + 0.45 * Math.random());
        p += v.st * Math.exp(-ds * ds) * (0.45 + 0.55 * Math.random());
      }
    }
    wfRow32[px] = L[Math.min(255, p * 255 | 0)];
  }
  wx.putImageData(wfRow, 0, 0);
}
const sc = $('scale'), scx = sc.getContext('2d');
function sizeScale() { const r = sc.getBoundingClientRect(); const d = Math.min(2, devicePixelRatio || 1); sc.width = Math.round(r.width * d); sc.height = Math.round(16 * d); }
function drawScale() {
  const Wd = sc.width, Hh = sc.height, k = Hh / 16;
  scx.fillStyle = '#0a0908'; scx.fillRect(0, 0, Wd, Hh);
  const left = pos - SPAN / 2;
  scx.fillStyle = '#6b5d4a'; scx.font = `${9 * k}px ui-monospace, Menlo, Consolas, monospace`; scx.textAlign = 'center'; scx.textBaseline = 'bottom';
  for (let d = Math.ceil(left); d <= left + SPAN; d++) {
    if (d < 0 || d > DETENTS) continue;
    const x = (d - left) / SPAN * Wd, big = d % 10 === 0, mid = d % 5 === 0;
    scx.fillRect(Math.round(x), 0, Math.max(1, k), (big ? 6 : mid ? 4 : 2) * k);
    if (big) scx.fillText(freqOf(band, d), x, Hh);
  }
}

// ---------- UI ----------
const smeter = $('smeter');
for (let i = 0; i < 12; i++) { const s = document.createElement('i'); s.style.height = `${8 + i * 1.6}px`; smeter.appendChild(s); }
const segs = [...smeter.children];
let lastStatus = '', lastSeg = -1, lastFreq = '';
function drawUI() {
  const f = freqOf(band, pos);
  if (f !== lastFreq) { lastFreq = f; $('freq').textContent = f; $('freqGhost').textContent = f.replace(/\d/g, '8'); }
  const lvl = clamp(Math.round((q * 0.7 + near * 0.3) * 12 + (Math.random() - 0.5) * 1.2), 0, 12);
  if (lvl !== lastSeg) { lastSeg = lvl; segs.forEach((s, i) => { s.className = i < lvl ? (i >= 10 ? 'on r' : i >= 7 ? 'on y' : 'on') : ''; }); }
  $('lockfill').style.width = `${lock * 100}%`;
  $('crtWrap').classList.toggle('locking', lock > 0.03 && mode === 'tune');
  $('dialGrip').style.transform = `rotate(${pos * 360 / PER_REV}deg)`;
  let st = '~ static ~';
  if (mode === 'spoof') st = 'spoofed! that one was fake';
  else if (mode === 'grem') st = boomed ? 'kaboom. gremlin down.' : 'uh oh. gremlin!';
  else if (mode !== 'tune') st = 'caught!';
  else if (best && T < best.duck && dist < 8) st = 'it got spooked... go slow';
  else if (best && q > 0.5) st = `locking ${'▮'.repeat(Math.round(lock * 8))}${'▯'.repeat(8 - Math.round(lock * 8))}`;
  else if (q > 0.15) st = 'almost... fine tune';
  else if (best && beh(best) === 'fade' && dist < 3 && sstr(best) < 0.4) st = 'it went under... wait for it';
  else if (near > 0.35) st = 'closer...';
  else if (near > 0.06) st = 'something faint...';
  if (st !== lastStatus) { lastStatus = st; $('status').textContent = st; }
}
function renderBands() {
  const el = $('bands'); el.innerHTML = '';
  BANDS.forEach((B, i) => {
    const b = document.createElement('button');
    const ok = unlocked(i);
    b.textContent = ok ? B.name : `${B.name} · ${B.need}`;
    b.className = (i === band ? 'on ' : '') + (ok ? '' : 'locked ') + (ok && !save.hints['band' + i] && i !== band ? 'new' : '');
    b.onclick = () => setBand(i);
    el.appendChild(b);
  });
}
function renderTop() {
  $('count').textContent = save.caught.length;
  const bt = bounty();
  const w = $('wanted'), cv = $('wantedCv'), c2 = cv.getContext('2d');
  c2.clearRect(0, 0, 24, 24);
  if (bt.done) {
    const rec = save.caught.slice().reverse().find(r => r.bounty) || null;
    if (rec) c2.drawImage(crOfRec(rec).fr[0], 0, 0);
    w.classList.add('done'); $('wantedTxt').textContent = `★ ${save.stats.stars}`;
  } else {
    const px = silhouette(bt.body, bt.b);
    const t = toCanvas(px); c2.drawImage(t, 0, 0);
    c2.globalCompositeOperation = 'source-in'; c2.fillStyle = '#ffb347'; c2.fillRect(0, 0, 24, 24); c2.globalCompositeOperation = 'source-over';
    w.classList.remove('done'); $('wantedTxt').textContent = 'WANTED';
  }
}
$('wanted').onclick = () => {
  const bt = bounty();
  A.blip(76, 0.06, 'triangle');
  if (bt.done) toast(`Today's WANTED is caught. ★ <b>${save.stats.stars}</b> total. A new one shows up tomorrow.`);
  else toast(`<b>WANTED today:</b> a <b>${speciesName(bt.b, bt.body)}</b> (that shape, on <b>${BANDS[bt.b].full}</b>). Catch one for a ★.`, 5000);
};
$('mute').onclick = () => {
  save.mute = !save.mute; persist(); A.setMuted(save.mute);
  $('mute').classList.toggle('off', save.mute);
};

// ---------- input: dial ----------
const dial = $('dial');
let lastAng = 0, dragV = 0, lastMoveT = 0;
function ang(e) { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); }
dial.addEventListener('pointerdown', e => {
  if (!powered) return;
  dial.setPointerCapture(e.pointerId); dragging = true; vel = 0; dragV = 0; lastAng = ang(e); lastMoveT = performance.now();
  dial.classList.add('grab'); $('dialHint').style.opacity = 0;
});
dial.addEventListener('pointermove', e => {
  if (!dragging) return;
  const a = ang(e); let d = a - lastAng; lastAng = a;
  if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
  const dd = d / (2 * Math.PI) * PER_REV;
  const now = performance.now(), dts = Math.max(0.004, (now - lastMoveT) / 1000); lastMoveT = now;
  dragV = dragV * 0.6 + (dd / dts) * 0.4;
  if (mode === 'tune') move(dd);
});
const endDrag = () => { if (!dragging) return; dragging = false; dial.classList.remove('grab'); vel = performance.now() - lastMoveT < 80 ? clamp(dragV, -70, 70) : 0; };
dial.addEventListener('pointerup', endDrag); dial.addEventListener('pointercancel', endDrag);

// ---------- input: drag the waterfall ----------
const wfWrap = $('wfWrap');
let wfX = null;
wfWrap.addEventListener('pointerdown', e => { if (!powered) return; wfWrap.setPointerCapture(e.pointerId); wfX = e.clientX; dragging = true; vel = 0; dragV = 0; lastMoveT = performance.now(); });
wfWrap.addEventListener('pointermove', e => {
  if (wfX === null) return;
  const r = wfWrap.getBoundingClientRect(), dd = -(e.clientX - wfX) / r.width * SPAN; wfX = e.clientX;
  const now = performance.now(), dts = Math.max(0.004, (now - lastMoveT) / 1000); lastMoveT = now;
  dragV = dragV * 0.6 + (dd / dts) * 0.4;
  if (mode === 'tune') move(dd);
});
const endWf = () => { if (wfX === null) return; wfX = null; dragging = false; vel = performance.now() - lastMoveT < 80 ? clamp(dragV, -70, 70) : 0; };
wfWrap.addEventListener('pointerup', endWf); wfWrap.addEventListener('pointercancel', endWf);

// ---------- power ----------
$('power').onclick = () => {
  A.init(); A.setMuted(save.mute); A.powerOn(); vib(40);
  powered = true;
  $('crtOff').classList.add('gone'); $('crtWrap').classList.add('on');
  sizeCRT(); sizeScale();
  if (save.caught.length === 0) {
    $('dialHint').textContent = 'spin the dial →'; $('dialHint').classList.add('go');
    setTimeout(() => toast("Something's <b>living in the static</b>. Spin the dial (or drag the waterfall) and listen for a tune.", 6000), 700);
  } else if (isNight()) setTimeout(() => toast('<b>Night skip</b> is on: rare signals come in twice as often.'), 700);
};

// ---------- tabs ----------
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => showView(b.dataset.v));
function showView(v) {
  if (v === view) return;
  view = v; A.blip(v === 'tune' ? 72 : v === 'station' ? 76 : 79, 0.05, 'triangle', 0.12); vib(8);
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  if (v === 'station') { sizeStation(); syncActors(); }
  if (v === 'log') renderLog();
  if (v === 'tune') { requestAnimationFrame(() => { sizeCRT(); sizeScale(); clearWF(); }); }
  if (v !== 'station' && onAir) setOnAir(false);
}

// ---------- card ----------
function openCard(rec, o = {}) {
  const c = crOfRec(rec), g = c.g, B = BANDS[rec.b];
  const onSt = save.station.includes(rec.id), muted = save.mutes.includes(rec.id);
  const d = new Date(rec.t);
  const stamp = rec.gr ? '<div class="stamp">DEFUSED</div>' : rec.sh ? '<div class="stamp gold">CLEAR CHANNEL</div>' : '';
  const top = o.isNew && rec.newSp ? '<div class="stamp gold new">NEW SPECIES</div>' : o.isNew && rec.bounty ? '<div class="stamp gold new">WANTED ★</div>' : '';
  $('card').innerHTML = `${top}
    <div class="qsl"><span>QSL · SQUELCH</span><span>${B.full.toUpperCase()}</span></div>
    <div class="call">${g.call}</div>${stamp}
    <div class="art"><canvas width="24" height="24" style="background:hsl(${B.hue} 40% 16%)"></canvas>
      <div class="meta"><b>${g.name}</b>${speciesName(rec.b, g.body, rec.gr)}<br><span class="rar r${rec.r}">${RARITY[rec.r].toUpperCase()}</span><br>${rec.f} MHz</div></div>
    <div class="bio">${g.bio}</div>
    <div class="rst"><span>UR SIG RST 5${4 + rec.r + (rec.sh ? 1 : 0)}9</span><span>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>
    <div class="btns"><button id="cHear">▶ HEAR</button><button id="cSt">${onSt ? 'STATION ✓' : '+ STATION'}</button>${onSt ? `<button id="cMute">${muted ? 'UNMUTE' : 'MUTE'}</button>` : ''}<button class="main" id="cClose">${o.isNew ? 'KEEP LISTENING' : 'CLOSE'}</button></div>`;
  const cv = $('card').querySelector('canvas'), c2 = cv.getContext('2d');
  c2.imageSmoothingEnabled = false; c2.drawImage(c.fr[0], 0, 0);
  $('modal').classList.remove('hidden');
  $('cHear').onclick = () => { const t = A.now() + 0.03; g.song.forEach((n, i) => A.note(n, t + i * A.STEP, A.STEP * 0.9, B.wave, 'fx', 0, 0.3)); vib(10); };
  $('cSt').onclick = () => {
    const i = save.station.indexOf(rec.id);
    if (i >= 0) save.station.splice(i, 1);
    else if (save.station.length >= 8) { toast('Station is full (8). Take one off first.'); return; }
    else save.station.push(rec.id);
    persist(); A.blip(i >= 0 ? 60 : 72, 0.06, 'triangle'); syncActors(); openCard(rec, o);
  };
  if ($('cMute')) $('cMute').onclick = () => {
    const i = save.mutes.indexOf(rec.id); if (i >= 0) save.mutes.splice(i, 1); else save.mutes.push(rec.id);
    persist(); openCard(rec, o);
  };
  $('cClose').onclick = () => {
    $('modal').classList.add('hidden'); A.blip(67, 0.05, 'triangle', 0.1);
    if (o.isNew) afterCard(rec);
    if (view === 'log') renderLog();
  };
}

// ---------- station ----------
const stv = $('stv'), stx = stv.getContext('2d');
let actors = [], noteQ = [], notes = [];
function sizeStation() {
  const r = stv.getBoundingClientRect();
  if (r.width > 10) { stv.width = 180; stv.height = Math.max(160, Math.round(180 * r.height / r.width)); }
}
function syncActors() {
  const H = stv.height;
  actors = save.station.filter(id => save.caught.some(r => r.id === id)).map((id, i) =>
    actors.find(a => a.id === id) || { id, x: 8 + ((i * 37) % 120), y: 20 + Math.random() * (H - 120), vx: (Math.random() - 0.5) * 30, vy: 0, glow: 0, face: 1 });
  $('stHint').textContent = actors.length ? `${actors.length}/8 on your station. Tap ON AIR to hear them play together. Tap one for its card.` : 'Catch critters and they move in here. Up to 8 at a time.';
}
function setOnAir(on) {
  onAir = on; $('onair').classList.toggle('on', on);
  if (on) { A.init(); vib([20, 30, 20]); hintOnce('onair', 'Every critter plays its own tune. Mute some from their cards to change the mix.'); }
}
$('onair').onclick = () => { if (!actors.length) { toast('Nobody on your station yet. Go catch one!'); return; } setOnAir(!onAir); };
stv.addEventListener('click', e => {
  const r = stv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * stv.width, y = (e.clientY - r.top) / r.height * stv.height;
  for (let i = actors.length - 1; i >= 0; i--) {
    const a = actors[i];
    if (x >= a.x && x <= a.x + 48 && y >= a.y && y <= a.y + 48) {
      const rec = save.caught.find(r => r.id === a.id); if (rec) { a.vy = -90; A.blip(84, 0.05, 'triangle'); openCard(rec); }
      return;
    }
  }
});
function drawStation(dt) {
  const Wd = stv.width, H = stv.height, floor = H - 22;
  stx.imageSmoothingEnabled = false;
  const g = stx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d1020'); g.addColorStop(1, '#1b1226');
  stx.fillStyle = g; stx.fillRect(0, 0, Wd, H);
  stx.fillStyle = 'rgba(120,140,255,0.06)';
  for (let x = 0; x < Wd; x += 12) stx.fillRect(x, 0, 1, floor);
  for (let y = 0; y < floor; y += 12) stx.fillRect(0, y, Wd, 1);
  // on air sign
  stx.fillStyle = onAir ? '#ff4d5e' : '#3a1b1f'; stx.fillRect(Wd / 2 - 26, 6, 52, 14);
  stx.font = 'bold 9px ui-monospace, Menlo, Consolas, monospace'; stx.textAlign = 'center'; stx.textBaseline = 'middle';
  stx.fillStyle = onAir ? '#fff' : '#6a3a40'; stx.fillText('ON AIR', Wd / 2, 13.5);
  if (onAir) { stx.fillStyle = 'rgba(255,77,94,0.18)'; stx.fillRect(Wd / 2 - 30, 3, 60, 20); }
  // floor
  for (let x = 0; x < Wd; x += 8) { stx.fillStyle = (x / 8) % 2 ? '#2a1d33' : '#33243f'; stx.fillRect(x, floor, 8, 22); }
  stx.fillStyle = '#4b3560'; stx.fillRect(0, floor, Wd, 2);
  // queued note events -> hops
  const now = A.now();
  for (let i = noteQ.length - 1; i >= 0; i--) if (noteQ[i].at <= now) {
    const a = actors.find(a => a.id === noteQ[i].id);
    if (a) { a.vy = Math.min(a.vy, -55 - Math.random() * 25); a.glow = 1; notes.push({ x: a.x + 24 + (Math.random() - 0.5) * 16, y: a.y, life: 1.1, c: noteQ[i].c }); }
    noteQ.splice(i, 1);
  }
  if (!actors.length) {
    stx.fillStyle = '#6b5d8a'; stx.font = 'bold 10px ui-monospace, Menlo, Consolas, monospace';
    stx.fillText('NO CRITTERS YET', Wd / 2, H / 2 - 6); stx.font = '8px ui-monospace, Menlo, Consolas, monospace'; stx.fillText('go tune something in', Wd / 2, H / 2 + 8);
  }
  for (const a of actors) {
    const rec = save.caught.find(r => r.id === a.id); if (!rec) continue;
    const c = crOfRec(rec), muted = save.mutes.includes(a.id);
    a.vy += 260 * dt; a.y += a.vy * dt; a.x += a.vx * dt;
    if (a.y > floor - 46) { a.y = floor - 46; a.vy = 0; if (Math.random() < dt * (onAir ? 0.2 : 0.7)) a.vy = -70 - Math.random() * 60; if (Math.random() < dt * 0.4) a.vx = (Math.random() - 0.5) * 50; }
    if (a.x < 0) { a.x = 0; a.vx = Math.abs(a.vx); } if (a.x > Wd - 48) { a.x = Wd - 48; a.vx = -Math.abs(a.vx); }
    if (a.y < 26) { a.y = 26; a.vy = Math.abs(a.vy) * 0.3; }
    a.glow = Math.max(0, a.glow - dt * 3);
    // shadow-free glow
    if (a.glow > 0) { stx.fillStyle = `hsla(${BANDS[rec.b].hue},100%,65%,${a.glow * 0.35})`; stx.beginPath(); stx.arc(a.x + 24, a.y + 26, 26, 0, 7); stx.fill(); }
    const fr = c.fr[((T * 1000 + c.g.seed % 3000) % 3100) < 140 ? 1 : 0];
    stx.globalAlpha = muted ? 0.4 : 1;
    stx.drawImage(fr, Math.round(a.x), Math.round(a.y), 48, 48);
    stx.globalAlpha = 1;
    if (muted) { stx.fillStyle = '#9a8fb8'; stx.font = '8px ui-monospace, monospace'; stx.fillText('zz', a.x + 40, a.y + 4); }
    if (rec.r === 3 || rec.sh) { stx.fillStyle = rec.sh ? '#ffe680' : `hsl(${(T * 200) % 360} 100% 70%)`; const k = T * 3 + a.x; stx.fillRect(a.x + 24 + Math.cos(k) * 26 | 0, a.y + 24 + Math.sin(k) * 22 | 0, 2, 2); }
  }
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i]; n.life -= dt; if (n.life <= 0) { notes.splice(i, 1); continue; }
    n.y -= 26 * dt; stx.globalAlpha = Math.min(1, n.life * 1.5); stx.fillStyle = n.c;
    const x = n.x | 0, y = n.y | 0; stx.fillRect(x, y, 3, 2); stx.fillRect(x + 2, y - 6, 1, 6); stx.fillRect(x + 2, y - 6, 3, 1);
    stx.globalAlpha = 1;
  }
}

// ---------- the beat: tuner voice + station band ----------
A.setStepHandler((step, when) => {
  if (powered && view === 'tune' && mode === 'tune' && voiceSig) {
    const s = voiceSig, c = crOfSig(s);
    const n = s.kind === 's' ? (step % 2 ? -1 : c.g.root + 12) : c.g.song[step % 8];
    if (n >= 0) A.note(n, when, A.STEP * 0.9, s.kind === 's' ? 'sine' : BANDS[band].wave, 'voice', (pos - sx(s)) * 60, 0.5, s.kind === 's' ? 0 : 14);
  }
  if (onAir && view === 'station') {
    const live = actors.filter(a => !save.mutes.includes(a.id));
    const v = 0.26 / Math.sqrt(Math.max(1, live.length));
    for (const a of live) {
      const rec = save.caught.find(r => r.id === a.id); if (!rec) continue;
      const g = crOfRec(rec).g, n = g.song[step % 8];
      if (n >= 0) { A.note(n, when, A.STEP * 0.85, BANDS[rec.b].wave, 'station', 0, v); noteQ.push({ id: a.id, at: when, c: `hsl(${BANDS[rec.b].hue} 100% 70%)` }); }
    }
    if (step % 2 === 0) A.note(step % 8 === 0 ? 36 : 43, when, 0.09, 'sine', 'station', 0, step % 8 === 0 ? 0.35 : 0.12);
  }
});

// ---------- log ----------
function renderLog() {
  const species = new Map();
  for (const r of save.caught) { const k = recSpecies(r); if (!species.has(k)) species.set(k, r); }
  $('logstats').innerHTML = `<div><b>${save.caught.length}</b><small>caught</small></div><div><b>${species.size}/${TOTAL_SPECIES}</b><small>species</small></div><div><b>★${save.stats.stars}</b><small>wanted</small></div><div><b>${save.stats.spoof}</b><small>spoofed you</small></div>`;
  const dex = $('dex'); dex.innerHTML = '';
  BANDS.forEach((B, b) => {
    const row = document.createElement('div'); row.className = 'dexrow';
    let got = 0; for (let k = 0; k < 8; k++) if (species.has(`${b}:${k}`)) got++; if (species.has(`g${b}`)) got++;
    row.innerHTML = `<h4 style="color:hsl(${B.hue} 100% 65%)">${B.full.toUpperCase()} <span>${unlocked(b) ? `${got}/9` : 'locked'}</span></h4>`;
    if (!unlocked(b)) { const d = document.createElement('div'); d.className = 'dexlocked'; d.textContent = `Catch ${B.need} critters to open this band.`; row.appendChild(d); dex.appendChild(row); return; }
    const grid = document.createElement('div'); grid.className = 'dexgrid';
    for (let k = 0; k < 9; k++) {
      const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
      const c2 = cv.getContext('2d');
      const key = k < 8 ? `${b}:${k}` : `g${b}`, rec = species.get(key);
      if (k === 8) cv.classList.add('grem');
      if (rec) { cv.classList.add('got'); c2.drawImage(crOfRec(rec).fr[0], 0, 0); cv.onclick = () => openCard(rec); }
      else {
        const px = k < 8 ? silhouette(k, b) : sprite(genome(77, b, 0, false, true)).at(0).map((v, i) => i % 4 === 3 ? v : 0);
        c2.drawImage(toCanvas(px), 0, 0);
        c2.globalCompositeOperation = 'source-in'; c2.fillStyle = k < 8 ? '#2a241e' : '#3a1a1c'; c2.fillRect(0, 0, 24, 24);
        cv.onclick = () => { A.blip(50, 0.05); toast(`Not logged yet: <b>${speciesName(b, k, k === 8)}</b>`); };
      }
      grid.appendChild(cv);
    }
    row.appendChild(grid); dex.appendChild(row);
  });
  const el = $('catches'); el.innerHTML = '';
  if (!save.caught.length) { el.innerHTML = '<div class="empty">Nothing yet. The static is waiting.</div>'; return; }
  save.caught.slice().reverse().slice(0, 160).forEach(r => {
    const b = document.createElement('button'); b.className = 'r' + r.r;
    const c = crOfRec(r), cv = document.createElement('canvas'); cv.width = cv.height = SIZE; cv.getContext('2d').drawImage(c.fr[0], 0, 0);
    b.appendChild(cv); const s = document.createElement('span'); s.textContent = c.g.name; b.appendChild(s);
    b.onclick = () => openCard(r);
    el.appendChild(b);
  });
}

// ---------- lifecycle ----------
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { A.suspend(); save.pos[band] = pos; persist(); }
  else if (powered) A.resume();
});
addEventListener('pagehide', () => { save.pos[band] = pos; persist(); });
setInterval(() => { if (powered) { save.pos[band] = pos; persist(); } }, 5000);
addEventListener('resize', () => { sizeCRT(); sizeScale(); if (view === 'station') sizeStation(); });
if (isNight()) app.classList.add('night');

applyBandLook(); renderBands(); renderTop(); sizeCRT(); sizeScale();
$('freq').textContent = freqOf(band, pos); $('freqGhost').textContent = freqOf(band, pos).replace(/\d/g, '8');
$('dialGrip').style.transform = `rotate(${pos * 360 / PER_REV}deg)`;
if (save.mute) $('mute').classList.add('off');
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

// test hook (used by the local checks only)
window.__sq = { get state() { return { band, pos, mode, lock, q, near, view, caught: save.caught.length, sigs: (sigs[band] || []).map(s => ({ x: sx(s), kind: s.kind, str: sstr(s) })) }; }, tuneTo: x => { pos = x; lastWfPos = x; }, plant: k => { const s = spawn(band, { x: pos + 0.2, age: 3 }); s.kind = k; if (k === 's') s.rar = 2; if (k === 'g') { s.rar = 0; s.hopT = T + 99; } sigs[band].push(s); }, give: n => { for (let i = 0; i < n; i++) save.caught.push({ id: 't' + i + Math.random(), s: i * 977, b: i % 2, r: i % 4, sh: false, gr: false, fb: -1, f: '100.0', t: Date.now() }); persist(); renderBands(); renderTop(); }, power: () => $('power').click() };
