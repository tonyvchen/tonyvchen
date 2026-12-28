/* A PDF viewer that looks like Chrome's, for every browser (resume.html). pdf.js draws the pages. */
import * as pdfjs from './pdfjs/pdf.min.js';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdfjs/pdf.worker.min.js', import.meta.url).href;

const $ = id => document.getElementById(id);
const viewer = $('viewer'), view = $('pv-view'), side = $('pv-side'), url = viewer.dataset.pdf;
const PX = 96 / 72;  // at 100%, a PDF inch is a CSS inch, as in Chrome
const STEPS = [.25, .33, .5, .67, .75, .8, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

/* Home page cards link to an entry: /resume#nasa. */
const SPOTS = { nasa: 'NASA', ucla: 'University of California' };

let pages = [], scale = 1, turn = 0, fit = 'auto', run = 0;
const pad = () => innerWidth <= 640 ? 8 : 16;

const size = p => p.pdf.getViewport({ scale: 1, rotation: (p.pdf.rotate + turn) % 360 });
function fitted(kind) {
  const w = Math.max(...pages.map(p => size(p).width)) * PX, h = Math.max(...pages.map(p => size(p).height)) * PX;
  const across = (view.clientWidth - pad() * 2) / w, down = (view.clientHeight - pad() * 2) / h;
  return kind === 'page' ? Math.min(across, down) : kind === 'auto' ? Math.min(across, 1) : across;
}

/* Resize every page at once, then redraw it sharp. */
function show() {
  if (fit) scale = Math.max(fitted(fit), .1);
  for (const p of pages) {
    const v = size(p);
    p.el.style.width = v.width * PX * scale + 'px';
    p.el.style.height = v.height * PX * scale + 'px';
    p.el.style.setProperty('--total-scale-factor', scale * PX);
  }
  $('pv-zoom').textContent = Math.round(scale * 100) + '%';
  $('pv-out').disabled = scale <= STEPS[0];
  $('pv-in').disabled = scale >= STEPS[STEPS.length - 1];
  const next = fit === 'page' ? 'Fit to width' : 'Fit to page';
  $('pv-fit').title = next; $('pv-fit').setAttribute('aria-label', next);
  $('pv-fit').classList.toggle('wide', fit === 'page');
  clearTimeout(run);
  run = setTimeout(() => pages.forEach(draw), 60);
}

async function paint(pdf, canvas, k) {
  const v = pdf.getViewport({ scale: k, rotation: (pdf.rotate + turn) % 360 });
  canvas.width = Math.floor(v.width); canvas.height = Math.floor(v.height);
  const task = pdf.render({ canvas, viewport: v });
  return { task, done: task.promise };
}

async function draw(p) {
  if (p.task) p.task.cancel();
  if (p.layer) p.layer.cancel();
  const v = p.pdf.getViewport({ scale: scale * PX, rotation: (p.pdf.rotate + turn) % 360 });
  /* Phones refuse canvases over about 16 million pixels. */
  const k = Math.min(devicePixelRatio || 1, Math.sqrt(16e6 / (v.width * v.height)));
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  try {
    const { task, done } = await paint(p.pdf, canvas, scale * PX * k);
    p.task = task;
    await done;
    p.el.querySelector('canvas')?.remove();
    p.el.prepend(canvas);
    /* Invisible text on top, so it can be selected, searched and read aloud. */
    const text = document.createElement('div');
    text.className = 'textLayer';
    p.layer = new pdfjs.TextLayer({ textContentSource: p.text, container: text, viewport: v });
    await p.layer.render();
    p.el.querySelector('.textLayer')?.remove();
    p.el.append(text);
    place(p, v);
  } catch (e) {
    if (!/Cancel|Abort/.test(e.name)) throw e;
  }
}

/* Links, and the entry that a home page card points to, in percentages of the page. */
function place(p, v) {
  p.el.querySelectorAll('.pv-link,.pv-spot').forEach(e => e.remove());
  const put = (el, r) => {
    const [x1, y1] = v.convertToViewportPoint(r[0], r[1]), [x2, y2] = v.convertToViewportPoint(r[2], r[3]);
    el.style.cssText = `left:${Math.min(x1, x2) / v.width * 100}%;top:${Math.min(y1, y2) / v.height * 100}%;width:${Math.abs(x2 - x1) / v.width * 100}%;height:${Math.abs(y2 - y1) / v.height * 100}%`;
    p.el.append(el);
    return el;
  };
  for (const l of p.links) {
    const a = document.createElement('a');
    a.className = 'pv-link'; a.href = l.url; a.setAttribute('aria-label', l.url);
    put(a, l.rect);
  }
  for (const [id, words] of Object.entries(SPOTS)) {
    const it = p.text.items.find(i => i.str && i.str.startsWith(words));
    if (!it) continue;
    const [, , , , x, y] = it.transform, el = document.createElement('div');
    el.className = 'pv-spot'; el.dataset.entry = id;
    put(el, [x - 4, y - 4, p.pdf.view[2] - x + 4, y + it.height + 2]);
  }
  if (!p.pointed) { p.pointed = true; point(); }
}

function point() {
  const el = view.querySelector(`[data-entry="${CSS.escape(location.hash.slice(1))}"]`);
  if (!el) return;
  const a = el.getBoundingClientRect(), b = view.getBoundingClientRect();
  view.scrollTop += a.top - b.top - b.height / 3;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
addEventListener('hashchange', point);

/* ---- toolbar ---- */
function zoom(to) {
  const x = (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth, y = (view.scrollTop + view.clientHeight / 2) / view.scrollHeight;
  if (typeof to === 'number') { fit = ''; scale = to; } else fit = to;
  show();
  view.scrollLeft = x * view.scrollWidth - view.clientWidth / 2;
  view.scrollTop = y * view.scrollHeight - view.clientHeight / 2;
}
$('pv-in').onclick = () => zoom(STEPS.find(s => s > scale + .005) || scale);
$('pv-out').onclick = () => zoom(STEPS.findLast(s => s < scale - .005) || scale);
$('pv-fit').onclick = () => zoom(fit === 'page' ? 'width' : 'page');
$('pv-turn').onclick = () => { turn = (turn + 270) % 360; show(); thumbs(); };
$('pv-menu').onclick = () => {
  const open = side.hidden;
  side.hidden = !open;
  $('pv-menu').setAttribute('aria-expanded', open);
  if (open) thumbs();
};

/* Print the PDF itself, not this web page. Phones can't print a hidden frame, so they get the PDF in a tab. */
$('pv-print').onclick = () => {
  if (matchMedia('(pointer:coarse)').matches) { window.open(url, '_blank'); return; }
  let f = $('pv-frame');
  const go = () => { f.contentWindow.focus(); f.contentWindow.print(); };
  if (f) { go(); return; }
  f = document.createElement('iframe');
  f.id = 'pv-frame'; f.title = 'Resume to print'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
  f.onload = () => setTimeout(go, 300);
  f.src = url;
  document.body.append(f);
};

/* ---- page number and thumbnails ---- */
const goTo = n => { view.scrollTop = pages[n].el.offsetTop - pad(); };
function current() {
  const mid = view.scrollTop + view.clientHeight / 2;
  let n = pages.findIndex(p => p.el.offsetTop + p.el.offsetHeight >= mid);
  if (n < 0) n = pages.length - 1;
  if (document.activeElement !== $('pv-page')) $('pv-page').value = n + 1;
  side.querySelectorAll('button').forEach((b, i) => i === n ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}
view.addEventListener('scroll', current, { passive: true });
$('pv-page').onchange = e => {
  const n = Math.min(Math.max(parseInt(e.target.value, 10) || 1, 1), pages.length);
  e.target.value = n;
  goTo(n - 1);
};

let dealt = -1;
async function thumbs() {
  if (side.hidden || dealt === turn || !pages.length) return;
  dealt = turn;
  side.replaceChildren(...pages.map((p, i) => {
    const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('span');
    b.type = 'button'; b.setAttribute('aria-label', 'Page ' + (i + 1)); n.textContent = i + 1;
    b.append(c, n);
    b.onclick = () => goTo(i);
    const v = size(p);
    paint(p.pdf, c, 108 / Math.max(v.width, v.height * .77) * 2);
    return b;
  }));
  current();
}

/* ---- load ---- */
try {
  const doc = await pdfjs.getDocument({ url }).promise;
  pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
    const pdf = await doc.getPage(i + 1);
    const [text, notes] = await Promise.all([pdf.getTextContent(), pdf.getAnnotations()]);
    const el = document.createElement('div');
    el.className = 'pv-page'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Page ' + (i + 1));
    return { pdf, text, el, links: notes.filter(n => n.subtype === 'Link' && n.url) };
  }));
  $('pv-count').textContent = pages.length;
  $('pv-pages').replaceChildren(...pages.map(p => p.el));
  viewer.classList.add('ready');
  show(); current(); thumbs();
  let w = view.clientWidth, h = view.clientHeight;
  new ResizeObserver(() => {
    if (w === view.clientWidth && h === view.clientHeight) return;
    w = view.clientWidth; h = view.clientHeight;
    if (fit) show();
  }).observe(view);
} catch (e) {
  console.error(e);
  $('pv-pages').innerHTML = `<p class="pv-fail">The resume couldn’t load here. <a href="${url}">Open the PDF</a></p>`;
}
