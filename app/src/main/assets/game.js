'use strict';
// Feeding Frenzy 2 - HTML5 engine that runs on the original game data. Joystick controls.
let VW = 800; const VH = 600;
const BASE = 'data/';
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let RK = 1;

// ---------- utils ----------
const rand = Math.random;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const norm = p => String(p).replace(/\\/g, '/').toLowerCase().replace(/^\.\//, '');
const num = (v, d = 0) => { const n = parseFloat(v); return isNaN(n) ? d : n; };
function rng(v, d) {
  if (v === undefined || v === null || v === '') return [d, d];
  const m = String(v).replace(/[()]/g, '').split(',').map(parseFloat);
  if (m.length >= 2 && !isNaN(m[1])) return [m[0], m[1]];
  return [isNaN(m[0]) ? d : m[0], isNaN(m[0]) ? d : m[0]];
}
const rv = r => r[0] + (r[1] - r[0]) * rand();
const pick = a => a[(rand() * a.length) | 0];
const sgn = v => v < 0 ? -1 : 1;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

// ---------- assets ----------
let xmlText = {}, fontsData = {}, ANIMS = {};
const imgCache = new Map();
let PACK = null, PIDX = {};
const urlCache = new Map();
const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', ogg: 'audio/ogg' };
function packBytes(p) { const e = PIDX[p]; return e ? PACK.slice(e[0], e[0] + e[1]) : null; }
function packUrl(p) {
  let u = urlCache.get(p); if (u) return u;
  const e = PIDX[p]; if (!e) return null;
  u = URL.createObjectURL(new Blob([new Uint8Array(PACK, e[0], e[1])], { type: MIME[p.split('.').pop()] || 'application/octet-stream' }));
  urlCache.set(p, u); return u;
}
const xmlCache = new Map();
function resolveImg(p) {
  p = norm(p);
  if (p.endsWith('.jpg')) { const q = p.slice(0, -4) + '.png'; if (PIDX[q]) return q; }
  return p;
}
function loadImg(p) {
  p = resolveImg(p);
  let e = imgCache.get(p);
  if (e) return e.promise;
  const u = packUrl(p);
  if (!u) { const pr = Promise.resolve(null); imgCache.set(p, { im: null, promise: pr }); return pr; }
  const im = new Image();
  const promise = new Promise(res => { im.onload = () => res(im); im.onerror = () => { console.warn('bad image', p); res(null); }; });
  im.src = u;
  imgCache.set(p, { im, promise });
  return promise;
}
function IMG(p) {
  const e = imgCache.get(resolveImg(p));
  return e && e.im && e.im.complete && e.im.naturalWidth ? e.im : null;
}
const loadAll = list => Promise.all(list.map(loadImg));
function X(path) {
  path = norm(path);
  if (xmlCache.has(path)) return xmlCache.get(path);
  let t = xmlText[path];
  if (t === undefined) { xmlCache.set(path, null); return null; }
  t = t.replace(/^﻿/, '').replace(/&(?!amp;|lt;|gt;|quot;|apos;|#)/g, '&amp;');
  const doc = new DOMParser().parseFromString(t, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) { console.warn('xml parse error', path); xmlCache.set(path, null); return null; }
  xmlCache.set(path, doc);
  return doc;
}
function at(el) {
  if (el._a) return el._a;
  const o = {};
  for (const a of el.attributes) o[a.name.toLowerCase()] = a.value;
  return (el._a = o);
}
const kids = (el, tag) => Array.from(el.children).filter(c => !tag || c.localName.toLowerCase() === tag.toLowerCase());

// ---------- color effects ----------
const tintCache = new Map();
function tintImg(im, effect, params) {
  if (!effect || effect === 'rainbow') return im;
  const key = im.src + '|' + effect + params;
  if (tintCache.has(key)) return tintCache.get(key);
  const hs = String(params).split(',').map(parseFloat);
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3] === 0) continue;
    if (effect === 'rgbadd') {
      p[i] = clamp(p[i] + hs[0] * 255, 0, 255); p[i + 1] = clamp(p[i + 1] + hs[1] * 255, 0, 255); p[i + 2] = clamp(p[i + 2] + hs[2] * 255, 0, 255);
      continue;
    }
    let r = p[i] / 255, gg = p[i + 1] / 255, b = p[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), df = mx - mn;
    let h = 0;
    if (df > 0) {
      if (mx === r) h = ((gg - b) / df) % 6; else if (mx === gg) h = (b - r) / df + 2; else h = (r - gg) / df + 4;
      h *= 60; if (h < 0) h += 360;
    }
    let s = mx === 0 ? 0 : df / mx, v = mx;
    h = (h + hs[0] + 720) % 360; s = clamp(s + hs[1], 0, 1); v = clamp(v + hs[2], 0, 1);
    const cc = v * s, xx = cc * (1 - Math.abs((h / 60) % 2 - 1)), m = v - cc;
    let rr = 0, g2 = 0, bb = 0;
    if (h < 60) { rr = cc; g2 = xx; } else if (h < 120) { rr = xx; g2 = cc; } else if (h < 180) { g2 = cc; bb = xx; }
    else if (h < 240) { g2 = xx; bb = cc; } else if (h < 300) { rr = xx; bb = cc; } else { rr = cc; bb = xx; }
    p[i] = (rr + m) * 255; p[i + 1] = (g2 + m) * 255; p[i + 2] = (bb + m) * 255;
  }
  g.putImageData(d, 0, 0);
  tintCache.set(key, c);
  return c;
}

// ---------- audio ----------
let AC = null, master = null, musicBus = null;
const SET = { music: 0.6, sfx: 1, stick: 1, btn: 1, fixed: false };
try { Object.assign(SET, JSON.parse(localStorage.getItem('ff2_set') || '{}')); } catch (e) { }
function saveSet() { try { localStorage.setItem('ff2_set', JSON.stringify(SET)); } catch (e) { } if (master) master.gain.value = SET.sfx; if (musicBus) musicBus.gain.value = SET.music; }
const sbuf = new Map();
let musicSrc = null, musicName = '', ambSrc = null;
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = SET.sfx; master.connect(AC.destination);
    musicBus = AC.createGain(); musicBus.gain.value = SET.music; musicBus.connect(AC.destination);
    for (const f in PIDX) if (f.endsWith('.ogg') && f.includes('/sounds/')) getBuf(f);
  } catch (e) { console.warn('audio init failed', e); }
}
function getBuf(path) {
  let e = sbuf.get(path);
  if (e) return e;
  e = Promise.resolve().then(() => { const b = packBytes(path); if (!b) throw new Error('not in pack'); return AC.decodeAudioData(b); }).catch(err => { console.warn('audio decode', path, err); return null; });
  sbuf.set(path, e);
  return e;
}
const snd = n => 'resource/sounds/' + n.toLowerCase() + '.ogg';
function sfx(name, vol = 1, pitch = 1) {
  if (!AC) return;
  getBuf(snd(name)).then(buf => {
    if (!buf) return;
    const s = AC.createBufferSource(); s.buffer = buf; s.playbackRate.value = pitch;
    const g = AC.createGain(); g.gain.value = vol; s.connect(g); g.connect(master); s.start();
  });
}
function stopMusic() {
  if (musicSrc) { try { musicSrc.stop(); } catch (e) { } musicSrc = null; }
  if (ambSrc) { try { ambSrc.stop(); } catch (e) { } ambSrc = null; }
  musicName = '';
}
// mapping guessed from analysing each MO3 subsong (tempo/brightness); the original table is not in the data
const MUSIC = { menumusic: 0, track1: 2, track2: 6, track3: 1, spookytrack: 4, dangertrack: 5, ufotrack: 3, bonustrack: 7 };
const AMB = [[['waterAmb1', 'waterAmb2'], 2, 4], [['wave1', 'wave2'], 3, 6], [['bubbles1', 'bubbles2'], 2, 7]]; const ambT = [3, 4, 3];
function ambience(dt) { for (let i = 0; i < AMB.length; i++) { ambT[i] -= dt; if (ambT[i] <= 0) { const a = AMB[i]; sfx(pick(a[0]), 0.35); ambT[i] = a[1] + rand() * (a[2] - a[1]) + 2; } } }
function playMusic(key, ambient = true, loop = true) {
  if (!AC) return;
  const n = MUSIC[String(key).toLowerCase()]; const path = 'resource/music/s' + (n === undefined ? 2 : n) + '.ogg';
  if (musicName === path && musicSrc) return;
  stopMusic(); musicName = path;
  getBuf(path).then(buf => {
    if (!buf || musicName !== path) return;
    const s = AC.createBufferSource(); s.buffer = buf; s.loop = loop;
    const g = AC.createGain(); g.gain.value = 0.8; s.connect(g); g.connect(musicBus); s.start();
    musicSrc = s;
  });
  if (ambient) getBuf(snd('waterloop1')).then(buf => {
    if (!buf || musicName !== path) return;
    const s = AC.createBufferSource(); s.buffer = buf; s.loop = true;
    const g = AC.createGain(); g.gain.value = 0.2; s.connect(g); g.connect(musicBus); s.start();
    ambSrc = s;
  });
}
function stinger(i) {
  if (!AC) return; stopMusic();
  const path = 'resource/music/s' + i + '.ogg'; musicName = path;
  getBuf(path).then(buf => { if (!buf || musicName !== path) return; const s = AC.createBufferSource(); s.buffer = buf; const g = AC.createGain(); g.gain.value = 0.8; s.connect(g); g.connect(musicBus); s.start(); musicSrc = s; });
}

// ---------- bitmap fonts ----------
const FONT = { text: 'resource/fonts/textfont.xml', b16: 'resource/fonts/font_barmeno16.xml', b20: 'resource/fonts/font_barmeno20.xml', b26: 'resource/fonts/font_barmeno26.xml', big: 'resource/fonts/font_bernardmt35.xml', bold: 'resource/fonts/boldfont.xml', score: 'resource/fonts/scorefont.xml', btn: 'resource/fonts/buttonfont.xml', info: 'resource/fonts/infofont.xml', menu: 'resource/fonts/menufont.xml', hud: 'resource/fonts/hudfont.xml' };
function textWidth(fk, str) {
  const f = fontsData[fk]; if (!f) return 0;
  let w = 0;
  for (const ch of str) { const g = f.glyphs[ch.charCodeAt(0)]; w += g ? g.w : f.space; }
  return w;
}
function drawText(fk, str, x, y, align = 'left', alpha = 1, sc = 1) {
  const f = fontsData[fk]; if (!f) return;
  const im = IMG(f.img); if (!im) return;
  const lines = String(str).split('\n');
  const prevA = ctx.globalAlpha; ctx.globalAlpha = prevA * alpha;
  let yy = y;
  for (const line of lines) {
    const w = textWidth(fk, line) * sc;
    let xx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    for (const ch of line) {
      const g = f.glyphs[ch.charCodeAt(0)];
      if (!g) { xx += f.space * sc; continue; }
      if (g.b > 0) ctx.drawImage(im, g.x, g.y, g.b, f.height, xx + g.a * sc, yy, g.b * sc, f.height * sc);
      xx += g.w * sc;
    }
    yy += (f.height + f.gap) * sc;
  }
  ctx.globalAlpha = prevA;
}
function wrapText(fk, str, maxw) {
  const out = [];
  for (const para of String(str).split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      const t = line ? line + ' ' + w : w;
      if (textWidth(fk, t) > maxw && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out.join('\n');
}
const cleanStr = s => String(s || '').replace(/\\n\s*/g, '\n').replace(/[ \t]{2,}/g, ' ').replace(/\n +/g, '\n').replace(/^\s+|\s+$/g, '');

// ---------- fish data (fishes.xml) ----------
let MODELS = {}, VISUALS = {}, BEHAVS = {};
function pairOf(s, d = [0, 0]) { if (!s) return d; const m = String(s).split(',').map(parseFloat); return [m[0] || 0, m[1] || 0]; }
function parseFishData() {
  const doc = X('resource/actors/fishes.xml'); if (!doc) return;
  for (const el of doc.documentElement.children) {
    const t = el.localName.toLowerCase(), a = at(el);
    if (t === 'model' || t === 'fishmodel') {
      const m = { name: a.name, anim: a.anim ? norm(a.anim) : null, image: a.image ? norm(a.image) : null, size: num(a.size, 0), eat: a.eatframe !== undefined ? num(a.eatframe) : -1, suck: a.suckframe !== undefined ? num(a.suckframe) : -1, menu: a.menu ? norm(a.menu) : null, stunScale: num(a.stunscale, 1), shapes: {}, anchors: {}, fish: t === 'fishmodel' };
      for (const c of el.children) {
        const ca = at(c), tn = c.localName.toLowerCase();
        if (tn === 'shape') {
          const [cx, cy] = pairOf(ca.center), [dx, dy] = pairOf(ca.diagonal);
          (m.shapes[ca.role] = m.shapes[ca.role] || []).push({ cls: ca.class, cx, cy, r: num(ca.radius), dx, dy });
        } else if (tn === 'anchor') m.anchors[ca.role] = pairOf(ca.location);
      }
      MODELS[String(a.name).toLowerCase()] = m;
    } else if (t === 'fishvisual') {
      VISUALS[String(a.name).toLowerCase()] = { model: String(a.model).toLowerCase(), ce: (a.coloreffect || '').toLowerCase(), cp: a.colorparams || '' };
    } else if (t === 'fishbehavior') {
      const b = { name: a.name, base: (a.basebehavior || '').toLowerCase(), react: [] };
      for (const k in a) {
        if (k === 'name' || k === 'basebehavior') continue;
        b[k] = (a[k].indexOf(',') >= 0 || a[k].indexOf('(') >= 0) ? rng(a[k], 0) : num(a[k], a[k] === 'true' ? 1 : 0);
      }
      for (const c of el.children) if (c.localName.toLowerCase() === 'react') { const ca = at(c); b.react.push({ cls: String(ca.class).toLowerCase(), act: String(ca.reaction).toLowerCase(), freq: num(ca.reactfreq, 1) }); }
      BEHAVS[String(a.name).toLowerCase()] = b;
    }
  }
}
const R1 = v => Array.isArray(v) ? v : [v === undefined ? 0 : v, v === undefined ? 0 : v];

// templates: visual -> {model, frames, w, h, anim}
const tpls = new Map();
function visTpl(name) {
  const key = String(name).toLowerCase();
  if (tpls.has(key)) return tpls.get(key).t;
  const v = VISUALS[key] || { model: key, ce: '', cp: '' };
  const m = MODELS[v.model];
  if (!m) { console.warn('no model for', name); tpls.set(key, { t: null }); return null; }
  const t = { name: key, m, v, frames: [], w: 0, h: 0, an: null, ready: null };
  if (m.anim) {
    const A = ANIMS[m.anim]; t.an = A;
    if (A) { t.w = A.w; t.h = A.h; for (let i = 0; i < A.n; i++) t.frames.push(null); t.ready = Promise.all(Array.from({ length: A.n }, (_, i) => loadImg(A.dir + '/' + i + '.webp').then(im => { t.frames[i] = im ? tintImg(im, v.ce, v.cp) : null; }))); }
  } else if (m.image) {
    t.ready = loadImg(m.image).then(im => { if (im) { t.frames = [tintImg(im, v.ce, v.cp)]; t.w = im.naturalWidth; t.h = im.naturalHeight; } });
  }
  if (!t.ready) t.ready = Promise.resolve();
  tpls.set(key, { t });
  return t;
}
const shapeCache = new Map();
// world shapes of an entity for a role
function shapesOf(e, role) {
  const t = e.tpl; if (!t) return [];
  const list = t.m.shapes[role]; if (!list) return [];
  const out = [];
  for (const s of list) {
    const ox = (s.cx - t.w / 2) * e.sc * (-e.face) , oy = (s.cy - t.h / 2) * e.sc;
    if (s.cls === 'circle') out.push({ c: 1, x: e.x + ox, y: e.y + oy, r: s.r * e.sc });
    else out.push({ c: 0, x: e.x + ox, y: e.y + oy, hw: s.dx * e.sc, hh: s.dy * e.sc });
  }
  return out;
}
function hit(a, b) {
  if (a.c && b.c) return dist(a.x, a.y, b.x, b.y) < a.r + b.r;
  if (!a.c && !b.c) return Math.abs(a.x - b.x) < a.hw + b.hw && Math.abs(a.y - b.y) < a.hh + b.hh;
  const c = a.c ? a : b, r = a.c ? b : a;
  const dx = clamp(c.x, r.x - r.hw, r.x + r.hw) - c.x, dy = clamp(c.y, r.y - r.hh, r.y + r.hh) - c.y;
  return dx * dx + dy * dy < c.r * c.r;
}
function shapesHit(A, B) { for (const a of A) for (const b of B) if (hit(a, b)) return true; return false; }
function anchorOf(e, role) {
  const t = e.tpl, a = t && t.m.anchors[role]; if (!a) return null;
  return { x: e.x + (a[0] - t.w / 2) * e.sc * (-e.face), y: e.y + (a[1] - t.h / 2) * e.sc };
}

// ---------- backdrops / layouts ----------
const DETAIL = '1';
function detailOk(a) { return !a.detail || a.detail.split(',').map(s => s.trim()).indexOf(DETAIL) >= 0; }
function parseLayout(path) {
  const doc = X(path); const items = [];
  if (!doc) return items;
  const walk = (el, m) => {
    for (const c of el.children) {
      const tn = c.localName.toLowerCase(), a = at(c);
      if (tn === 'image') {
        if (!detailOk(a) || !a.file) continue;
        const sx = num(a.scalex, 1) * m.a, sy = num(a.scaley, 1) * m.d;
        items.push({ f: a.file, x: m.tx + num(a.x) * m.a, y: m.ty + num(a.y) * m.d, sx, sy, center: (a.pivot || '').toLowerCase() === 'center', op: num(a.opacity, 1) });
      } else if (tn === 'group' || tn === 'compositegroup') {
        if (!detailOk(a)) continue;
        walk(c, { a: m.a * num(a.scalex, 1), d: m.d * num(a.scaley, 1), tx: m.tx + num(a.x) * m.a, ty: m.ty + num(a.y) * m.d });
      }
    }
  };
  walk(doc.documentElement, { a: 1, d: 1, tx: 0, ty: 0 });
  return items;
}
async function buildBackdrop(setPath) {
  const doc = X(setPath); const out = { layers: [], base: 2 };
  if (!doc) return out;
  const root = doc.documentElement; out.base = num(at(root).baselayer, 2);
  for (const l of kids(root, 'layer')) {
    const a = at(l); const [pw, ph] = pairOf(a.pansize, [800, 600]);
    out.layers.push({ items: parseLayout(a.layout), pw, ph, cv: null });
  }
  const files = new Set(); for (const L of out.layers) for (const it of L.items) files.add(it.f);
  await loadAll([...files]);
  for (const L of out.layers) {
    const cv = document.createElement('canvas'); cv.width = Math.round(L.pw); cv.height = Math.round(L.ph);
    const g = cv.getContext('2d');
    for (const it of L.items) {
      const im = IMG(it.f); if (!im) continue;
      g.save(); g.globalAlpha = it.op; g.translate(it.x, it.y); g.scale(it.sx, it.sy);
      if (it.center) g.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight / 2); else g.drawImage(im, 0, 0);
      g.restore();
    }
    L.cv = cv; L.has = L.items.length > 0;
  }
  return out;
}

// ---------- stage list ----------
let STAGES = [];
function parseManifest() {
  const doc = X('resource/stages/stagemanifest.xml'); STAGES = [];
  for (const el of doc.documentElement.children) {
    if (el.localName.toLowerCase() !== 'stage') continue;
    const a = at(el);
    STAGES.push({ id: a.id, time: num(a.stagetime, 60), newGame: num(a.newgametime, 0), res: a.resource, canSuck: a.cansuck !== 'false', big: a.largepin === 'true', bonus: /^bonus/.test(a.id) });
  }
}
const SCR = {};
function parseScreenData() {
  const doc = X('resource/stages/stagescreendata.xml'); if (!doc) return;
  for (const el of doc.documentElement.children) {
    const a = at(el); if (!a.id) continue;
    const g = n => { const c = kids(el, n)[0]; return c ? cleanStr(c.textContent) : ''; };
    const p1 = kids(el, 'para1')[0], p2 = kids(el, 'para2')[0];
    SCR[a.id] = { title: g('title'), caption: g('caption'), p1: g('para1'), h1: p1 ? at(p1).header || '' : '', p2: g('para2'), h2: p2 ? at(p2).header || '' : '', obj: g('objective') };
  }
}

// ---------- game state ----------
const SAVE = { max: 0, best: 0 };
try { Object.assign(SAVE, JSON.parse(localStorage.getItem('ff2_save') || '{}')); } catch (e) { }
function saveSave() { try { localStorage.setItem('ff2_save', JSON.stringify(SAVE)); } catch (e) { } }
const G = { score: 0, lives: 3, idx: 0, mode: 'normal', clock: 0 };
let S = null, P = null;
const SURF = 120;                       // water surface y in world units
const BONUS_MODEL = { BonusStar: 'bonusStar', Bonus1Up: 'bonus1Up', Bonus2X: 'bonus2X', BonusStun: 'bonusStun', BonusFury: 'bonusFury', BonusShrinkShroom: 'bonusShrinkShroom', BonusTime: 'bonusTime', BonusSpeed: 'bonusSpeed', BonusShield: 'bonusShield', BonusLure: 'bonusLure', BonusLight: 'bonusLight' };
const CLS_VIS = Object.assign({ Mine: 'mine', Oyster: 'oyster', Balloon: 'balloon', JellyFish: 'jellyfish', Pelican: 'pelican', Barracuda: 'barracuda', GlowFish: 'glowFish', CuttleFish: 'cuttleFish', PufferFish: 'puffer', AlienFish: 'alienFish', PoisonFish: 'minnowPoison', GoldenFish: 'minnowBrown', Butterfly: 'butterfly' }, BONUS_MODEL);
const parseTime = s => { if (!s) return 0; const m = String(s).split(':').map(parseFloat); return m.length > 1 ? m[0] * 60 + m[1] : m[0]; };

const spInfo = root => kids(root, 'spawn').some(el => at(el).class === 'Mermaid');
async function loadStage(idx) {
  const ent = STAGES[idx]; const doc = X(ent.res); const root = doc.documentElement, ra = at(root);
  const st = { idx, ent, id: ent.id, unit: num(ra.sizeunit, 20), bonus: ent.bonus || ra.bonus === 'true', limit: parseTime(ra.timelimit), night: ra.night === 'true', minLight: ra.minlight !== undefined ? num(ra.minlight, 1) : 1, music: ra.gamemusic || 'track1', boss: ra.boss || '', spawns: [], ents: [], parts: [], texts: [], t: 0, food: 0, phase: 0, cam: { x: 0, y: 0 }, over: false, clear: false, canSuck: ent.canSuck };
  st.mystery = spInfo(root); st.mT = 25 + rand() * 20; st.isBoss = ra.boss === 'true'; st.bossMax = ra.finalboss === 'true' ? 5 : 3; st.bossHP = st.bossMax; st.bossLayout = ra.bosslayout || '';
  const pl = kids(root, 'player')[0], pa = at(pl);
  st.pv = pa.visual; st.pbeh = pa.behavior || 'ButterflyPlayer';
  st.phases = kids(pl, 'phase').map(p => ({ size: num(at(p).size, 1.2), goal: num(at(p).foodgoal, 300) }));
  if (!st.phases.length) st.phases = [{ size: 1.5, goal: 300 }];
  st.finalGoal = st.phases[st.phases.length - 1].goal;
  for (const el of kids(root, 'spawn')) {
    const a = at(el);
    if (a.start === 'off' || a.class === 'Mermaid') continue;
    const sp = { cls: a.class, visual: a.visual || CLS_VIS[a.class] || null, size: num(a.size, 0), food: num(a.foodvalue, 0), loc: a.location || 'side', menu: a.showmenu === 'true', supply: a.supply !== undefined ? num(a.supply) : Infinity, rank: num(a.rank, 0), beh: a.behavior || '', layer: num(a.layer, 0), phases: kids(el, 'phase').map(p => ({ max: num(at(p).max, 1), delay: rng(at(p).delay, 1) })), alive: [], timer: 0.2 + rand() };
    if (!a.foodvalue && a.class === 'AIFish') sp.food = 10;
    st.spawns.push(sp);
  }
  const tw = kids(root, 'tweaks')[0]; st.tw = tw ? at(tw) : {};
  st.bd = await buildBackdrop(ra.set);
  const base = st.bd.layers[st.bd.base] || st.bd.layers[0] || { pw: 1080, ph: 800 };
  st.W = Math.max(800, base.pw); st.H = Math.max(600, base.ph);
  // templates
  const waits = [];
  const need = v => { if (!v) return; const t = visTpl(v); if (t) waits.push(t.ready); };
  need(st.pv);
  for (const sp of st.spawns) { need(sp.visual); if (sp.cls === 'Oyster') { need('whitePearl'); need('blackPearl'); } if (sp.cls === 'Balloon') { for (const k in BONUS_MODEL) need(BONUS_MODEL[k]); } }
  need('balloon'); if (spInfo(root)) need('alienFish');
  await Promise.all(waits);
  for (const sp of st.spawns) sp.tpl = sp.visual ? visTpl(sp.visual) : null;
  // menu icons (fish you can eat)
  st.menu = [];
  for (const sp of st.spawns) if (sp.menu && sp.tpl && sp.tpl.m.menu && !st.menu.find(m => m.key === sp.tpl.m.menu)) st.menu.push({ key: sp.tpl.m.menu, size: sp.size });
  st.menu.sort((a, b) => a.size - b.size); st.menu = st.menu.slice(0, 4);
  await loadAll(st.menu.map(m => m.key + '.png'));
  st.bossImgs = [];
  if (st.bossLayout) { const bd = X(st.bossLayout); if (bd) for (const c of kids(bd.documentElement, 'image')) { const a = at(c); if (/runblur/i.test(a.file)) st.bossImgs.push({ f: a.file, x: num(a.x), y: num(a.y) }); } await loadAll(st.bossImgs.map(b => b.f)); }
  return st;
}

// ---------- entities ----------
function mkEnt(kind, sp, tpl, x, y, extra) {
  const m = tpl ? tpl.m : null;
  const size = sp && sp.size ? sp.size * S.unit : (m ? m.size : 20);
  const sc = m && m.size && sp && sp.size ? size / m.size : 1;
  const e = Object.assign({ kind, sp, tpl, x, y, vx: 0, vy: 0, face: -1, want: -1, sc, size: size || 20, food: sp ? sp.food : 0, dead: false, t: 0, an: 'swim', fr: 0, turn: null, st: 'wander', tSt: 0, tMove: 0, tSight: rand() * 0.3, tgt: null, puff: 0, stun: 0, cls: sp ? sp.cls : kind }, extra || {});
  const b = sp && sp.beh ? BEHAVS[sp.beh.toLowerCase()] : null;
  e.b = b || (sp && sp.cls === 'AIFish' ? BEHAVS['herring'] : null) || null;
  if (e.b) {
    e.maxX = rv(R1(e.b.maxspeedx)); e.minX = R1(e.b.minspeedx)[0] || 0; e.maxY = rv(R1(e.b.maxspeedy)); e.acc = e.b.accelrate || 1000;
    e.sight = e.b.sightdist || 0; e.sang = e.b.sightangle || 60; e.base = e.b.base || 'wander';
  } else { e.maxX = 80; e.maxY = 40; e.acc = 600; e.sight = 0; e.sang = 60; e.base = 'wander'; }
  e.spd = e.maxX;
  e.dirx = e.face; e.diry = 0;
  return e;
}
const FISH_KINDS = { fish: 1, barracuda: 1, alien: 1, pelican: 1, cuttle: 1, puffer: 1, golden: 1, poison: 1, glow: 1, bug: 1 };
function kindOfClass(c) {
  switch (c) {
    case 'Barracuda': return 'barracuda'; case 'AlienFish': return 'alien'; case 'Pelican': return 'pelican'; case 'CuttleFish': return 'cuttle';
    case 'PufferFish': return 'puffer'; case 'GoldenFish': return 'golden'; case 'PoisonFish': return 'poison'; case 'GlowFish': return 'glow';
    case 'Butterfly': return 'bug'; case 'Mine': return 'mine'; case 'Oyster': return 'oyster'; case 'Balloon': return 'balloon'; case 'JellyFish': return 'jelly';
    case 'AIFish': return 'fish';
  }
  return BONUS_MODEL[c] ? 'bonus' : 'fish';
}
function viewBox() { return { x: S.cam.x, y: S.cam.y, w: S.vw, h: S.vh }; }
function spawnOne(sp) {
  const kind = kindOfClass(sp.cls); const tpl = sp.tpl;
  if (!tpl && kind !== 'bonus') return null;
  const vb = viewBox(); let x, y, dir = -1;
  const loc = sp.loc;
  const hw = tpl ? tpl.w * (sp.size && tpl.m.size ? sp.size * S.unit / tpl.m.size : 1) / 2 : 30;
  const air = sp.beh && BEHAVS[sp.beh.toLowerCase()] && BEHAVS[sp.beh.toLowerCase()].inair;
  const ymin = SURF + 30, ymax = S.H - 30;
  if (loc === 'side') {
    dir = rand() < 0.5 ? 1 : -1;
    x = dir > 0 ? vb.x - hw - 20 : vb.x + vb.w + hw + 20;
    if (air || kind === 'pelican' || kind === 'balloon') y = SURF - rv([70, 230]);
    else y = clamp(vb.y + 60 + rand() * (vb.h - 120), ymin, ymax);
    if (kind === 'barracuda' || kind === 'alien') y = clamp(P.y + (rand() - 0.5) * 300, ymin, ymax);
  } else if (loc === 'bottom') { x = vb.x + 40 + rand() * (vb.w - 80); y = Math.min(S.H + 20, vb.y + vb.h + 40); }
  else if (loc === 'top') { x = vb.x + rand() * vb.w; y = SURF - 150; }
  else { const m = loc.split(',').map(parseFloat); x = m[0]; y = m[1]; }
  const e = mkEnt(kind, sp, tpl, x, y, { face: dir > 0 ? 1 : -1, want: dir > 0 ? 1 : -1, air: !!air });
  e.dirx = dir;
  if (kind === 'bonus') { e.bt = sp.cls; e.tpl = visTpl(BONUS_MODEL[sp.cls]); e.sc = 1; e.size = 0; e.sway = rand() * 6; e.rise = 55 + rand() * 25; }
  if (kind === 'jelly') { e.sway = rand() * 6; e.rise = 35 + rand() * 20; e.sc = 1.1; }
  if (kind === 'balloon') { const bn = (sp.beh.match(/Bonus(?:Balloon)?(Star|1Up|Speed|Shield|Time)/i) || [])[1]; const mp = { star: 'BonusStar', '1up': 'Bonus1Up', speed: 'BonusSpeed', shield: 'BonusShield', time: 'BonusTime' }; e.bt = mp[(bn || 'star').toLowerCase()]; e.tpl = visTpl('balloon'); e.sc = 1; e.y = SURF - rv([90, 230]); e.baseY = e.y; e.dirx = dir; e.spd = 60 + rand() * 30; }
  if (kind === 'oyster') { e.open = 0; e.cyc = rand() * 3; e.pearl = rand() < 0.2 ? 'blackPearl' : 'whitePearl'; e.has = true; e.sc = sp.size && tpl.m.size ? sp.size * S.unit / tpl.m.size : 1; }
  if (kind === 'mine') { e.sc = 1; e.sway = rand() * 6; e.bx = x; e.by = y; }
  if (kind === 'pelican') { e.y = SURF - rv([120, 220]); e.air = true; e.swoop = 0; }
  if (kind === 'barracuda' || kind === 'alien') { e.warn = 1.2; e.pass = 0; e.spd = e.maxX * (kind === 'alien' ? 0.62 : 0.8); e.hitCd = 0; e.vx = dir * e.spd * 0.3; }
  if (kind === 'puffer') { e.puffT = 0; e.cool = 0; }
  if (kind === 'golden') { e.spd = e.maxX; }
  sp.alive.push(e); S.ents.push(e); sp.supply--;
  if (kind === 'barracuda' || kind === 'alien') sfx('barracudaWarn', 0.8);
  return e;
}

// ---------- input state (written by touch/keyboard code) ----------
const IN = { sx: 0, sy: 0, dash: false, suck: false };

// ---------- effects ----------
function addText(x, y, str, font = 'score', col) { S.texts.push({ x, y, str, font, t: 0, life: 1.1 }); }
function bubbles(x, y, n = 6, sp = 60) { for (let i = 0; i < n; i++) S.parts.push({ x: x + (rand() - 0.5) * 20, y: y + (rand() - 0.5) * 20, vx: (rand() - 0.5) * sp, vy: -20 - rand() * sp, r: 2 + rand() * 4, t: 0, life: 0.8 + rand() * 0.8 }); }
function splash(x, n = 14) { for (let i = 0; i < n; i++) S.parts.push({ x: x + (rand() - 0.5) * 40, y: SURF, vx: (rand() - 0.5) * 220, vy: -120 - rand() * 260, r: 2 + rand() * 3, t: 0, life: 0.9, g: 700, w: 1 }); }

// ---------- player ----------
const SPEED = 270;
function setPhase(p, instant) {
  S.phase = p; const m = P.tpl.m;
  P.size = S.phases[p].size * S.unit; P.tsc = P.size / m.size;
  if (instant) P.sc = P.tsc;
}
function newPlayer() {
  const tpl = visTpl(S.pv);
  P = mkEnt('player', null, tpl, S.W / 2, SURF + (S.H - SURF) * 0.4, { face: 1, want: 1 });
  P.tsc = 1; P.size = 20;
  P.stun = 0; P.inv = 2; P.fury = 0; P.x2 = 0; P.spdT = 0; P.shield = 0; P.shrink = 0; P.dashT = 0; P.dashCd = 0; P.suckT = 0; P.suckCd = 0;
  P.poison = 0; P.cough = 0; P.air = false; P.flip = -1; P.flipDone = false; P.eatT = 0; P.respawn = 0; P.ink = 0; P.light = 0;
  P.fx = 0; P.fy = 0;
  setPhase(S.phase, true);
}
function respawnPlayer() {
  P.dead = false; P.x = S.cam.x + S.vw / 2; P.y = clamp(S.cam.y + S.vh / 2, SURF + 60, S.H - 60); P.vx = P.vy = 0; P.inv = 2.6; P.stun = 0; P.poison = 0; P.fury = 0; P.air = false;
  sfx('playerSpawn', 0.7);
}
function killPlayer(why) {
  if (P.dead || P.inv > 0 || P.shield > 0 || S.clear || S.over) return;
  P.dead = true; P.respawn = 1.7; P.vx = P.vy = 0; bubbles(P.x, P.y, 18, 120); sfx('bite' + (1 + (rand() * 4 | 0)), 1);
  if (!S.bonus) G.lives--;
  S.chain = 0;
  S.deaths = (S.deaths || 0) + 1;
}
function growthCheck() {
  while (S.phase < S.phases.length - 1 && S.food >= S.phases[S.phase].goal) {
    setPhase(S.phase + 1); sfx('playerGrow'); addText(P.x, P.y - 40, 'GROW!', 'bold'); bubbles(P.x, P.y, 14, 100);
  }
  if (S.food >= S.finalGoal && !S.clear && !S.over) stageClear();
}
function award(pts, x, y, big) {
  const mult = (P.x2 > 0 ? 2 : 1) * (S.chain >= 10 ? 3 : S.chain >= 5 ? 2 : 1);
  const v = pts * mult; G.score += v; S.stageScore = (S.stageScore || 0) + v;
  if (x !== undefined) addText(x, y, String(v));
  return v;
}
function eatFish(e) {
  e.dead = true; P.eatT = 0.3;
  S.chain = (S.chain || 0) + 1; S.chainT = 1.5;
  if (S.chain === 5) { sfx('feedingFrenzy'); addText(P.x, P.y - 60, 'FRENZY!', 'bold'); S.frenzyShow = 1.4; }
  if (S.chain === 10) { sfx('doubleFrenzy'); S.frenzyShow = 1.4; }
  if (S.chain === 16) { sfx('tripplefrenzy'); S.frenzyShow = 1.4; }
  sfx(pick(['playerEat', 'eatGulp']), 0.8, 0.9 + rand() * 0.25);
  if (e.kind === 'poison') { P.poison = 8; P.cough = 6; sfx('playerPoison'); addText(P.x, P.y - 50, 'POISON!', 'bold'); return; }
  const pts = e.food || 0;
  if (pts) award(pts, e.x, e.y);
  S.food += pts; S.eaten = (S.eaten || 0) + 1;
  if (e.kind === 'golden') sfx('starPickup');
  bubbles(e.x, e.y, 5);
  if (e.sp && e.sp.cls === 'Butterfly') { S.bugs = (S.bugs || 0) + 1; }
  growthCheck();
}
function applyBonus(t, x, y) {
  switch (t) {
    case 'BonusStar': award(250, x, y); S.food += 0; sfx('starPickup'); break;
    case 'Bonus1Up': G.lives++; sfx('freeLife'); addText(x, y, '1UP', 'bold'); break;
    case 'Bonus2X': P.x2 = 15; sfx('furyStart', 0.7); addText(x, y, '2X', 'bold'); break;
    case 'BonusStun': sfx('stunBubble'); for (const e of S.ents) if (FISH_KINDS[e.kind] && !e.dead) e.stun = 5; addText(x, y, 'STUN!', 'bold'); break;
    case 'BonusFury': P.fury = 8; sfx('furyStart'); addText(x, y, 'FURY!', 'bold'); break;
    case 'BonusShrinkShroom': P.shrink = 9; sfx('fishShrink'); addText(x, y, 'SHRINK!', 'bold'); break;
    case 'BonusTime': S.addTime = (S.addTime || 0) + 10; sfx('starPickup'); addText(x, y, '+10s', 'bold'); break;
    case 'BonusSpeed': P.spdT = 8; sfx('speedStart'); addText(x, y, 'SPEED!', 'bold'); break;
    case 'BonusShield': P.shield = 8; sfx('stunBubble'); addText(x, y, 'SHIELD!', 'bold'); break;
    case 'BonusLure': award(150, x, y); sfx('lureCast'); for (const e of S.ents) if (FISH_KINDS[e.kind] && e.size < P.size) { e.st = 'chase'; e.tgt = { x: x, y: y, lure: 1 }; e.tSt = 4; } break;
    case 'BonusLight': P.light = 14; award(100, x, y); sfx('starPickup'); break;
  }
}
function edible(e) { return P.fury > 0 || P.shrink > 0 ? true : e.size < P.size * 0.999; }
function updatePlayer(dt) {
  const m = P.tpl.m;
  P.sc += (P.tsc * (P.shrink > 0 ? 1 : 1) - P.sc) * Math.min(1, dt * 5);
  if (P.dead) { P.respawn -= dt; if (P.respawn <= 0) { if (G.lives <= 0 && !S.bonus) { S.over = true; onGameOver(); } else respawnPlayer(); } return; }
  for (const k of ['stun', 'inv', 'fury', 'x2', 'spdT', 'shield', 'shrink', 'dashT', 'dashCd', 'suckT', 'suckCd', 'eatT', 'poison', 'light']) if (P[k] > 0) P[k] -= dt;
  if (P.fury <= 0 && P._fury) { P._fury = false; sfx('furyEnd'); } if (P.fury > 0) P._fury = true;
  if (P.poison > 0 && P.poison - dt <= 0) { P.cough = 0; }
  let sx = IN.sx, sy = IN.sy;
  if (P.poison > 0) { sx = -sx; sy = -sy; }
  if (P.stun > 0) { sx = sy = 0; }
  const mag = Math.hypot(sx, sy);
  const inwater = !P.air;
  if (IN.dashEdge) {
    IN.dashEdge = false;
    if (P.poison > 0) { P.cough--; if (P.cough <= 0) { P.poison = 0; sfx('puke' + (1 + (rand() * 2 | 0))); addText(P.x, P.y - 40, 'PHEW!', 'bold'); } }
    else if (P.stun <= 0) {
      if (P.air) { if (P.flip < 0) { P.flip = 0; P.flipDone = false; } }
      else if (P.y < SURF + P.size * 1.6 + 30 && P.vy <= 60 && (P.vy < -30 || sy < -0.2 || P.y < SURF + P.size + 25)) {
        const sp = Math.hypot(P.vx, P.vy); P.vy = -clamp(380 + sp * 0.85, 380, 780); P.air = true; P.flip = -1; sfx('playerDash', 0.5); splash(P.x, 10);
      } else if (P.dashCd <= 0) {
        P.dashT = 0.38; P.dashCd = 1.3; const d = mag > 0.25 ? [sx / mag, sy / mag] : [P.face, 0]; P.dx = d[0]; P.dy = d[1]; sfx('playerDash', 0.7); bubbles(P.x, P.y, 8, 100);
      }
    }
  }
  if (IN.suckEdge) {
    IN.suckEdge = false;
    if (S.canSuck && P.suckCd <= 0 && P.stun <= 0 && P.suckT <= 0) { P.suckT = 0.95; P.suckCd = 3.4; sfx('jdSuckSound', 0.9); }
  }
  const maxv = SPEED * (P.spdT > 0 ? 1.45 : 1);
  if (P.air) {
    P.vy += 900 * dt; P.vx += (sx * maxv * 0.8 - P.vx) * Math.min(1, dt * 2);
    P.x += P.vx * dt; P.y += P.vy * dt;
    if (P.flip >= 0 && !P.flipDone) { P.flip += dt / 0.55 * 1; if (P.flip >= 1) { P.flipDone = true; P.flip = -1; award(200, P.x, P.y - 30); sfx('starPickup', 0.7); P.flipPts = true; } }
    if (P.y >= SURF + 4 && P.vy > 0) {
      P.air = false; splash(P.x, 18); sfx('bellyFlop', 0.6); P.vy *= 0.35; if (P.flip >= 0) P.flip = -1;
    }
  } else {
    let tvx, tvy;
    if (P.dashT > 0) { tvx = P.dx * maxv * 2.4; tvy = P.dy * maxv * 2.4; }
    else { const k = Math.min(1, mag); tvx = sx * maxv * k; tvy = sy * maxv * k * 0.92; }
    const rate = (P.dashT > 0 ? 3600 : mag > 0.05 ? 1500 : 1100) * dt;
    const ax = tvx - P.vx, ay = tvy - P.vy, l = Math.hypot(ax, ay);
    if (l > rate) { P.vx += ax / l * rate; P.vy += ay / l * rate; } else { P.vx = tvx; P.vy = tvy; }
    P.x += P.vx * dt; P.y += P.vy * dt;
    if (P.y < SURF + 8) { P.y = SURF + 8; if (P.vy < 0) P.vy *= 0.2; }
  }
  P.x = clamp(P.x, 20, S.W - 20); if (P.y > S.H - 20) { P.y = S.H - 20; P.vy = Math.min(P.vy, 0); }
  // facing
  if (Math.abs(P.vx) > 30 && !P.air) { const w = sgn(P.vx); if (w !== P.face && !P.turn) startTurn(P, w); }
  if (P.air && Math.abs(P.vx) > 30) P.face = sgn(P.vx);
  // suck pull
  if (P.suckT > 0) {
    const mo = shapesOf(P, 'mouth')[0] || { x: P.x, y: P.y };
    const R = 140 + P.size * 5;
    for (const e of S.ents) {
      if (e.dead || !FISH_KINDS[e.kind] || e.kind === 'barracuda' || e.kind === 'alien' || !edible(e) || e.size > P.size * 0.9) continue;
      const dx = mo.x - e.x, dy = mo.y - e.y, d = Math.hypot(dx, dy);
      if (d > R || d < 3) continue;
      if (dx * P.face < 0 && d > 60) continue;
      const f = 420 * (1 - d / R * 0.5) * dt; e.x += dx / d * f; e.y += dy / d * f; e.vx = dx / d * 120; e.vy = dy / d * 120; e.st = 'run'; e.tSt = 0.3; e.tgt = null; e.pulled = 0.3;
    }
    if (rand() < 0.5) bubbles(mo.x - P.face * 10, mo.y, 1, 40);
  }
  // timers
  S.chainT -= dt; if (S.chainT <= 0) S.chain = 0;
  P.fx += dt; P.t += dt;
  // anim
  animate(P, dt, Math.hypot(P.vx, P.vy));
}
function startTurn(e, w) {
  const A = e.tpl && e.tpl.an && e.tpl.an.a.turn;
  if (!A) { e.face = w; return; }
  e.turn = { to: w, t: 0, len: (A[1] - A[0] + 1) / (A[2] * 0.9) };
}
function animate(e, dt, speed) {
  const t = e.tpl; if (!t || !t.an) return;
  const an = t.an.a;
  if (e.turn) {
    const A = an.turn; e.turn.t += dt;
    const p = clamp(e.turn.t / e.turn.len, 0, 1);
    const k = e.turn.to > 0 ? p : 1 - p;   // frames go left->right
    e.frame = Math.round(A[0] + k * (A[1] - A[0]));
    if (p >= 1) { e.face = e.turn.to; e.turn = null; }
    return;
  }
  let name = 'swim';
  if (e.eatT > 0 && an.eat) name = 'eat'; else if (e.stunAnim && an.dizzy) name = 'dizzy';
  else if (speed < 25 && an.idle && e.kind === 'player') name = 'idle';
  const A = an[name] || an.swim || an[Object.keys(an)[0]];
  if (!A) return;
  const n = A[1] - A[0] + 1;
  let rate = A[2] * 0.5;
  if (name === 'swim') rate *= clamp(0.55 + speed / 220, 0.55, 1.9);
  if (name === 'eat') { e.fr = (0.3 - e.eatT) / 0.3 * n; } else e.fr = (e.fr + rate * dt) % n;
  e.frame = A[0] + clamp(Math.floor(e.fr), 0, n - 1);
}

// ---------- AI ----------
function steer(e, dt, dvx, dvy, k = 0.4) {
  const ax = dvx - e.vx, ay = dvy - e.vy, l = Math.hypot(ax, ay);
  const step = Math.min(l, e.acc * k * dt);
  if (l > 0) { e.vx += ax / l * step; e.vy += ay / l * step; }
}
function cls4(e, c) {   // reaction classes of candidate c as seen by e
  if (c === P) return P.size > e.size ? ['player', 'predator', 'threat'] : ['player', 'prey'];
  if (c.kind === 'mine') return ['mine'];
  if (!FISH_KINDS[c.kind] || c.dead) return [];
  if (c.size > e.size * 1.02) { const l = ['predator', 'threat']; if (c.kind === 'barracuda') l.unshift('barracuda'); return l; }
  if (c.size < e.size * 0.98) return ['prey'];
  return [];
}
function sense(e, dt) {
  e.tSight -= dt; if (e.tSight > 0 || !e.b || !e.sight) return;
  e.tSight = (e.b.sightcheckfreq || 0.25) * (0.8 + rand() * 0.4);
  let best = null, bd = 1e9;
  const cands = [P, ...S.ents];
  for (const c of cands) {
    if (c === e || c.dead || (c === P && (P.dead))) continue;
    const dx = c.x - e.x, dy = c.y - e.y, d = Math.hypot(dx, dy);
    if (d > e.sight || d >= bd) continue;
    const ang = Math.atan2(Math.abs(dy), dx * e.face) * 57.3;
    if (e.sang < 180 && ang > e.sang && d > 70) continue;
    const cl = cls4(e, c); if (!cl.length) continue;
    for (const k of cl) { const r = e.b.react.find(q => q.cls === k); if (r) { best = { c, r, d }; bd = d; break; } }
  }
  if (!best) return;
  if (rand() > best.r.freq) return;
  const a = best.r.act;
  if (a === 'run') { e.st = 'run'; e.tgt = best.c; e.tSt = rv(R1(e.b.runstatechangefreq || [2, 4])); }
  else if (a === 'chase') { if (e.base === 'flyby') return; e.st = 'chase'; e.tgt = best.c; e.tSt = rv(R1(e.b.chasestatechangefreq || [2, 4])); }
  else if (a === 'avoid') { e.avoid = best.c; e.tAvoid = 0.8; }
  else if (a === 'puff' && e.kind === 'puffer' && e.cool <= 0) { e.puffT = e.b.puffduration || 1.8; e.cool = 3.3; sfx('pufferBounce', 0.5); }
}
function updateFish(e, dt) {
  const b = e.b || {};
  e.t += dt;
  if (e.stun > 0) { e.stun -= dt; e.vx *= 0.9; e.vy *= 0.9; e.x += e.vx * dt; e.y += e.vy * dt; e.stunAnim = true; animate(e, dt, 0); return; }
  e.stunAnim = false;
  if (e.eatT > 0) e.eatT -= dt;
  sense(e, dt);
  const hh = e.tpl ? e.tpl.h * e.sc * 0.25 : 20;
  const ymin = (e.air ? -360 : SURF + 30 + hh * 0.5), ymax = e.air ? SURF - 25 : S.H - 30 - hh * 0.5;
  let dvx = 0, dvy = 0, k = 0.4;
  if (e.kind === 'barracuda' || e.kind === 'alien') {
    // sweeping attack: tracks the player's depth while crossing the screen
    e.warn -= dt; if (e.hitCd > 0) e.hitCd -= dt;
    const ag = e.kind !== 'alien' || S.bossAggro > 0; const dir = e.dirx; const tspd = e.spd * (e.warn > 0 ? 0.25 : 1) * (ag ? 1 : 0.3);
    dvx = dir * tspd;
    const dyp = P.y - e.y; dvy = clamp(dyp * 1.6, -(e.maxY || 100), (e.maxY || 100)) * (P.dead ? 0 : 1);
    if (e.warn > 0 || !ag) dvy *= 0.3;
    k = 0.9;
    if (e.alienBoss) {}
    const vb = viewBox();
    if ((dir > 0 && e.x > vb.x + vb.w + 160 && e.t > 3) || (dir < 0 && e.x < vb.x - 160 && e.t > 3) || e.t > 25) e.dead = true;
  } else if (e.kind === 'pelican') {
    const dir = e.dirx; dvx = dir * (b.maxspeedx ? rv(R1(b.maxspeedx)) * 0.0 + e.maxX : 300);
    const near = Math.abs(P.x - e.x) < 260 && !P.dead && (P.air || P.y < SURF + 90);
    if (near && e.swoop <= 0 && rand() < dt * 1.5) e.swoop = 1.2;
    if (e.swoop > 0) { e.swoop -= dt; const tgtY = P.air ? P.y : SURF - 10; dvy = clamp((tgtY - e.y) * 3, -380, 380); } else dvy = clamp((e.baseY - e.y) * 2, -200, 200);
    if (e.baseY === undefined) e.baseY = e.y;
    k = 1;
    const vb = viewBox(); if ((dir > 0 && e.x > vb.x + vb.w + 200 && e.t > 3) || (dir < 0 && e.x < vb.x - 200 && e.t > 3) || e.t > 20) e.dead = true;
  } else {
    // generic wander / flyby / chase / run
    if (e.st !== 'wander') { e.tSt -= dt; if (e.tSt <= 0 || (e.tgt && e.tgt.dead)) { e.st = 'wander'; e.tgt = null; } }
    if (e.st === 'chase' && e.tgt) {
      const mo = shapesOf(e, 'mouth')[0] || { x: e.x, y: e.y };
      const dx = e.tgt.x - mo.x, dy = e.tgt.y - mo.y, d = Math.hypot(dx, dy) || 1;
      const sp = e.maxX * 1.15; dvx = dx / d * sp; dvy = clamp(dy / d * sp, -e.maxY * 2, e.maxY * 2); k = 0.55;
    } else if (e.st === 'run' && e.tgt) {
      const dx = e.x - e.tgt.x, dy = e.y - e.tgt.y, d = Math.hypot(dx, dy) || 1;
      const sp = e.maxX * 1.3; dvx = dx / d * sp; dvy = clamp(dy / d * sp, -e.maxY * 2.2, e.maxY * 2.2); k = 0.6;
      if (e.base === 'flyby') { dvx = e.dirx * e.maxX; }
    } else if (e.base === 'flyby') {
      dvx = e.dirx * e.spd; dvy = Math.sin(e.t * (e.b && e.b.yperiod ? 1 : 1.3) + (e.ph = e.ph || rand() * 6)) * Math.min(e.maxY, 40);
      if (e.pulled) dvx = 0;
      const vb = viewBox(), hw = e.tpl ? e.tpl.w * e.sc / 2 : 40;
      if (e.t > 1.5 && ((e.dirx > 0 && e.x > vb.x + vb.w + hw + 120) || (e.dirx < 0 && e.x < vb.x - hw - 120) || e.t > 30)) e.dead = true;
      if (e.kind === 'golden') { dvx = e.dirx * e.maxX; }
    } else {
      e.tMove -= dt;
      if (e.tMove <= 0) {
        e.tMove = rv(R1(b.wandermovechangefreq || [2, 6]));
        e.spd = lerp(e.minX || 30, e.maxX, rand());
        if (rand() < 0.28 + (b.reversefreq || 0)) e.dirx = -e.dirx;
        e.diry = (rand() * 2 - 1) * (e.maxY / Math.max(40, e.spd)) * 1.5;
        if (rand() < (b.centerfreq || 0) * 0.15) e.diry = sgn(((SURF + S.H) / 2) - e.y) * 0.5;
        if (rand() < (b.dartfreq || 0) * 0.35) e.dart = b.dartduration || 1;
      }
      const vb = viewBox();
      if (e.x < Math.max(20, vb.x - 60) && e.dirx < 0) e.dirx = 1; if (e.x > Math.min(S.W - 20, vb.x + vb.w + 60) && e.dirx > 0) e.dirx = -1;
      if (e.dart > 0) { e.dart -= dt; }
      const sp = e.spd * (e.dart > 0 ? 1.8 : 1);
      dvx = e.dirx * sp; dvy = e.diry * sp;
      if (e.kind === 'bug') { dvy = Math.sin(e.t * 2 + (e.ph = e.ph || rand() * 6)) * 40; dvx = e.dirx * sp; }
    }
    // avoidance (mines, big fish)
    if (e.avoid && (e.tAvoid -= dt) > 0 && !e.avoid.dead) { const dx = e.x - e.avoid.x, dy = e.y - e.avoid.y, d = Math.hypot(dx, dy) || 1; dvx += dx / d * e.maxX; dvy += dy / d * e.maxY * 1.5; }
    // player bite / eat others
    if (e.st === 'chase' && e.tgt && e.tgt !== P && !e.tgt.lure && e.tgt.size < e.size && !e.tgt.dead) {
      const mo = shapesOf(e, 'mouth'); const bo = shapesOf(e.tgt, 'body');
      if (mo.length && bo.length && shapesHit(mo, bo)) { e.tgt.dead = true; e.eatT = 0.3; bubbles(e.tgt.x, e.tgt.y, 4); e.st = 'wander'; e.tgt = null; }
    }
    if (e.kind === 'puffer') {
      e.cool -= dt; if (e.puffT > 0) { e.puffT -= dt; dvx *= 0.1; dvy *= 0.1; } else if (e.cool <= 0 && rand() < (b.puffspontaneouschance || 0.3) * dt * 0.3) { e.puffT = b.puffduration || 1.8; e.cool = 3.3; }
      e.puffk = clamp((e.puffk || 0) + (e.puffT > 0 ? dt * 6 : -dt * 3), 0, 1);
    }
    if (e.kind === 'cuttle' && !P.dead) {
      e.inkCd = (e.inkCd || 0) - dt;
      if (e.inkCd <= 0 && dist(e.x, e.y, P.x, P.y) < (b.panicdist || 300) * 0.6 && P.size > e.size * 0.8 && rand() < dt * 2) {
        e.inkCd = 5; sfx('inkSquirt', 0.6); S.ents.push({ kind: 'ink', x: e.x, y: e.y, t: 0, life: 5, sc: 1, dead: false, size: 0, r: 60 });
        e.st = 'run'; e.tgt = P; e.tSt = 2;
      }
    }
  }
  // bounds & integrate
  steer(e, dt, dvx, dvy, k);
  e.x += e.vx * dt; e.y += e.vy * dt;
  if (e.y < ymin) { e.y = ymin; if (e.vy < 0) e.vy *= 0.2; } if (e.y > ymax) { e.y = ymax; if (e.vy > 0) e.vy *= 0.2; }
  if (e.pulled > 0) e.pulled -= dt;
  const w = Math.abs(dvx) > 20 ? sgn(dvx) : e.face;
  if (w !== e.face && !e.turn && Math.abs(e.vx) < 90) startTurn(e, w);
  animate(e, dt, Math.hypot(e.vx, e.vy));
}

// ---------- other entity kinds ----------
function damageBoss(f) {
  if (f.hitCd > 0 || f.dead) return;
  f.hitCd = 1.8; f.stun = 2.6; S.bossHP--; sfx('furyEnd'); award(1000, f.x, f.y - 40); addText(f.x, f.y - 90, S.bossHP > 0 ? 'DIRECT HIT!' : 'DEFEATED!', 'bold'); bubbles(f.x, f.y, 20, 200);
  if (S.bossHP <= 0) { f.dead = true; S.food = S.finalGoal; stageClear(); }
}
function explodeMine(e) {
  if (e.boom) return; e.boom = 0; sfx('mineExplode', 1);
  const blast = shapesOf(e, 'mouth');
  e.blast = blast;
  for (const f of S.ents) if (!f.dead && FISH_KINDS[f.kind] && blast.length && shapesHit(blast, shapesOf(f, 'body'))) { if (f.kind === 'alien') damageBoss(f); else { f.dead = true; bubbles(f.x, f.y, 5); } }
  if (!P.dead && blast.length && shapesHit(blast, shapesOf(P, 'body'))) { if (P.shield > 0 || P.inv > 0) { P.vx = sgn(P.x - e.x) * 500; P.vy = -100; } else killPlayer('mine'); }
  bubbles(e.x, e.y, 20, 200);
}
function updateMisc(e, dt) {
  e.t += dt;
  switch (e.kind) {
    case 'bonus': e.y -= e.rise * dt; e.x += Math.sin(e.t * 1.6 + e.sway) * 28 * dt; if (e.y < SURF + 12) { e.dead = true; bubbles(e.x, SURF + 12, 4); } break;
    case 'jelly': e.y -= e.rise * dt; e.x += Math.sin(e.t * 0.9 + e.sway) * 25 * dt; e.fr = (e.fr + 29 * 0.5 * dt) % 15; e.frame = Math.floor(e.fr); if (e.y < SURF + 70 && e.rise > 0) e.rise = -22; if (e.y > S.H + 160 && e.rise < 0) e.dead = true; if (e.t > 40) e.dead = true; break;
    case 'mine':
      if (e.boom !== undefined) { e.boom += dt; e.frame = Math.min(5, Math.floor(e.boom * 20)); if (e.boom > 0.4) e.dead = true; }
      else { e.y = e.by + Math.sin(e.t * 1.3 + e.sway) * 7; e.frame = 6; }
      break;
    case 'oyster': {
      e.cyc += dt; const c = e.cyc % 6.5;
      e.open = c < 3 ? 0 : c < 3.5 ? (c - 3) / 0.5 : c < 5.5 ? 1 : c < 6.1 ? 1 - (c - 5.5) / 0.6 : 0;
      if (c < 0.05) e.has = true;
      e.frame = Math.round(e.open * 4); break;
    }
    case 'balloon': e.x += e.dirx * e.spd * dt; e.y = e.baseY + Math.sin(e.t * 1.7) * 10; { const vb = viewBox(); if (e.t > 2 && ((e.dirx > 0 && e.x > vb.x + vb.w + 160) || (e.dirx < 0 && e.x < vb.x - 160) || e.t > 40)) e.dead = true; } break;
    case 'ink': if (e.t > e.life) e.dead = true; break;
  }
}
function hitP(e, role) { return !P.dead && shapesHit(shapesOf(e, role), [...shapesOf(P, 'body'), ...shapesOf(P, 'mouth')]); }
function interact() {
  if (P.dead) return;
  const mouthP = shapesOf(P, 'mouth'), bodyP = shapesOf(P, 'body'); const bP = bodyP.length ? bodyP : mouthP;
  const mP = mouthP.length ? mouthP : bP;
  for (const e of S.ents) {
    if (e.dead) continue;
    if (FISH_KINDS[e.kind]) {
      if (e.kind === 'alien' && !(S.bossAggro > 0) && shapesHit(shapesOf(e, 'tail'), mP)) { S.bossAggro = 16; sfx('barracudaWarn', 1); addText(e.x, e.y - 80, 'ATTENTION!', 'bold'); award(100, e.x, e.y); }
      const eb = shapesOf(e, 'body'); const eBody = eb.length ? eb : shapesOf(e, 'mouth');
      if (e.kind === 'puffer' && e.puffT > 0) { if (shapesHit(eBody, bP)) { P.vx = sgn(P.x - e.x) * 520; P.vy = (P.y - e.y) * 3; P.dashT = 0; sfx('pufferBounce', 0.7); } continue; }
      if (e.kind === 'poison' || edible(e)) {
        if (e.kind === 'barracuda' || e.kind === 'alien' || e.kind === 'pelican') { if (!edible(e)) { /* falls through to danger */ } }
        if (edible(e) || e.kind === 'poison') {
          if (shapesHit(mP, eBody)) { eatFish(e); }
          // an edible fish can still hurt you while it has a bigger mouth; no
          continue;
        }
      }
      const em = shapesOf(e, 'mouth'); const eM = em.length ? em : eBody;
      if (shapesHit(eM, bP)) killPlayer(e.kind);
      continue;
    }
    switch (e.kind) {
      case 'jelly': if (e.stunCd === undefined) e.stunCd = 0; e.stunCd -= 0.016; if (e.stunCd <= 0 && shapesHit(shapesOf(e, 'body'), bP)) { if (P.shield <= 0 && P.stun <= 0 && P.inv <= 0) { P.stun = 2.6; sfx('playerStunned'); addText(P.x, P.y - 40, 'STUNNED', 'bold'); } e.stunCd = 1.5; } break;
      case 'mine': if (e.boom === undefined && shapesHit(shapesOf(e, 'body'), bP)) explodeMine(e); else if (e.boom === undefined) { for (const f of S.ents) if (f.kind === 'alien' && !f.dead && shapesHit(shapesOf(e, 'body'), shapesOf(f, 'body'))) { explodeMine(e); break; } } break;
      case 'bonus': { const t = e.tpl; if (t && dist(e.x, e.y, P.x, P.y) < 26 + P.size * P.sc * 0.0 + Math.max(P.tpl.w, P.tpl.h) * P.sc * 0.22 && (shapesHit([{ c: 1, x: e.x, y: e.y, r: 24 }], mP) || shapesHit([{ c: 1, x: e.x, y: e.y, r: 24 }], bP))) { e.dead = true; applyBonus(e.bt, e.x, e.y); bubbles(e.x, e.y, 8); } break; }
      case 'oyster': if (e.open > 0.8 && e.has && shapesHit(shapesOf(e, 'mouth'), mP)) { e.has = false; const bp = e.pearl === 'blackPearl'; award(bp ? 500 : 150, e.x, e.y - 30); sfx('oysterPearl'); S.food += 0; bubbles(e.x, e.y, 8); if (bp) applyBonus(pick(['BonusFury', 'Bonus2X', 'BonusSpeed']), e.x, e.y); } break;
      case 'balloon': {
        const t = e.tpl, bh = shapesOf(e, 'body'); const an = t.m.anchors.connectPoint || [32, 138];
        const bx = e.x + (an[0] - t.w / 2) * e.sc, by = e.y + (an[1] - t.h / 2) * e.sc + 28;
        if (shapesHit(bh, [...mP, ...bP]) || shapesHit([{ c: 1, x: bx, y: by, r: 26 }], [...mP, ...bP])) { e.dead = true; applyBonus(e.bt, bx, by); sfx('starPickup', 0.7); S.parts.push({ x: e.x, y: e.y, vx: 0, vy: -30, r: 0, t: 0, life: 0.5, pop: 1 }); }
        break;
      }
    }
  }
  // jellies stun other fish
  for (const j of S.ents) if (j.kind === 'jelly' && !j.dead) { const jb = shapesOf(j, 'body'); for (const f of S.ents) if (FISH_KINDS[f.kind] && !f.dead && f.stun <= 0 && f.kind !== 'barracuda' && shapesHit(jb, shapesOf(f, 'body'))) f.stun = 2.5; }
}

// ---------- spawner ----------
function updateSpawners(dt) {
  for (const sp of S.spawns) {
    sp.alive = sp.alive.filter(e => !e.dead);
    if (sp.supply <= 0) continue;
    const kind = kindOfClass(sp.cls);
    if (!sp.phases.length) { if (!sp.once) { sp.once = true; spawnOne(sp); } else if (kind === 'mine' && !sp.alive.length) { /* single mines respawn */ sp.once = false; sp.respT = (sp.respT || 0) + 0; } continue; }
    const ph = sp.phases[Math.min(S.phase, sp.phases.length - 1)];
    if (sp.alive.length < ph.max) { sp.timer -= dt; if (sp.timer <= 0) { spawnOne(sp); sp.timer = rv(ph.delay); } }
    else sp.timer = Math.max(sp.timer, 0.1);
  }
}

// ---------- stage update ----------
function updateStage(dt) {
  S.t += dt; if (S.bossAggro > 0) S.bossAggro -= dt;
  if (S.frenzyShow > 0) S.frenzyShow -= dt;
  if (S.bonus && S.limit) { S.left = (S.left === undefined ? S.limit : S.left) - dt; if (S.left <= 0 && !S.clear) { S.timeUp = true; stageClear(true); } }
  else if (G.mode === 'time' && !S.bonus) { G.clock -= dt; if (G.clock <= 0 && !S.clear && !S.over) { G.clock = 0; S.over = true; onGameOver('time'); } }
  if (S.addTime) { if (S.bonus && S.limit) S.left += S.addTime; else if (G.mode === 'time') G.clock += S.addTime; else award(300, P.x, P.y - 20); S.addTime = 0; }
  if (S.mystery) { S.mT -= dt; if (S.mT <= 0 && !S.myst) { S.myst = { x: S.cam.x - 300, y: S.cam.y + S.vh * (0.3 + rand() * 0.4), dir: 1 }; S.mT = 50 + rand() * 30; } if (S.myst) { S.myst.x += 70 * dt; if (S.myst.x > S.cam.x + S.vw + 400) S.myst = null; } }
  updateSpawners(dt);
  updatePlayer(dt);
  for (const e of S.ents) {
    if (e.dead) continue;
    if (FISH_KINDS[e.kind]) updateFish(e, dt); else updateMisc(e, dt);
  }
  interact();
  S.ents = S.ents.filter(e => !e.dead);
  for (const p of S.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.g) p.vy += p.g * dt; else p.vy -= 10 * dt; }
  S.parts = S.parts.filter(p => p.t < p.life);
  for (const t of S.texts) { t.t += dt; t.y -= 38 * dt; }
  S.texts = S.texts.filter(t => t.t < t.life);
  // ambient bubbles
  if (rand() < dt * 5) S.parts.push({ x: S.cam.x + rand() * S.vw, y: S.cam.y + S.vh + 10, vx: 0, vy: -50 - rand() * 40, r: 1.5 + rand() * 3, t: 0, life: (S.vh + 20) / 70, amb: 1 });
  // camera
  const tx = P.x - S.vw / 2; const minY = (P.air || P.y < SURF + 60) ? -330 : SURF - 70; const maxY = Math.max(minY, S.H - S.vh);
  const ty = (P.air ? P.y - S.vh * 0.55 : P.y - S.vh / 2);
  const kk = Math.min(1, dt * 5);
  S.cam.x += (clamp(tx, 0, Math.max(0, S.W - S.vw)) - S.cam.x) * kk;
  S.cam.y += (clamp(ty, minY, maxY) - S.cam.y) * kk;
}

// ---------- drawing ----------
function layout() {
  const aspect = innerWidth / Math.max(1, innerHeight);
  VW = clamp(Math.round(VH * aspect / 2) * 2, 800, 1400);
  RK = Math.min(Math.max(innerHeight * (window.devicePixelRatio || 1) / VH, 0.8), 1.6);
  canvas.width = Math.round(VW * RK); canvas.height = Math.round(VH * RK);
  if (S) { S.z = Math.max(1, VW / S.W, VH / S.H); S.vw = VW / S.z; S.vh = VH / S.z; }
}
function drawLayer(L) {
  if (!L || !L.cv || !L.has) return;
  const ls = Math.max(1, S.vw / L.pw, S.vh / L.ph);
  const fx = S.W - S.vw > 1 ? clamp(S.cam.x / (S.W - S.vw), 0, 1) : 0;
  const y0 = SURF - 70, fy = S.H - S.vh - y0 > 1 ? clamp((S.cam.y - y0) / (S.H - S.vh - y0), 0, 1) : 0;
  const sx = fx * (L.pw * ls - S.vw) / ls, sy = fy * (L.ph * ls - S.vh) / ls;
  ctx.drawImage(L.cv, sx, sy, S.vw / ls, S.vh / ls, 0, 0, VW, VH);
}
function frameImg(e) {
  const t = e.tpl; if (!t) return null;
  const f = t.frames[e.frame || 0];
  return f || t.frames.find(Boolean) || null;
}
function drawEnt(e) {
  const im = frameImg(e); if (!im || !e.tpl) return;
  const t = e.tpl, w = t.w, h = t.h;
  ctx.save(); ctx.translate(e.x, e.y);
  if (e.kind === 'player' || FISH_KINDS[e.kind]) {
    const tilt = e.turn ? 0 : clamp(e.vy / (Math.abs(e.vx) + 70), -1, 1) * 0.32 * e.face;
    if (e.air && e.kind === 'player') ctx.rotate(Math.atan2(e.vy, Math.abs(e.vx) + 80) * 0.5 * e.face);
    else ctx.rotate(tilt);
    if (e.kind === 'player' && e.flip >= 0) ctx.rotate(e.flip * Math.PI * 2 * e.face * -1);
  }
  const flip = (!e.turn && e.face > 0) ? -1 : 1;
  ctx.scale(flip * e.sc, e.sc);
  if (e.kind === 'player') {
    if (e.inv > 0 && ((e.t * 12) | 0) % 2) ctx.globalAlpha = 0.45;
    if (e.stun > 0) ctx.translate(Math.sin(e.t * 40) * 3, 0);
  }
  if (e.kind === 'ink') { ctx.restore(); return; }
  ctx.drawImage(im, -w / 2, -h / 2);
  if (e.kind === 'player' && e.poison > 0) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(80,220,60,0.35)'; ctx.fillRect(-w / 2, -h / 2, w, h); }
  ctx.restore();
}
function drawBubbleFx(e) {
  const r = Math.max(e.tpl.w, e.tpl.h) * e.sc * 0.62;
  const g = ctx.createRadialGradient(e.x, e.y, r * 0.2, e.x, e.y, r);
  return [g, r];
}
function drawScene() {
  const z = S.z;
  ctx.clearRect(0, 0, VW, VH);
  const L = S.bd.layers, base = S.bd.base;
  for (let i = 0; i < L.length && i < base; i++) drawLayer(L[i]);
  if (!L.length) { ctx.fillStyle = '#1b6fa8'; ctx.fillRect(0, 0, VW, VH); }
  ctx.save();
  ctx.scale(z, z); ctx.translate(-S.cam.x, -S.cam.y);
  // sky + surface
  if (S.cam.y < SURF + 4) {
    const top = S.cam.y - 6;
    const g = ctx.createLinearGradient(0, top, 0, SURF); g.addColorStop(0, '#6fcbe8'); g.addColorStop(1, '#d8f4fa');
    ctx.fillStyle = g; ctx.fillRect(S.cam.x - 4, top, S.vw + 8, SURF - top + 1);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(S.cam.x - 4, SURF, S.vw + 8, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3; ctx.beginPath();
    for (let x = S.cam.x - 4; x <= S.cam.x + S.vw + 8; x += 8) { const y = SURF + Math.sin(x * 0.035 + S.t * 2.2) * 3; if (x <= S.cam.x) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
  }
  if (S.myst) { const t = visTpl('alienFish'); const im = t && t.frames[t.an.a.swim[0] + ((S.t * 14) | 0) % 14]; if (im) { ctx.save(); ctx.globalAlpha = 0.28; ctx.filter = 'brightness(0.15)'; ctx.translate(S.myst.x, S.myst.y); ctx.scale(-0.9, 0.9); ctx.drawImage(im, -t.w / 2, -t.h / 2); ctx.restore(); } }
  const vb = viewBox();
  const vis = e => e.x > vb.x - 400 && e.x < vb.x + vb.w + 400 && e.y > vb.y - 400 && e.y < vb.y + vb.h + 400;
  // behind
  for (const e of S.ents) if (e.sp && e.sp.layer < 0 && vis(e)) drawOne(e);
  for (const e of S.ents) if (!(e.sp && e.sp.layer < 0) && e.kind !== 'ink' && vis(e)) drawOne(e);
  for (const e of S.ents) if (e.kind === 'ink') drawInk(e);
  // player
  if (!P.dead) {
    if (P.fury > 0) { const r = Math.max(P.tpl.w, P.tpl.h) * P.sc * 0.55; const g = ctx.createRadialGradient(P.x, P.y, r * 0.3, P.x, P.y, r); g.addColorStop(0, 'rgba(255,80,40,0.45)'); g.addColorStop(1, 'rgba(255,40,0,0)'); ctx.fillStyle = g; ctx.fillRect(P.x - r, P.y - r, r * 2, r * 2); }
    if (P.suckT > 0) { const mo = shapesOf(P, 'mouth')[0]; if (mo) { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const r = 30 + ((S.t * 90 + i * 40) % 120); ctx.beginPath(); ctx.arc(mo.x - P.face * (140 - r) * 0.6, mo.y, r * 0.5, -1, 1); ctx.stroke(); } } }
    drawEnt(P);
    if (P.shield > 0) { const r = Math.max(P.tpl.w, P.tpl.h) * P.sc * 0.55; ctx.strokeStyle = 'rgba(160,230,255,0.9)'; ctx.fillStyle = 'rgba(120,200,255,0.18)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(P.x, P.y, r, 0, 7); ctx.fill(); ctx.stroke(); }
  }
  // particles
  for (const p of S.parts) {
    const a = 1 - p.t / p.life;
    if (p.pop) { ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 10 + p.t * 120, 0, 7); ctx.stroke(); continue; }
    ctx.fillStyle = p.w ? `rgba(255,255,255,${a})` : `rgba(210,240,255,${a * (p.amb ? 0.35 : 0.7)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  // texts
  for (const t of S.texts) { ctx.globalAlpha = clamp(2 - t.t / t.life * 2, 0, 1); drawText(FONT[t.font] || FONT.score, t.str, t.x, t.y, 'center'); }
  ctx.globalAlpha = 1;
  ctx.restore();
  for (let i = base + 1; i < L.length; i++) drawLayer(L[i]);
  // darkness
  const dk = S.night ? 0.6 : (S.minLight < 1 ? 1 - S.minLight : 0);
  if (dk > 0) {
    const a = dk * (P.light > 0 ? 0.25 : /angler/.test(P.tpl.name) ? 0.7 : 1);
    const sx = (P.x - S.cam.x) * z, sy = (P.y - S.cam.y) * z; const R = (P.light > 0 ? 420 : /angler/.test(P.tpl.name) ? 400 : 250) * z / Math.max(1, z * 0.8);
    const g = ctx.createRadialGradient(sx, sy, R * 0.25, sx, sy, R);
    g.addColorStop(0, 'rgba(0,10,25,0)'); g.addColorStop(1, `rgba(0,8,20,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
  // ink over player
  if (P.ink > 0) { ctx.fillStyle = `rgba(20,10,40,${Math.min(0.85, P.ink)})`; ctx.fillRect(0, 0, VW, VH); }
}
function drawOne(e) {
  switch (e.kind) {
    case 'balloon': {
      const t = e.tpl, an = t.m.anchors.connectPoint || [32, 138];
      const bx = e.x + (an[0] - t.w / 2) * e.sc, by = e.y + (an[1] - t.h / 2) * e.sc;
      const bt = visTpl(BONUS_MODEL[e.bt]); const bi = bt && bt.frames[0];
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by + 24); ctx.stroke();
      if (bi) ctx.drawImage(bi, bx - bi.naturalWidth / 2, by + 24 - 2, bi.naturalWidth, bi.naturalHeight);
      drawEnt(e); break;
    }
    case 'oyster': {
      drawEnt(e);
      if (e.has && e.open > 0.5) { const pt = visTpl(e.pearl); const pi = pt && pt.frames[0]; if (pi) { ctx.drawImage(pi, e.x - pi.naturalWidth * e.sc / 2, e.y - pi.naturalHeight * e.sc / 2 + 2, pi.naturalWidth * e.sc, pi.naturalHeight * e.sc); } }
      break;
    }
    case 'bonus': {
      const im = frameImg(e); if (!im) break;
      ctx.drawImage(im, e.x - im.naturalWidth / 2, e.y - im.naturalHeight / 2);
      break;
    }
    case 'puffer': if (e.puffk > 0.02) { e.frame = 7 + Math.min(5, Math.floor(e.puffk * 5.99)); const k = 1 + 0.65 * e.puffk; const s0 = e.sc; e.sc = s0 * k; drawEnt(e); e.sc = s0; } else drawEnt(e); break;
    default: drawEnt(e);
  }
}
function drawInk(e) {
  const a = clamp(Math.min(1, (e.life - e.t) / 1.2), 0, 1) * 0.85, r = 60 + e.t * 18;
  const g = ctx.createRadialGradient(e.x, e.y, r * 0.2, e.x, e.y, r);
  g.addColorStop(0, `rgba(25,10,45,${a})`); g.addColorStop(1, 'rgba(25,10,45,0)');
  ctx.fillStyle = g; ctx.fillRect(e.x - r, e.y - r, r * 2, r * 2);
  if (!P.dead && dist(P.x, P.y, e.x, e.y) < r * 0.75) P.ink = Math.min(0.9, (P.ink || 0) + 0.06);
}

// ---------- HUD ----------
function img3(path, x, y, w, h, dxw) {  // stretch middle of a bar image across the extra widescreen width
  const im = IMG(path); if (!im) return;
  const half = im.naturalWidth / 2;
  ctx.drawImage(im, 0, 0, half, h, x, y, half, h);
  if (dxw > 0) ctx.drawImage(im, half - 5, 0, 10, h, x + half, y, dxw, h);
  ctx.drawImage(im, half, 0, half, h, x + half + dxw, y, half, h);
}
function drawImgC(path, x, y, sc = 1, a = 1) { const im = IMG(path); if (!im) return; ctx.globalAlpha = a; ctx.drawImage(im, x - im.naturalWidth * sc / 2, y - im.naturalHeight * sc / 2, im.naturalWidth * sc, im.naturalHeight * sc); ctx.globalAlpha = 1; }
function drawImgT(path, x, y, a = 1) { const im = IMG(path); if (!im) return; ctx.globalAlpha = a; ctx.drawImage(im, x, y); ctx.globalAlpha = 1; }
const fmtScore = n => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function drawHUD() {
  const dx = VW - 800;
  img3('resource/hud/hud_bgtop.jpg', 0, 0, 800, 72, dx);
  const bb = IMG('resource/hud/hud_bgbottom.jpg'); if (bb) { ctx.drawImage(bb, 0, 0, 400, bb.naturalHeight, 0, 72, 400, bb.naturalHeight); ctx.drawImage(bb, 395, 0, 10, bb.naturalHeight, 400, 72, dx, bb.naturalHeight); ctx.drawImage(bb, 400, 0, 400, bb.naturalHeight, 400 + dx, 72, 400, bb.naturalHeight); }
  // growth bar
  const frac = S.isBoss ? S.bossHP / S.bossMax : clamp(S.food / S.finalGoal, 0, 1);
  ctx.fillStyle = '#0b2a3a'; ctx.fillRect(107, 53, 212, 15);
  const gg = ctx.createLinearGradient(0, 53, 0, 68); gg.addColorStop(0, '#9dff6a'); gg.addColorStop(1, '#2fae2f');
  ctx.fillStyle = gg; ctx.fillRect(107, 53, 212 * frac, 15);
  drawImgT('resource/hud/hud_growthoverlay.jpg', 101, 45);
  if (!S.isBoss) for (let i = 0; i < S.phases.length - 1; i++) drawImgC('resource/hud/hud_growthmetermarker.jpg', 107 + 212 * S.phases[i].goal / S.finalGoal, 60);
  if (S.isBoss) drawText(FONT.b16, 'BOSS', 53, 52, 'center'); else drawImgC('resource/hud/hud_growthtext.jpg', 53, 59);
  // prey icons
  S.menu.forEach((m, i) => {
    const x = 85 + 20 + i * 65, y = 3 + 25;
    drawImgC('resource/hud/hudbubble.png', x, y, 1);
    const im = IMG(m.key + '.png'); if (im) { const sc = Math.min(44 / im.naturalWidth, 40 / im.naturalHeight, 1); const ed = m.size * S.unit < P.size * 0.999; drawImgC(m.key + '.png', x, y, sc, ed ? 1 : 0.35); }
  });
  // score & lives
  drawText(FONT.b26, fmtScore(G.score), 734 + dx, 12, 'right');
  drawImgT('resource/hud/hud_livesplug.jpg', 712 + dx, 39);
  drawText(FONT.b20, String(Math.max(0, G.lives)).padStart(2, '0'), 779 + dx, 46, 'right');
  // ability
  if (S.canSuck) {
    drawImgT('resource/hud/hud_abilityplug.jpg', 564 + dx * 0.0 + dx * 0.5, 50);
    const m = P.suckCd > 0 ? 1 - P.suckCd / 3.4 : 1;
    ctx.fillStyle = '#0b2a3a'; ctx.fillRect(601 + dx * 0.5, 53, 106, 16); ctx.fillStyle = m >= 1 ? '#ffe35a' : '#4fb7ff'; ctx.fillRect(601 + dx * 0.5, 53, 106 * m, 16);
    drawImgT('resource/hud/hud_abilityoverlay.jpg', 594 + dx * 0.5, 46);
    drawImgC('resource/hud/hud_abilitytext.jpg', 550 + dx * 0.5, 59);
  }
  drawText(FONT.b16, (S.ent.id.replace('stage', 'Stage ').replace('bonus', 'Bonus ')) + (SCR[S.id] && SCR[S.id].title ? ' - ' + SCR[S.id].title : ''), 420 + dx / 2, 80, 'center', 0.8);
  // timer
  if ((S.bonus && S.limit) || G.mode === 'time') {
    const tv = S.bonus && S.limit ? S.left : G.clock;
    drawImgT('resource/hud/timerbg.png', 336 + dx / 2, 548, 0.9);
    drawText(FONT.b26, fmtTime(tv), 336 + dx / 2 + 81, 551, 'center');
  }
  // status effects
  const st = []; if (P.fury > 0) st.push('FURY ' + Math.ceil(P.fury)); if (P.x2 > 0) st.push('2X ' + Math.ceil(P.x2)); if (P.spdT > 0) st.push('SPEED ' + Math.ceil(P.spdT)); if (P.shield > 0) st.push('SHIELD ' + Math.ceil(P.shield)); if (P.shrink > 0) st.push('SHRINK ' + Math.ceil(P.shrink)); if (P.poison > 0) st.push('POISON! TAP DASH ' + P.cough); if (P.stun > 0) st.push('STUNNED');
  st.forEach((s, i) => drawText(FONT.b16, s, 12, 100 + i * 20, 'left'));
  if (S.chain >= 5) drawText(FONT.bold, 'FRENZY x' + (S.chain >= 10 ? 3 : 2), VW / 2, 100, 'center', 0.5 + 0.5 * Math.min(1, S.chainT));
  if (S.frenzyShow > 0) { const a = clamp(S.frenzyShow, 0, 1); drawText(FONT.bold, 'FRENZY!', VW / 2, VH * 0.3, 'center', a, 1.6 + Math.sin(S.t * 14) * 0.08); }
}
// ---------- touch controls ----------
const CT = { stick: null, btn: {}, rD: 62, rS: 48 };
function stickHome() { return [150 * SET.stick, VH - 140 * SET.stick]; }
function btnPos() { const k = SET.btn; return { dash: [VW - 120 * k, VH - 120 * k, 62 * k], suck: [VW - 270 * k, VH - 80 * k, 46 * k], pause: [VW - 34, 104, 24] }; }
function drawControls() {
  const bp = btnPos(); const R = 70 * SET.stick;
  const home = stickHome();
  const ox = CT.stick ? CT.stick.ox : home[0], oy = CT.stick ? CT.stick.oy : home[1];
  ctx.save();
  ctx.globalAlpha = CT.stick ? 0.55 : 0.28; ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(ox, oy, R, 0, 7); ctx.stroke(); ctx.globalAlpha *= 0.35; ctx.fill();
  ctx.globalAlpha = CT.stick ? 0.8 : 0.4;
  const kx = ox + (CT.stick ? CT.stick.dx : 0) * R, ky = oy + (CT.stick ? CT.stick.dy : 0) * R;
  ctx.beginPath(); ctx.arc(kx, ky, R * 0.42, 0, 7); ctx.fill();
  // dash / jump
  const [dx, dy, dr] = bp.dash; const cdp = P.dashCd > 0 ? 1 - P.dashCd / 1.3 : 1;
  ctx.globalAlpha = CT.btn.dash ? 0.85 : 0.5; ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.arc(dx, dy, dr, 0, 7); ctx.fill();
  ctx.globalAlpha = 0.9; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(dx, dy, dr - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cdp); ctx.stroke();
  const nearTop = !P.dead && !P.air && P.y < SURF + P.size * 1.6 + 30;
  ctx.globalAlpha = 1; drawText(FONT.b20, P.air ? 'FLIP' : nearTop ? 'JUMP' : 'DASH', dx, dy - 12, 'center');
  if (S.canSuck) {
    const [sx, sy, sr] = bp.suck; const m = P.suckCd > 0 ? 1 - P.suckCd / 3.4 : 1;
    ctx.globalAlpha = CT.btn.suck ? 0.85 : 0.5; ctx.fillStyle = '#34b6ff'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(sx, sy, sr - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m); ctx.stroke();
    ctx.globalAlpha = 1; drawText(FONT.b16, 'INHALE', sx, sy - 9, 'center');
  }
  const [px, py, pr] = bp.pause; ctx.globalAlpha = 0.55; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(px, py, pr, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(px - 8, py - 9, 5, 18); ctx.fillRect(px + 3, py - 9, 5, 18);
  ctx.restore();
}

// ---------- screens ----------
let scr = 'load', UI = { btns: [], sl: [] }, hov = null, loadMsg = 'Loading...', loadFrac = 0, T = 0;
let fromScr = 'menu';
const IMGS = {
  start: 'resource/shell/mm_startgame', time: 'resource/shell/mm_timeattack', opts: 'resource/shell/mm_options', quit: 'resource/shell/mm_quit',
  big: 'resource/shell/shell_largebtn218', small: 'resource/shell/shell_smallbtn210', tiny: 'resource/shell/shell_tinybtn124'
};
function setScr(s) { scr = s; hov = null; UI = { btns: [], sl: [] }; buildUI(); }
function B(id, x, y, o) { UI.btns.push(Object.assign({ id, x, y }, o || {})); }
function buildUI() {
  switch (scr) {
    case 'menu':
      B('new', 380, 243, { img: IMGS.start }); B('time', 394, 339, { img: IMGS.time });
      B('levels', 290, 423, { img: IMGS.big, lab: 'LEVELS' }); B('opts', 470, 436, { img: IMGS.opts }); B('quit', 382, 497, { img: IMGS.quit });
      break;
    case 'levels': {
      B('back', 400, 548, { img: IMGS.big, lab: 'BACK' });
      const n = STAGES.length, per = 8;
      for (let i = 0; i < n; i++) { const c = i % per, r = (i / per) | 0; B('lv' + i, 95 + c * 87, 150 + r * 62, { img: IMGS.tiny, lab: STAGES[i].bonus ? 'B' + STAGES[i].id.replace('bonus', '') : STAGES[i].id.replace('stage', ''), w: 84, h: 52, lock: i > SAVE.max }); }
      break;
    }
    case 'options':
      B('back', 400, 520, { img: IMGS.big, lab: 'BACK' });
      UI.sl.push({ k: 'music', lab: 'Music', x: 330, y: 170, w: 260, min: 0, max: 1 }, { k: 'sfx', lab: 'Effects', x: 330, y: 230, w: 260, min: 0, max: 1 }, { k: 'stick', lab: 'Stick size', x: 330, y: 290, w: 260, min: 0.7, max: 1.5 }, { k: 'btn', lab: 'Button size', x: 330, y: 350, w: 260, min: 0.7, max: 1.5 });
      B('fixed', 400, 430, { img: IMGS.small, lab: () => SET.fixed ? 'STICK: FIXED' : 'STICK: FLOATING' });
      break;
    case 'intro': B('go', 400, 535, { img: IMGS.big, lab: 'START' }); break;
    case 'pause': B('resume', 400, 215, { img: IMGS.big, lab: 'RESUME' }); B('opts', 400, 300, { img: IMGS.big, lab: 'OPTIONS' }); B('end', 400, 385, { img: IMGS.big, lab: 'END GAME' }); break;
    case 'clear': B('next', 400, 470, { img: IMGS.big, lab: STAGES[S.idx + 1] ? 'CONTINUE' : 'FINISH' }); break;
    case 'over': B('menu', 400, 470, { img: IMGS.big, lab: 'MAIN MENU' }); B('retry', 400, 385, { img: IMGS.big, lab: 'TRY AGAIN' }); break;
  }
}
function btnRect(b) {
  let w = b.w, h = b.h;
  if (!w) { const im = IMG(b.img + '_normal.jpg') || IMG(b.img + '_normal.png'); w = im ? im.naturalWidth : 200; h = im ? im.naturalHeight : 60; }
  return [b.x - w / 2, b.y - h / 2, w, h];
}
function drawBtn(b) {
  const [x, y, w, h] = btnRect(b); const over = hov === b;
  const im = IMG(b.img + (over ? '_high' : '_normal') + '.jpg') || IMG(b.img + '_normal.jpg');
  ctx.save(); if (b.lock) ctx.globalAlpha = 0.4;
  if (im) ctx.drawImage(im, x, y, w, h); else { ctx.fillStyle = over ? '#ffd45c' : '#e6a62a'; ctx.fillRect(x, y, w, h); }
  const lab = typeof b.lab === 'function' ? b.lab() : b.lab;
  if (lab) drawText(w > 120 ? FONT.b20 : FONT.b16, lab, b.x, b.y - (w > 120 ? 13 : 9), 'center');
  ctx.restore();
}
function popup(w, h, title) {
  const im = IMG('resource/shell/shared_popupbg_large.png') || IMG('resource/shell/popupbg.png');
  ctx.fillStyle = 'rgba(0,0,20,0.55)'; ctx.fillRect(-VW, -10, VW * 3, VH + 20);
  if (im) ctx.drawImage(im, 400 - w / 2, 300 - h / 2, w, h); else { ctx.fillStyle = '#12486e'; ctx.fillRect(400 - w / 2, 300 - h / 2, w, h); }
  if (title) drawText(FONT.big, title, 400, 300 - h / 2 + 18, 'center');
}
function drawScreen() {
  const dx = (VW - 800) / 2;
  ctx.clearRect(0, 0, VW, VH);
  if (scr === 'load') {
    ctx.fillStyle = '#0a3a5c'; ctx.fillRect(0, 0, VW, VH);
    ctx.save(); ctx.translate(dx, 0);
    drawText(FONT.big, 'FEEDING FRENZY 2', 400, 220, 'center');
    ctx.fillStyle = '#082234'; ctx.fillRect(250, 300, 300, 18); ctx.fillStyle = '#6cd23a'; ctx.fillRect(250, 300, 300 * loadFrac, 18);
    drawText(FONT.b20, loadMsg, 400, 330, 'center'); ctx.restore(); return;
  }
  const inGame = scr === 'play' || scr === 'pause' || scr === 'clear' || scr === 'over' || scr === 'intro';
  if (inGame && S) {
    drawScene(); drawHUD();
    if (scr === 'play') drawControls();
  } else {
    const bg = IMG('resource/shell/mm_mainmenubg.png');
    if (bg) ctx.drawImage(bg, 0, 0, VW, VH); else { ctx.fillStyle = '#0d5a8c'; ctx.fillRect(0, 0, VW, VH); }
  }
  ctx.save(); ctx.translate(dx, 0);
  switch (scr) {
    case 'menu': {
      const lg = IMG('resource/shell/logo.png'); if (lg) ctx.drawImage(lg, 393 - lg.naturalWidth / 2, 94 - lg.naturalHeight / 2 + Math.sin(T * 1.3) * 3);
      for (const b of UI.btns) drawBtn(b);
      drawText(FONT.b16, 'Best: ' + fmtScore(SAVE.best), 400, 575, 'center', 0.8);
      break;
    }
    case 'levels': popup(740, 520, 'SELECT STAGE'); for (const b of UI.btns) drawBtn(b); break;
    case 'options':
      popup(620, 480, 'OPTIONS');
      for (const s of UI.sl) {
        const v = SET[s.k]; const f = (v - s.min) / (s.max - s.min);
        drawText(FONT.b20, s.lab, s.x - 20, s.y - 12, 'right');
        ctx.fillStyle = '#0a2a40'; ctx.fillRect(s.x, s.y - 6, s.w, 12); ctx.fillStyle = '#6cd23a'; ctx.fillRect(s.x, s.y - 6, s.w * f, 12);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x + s.w * f, s.y, 13, 0, 7); ctx.fill();
      }
      for (const b of UI.btns) drawBtn(b);
      break;
    case 'intro': {
      const d = SCR[S.id] || {};
      popup(700, 500, d.title || S.ent.id.toUpperCase());
      if (d.caption) drawText(FONT.b26, d.caption, 400, 128, 'center', 0.9);
      let y = 175;
      if (S.bossImgs.length) { for (const b of S.bossImgs) drawImgC(b.f, b.x, b.y + 30, 0.9); y = 300; d.p1 = ''; d.h1 = ''; }
      if (d.h1) { drawText(FONT.b20, d.h1, 400, y, 'center'); y += 30; }
      if (d.p1) { const t = wrapText(FONT.b16, d.p1, 590); drawText(FONT.b16, t, 400, y, 'center'); y += t.split('\n').length * 19 + 14; }
      if (d.h2) { drawText(FONT.b20, d.h2, 400, y, 'center'); y += 30; }
      if (d.p2) { const t = wrapText(FONT.b16, d.p2.replace(/mouse/gi, 'joystick').replace(/RIGHT MOUSE BUTTON/gi, 'INHALE button').replace(/LEFT MOUSE BUTTON/gi, 'DASH/JUMP button').replace(/click(ing)? /gi, 'tap '), 590); drawText(FONT.b16, t, 400, y, 'center'); y += t.split('\n').length * 19 + 14; }
      if (S.bonus && !S.isBoss) drawText(FONT.b20, 'BONUS STAGE - eat as much as you can!', 400, 495, 'center');
      else if (d.obj) drawText(FONT.b16, d.obj, 400, 498, 'center', 0.9);
      for (const b of UI.btns) drawBtn(b);
      break;
    }
    case 'pause': popup(420, 400, 'PAUSED'); for (const b of UI.btns) drawBtn(b); break;
    case 'clear':
      popup(560, 420, S.timeUp && S.food < S.finalGoal ? 'TIME UP!' : 'STAGE COMPLETE!');
      drawText(FONT.b26, 'Stage score: ' + fmtScore(S.stageScore || 0), 400, 220, 'center');
      drawText(FONT.b26, 'Total score: ' + fmtScore(G.score), 400, 270, 'center');
      drawText(FONT.b20, 'Fish eaten: ' + (S.eaten || 0), 400, 330, 'center');
      for (const b of UI.btns) drawBtn(b);
      break;
    case 'over':
      popup(560, 420, UI.win ? 'YOU WIN!' : 'GAME OVER');
      drawText(FONT.b26, 'Final score: ' + fmtScore(G.score), 400, 235, 'center');
      if (UI.reason === 'time') drawText(FONT.b20, 'The clock ran out!', 400, 290, 'center');
      drawText(FONT.b20, 'Best: ' + fmtScore(SAVE.best), 400, 320, 'center');
      for (const b of UI.btns) drawBtn(b);
      break;
  }
  ctx.restore();
}
function hitBtn(lx, ly) {
  const dx = (VW - 800) / 2;
  for (const b of UI.btns) { const [x, y, w, h] = btnRect(b); if (lx - dx >= x && lx - dx <= x + w && ly >= y && ly <= y + h) return b; }
  return null;
}
function onBtn(b) {
  if (b.lock) return;
  sfx('mouseDown', 0.6);
  switch (b.id) {
    case 'new': startGame('normal', 0); break;
    case 'time': startGame('time', 0); break;
    case 'levels': fromScr = 'menu'; setScr('levels'); break;
    case 'opts': fromScr = scr === 'pause' ? 'pause' : 'menu'; setScr('options'); break;
    case 'quit': if (window.Android && Android.quit) Android.quit(); break;
    case 'back': saveSet(); setScr(fromScr === 'pause' ? 'pause' : 'menu'); break;
    case 'fixed': SET.fixed = !SET.fixed; saveSet(); break;
    case 'go': setScr('play'); sfx('stageIntro', 0.7); break;
    case 'resume': setScr('play'); break;
    case 'end': toMenu(); break;
    case 'next': nextStage(); break;
    case 'menu': toMenu(); break;
    case 'retry': startGame(G.mode, 0); break;
    default: if (b.id.startsWith('lv')) startGame('normal', parseInt(b.id.slice(2)));
  }
}

// ---------- flow ----------
function toMenu() { S = null; P = null; setScr('menu'); playMusic('menuMusic', false); }
async function startGame(mode, idx) {
  G.score = 0; G.lives = 3; G.mode = mode; G.idx = idx; G.clock = mode === 'time' ? (STAGES[idx].time + STAGES[idx].newGame || 90) : 0;
  await beginStage(idx);
}
async function beginStage(idx) {
  loadMsg = 'Loading stage...'; loadFrac = 0.5; setScr('load');
  await new Promise(r => setTimeout(r, 30));
  S = await loadStage(idx); G.idx = idx;
  layout(); newPlayer(); S.left = S.limit; S.chain = 0; S.chainT = 0;
  S.cam.x = clamp(P.x - S.vw / 2, 0, Math.max(0, S.W - S.vw)); S.cam.y = clamp(P.y - S.vh / 2, SURF - 70, Math.max(SURF - 70, S.H - S.vh));
  playMusic(S.bonus ? 'bonusTrack' : S.music);
  setScr('intro');
}
function stageClear(timeUp) {
  if (!S || S.clear) return;
  S.clear = true; S.clearT = 0; S.timeUp = !!timeUp; sfx('cymbalCrash', 0.8); stinger(10);
  if (!timeUp || S.food >= S.finalGoal) sfx('feedingFrenzyChime', 0.8);
  SAVE.max = Math.max(SAVE.max, S.idx + 1); if (G.score > SAVE.best) SAVE.best = G.score; saveSave();
  if (G.mode === 'time' && STAGES[S.idx + 1]) G.clock += STAGES[S.idx + 1].time;
}
function onGameOver(reason) {
  if (G.score > SAVE.best) SAVE.best = G.score; saveSave();
  UI.reason = reason; stinger(12);
  setScr('over'); UI.reason = reason;
}
function nextStage() {
  if (STAGES[S.idx + 1]) beginStage(S.idx + 1);
  else { setScr('over'); UI.win = true; stinger(11); }
}
function doPause() { if (scr === 'play') { setScr('pause'); } }
window.onBack = () => {
  if (scr === 'play') { doPause(); return 'handled'; }
  if (scr === 'pause') { setScr('play'); return 'handled'; }
  if (scr === 'options') { saveSet(); setScr(fromScr === 'pause' ? 'pause' : 'menu'); return 'handled'; }
  if (scr === 'levels' || scr === 'intro' || scr === 'clear' || scr === 'over') { toMenu(); return 'handled'; }
  return 'exit';
};

// ---------- input ----------
const KEYS = {};
function lpos(e) { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * VW, (e.clientY - r.top) / r.height * VH]; }
function sliderAt(lx, ly) { const dx = (VW - 800) / 2; for (const s of UI.sl) if (lx - dx >= s.x - 20 && lx - dx <= s.x + s.w + 20 && Math.abs(ly - s.y) < 26) return s; return null; }
function setSlider(s, lx) { const dx = (VW - 800) / 2; const f = clamp((lx - dx - s.x) / s.w, 0, 1); SET[s.k] = s.min + f * (s.max - s.min); saveSet(); }
let dragSl = null;
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); initAudio();
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
  const [lx, ly] = lpos(e);
  if (scr === 'play') {
    const bp = btnPos();
    const hitC = (b) => dist(lx, ly, b[0], b[1]) < b[2] * 1.25;
    if (hitC(bp.pause)) { doPause(); return; }
    if (hitC(bp.dash)) { CT.btn.dash = e.pointerId; IN.dashEdge = true; return; }
    if (S.canSuck && hitC(bp.suck)) { CT.btn.suck = e.pointerId; IN.suckEdge = true; return; }
    if (!CT.stick && lx < VW * 0.58) {
      const R = 70 * SET.stick, h = stickHome();
      const ox = SET.fixed ? h[0] : clamp(lx, R + 10, VW * 0.5), oy = SET.fixed ? h[1] : clamp(ly, 150 + R * 0.3, VH - R - 10);
      CT.stick = { id: e.pointerId, ox, oy, dx: 0, dy: 0 }; moveStick(lx, ly);
    }
    return;
  }
  if (scr === 'options') { const s = sliderAt(lx, ly); if (s) { dragSl = s; setSlider(s, lx); return; } }
  hov = hitBtn(lx, ly); UI.down = hov;
});
function moveStick(lx, ly) {
  const R = 70 * SET.stick; let dx = (lx - CT.stick.ox) / R, dy = (ly - CT.stick.oy) / R; const l = Math.hypot(dx, dy);
  if (l > 1) { dx /= l; dy /= l; }
  CT.stick.dx = dx; CT.stick.dy = dy;
}
canvas.addEventListener('pointermove', e => {
  const [lx, ly] = lpos(e);
  if (scr === 'play') { if (CT.stick && CT.stick.id === e.pointerId) moveStick(lx, ly); return; }
  if (dragSl) { setSlider(dragSl, lx); return; }
  hov = hitBtn(lx, ly);
});
function endPtr(e) {
  if (CT.stick && CT.stick.id === e.pointerId) { CT.stick = null; }
  if (CT.btn.dash === e.pointerId) CT.btn.dash = null; if (CT.btn.suck === e.pointerId) CT.btn.suck = null;
  if (dragSl) { dragSl = null; return; }
  if (scr !== 'play' && e.type === 'pointerup') { const [lx, ly] = lpos(e); const b = hitBtn(lx, ly); if (b && b === UI.down) onBtn(b); UI.down = null; }
  if (e.pointerType !== 'mouse') hov = null;
}
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  initAudio(); if (KEYS[e.code]) return; KEYS[e.code] = 1;
  if (scr === 'play') {
    if (e.code === 'Space' || e.code === 'KeyZ' || e.code === 'Enter') IN.dashEdge = true;
    if (e.code === 'KeyX' || e.code === 'ShiftLeft') if (S.canSuck) IN.suckEdge = true;
    if (e.code === 'Escape' || e.code === 'KeyP') doPause();
  } else if (scr === 'pause' && (e.code === 'Escape' || e.code === 'KeyP')) setScr('play');
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => { KEYS[e.code] = 0; });
addEventListener('blur', () => { if (scr === 'play') doPause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && scr === 'play') doPause(); });
function pollInput() {
  if (CT.stick) { const l = Math.hypot(CT.stick.dx, CT.stick.dy); const dz = 0.12; if (l < dz) { IN.sx = IN.sy = 0; } else { const k = (l - dz) / (1 - dz); IN.sx = CT.stick.dx / l * k; IN.sy = CT.stick.dy / l * k; } return; }
  let x = (KEYS.ArrowRight || KEYS.KeyD ? 1 : 0) - (KEYS.ArrowLeft || KEYS.KeyA ? 1 : 0), y = (KEYS.ArrowDown || KEYS.KeyS ? 1 : 0) - (KEYS.ArrowUp || KEYS.KeyW ? 1 : 0);
  const l = Math.hypot(x, y) || 1; IN.sx = x / l; IN.sy = y / l;
  if (IN.fx !== undefined) { IN.sx = IN.fx; IN.sy = IN.fy; }   // test hook
}

// ---------- boot / loop ----------
let last = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; T += dt;
  ctx.setTransform(RK, 0, 0, RK, 0, 0);
  if (scr === 'play' && S) {
    pollInput(); updateStage(dt); ambience(dt);
    if (S.clear) { S.clearT += dt; if (S.clearT > 1.5 && scr === 'play') setScr('clear'); }
    if (P && P.ink > 0) P.ink = Math.max(0, P.ink - dt * 0.5);
  } else if (S && (scr === 'pause' || scr === 'intro' || scr === 'clear' || scr === 'over')) { S.t += 0; }
  drawScreen();
}
async function boot() {
  layout(); addEventListener('resize', layout); addEventListener('orientationchange', () => setTimeout(layout, 200));
  requestAnimationFrame(frame);
  const j = async (n) => (await fetch(BASE + n)).json();
  loadMsg = 'Loading data...'; loadFrac = 0.05;
  const [pi, xm, fo, an] = await Promise.all([j('packindex.json'), j('xml.json'), j('fonts.json'), j('anims.json')]);
  PIDX = pi; xmlText = xm; fontsData = fo; ANIMS = an;
  loadMsg = 'Loading assets...'; loadFrac = 0.15;
  PACK = await (await fetch(BASE + 'data.pack')).arrayBuffer();
  parseFishData(); parseManifest(); parseScreenData();
  const ui = Object.keys(PIDX).filter(p => /^resource\/(shell|hud|fonts|menus)\/[^/]+\.(png|jpg)$/.test(p) || /^resource\/hud\/menu\//.test(p) || /^resource\/bonus\//.test(p));
  let done = 0; await Promise.all(ui.map(p => loadImg(p).then(() => { done++; loadFrac = 0.2 + 0.8 * done / ui.length; })));
  window.__ff = { startGame, beginStage, S: () => S, P: () => P, G, IN, setScr, scr: () => scr, STAGES, SET, SAVE, MODELS, VISUALS, BEHAVS, killPlayer, eatFish, stageClear, setPhase, applyBonus, spawnOne, onBtn, UI: () => UI, SURF, KEYS, CT, doPause, ANIMS };
  toMenu();
}
boot().catch(e => { console.error('boot failed', e); });
