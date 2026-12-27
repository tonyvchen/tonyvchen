/* Every page loads this file; each part runs only where its elements are. */
{
const $ = id => document.getElementById(id);
const list = pts => pts.length > 1 ? `<ul>${pts.map(p => `<li>${p}</li>`).join('')}</ul>` : `<p>${pts[0]}</p>`;

/* ---- tiles: squares, plus wide ones that span two columns ---- */
const arrow = '<svg class="go" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14 14 6M7.500 6H14v6.500"/></svg>';
const tile = ({ kind, name, href, wide, look = '', spot, body }) => {
  const tag = href ? 'a' : 'div';
  return `<${tag} class="tile ${wide ? 'wide' : ''} ${look}"${href ? ` href="${href}"` : ''}${spot ? ` data-spot="${spot}"` : ''}><p class="cap">${kind} · ${name}</p>${href ? arrow : ''}${body}</${tag}>`;
};
const project = (id, wide) => {
  const p = projects.find(x => x.id === id);
  return tile({ kind: 'Projects', name: p.name, href: '#' + id, wide, look: 'photo', spot: id,
    body: `<img src="assets/img/${p.img}-960.webp" alt="${p.alt}" style="object-position:${p.pos || '50% 50%'}">` });
};

if ($('project-cards')) $('project-cards').innerHTML = project('rc-car', true) + project('ftc') + project('telescope') + project('electric-vehicle', true);

/* ---- home page tree: Tony, then the pages, then small cards, scattered at random. ---- */
const card = ({ id, up, name, href, look = '', body, ...box }) => ({ id, up, ...box, html:
  `<${href ? 'a' : 'div'} class="tile ${look}"${href ? ` href="${href}"` : ''}><p class="cap">${name}</p>${href ? arrow : ''}${body}</${href ? 'a' : 'div'}>` });
const shot = (id, box) => {
  const p = projects.find(x => x.id === id);
  return card({ id, up: 'projects', name: p.name, href: '/projects#' + id, look: 'photo', ...box,
    body: `<img src="assets/img/${p.img}-960.webp" alt="${p.alt}" style="object-position:${p.pos || '50% 50%'}">` });
};
const branch = (id, name) => ({ id, up: 'tony', html: `<a class="knot" href="/${id}">${name}</a>` });
const tree = $('tree') && makeTree($('tree'), [
  { id: 'tony', html: '<div class="knot trunk name"><i>Tony</i></div>' },
  branch('projects', 'Projects'), branch('resume', 'Resume'), branch('fun', 'Fun'), branch('contact', 'Contact'),
  shot('electric-vehicle', { w: 325, h: 225 }),
  shot('ftc', { w: 255, h: 305 }),
  shot('telescope', { w: 240, h: 300 }),
  shot('rc-car', { w: 325, h: 232 }),
  card({ id: 'nasa', up: 'resume', name: 'Summer 2025', href: '/resume#nasa', w: 225, h: 132, body: '<h2>Embedded systems intern at NASA</h2>' }),
  card({ id: 'ucla', up: 'resume', name: 'Class of 2030', href: '/resume#ucla', w: 225, h: 132, body: '<h2>Electrical Engineering at UCLA</h2>' }),
  card({ id: 'pendulum', up: 'fun', name: 'Hand Pendulum', href: '/fun#hand-pendulum', w: 235, h: 240, body: '<canvas data-pend aria-label="A double pendulum you can drag"></canvas>' }),
  card({ id: 'playlist', up: 'fun', name: 'Playlist', href: '/fun#playlist', look: 'winter', w: 230, h: 160, body: '<h2>I Miss Winter</h2>' }),
  card({ id: 'quote', up: 'fun', name: 'Quote', look: 'quote', w: 480, h: 310, max: .92, hug: true, body: `<h2>${quotes[Math.floor(Math.random() * quotes.length)]}</h2>` }),
  card({ id: 'hi', up: 'contact', name: 'Say hi', href: '/contact', w: 165, h: 108, body: '<h2>Email me</h2>' }),
]);
if (tree) $('shuffle').onclick = () => { tree.shuffle(); pends.forEach(s => swing(s, 0)); };

if ($('resume')) $('resume').innerHTML = resume.map(([h, jobs]) => `<section><h2>${h}</h2><div>${jobs.map(([t, d, pts]) =>
  `<div class="job" data-spot="${/^NASA/.test(t) ? 'nasa' : /^University of California/.test(t) ? 'ucla' : ''}">${t ? `<h3>${t}</h3><time>${d}</time>` : ''}${list(pts)}</div>`).join('')}</div></section>`).join('');

/* ---- nav: the highlight sits on this page's link and follows the pointer ---- */
const links = [...document.querySelectorAll('#nav a')], pill = document.querySelector('.pill');
const here = links.find(a => a.hasAttribute('aria-current'));
const slide = a => { pill.style.width = a.offsetWidth + 'px'; pill.style.transform = `translateX(${a.offsetLeft}px)`; };
const settle = () => { pill.style.transition = 'none'; slide(here); void pill.offsetWidth; pill.style.transition = ''; };
[...links, $('motion'), $('theme')].forEach(a => { a.onpointerenter = () => slide(a); });
$('nav').onpointerleave = () => slide(here);
document.fonts.ready.then(() => { settle(); if (tree) tree.layout(true); });

/* ---- things with an address of their own (/projects#ftc, /resume#nasa, /fun#playlist) ---- */
const dlg = $('detail');
function point(moved) {
  const h = location.hash.slice(1), p = dlg && projects.find(x => x.id === h);
  const spot = [...document.querySelectorAll('[data-spot]')].find(e => h && e.dataset.spot === h);
  if (spot && (moved || !p)) {
    spot.scrollIntoView({ block: 'center' });
    if (!p) { spot.classList.remove('found'); void spot.offsetWidth; spot.classList.add('found'); }
  }
  if (p) {
    $('d-body').innerHTML = `<img src="assets/img/${p.img}-960.webp" alt="${p.alt}"><div class="txt"><p class="cap">${p.kind}</p><h2 id="d-title">${p.name}</h2>
      ${list(p.points)}<dl>${p.specs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${p.demo ? `<p><a href="${p.demo}">Watch the demo</a></p>` : ''}</div>`;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  } else if (dlg && dlg.open) dlg.close();
}
addEventListener('hashchange', () => point(false));
if (dlg) {
  $('close').onclick = () => dlg.close();
  dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
  dlg.addEventListener('close', () => { if (location.hash) history.replaceState(null, '', location.pathname); });
}

/* ---- light and dark. The script in each page's head has already applied a saved choice. ---- */
const root = document.documentElement;
const isDark = () => (root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
const store = (k, v) => {  // read, write (v) or remove (v = null); undefined if storage is blocked
  try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { return undefined; }
};
const consent = store('cookie-consent');
/* Each setting's label is also the caption that shows after hovering it (site-v19.css). */
const showTheme = () => $('theme').setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode');
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', showTheme);
showTheme();
$('theme').onclick = () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  showTheme();
  if (store('cookie-consent') === 'accepted') store('theme', root.dataset.theme);
  pends.forEach(s => swing(s, 0));
};

/* ---- motion on and off (motion.js keeps the choice) ---- */
const showMotion = () => $('motion').setAttribute('aria-label', motion.calm ? 'Turn motion on' : 'Turn motion off');
$('motion').onclick = motion.toggle;
motion.watch(() => {
  root.classList.add('pt-vt');  // or the page would rise in again when motion comes back
  showMotion();
  if (box) setRun(!motion.calm);
  if (tree) tree.settle();
  const clip = document.querySelector('.game video');
  if (clip) { if (motion.calm) clip.pause(); else clip.play().catch(() => {}); }
  wake();
});
showMotion();

/* ---- cookie notice: shown until answered. Declining stores only the answer. ---- */
$('cookies').hidden = consent !== null;
const answer = v => {
  store('cookie-consent', v);
  if (v === 'accepted' && root.dataset.theme) store('theme', root.dataset.theme);
  if (v === 'accepted' && motion.choice) store('motion', motion.choice);
  if (v === 'declined') { store('theme', null); store('motion', null); }
  $('cookies').hidden = true;
};
$('accept').onclick = () => answer('accepted');
$('decline').onclick = () => answer('declined');
if ($('copy')) $('copy').onclick = e => navigator.clipboard.writeText('tonychen1@ucla.edu')
  .then(() => { e.target.textContent = 'Copied'; setTimeout(() => { e.target.textContent = 'Copy'; }, 1600); }, () => { e.target.textContent = 'Press ⌘C'; });

/* ---- photo collage: columns loop forever, repeating photos to fill any height ---- */
const box = $('collage'), cols = [];
let running = !!box && !motion.calm, lastY = 0;
function buildCollage() {
  if (!box) return;
  const want = box.clientWidth > 1000 ? 3 : 2;
  if (cols.length !== want) {
    cols.splice(0).forEach(c => c.el.parentNode.remove());
    Array.from({ length: want }, (_, i) => collage.filter((_, k) => k % want === i)).forEach((set, i) => {
      /* The lane stays put and rounds the corners; the column of photos moves inside it. */
      const lane = document.createElement('div'), el = document.createElement('div');
      lane.className = 'lane'; el.className = 'col';
      lane.append(el); box.append(lane);
      cols.push({ el, set, y: i * 140, dir: i % 2 ? -1 : 1, n: 0 });
    });
  }
  for (const c of cols) {
    const w = c.el.clientWidth;
    c.h = c.set.reduce((s, [, r]) => { const [a, b] = r.split('/'); return s + w * b / a + 10; }, 0);
    const n = Math.ceil(box.clientHeight / c.h) + 1;
    if (n !== c.n) {
      c.n = n;
      c.el.innerHTML = Array.from({ length: n }, (_, k) => c.set.map(([p, r]) =>
        `<img src="assets/img/${p}-720.webp" alt="${k ? '' : photos[p]}" style="aspect-ratio:${r}">`).join('')).join('');
    }
  }
  place(0);
}
function place(d) {
  for (const c of cols) {
    c.y = (((c.y + d * c.dir) % c.h) + c.h) % c.h;
    c.el.style.transform = `translate3d(0,${-c.y}px,0)`;
  }
}
const setRun = on => { running = on; box.classList.toggle('off', !on); $('pause').setAttribute('aria-label', on ? 'Pause the photos' : 'Play the photos'); };
if (box) { $('pause').onclick = () => { setRun(!running); wake(); }; setRun(running); }

/* ---- double pendulum ---- */
/* Both arms at full stretch still fit inside the card. */
const arm = cv => Math.min(cv.clientHeight * .25, cv.clientWidth * .22);
const pends = [...document.querySelectorAll('[data-pend]')].map(cv => {
  const s = { cv, a: 2.1, b: 2.6, u: 0, v: 0, trail: [], grab: 0 };
  let swung = false;
  const at = e => {  // in the canvas's own pixels, whatever the hover zoom
    const r = cv.getBoundingClientRect(), k = cv.clientWidth / r.width;
    return [(e.clientX - r.left) * k - cv.clientWidth / 2, (e.clientY - r.top) * k - cv.clientHeight * .4];
  };
  const aim = e => {
    const [x, y] = at(e), L = arm(cv);
    if (s.grab === 1) s.a = Math.atan2(x, y); else s.b = Math.atan2(x - L * Math.sin(s.a), y - L * Math.cos(s.a));
    s.u = s.v = 0;
  };
  cv.onpointerdown = e => {
    const [x, y] = at(e), L = arm(cv), x1 = L * Math.sin(s.a), y1 = L * Math.cos(s.a);
    const one = Math.hypot(x - x1, y - y1), two = Math.hypot(x - x1 - L * Math.sin(s.b), y - y1 - L * Math.cos(s.b));
    /* On the home page tree, only the weights swing the pendulum; the rest of the card drags the card. */
    if (cv.closest('.node')) { swung = false; if (Math.min(one, two) > 24) return; e.stopPropagation(); }
    s.grab = one < two ? 1 : 2;
    cv.setPointerCapture(e.pointerId); aim(e); wake();
    swung = true;
  };
  /* Swinging a weight is not a click on the card. */
  cv.onclick = e => { if (swung) { e.preventDefault(); e.stopPropagation(); swung = false; } };
  cv.onpointermove = e => { if (s.grab) aim(e); };
  cv.onpointerup = cv.onpointercancel = () => { s.grab = 0; };
  return s;
});
function swing(s, dt) {
  if (!s.grab) for (let i = 0; i < 8; i++) {
    const h = dt / 8, g = 14, { a, b, u, v } = s, d = a - b, k = 3 - Math.cos(2 * d);
    const p = (-3 * g * Math.sin(a) - g * Math.sin(a - 2 * b) - 2 * Math.sin(d) * (v * v + u * u * Math.cos(d))) / k;
    const q = 2 * Math.sin(d) * (2 * u * u + 2 * g * Math.cos(a) + v * v * Math.cos(d)) / k;
    s.u = (u + p * h) * .99995; s.v = (v + q * h) * .99995; s.a += s.u * h; s.b += s.v * h;
  }
  const { cv } = s, w = cv.clientWidth, h = cv.clientHeight, r = Math.min(devicePixelRatio, 2);
  if (!w) return;
  if (cv.width !== Math.round(w * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); s.trail = []; }
  const c = cv.getContext('2d'), L = arm(cv), x0 = w / 2, y0 = h * .4;
  const x1 = x0 + L * Math.sin(s.a), y1 = y0 + L * Math.cos(s.a), x2 = x1 + L * Math.sin(s.b), y2 = y1 + L * Math.cos(s.b);
  s.trail.push([x2, y2]); if (s.trail.length > 110) s.trail.shift();
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
  c.strokeStyle = c.fillStyle = getComputedStyle(cv).color; c.lineCap = 'round'; c.lineWidth = 2;
  for (let i = 1; i < s.trail.length; i++) { c.globalAlpha = i / s.trail.length * .4; c.beginPath(); c.moveTo(...s.trail[i - 1]); c.lineTo(...s.trail[i]); c.stroke(); }
  c.globalAlpha = 1; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  for (const [x, y, z] of [[x0, y0, 5], [x1, y1, h * .035], [x2, y2, h * .035]]) { c.beginPath(); c.arc(x, y, z, 0, 7); c.fill(); }
}

/* ---- one clock for everything that moves ---- */
/* While motion is off, it runs only for what the visitor starts: playing the photos, or holding a pendulum. */
let last = 0, awake = false;
const busy = () => !motion.calm || running || pends.some(s => s.grab);
function wake() { if (!awake && busy()) { awake = true; last = 0; lastY = scrollY; requestAnimationFrame(tick); } }
const inView = el => { const r = el.getBoundingClientRect(); return r.height && r.bottom > 0 && r.top < innerHeight; };
function tick(t) {
  const dt = last ? Math.min((t - last) / 1000, .04) : 0;
  last = t;
  /* Scrolling the page nudges the photos along too. Both speeds are low on purpose: faster ones made visitors motion sick. */
  const dy = Math.abs(scrollY - lastY); lastY = scrollY;
  if (cols.length && inView(box)) place((running ? dt * 12 : 0) + (motion.calm ? 0 : dy * .05));
  if (tree && !motion.calm && inView($('tree'))) tree.step(dt);
  for (const s of pends) if ((s.grab || !motion.calm) && inView(s.cv)) swing(s, dt);
  awake = busy();
  if (awake) requestAnimationFrame(tick);
}
let resized = 0;
addEventListener('resize', () => { buildCollage(); clearTimeout(resized); if (tree) resized = setTimeout(() => tree.layout(), 120); settle(); pends.forEach(s => swing(s, 0)); });

settle();
buildCollage();
if (tree) tree.layout();
pends.forEach(s => swing(s, 0));
point(true);
wake();
}
