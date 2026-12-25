/* Time Tester: look around a 360 degree street photo and guess the time of day.
   The photos and their real capture times are in assets/data/time-rounds.js.
   Each entry: { id, img, place, lat, lng, tz, t (ms, UTC), rot, by }.
   rot is Mapillary's camera rotation (east, north, up to camera), so up is up
   and the compass points to true north whichever way the camera was mounted. */
{
const $ = id => document.getElementById('tt-' + id);
const ROUNDS = 5, MAX = 5000, RAD = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const photos = window.timeRounds || [];
const canvas = $('view'), state = s => { document.body.dataset.state = s; };

/* ---- time ---- */
const clock = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
const localMinutes = r => {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: r.tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(r.t);
  const get = k => +p.find(x => x.type === k).value;
  return get('hour') * 60 + get('minute');
};
const month = r => new Intl.DateTimeFormat('en-US', { timeZone: r.tz, month: 'long', year: 'numeric' }).format(r.t);
const gap = (a, b) => { const d = Math.abs(a - b); return Math.min(d, 1440 - d); };
const span = m => m < 60 ? `${m} minute${m === 1 ? '' : 's'}` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
/* Within five minutes is perfect; an hour off keeps about two thirds. */
const points = off => Math.round(MAX * Math.exp(-Math.max(0, off - 5) / 130));

/* Where the sun is, in degrees: bearing from north and height above the horizon. */
function sunAt(t, lat, lng) {
  const n = t / 864e5 + 2440587.5 - 2451545;
  const g = (357.529 + .98560028 * n) * RAD, q = 280.459 + .98564736 * n;
  const L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * RAD, e = (23.439 - 3.6e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L));
  const h = (280.46061837 + 360.98564736629 * n + lng) * RAD - ra, p = lat * RAD;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(p) - Math.cos(dec) * Math.sin(p) * Math.cos(h));
  return { az: (az / RAD + 360) % 360, alt: alt / RAD };
}

/* ---- 360 degree viewer ---- */
const gl = canvas.getContext('webgl2', { antialias: false });
const view = { b: 0, p: 0, fov: 95, vb: 0, vp: 0 };
let ready = false, camera = null, sun = null, drawn = 0, glide = null, uni;
if (gl) {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, `#version 300 es
    out vec2 at; void main(){ at = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(at, 0, 1); }`));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; in vec2 at; out vec4 color;
    uniform vec3 f, r, u; uniform vec2 size; uniform mat3 cam; uniform sampler2D photo;
    void main(){
      vec3 d = cam * normalize(f + r * at.x * size.x + u * at.y * size.y);
      color = texture(photo, vec2(atan(d.x, d.z) / 6.2831853 + .5, .5 + asin(clamp(d.y, -1., 1.)) / 3.14159265));
    }`));
  gl.linkProgram(prog); gl.useProgram(prog);
  uni = Object.fromEntries(['f', 'r', 'u', 'size', 'cam'].map(k => [k, gl.getUniformLocation(prog, k)]));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}
/* Rotation vector to matrix, in the column order WebGL wants. */
function matrix([x, y, z]) {
  const a = Math.hypot(x, y, z) || 1e-9, c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  x /= a; y /= a; z /= a;
  return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, c + y * y * k, z * y * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k];
}
const axes = () => {
  const b = view.b * RAD, p = view.p * RAD, sb = Math.sin(b), cb = Math.cos(b), sp = Math.sin(p), cp = Math.cos(p);
  return { f: [sb * cp, cb * cp, sp], r: [cb, -sb, 0], u: [-sb * sp, -cb * sp, cp] };
};
/* fov is across the longer side, so phones and desktops see a similar amount. */
const reach = () => {
  const w = canvas.clientWidth, h = canvas.clientHeight, t = Math.tan(view.fov * RAD / 2), m = Math.max(w, h);
  return [t * w / m, t * h / m];
};
function draw() {
  drawn = 0;
  if (!gl || !ready) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  let moving = false;
  if (glide) {
    const k = Math.min(1, (performance.now() - glide.at) / 900), e = 1 - (1 - k) ** 3;
    view.b = glide.b + glide.db * e; view.p = glide.p + glide.dp * e;
    if (k < 1) moving = true; else glide = null;
  } else if (!held.size && (Math.abs(view.vb) > .02 || Math.abs(view.vp) > .02)) {
    view.b += view.vb; view.p += view.vp; view.vb *= .92; view.vp *= .92; moving = true;
  }
  view.p = Math.max(-85, Math.min(85, view.p));
  const { f, r, u } = axes(), [sx, sy] = reach();
  gl.viewport(0, 0, w, h);
  gl.uniform3fv(uni.f, f); gl.uniform3fv(uni.r, r); gl.uniform3fv(uni.u, u);
  gl.uniform2f(uni.size, sx, sy); gl.uniformMatrix3fv(uni.cam, false, camera);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  $('compass').querySelector('g').setAttribute('transform', `rotate(${-view.b})`);
  let seen = false;
  if (sun) {
    const a = sun.az * RAD, h2 = sun.alt * RAD, d = [Math.sin(a) * Math.cos(h2), Math.cos(a) * Math.cos(h2), Math.sin(h2)];
    const dot = v => d[0] * v[0] + d[1] * v[1] + d[2] * v[2], z = dot(f);
    if (z > .05) {
      $('sun').style.transform = `translate(${(dot(r) / z / sx + 1) / 2 * canvas.clientWidth}px,${(1 - dot(u) / z / sy) / 2 * canvas.clientHeight}px)`;
      seen = true;
    }
  }
  $('sun').hidden = !seen;
  if (moving) redraw();
}
const redraw = () => { if (!drawn) drawn = requestAnimationFrame(draw); };
addEventListener('resize', redraw);

const held = new Map();
let pinch = 0;
const zoom = k => { view.fov = Math.max(25, Math.min(110, view.fov * k)); redraw(); };
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); view.vb = view.vp = 0; glide = null; pinch = 0; };
canvas.onpointermove = e => {
  const was = held.get(e.pointerId);
  if (!was) return;
  held.set(e.pointerId, [e.clientX, e.clientY]);
  if (held.size === 2) {
    const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch && d) zoom(pinch / d);
    pinch = d; return;
  }
  const k = 2 * reach()[0] / canvas.clientWidth / RAD;
  view.vb = -(e.clientX - was[0]) * k; view.vp = (e.clientY - was[1]) * k;
  view.b += view.vb; view.p += view.vp; view.moved = e.timeStamp;
  redraw();
};
canvas.onpointerup = canvas.onpointercancel = e => {
  held.delete(e.pointerId); pinch = 0;
  if (calm || e.timeStamp - view.moved > 60) view.vb = view.vp = 0;
  redraw();
};
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0015)); }, { passive: false });
canvas.onkeydown = e => {
  const step = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
  if (step) { view.b += step[0]; view.p += step[1]; redraw(); }
  else if (e.key === '+' || e.key === '=') zoom(.88);
  else if (e.key === '-') zoom(1.14);
  else return;
  e.preventDefault();
};

/* ---- photos: fetched once each, the next one while you look at this one ---- */
const cache = new Map();
const fetchPhoto = r => {
  if (!cache.has(r.id)) cache.set(r.id, new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im); im.onerror = () => { cache.delete(r.id); no(new Error('photo')); };
    im.src = r.img;
  }));
  return cache.get(r.id);
};
function show(im, r) {
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
  camera = matrix(r.rot); ready = true; sun = null; glide = null;
  Object.assign(view, { b: Math.random() * 360, p: 0, fov: 95, vb: 0, vp: 0 });
  redraw();
}

/* ---- the game ---- */
let deck = [], round = 0, log = [];
const seen = new Set();
function deal() {
  let pool = photos.filter(r => !seen.has(r.id));
  if (pool.length < ROUNDS) { seen.clear(); pool = photos.slice(); }
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  /* Five different cities, if there are enough left. */
  const cities = new Set(), first = [], rest = [];
  pool.forEach(r => { (cities.has(r.place) ? rest : first).push(r); cities.add(r.place); });
  return [...first, ...rest].slice(0, ROUNDS);
}
const say = text => { $('load').textContent = text || ''; $('load').hidden = !text; };
async function open() {
  const r = deck[round];
  $('place').textContent = r.place; $('date').textContent = month(r);
  $('round').textContent = `Photo ${round + 1} of ${deck.length}`;
  $('slider').value = 720; $('time').textContent = clock(720);
  $('submit').disabled = true; $('sun').hidden = true; sun = null; ready = false;
  state('guess'); say('Loading the photo');
  try {
    const im = await fetchPhoto(r);
    if (deck[round] !== r) return;
    show(im, r); say(''); $('submit').disabled = false;
    if (deck[round + 1]) fetchPhoto(deck[round + 1]).catch(() => {});
  } catch (e) {
    say('This photo didn\u2019t load. Check your connection.');
    setTimeout(() => { if (deck[round] === r && document.body.dataset.state === 'guess') open(); }, 4000);
  }
}
/* Hint switches: the same pair is on the start and end cards. */
const hints = [...document.querySelectorAll('[data-hint]')];
hints.forEach(s => { s.onchange = () => hints.forEach(x => { if (x.dataset.hint === s.dataset.hint) x.checked = s.checked; }); });
function begin() {
  hints.forEach(s => document.body.classList.toggle('no-' + s.dataset.hint, !s.checked));
  deck = deal(); deck.forEach(r => seen.add(r.id)); round = 0; log = [];
  open();
}

/* The day as it was there: night, twilight and daylight, from the sun's height. */
function daylight(r, real) {
  const stops = [];
  for (let m = 0; m <= 1440; m += 20) {
    const a = sunAt(r.t + (m - real) * 6e4, r.lat, r.lng).alt, k = Math.max(0, Math.min(1, (a + 8) / 16));
    const mix = (x, y) => x.map((v, i) => Math.round(v + (y[i] - v) * (k < .5 ? k : k - .5) * 2));
    stops.push(`rgb(${k < .5 ? mix([25, 32, 62], [240, 146, 92]) : mix([240, 146, 92], [150, 203, 240])}) ${m / 14.4}%`);
  }
  return `linear-gradient(90deg,${stops})`;
}
function guess() {
  const r = deck[round], mine = +$('slider').value, real = localMinutes(r), off = gap(mine, real), got = points(off);
  log.push({ r, off, got, real });
  $('truth').textContent = clock(real);
  $('points').textContent = `${got.toLocaleString('en-US')} points`;
  $('off').textContent = off ? `You said ${clock(mine)}, ${span(off)} off.` : 'You got it to the minute.';
  $('day').style.background = daylight(r, real);
  $('day').querySelector('.you').style.left = mine / 14.4 + '%';
  $('day').querySelector('.real').style.left = real / 14.4 + '%';
  $('next').textContent = round + 1 < deck.length ? 'Next photo' : 'See your score';
  const a = document.createElement('a');
  a.href = `https://www.mapillary.com/app/?pKey=${encodeURIComponent(r.id)}&focus=photo`; a.textContent = 'Mapillary';
  const l = document.createElement('a');
  l.href = 'https://creativecommons.org/licenses/by-sa/4.0/'; l.textContent = 'CC BY-SA 4.0';
  $('credit').replaceChildren(`Photo by ${r.by} on `, a, ', ', l);
  state('result');
  /* Turn to where the sun was. */
  const s = sunAt(r.t, r.lat, r.lng);
  if (s.alt > -1) {
    sun = s; view.vb = view.vp = 0;
    const db = ((s.az - view.b) % 360 + 540) % 360 - 180, dp = Math.min(60, s.alt * .8) - view.p;
    if (calm) { view.b += db; view.p += dp; } else glide = { at: performance.now(), b: view.b, p: view.p, db, dp };
  }
  redraw();
  $('truth').focus({ preventScroll: true });
}
function finish() {
  const total = log.reduce((s, x) => s + x.got, 0), avg = Math.round(log.reduce((s, x) => s + x.off, 0) / log.length);
  $('total').textContent = `${total.toLocaleString('en-US')} of ${(MAX * log.length).toLocaleString('en-US')}`;
  $('verdict').textContent = `On average you were ${span(avg)} off.`;
  $('list').replaceChildren(...log.map(x => {
    const li = document.createElement('li');
    [['div', x.r.place], ['span', `${span(x.off)} off`], ['b', x.got.toLocaleString('en-US')]].forEach(([t, v]) => { const e = document.createElement(t); e.textContent = v; li.append(e); });
    return li;
  }));
  sun = null; redraw(); state('end'); $('total').focus({ preventScroll: true });
}
$('slider').oninput = () => { $('time').textContent = clock(+$('slider').value); $('slider').setAttribute('aria-valuetext', clock(+$('slider').value)); };
$('play').onclick = $('again').onclick = begin;
$('submit').onclick = guess;
$('next').onclick = () => { round++; if (round < deck.length) open(); else finish(); };

if (!gl) { $('play').disabled = true; say('This game needs a browser with WebGL 2.'); }
else if (photos.length) {
  /* A photo from the game turns slowly behind the title. */
  const r = photos[Math.floor(Math.random() * photos.length)];
  fetchPhoto(r).then(im => {
    if (document.body.dataset.state !== 'start') return;
    show(im, r);
    const turn = () => { if (document.body.dataset.state !== 'start') return; if (!held.size) view.b += .03; redraw(); requestAnimationFrame(turn); };
    if (!calm) turn();
  }).catch(() => {});
}
}
