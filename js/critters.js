// Pure critter maker: no DOM. Seeded RNG, pixel sprites, names, bios, songs.
export const SIZE = 24;

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const ri = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));

export const BANDS = [
  { id: 'fm', name: 'FM', full: 'FM Broadcast', lo: 88, hi: 108, dec: 1, hue: 188, wave: 'triangle', beh: 'still', need: 0, call: 'K',
    tip: 'Easy listening. They sit still and hum.' },
  { id: 'air', name: 'AIR', full: 'Airband', lo: 118, hi: 137, dec: 3, hue: 38, wave: 'square', beh: 'drift', need: 3, call: 'N',
    tip: 'Airband critters drift. Follow them with the dial.' },
  { id: 'sea', name: 'MARINE', full: 'Marine VHF', lo: 156, hi: 162, dec: 3, hue: 205, wave: 'sine', beh: 'fade', need: 7, call: 'S',
    tip: 'Marine critters bob on the waves. Lock when they surface.' },
  { id: 'ham', name: 'HAM', full: '2 m Ham', lo: 144, hi: 148, dec: 3, hue: 112, wave: 'square', beh: 'shy', need: 12, call: 'W',
    tip: 'Ham critters are shy. Spin fast near one and it ducks.' },
  { id: 'sat', name: 'SAT', full: 'Weather Sats', lo: 137, hi: 138, dec: 4, hue: 280, wave: 'sawtooth', beh: 'pass', need: 18, call: 'Q',
    tip: 'Satellites pass over and slide away. Catch them mid-pass.' },
  { id: 'num', name: '???', full: 'Numbers', lo: 4, hi: 9, dec: 3, hue: 350, wave: 'sine', beh: 'hop', need: 25, call: 'X',
    tip: 'Nobody knows who runs this band. Things here hop.' },
];
export const DETENTS = 200;
export const BODIES = ['Blob', 'Tube', 'Sprite', 'Telly', 'Jelly', 'Wiggler', 'Spike', 'Wisp'];
export const RARITY = ['common', 'odd', 'rare', 'mythic'];

// ---------- genome ----------
export function genome(seed, band, rar = 0, shiny = false, grem = false, forceBody = -1) {
  const r = rng(seed * 7 + band * 1013 + 1);
  const B = BANDS[band];
  const g = { seed, band, rar, shiny, grem };
  g.body = grem ? 6 : forceBody >= 0 ? forceBody : ri(r, 0, 7);
  g.hue = grem ? 352 : (B.hue + ri(r, -45, 45) + 360) % 360;
  if (!grem && r() < 0.25) g.hue = ri(r, 0, 359);
  g.sat = ri(r, 55, 85);
  g.acc = (g.hue + pick(r, [150, 180, 40, -40, 120])) % 360;
  g.tipHue = (g.hue + pick(r, [0, 60, 180, 200])) % 360;
  g.w = ri(r, 0, 3);           // width variant
  g.h = ri(r, 0, 3);           // height variant
  g.eyes = grem ? 2 : pick(r, [1, 2, 2, 2, 3, 4]); // 4 = visor
  g.look = ri(r, -1, 1);
  g.mouth = grem ? 'fang' : pick(r, ['smile', 'smile', 'o', 'flat', 'fang', 'none', 'grin']);
  g.ant = g.body === 3 ? 'ears' : pick(r, ['one', 'two', 'two', 'one', 'none']);
  if (rar >= 1 && g.ant === 'none') g.ant = 'two';
  g.antH = ri(r, 2, 5);
  g.pat = pick(r, ['none', 'spots', 'stripes', 'belly', 'belly']);
  if (rar >= 1 && g.pat === 'none') g.pat = 'spots';
  if (rar >= 3) g.pat = 'rainbow';
  g.brows = grem || r() < 0.15;
  // song: 8 steps, pentatonic, some rests
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  g.root = pick(r, [55, 57, 60, 62, 64]) - (g.body === 0 || g.body === 6 ? 12 : 0);
  g.song = [];
  let last = ri(r, 0, 5);
  for (let i = 0; i < 8; i++) {
    if (i > 0 && r() < 0.26) { g.song.push(-1); continue; }
    last = Math.max(0, Math.min(9, last + ri(r, -2, 2)));
    g.song.push(g.root + scale[last]);
  }
  if (g.song.every(n => n < 0)) g.song[0] = g.root;
  g.name = makeName(r);
  g.call = `${B.call}${ri(r, 0, 9)}${pick(r, ['', '-'])}${letters(r, 3)}`;
  g.bio = `Loves ${pick(r, LIKES)}. Afraid of ${pick(r, FEARS)}. ${pick(r, QUIRKS)}`;
  if (grem) { g.name = 'Gremlin ' + g.name; g.bio = 'A jammer. Hops channels, chews coax, explodes when cornered. ' + pick(r, QUIRKS); }
  return g;
}
function letters(r, n) { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(65 + Math.floor(r() * 26)); return s; }
const S1 = ['blo', 'zib', 'fu', 'wex', 'pim', 'gor', 'nub', 'ska', 'tri', 'mo', 'qua', 'zor', 'lum', 'bep', 'dri', 'kro', 'yip', 'vun', 'glo', 'sni', 'bo', 'fiz', 'hum', 'twe', 'plo', 'squi', 'dub', 'ra', 'jib', 'oo'];
const S2 = ['rp', 'zzle', 'mbo', 'x', 'nk', 'bble', 'p', 'dle', 'tch', 'ff', 'mo', 'zo', 'bit', 'nus', 'ggle', 'ps', 'mp', 'dge', 'lo', 'bert', 'kins', 'zy'];
function makeName(r) {
  let n = pick(r, S1) + pick(r, S2);
  if (r() < 0.2) n += pick(r, S2);
  return n[0].toUpperCase() + n.slice(1);
}
const LIKES = ['dial tone', 'the 3 a.m. weather loop', 'fax handshakes', 'CRT hum', 'warm vacuum tubes', 'elevator music',
  'being on the waterfall', 'the number 7', 'clean squelch', 'static cling', 'VHS tracking lines', 'dead air',
  'modem screams', 'the emergency test tone', 'pocket lint', 'a good antenna', 'Morse puns', 'its own echo',
  'blinking 12:00', 'a fresh battery', 'rabbit ears', 'scanner chatter', 'being called "copy"', 'the DVD menu loop'];
const FEARS = ['microwave ovens', 'the mute button', 'tinfoil hats', 'Pi-hole', 'Bluetooth pairing', 'firmware updates',
  'being podcasted', 'the 5G tower', 'HDMI', 'a grounded cable', 'auto-tune', 'unplugged things', 'the off switch',
  'phishing links', 'two-factor codes', 'the Faraday cage', 'dragons (fair)', 'lag', 'captchas', 'the shredder'];
const QUIRKS = ['Hums in B-flat when nervous.', 'Has never once been on time.', 'Thinks it is a weather balloon.',
  'Collects lost car-radio presets.', 'Will not stop saying "copy that".', 'Insists the moon is a repeater.',
  'Sleeps in the gap between stations.', 'Once fought a baby monitor and lost.', 'Is 40% reverb.',
  'Pretends to be a numbers station to seem mysterious.', 'Waves at satellites. They never wave back.',
  'Is technically a pirate.', 'Owes a ham operator twenty bucks.', 'Thinks static is applause.',
  'Is wanted in three bands.', 'Speedruns the dial.', 'Has a CRT tan.', 'Files tickets nobody reads.',
  'Escalates everything to tier 3.', 'Claims it invented the waterfall.', 'Can only count to 599.'];

// ---------- color ----------
function hsl(h, s, l) {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

// ---------- shape ----------
// returns layer grid: 0 empty, 2 body, 5 wing/limb (accent), set via symmetric functions
function shape(g) {
  const N = SIZE, grid = new Uint8Array(N * N);
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N) grid[y * N + x] = v; };
  const w = g.w, h = g.h;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ax = Math.abs(x - 11.5), v = (() => {
      switch (g.body) {
        case 0: { // blob
          const rx = 7 + w, ry = 6 + h * 0.8, cy = 14.5;
          const dy = (y - cy) / ry, dx = ax / rx;
          return (dx * dx + dy * dy < 1 && y < 21) ? 2 : 0; }
        case 1: { // tube
          const hw = 4 + w * 0.7, top = 7 - h, bot = 21, rr = 3;
          if (y < top || y > bot || ax > hw) return 0;
          const cx = hw - rr, cy = y < top + rr ? top + rr : y > bot - rr ? bot - rr : y;
          if (ax > cx && Math.hypot(ax - cx, y - cy) > rr + 0.3) return 0;
          return 2; }
        case 2: { // sprite (fairy dude)
          const r = 5 + w * 0.4, cy = 13;
          if (Math.hypot(ax, y - cy) < r) return 2;
          const wx = (ax - (r + 2.5)) / 3, wy = (y - (cy - 3)) / (4 + h * 0.4);
          if (wx * wx + wy * wy < 1) return 5;
          const wx2 = (ax - (r + 1.5)) / 2, wy2 = (y - (cy + 3)) / 2.2;
          if (wx2 * wx2 + wy2 * wy2 < 1) return 5;
          return 0; }
        case 3: { // telly
          const hw = 7 + w * 0.5, top = 8 - h * 0.5, bot = 18;
          if (y >= top && y <= bot && ax <= hw) return 2;
          if (y > bot && y <= 21 && ax >= 3 && ax <= 4.5) return 5;
          return 0; }
        case 4: { // jelly
          const rx = 7 + w * 0.6, ry = 6 + h * 0.4, cy = 12.5;
          if (y <= cy && (ax / rx) ** 2 + ((y - cy) / ry) ** 2 < 1) return 2;
          if (y > cy && y < cy + 1.5 && ax < rx) return 2;
          const col = Math.floor(ax);
          if (y > cy && ax < rx - 1 && col % 2 === 0) {
            const len = 5 + ((col * 7 + g.seed) % 4) + h * 0.5;
            if (y < cy + 1.5 + len) return 5;
          }
          return 0; }
        case 5: { // wiggler
          const segs = [[7 - h * 0.3, 5 + w * 0.3], [11.5, 4.6 + w * 0.3], [15.5, 4.2 + w * 0.2], [19.5, 3.6]];
          for (const [cy, r] of segs) if (Math.hypot(ax, y - cy) < r) return 2;
          for (const [cy, r] of segs.slice(1)) if (Math.abs(y - cy) < 0.8 && ax >= r && ax < r + 2) return 5;
          return 0; }
        case 6: { // spike
          const cy = 13, r = 5.5 + w * 0.3, n = 4 + (g.h % 3);
          const th = Math.atan2(y - cy, ax), d = Math.hypot(ax, y - cy);
          const spike = 3.5 * Math.pow(Math.max(0, Math.cos(n * th / 1)), 6);
          return d < r + spike ? 2 : 0; }
        case 7: { // wisp
          const r = 6 + w * 0.5, cy = 10;
          if (Math.hypot(ax, y - cy) < r) return 2;
          const edge = 19 + h * 0.5 + Math.sin(ax * 1.6) * 1.4;
          if (y >= cy && y < edge && ax < r - 0.2 + (y - cy) * 0.06) return 2;
          return 0; }
      }
      return 0;
    })();
    if (v) set(x, y, v);
  }
  return grid;
}

// Build RGBA frames [open, blink]
export function sprite(g) {
  const N = SIZE, base = shape(g);
  const sat = g.shiny ? 95 : g.sat, hue = g.shiny ? 46 : g.hue;
  const C = {
    out: g.rar >= 2 ? hsl(g.tipHue, 90, 22) : hsl(hue, 45, 9),
    dark: hsl(hue, sat, g.shiny ? 42 : 34), mid: hsl(hue, sat, g.shiny ? 58 : 50), light: hsl(hue, sat - 10, g.shiny ? 80 : 68),
    acc: g.shiny ? [250, 250, 240] : hsl(g.acc, 70, 60), accD: g.shiny ? [210, 200, 170] : hsl(g.acc, 60, 44),
    eye: [244, 242, 232], pupil: [14, 14, 20], tip: hsl(g.tipHue, 100, 66), screen: [10, 26, 20],
  };
  const frames = [];
  for (let f = 0; f < 2; f++) {
    const px = new Uint8ClampedArray(N * N * 4);
    const col = new Array(N * N).fill(null);
    const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N) ? 0 : base[y * N + x];
    // antennas first (so outline wraps them)
    const top = (() => { for (let y = 0; y < N; y++) for (let x = 11; x <= 12; x++) if (at(x, y) === 2) return y; return 8; })();
    const ant = [];
    const stalk = (x0, lean) => {
      for (let i = 1; i <= g.antH; i++) ant.push([x0 + Math.round(lean * i / g.antH), top - i, 'stalk']);
      ant.push([x0 + lean, top - g.antH - 1, 'tip']);
    };
    if (g.ant === 'one') { stalk(11, 0); stalk(12, 0); }
    if (g.ant === 'two') { stalk(9, -1); stalk(14, 1); }
    if (g.ant === 'ears') { stalk(9, -3); stalk(14, 3); }
    // body fill + shading
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = at(x, y); if (!v) continue;
      if (v === 5) { col[y * N + x] = (at(x - 1, y - 1) ? C.acc : C.acc); if (!at(x + 1, y + 1)) col[y * N + x] = C.accD; continue; }
      let c = C.mid;
      if (!at(x - 1, y - 1) || !at(x, y - 1)) c = C.light;
      else if (!at(x + 1, y + 1) || !at(x, y + 1)) c = C.dark;
      col[y * N + x] = c;
    }
    // pattern
    const r = rng(g.seed + 99);
    const rowRainbow = y => hsl(y * 22 + g.hue, 85, 60);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (at(x, y) !== 2) continue;
      const ax = Math.abs(x - 11.5);
      if (g.pat === 'stripes' && y % 3 === 0 && at(x, y - 1) && at(x, y + 1)) col[y * N + x] = C.accD;
      if (g.pat === 'belly' && ax < 3.5 && y > top + 7 && at(x, y + 1) && at(x - 1, y) && at(x + 1, y)) col[y * N + x] = C.acc;
      if (g.pat === 'rainbow' && y % 2 === 0 && at(x, y - 1) && at(x, y + 1)) col[y * N + x] = rowRainbow(y);
    }
    if (g.pat === 'spots') {
      for (let i = 0; i < 4; i++) {
        const x = ri(r, 2, 11), y = ri(r, top + 2, 20);
        if (at(x, y) === 2 && at(x + 1, y) === 2 && at(x, y + 1) === 2) {
          for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { col[(y + dy) * N + x + dx] = C.accD; col[(y + dy) * N + (23 - x - dx)] = C.accD; }
        }
      }
    }
    // telly screen
    let faceY = top + Math.round(g.body === 1 ? 4 : g.body === 5 ? 2 : g.body === 2 ? 3 : 4);
    if (g.body === 3) {
      for (let y = top + 2; y <= 16; y++) for (let x = 0; x < N; x++) {
        const ax = Math.abs(x - 11.5);
        if (ax < 5 + g.w * 0.5 - 0.5 && at(x, y)) col[y * N + x] = C.screen;
      }
      faceY = top + 4;
    }
    if (g.body === 4) faceY = top + 4;
    if (g.body === 7) faceY = top + 4;
    // eyes
    const eyeC = g.body === 3 ? C.tip : C.eye;
    const put = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) col[y * N + x] = c; };
    const lk = g.look;
    const blink = f === 1;
    const eye2 = (ex, ey, big) => {
      if (blink) { put(ex, ey + 1, C.out); put(ex + 1, ey + 1, C.out); if (big) put(ex + 2, ey + 1, C.out); return; }
      const wdt = big ? 3 : 2;
      for (let dy = 0; dy < (big ? 3 : 2); dy++) for (let dx = 0; dx < wdt; dx++) put(ex + dx, ey + dy, eyeC);
      if (g.body !== 3) put(ex + (big ? 1 + lk : (lk > 0 ? 1 : 0)), ey + (big ? 1 : 1), C.pupil);
    };
    if (g.eyes === 1) eye2(10, faceY, true);
    if (g.eyes === 2 || g.eyes === 3) { eye2(8, faceY, false); eye2(14, faceY, false); }
    if (g.eyes === 3) eye2(11, faceY - 3, false);
    if (g.eyes === 4) { for (let x = 7; x <= 16; x++) put(x, faceY + 1, blink ? C.out : C.tip); if (!blink) put(12 + lk * 2, faceY + 1, C.eye); }
    if (g.brows && !blink) { put(8, faceY - 1, C.out); put(9, faceY - 2 + (g.grem ? 1 : 0), C.out); put(15, faceY - 1, C.out); put(14, faceY - 2 + (g.grem ? 1 : 0), C.out); }
    // mouth
    const my = faceY + (g.eyes === 1 ? 4 : 3);
    const mc = g.body === 3 ? C.tip : C.out;
    if (g.mouth === 'smile') { put(10, my, mc); put(11, my + 1, mc); put(12, my + 1, mc); put(13, my, mc); }
    if (g.mouth === 'grin') { for (let x = 9; x <= 14; x++) put(x, my, mc); put(9, my - 1, mc); put(14, my - 1, mc); }
    if (g.mouth === 'o') { put(11, my, mc); put(12, my, mc); put(11, my + 1, mc); put(12, my + 1, mc); }
    if (g.mouth === 'flat') { put(11, my, mc); put(12, my, mc); }
    if (g.mouth === 'fang') { for (let x = 10; x <= 13; x++) put(x, my, mc); put(10, my + 1, C.eye); put(13, my + 1, C.eye); }
    // antennas
    for (const [x, y, k] of ant) put(x, y, k === 'tip' ? C.tip : C.out);
    // outline
    const filled = i => col[i] !== null;
    const outline = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (filled(y * N + x)) continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < N && yy < N && filled(yy * N + xx) && !ant.some(a => a[0] === xx && a[1] === yy && a[2] === 'stalk');
      });
      if (n) outline.push(y * N + x);
    }
    for (const i of outline) col[i] = C.out;
    for (let i = 0; i < N * N; i++) if (col[i]) { px[i * 4] = col[i][0]; px[i * 4 + 1] = col[i][1]; px[i * 4 + 2] = col[i][2]; px[i * 4 + 3] = 255; }
    frames.push(px);
  }
  return frames;
}

// Silhouette of a body type (for the log's unknown slots)
export function silhouette(body, band) {
  const g = genome(4242 + body, band, 0, false, false, body);
  g.ant = body === 3 ? 'ears' : 'two';
  return sprite(g)[0].map((v, i) => (i % 4 === 3 ? v : 0));
}
