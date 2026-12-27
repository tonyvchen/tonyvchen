/* Fun page: the Picture to Text card and its popup. picture-text.js turns pictures into characters.
   Everything happens in the browser: pictures and camera frames are never sent anywhere. */
{
const $ = id => document.getElementById(id);
const box = $('picture'), view = $('picture-view'), status = $('picture-status'), detail = $('picture-detail'), alone = $('picture-alone');
const PAPER = '#fefbe2', INK = '#111';
const say = text => { if (status.textContent !== text) status.textContent = text; };

/* ---- finding the person, so the background can be left out ---- */
const MEDIAPIPE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite';
let finder = null, loading = null;
const cutout = document.createElement('canvas');
function load() {
  return loading ||= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import(MEDIAPIPE + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(MEDIAPIPE + '/wasm');
    const make = delegate => ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    finder = await make('GPU').catch(() => make('CPU'));
  })().catch(e => { loading = null; throw e; });
}
/* A canvas that is solid where the person is, or null if nobody is in the picture. */
function person(source) {
  let found = 0;
  finder.segment(source, result => {
    const m = result.confidenceMasks[0], sure = m.getAsFloat32Array(), c = cutout.getContext('2d');
    if (cutout.width !== m.width || cutout.height !== m.height) { cutout.width = m.width; cutout.height = m.height; }
    const image = c.createImageData(m.width, m.height);
    for (let i = 0; i < sure.length; i++) { image.data[i * 4 + 3] = sure[i] * 255; if (sure[i] > .5) found++; }
    c.putImageData(image, 0, 0);
    found /= sure.length;
  });
  return found > .02 ? cutout : null;
}

/* ---- showing it ---- */
const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true });
let still = null, stream = null, live = false, job = 0, text = [], memory = {}, lastFrame = 0;
const square = document.createElement('canvas');
/* The camera is cropped to its middle, so a face fills more of the picture and gets more characters. */
function source() {
  if (!stream) return still;
  const vw = video.videoWidth, vh = video.videoHeight, side = Math.min(vw, vh), size = Math.min(720, side);
  if (!side) return null;
  if (square.width !== size) square.width = square.height = size;
  square.getContext('2d').drawImage(video, (vw - side) / 2, (vh - side) / 2, side, side, 0, 0, size, size);
  return square;
}

function draw() {
  const from = source();
  if (!from) return;
  let mask = null, note = live ? '' : status.textContent;
  if (alone.checked && finder) {
    try { mask = person(from); } catch (e) { console.warn(e); }
    note = mask || live ? '' : 'Nobody found in this one, so the background stayed.';
  }
  text = pictureText.convert(from, +detail.value, { mirror: !!stream, mask, memory: live ? memory : null });
  paint(view, text, Math.min(1400, Math.max(700, view.clientWidth * Math.min(devicePixelRatio, 2))), 0);
  if (!alone.checked || finder) say(note);
}
function paint(canvas, rows, width, margin) {
  const w = (width - margin * 2) / rows[0].length, h = w * pictureText.ratio, tall = Math.round(h * rows.length + margin * 2);
  width = Math.round(width);
  if (canvas.width !== width || canvas.height !== tall) { canvas.width = width; canvas.height = tall; }
  const c = canvas.getContext('2d');
  c.fillStyle = PAPER; c.fillRect(0, 0, width, tall);
  c.fillStyle = INK; pictureText.type(c, rows, margin, margin, w, h);
}
/* Buttons that match what is on screen: nothing yet, a picture, or the camera (moving or held). */
function show() {
  const some = !!(stream || still);
  view.hidden = $('picture-knobs').hidden = $('picture-out').hidden = !some;
  $('picture-hold').hidden = !stream; $('picture-hold').textContent = live ? 'Freeze' : 'Go live again';
  $('picture-camera').hidden = !!stream;
}
/* Loads the person finder when it's needed, then redraws. The picture shows without it until then. */
async function sharpen() {
  if (!alone.checked || finder || !(stream || still)) return;
  const mine = job;
  say('Finding the person…');
  try { await load(); if (mine === job) { say(''); if (!live) draw(); } }
  catch (e) { console.warn(e); alone.checked = false; if (mine === job) say('Couldn’t load the part that hides the background, so it stayed.'); }
}
function frame(t) {
  if (!live) return;
  if (t - lastFrame > 45 && video.readyState > 1) { lastFrame = t; draw(); }
  requestAnimationFrame(frame);
}
function run() { live = true; memory = {}; show(); requestAnimationFrame(frame); }
function stop() {
  live = false; job++;
  stream?.getTracks().forEach(t => t.stop());
  stream = null; video.srcObject = null;
}

async function camera() {
  stop(); still = null; show();
  const mine = job;
  if (!navigator.mediaDevices?.getUserMedia) { say('This browser can’t use the camera here.'); return; }
  say('Starting the camera…');
  try {
    const got = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    if (mine !== job || !box.open) { got.getTracks().forEach(t => t.stop()); return; }
    stream = video.srcObject = got;
    got.getVideoTracks()[0].addEventListener('ended', () => { if (stream === got) { stop(); show(); say('The camera stopped.'); } });
    await video.play();
    if (mine !== job) return;
    say(''); run(); sharpen();
  } catch (e) {
    if (mine !== job) return;
    stop(); show();
    say(e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser’s settings for this site, then try again.'
      : e.name === 'NotFoundError' ? 'No camera found. You can upload a picture instead.' : 'The camera didn’t start. Close other apps that use it, then try again.');
  }
}

async function open(file) {
  if (!file) return;
  stop();
  const mine = job, url = URL.createObjectURL(file), image = new Image();
  try {
    image.src = url;
    await image.decode();
    if (mine !== job) return;
    /* Kept no bigger than needed: the finder and the converter both shrink it anyway. */
    const k = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(image.naturalWidth * k)); c.height = Math.max(1, Math.round(image.naturalHeight * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(image, 0, 0, c.width, c.height);
    still = c; say(''); show(); draw(); sharpen();
  } catch (e) {
    if (mine !== job) return;
    show(); say('That file didn’t open as a picture. Try a JPG or PNG.');
  } finally { URL.revokeObjectURL(url); }
}

$('picture-card').addEventListener('click', () => { say(''); show(); box.showModal(); });
$('picture-close').addEventListener('click', () => box.close());
box.addEventListener('click', e => { if (e.target === box) box.close(); });
box.addEventListener('close', () => { stop(); still = null; });
$('picture-camera').addEventListener('click', camera);
$('picture-pick').addEventListener('click', () => $('picture-file').click());
$('picture-file').addEventListener('change', e => { open(e.target.files[0]); e.target.value = ''; });
$('picture-hold').addEventListener('click', () => {
  if (live) { live = false; video.pause(); show(); } else video.play().then(run, () => {});
});
detail.addEventListener('input', () => { if (!live) draw(); });
alone.addEventListener('change', () => { if (!live) { say(''); draw(); } sharpen(); });
box.addEventListener('dragover', e => { e.preventDefault(); box.classList.add('over'); });
box.addEventListener('dragleave', e => { if (!box.contains(e.relatedTarget)) box.classList.remove('over'); });
box.addEventListener('drop', e => { e.preventDefault(); box.classList.remove('over'); open(e.dataTransfer.files[0]); });
addEventListener('paste', e => { const f = box.open && [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) open(f); });

const done = (button, word) => { const was = button.dataset.word ||= button.textContent; button.textContent = word; clearTimeout(button.wait); button.wait = setTimeout(() => { button.textContent = was; }, 1600); };
$('picture-copy').addEventListener('click', async e => {
  const button = e.currentTarget;
  try { await navigator.clipboard.writeText(text.map(row => row.trimEnd()).join('\n')); done(button, 'Copied'); }
  catch { say('Your browser blocked copying. Save it as a picture instead.'); }
});
$('picture-save').addEventListener('click', () => {
  const sheet = document.createElement('canvas');
  paint(sheet, text, 2000, 160);
  sheet.toBlob(blob => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'picture-to-text.png' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
});

/* ---- the card: portraits retype themselves into one another, a few characters at a time ---- */
const art = $('picture-art'), COLS = pictureCards[0][0].length, ROWS = pictureCards[0].length, REST = 3.2, SWAP = 1.3;
const turn = Array.from({ length: COLS * ROWS }, (_, i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); });
let seen = false, going = false, last = 0, clock = 0, drawn = '';
function card() {
  const r = Math.min(devicePixelRatio, 2), wide = art.clientWidth, tall = art.clientHeight;
  if (!wide) return;
  const n = Math.floor(clock / (REST + SWAP)), p = Math.max(0, (clock % (REST + SWAP) - REST) / SWAP), key = [n, p, wide, tall, r].join();
  if (key === drawn) return;
  drawn = key;
  const a = pictureCards[n % pictureCards.length], b = pictureCards[(n + 1) % pictureCards.length];
  const rows = p ? a.map((row, y) => { let s = ''; for (let x = 0; x < COLS; x++) s += (turn[y * COLS + x] * .5 + y / ROWS * .5 < p ? b : a)[y][x]; return s; }) : a;
  if (art.width !== Math.round(wide * r) || art.height !== Math.round(tall * r)) { art.width = Math.round(wide * r); art.height = Math.round(tall * r); }
  const c = art.getContext('2d'), w = Math.min(wide * .94 / COLS, tall * .86 / ROWS / pictureText.ratio), h = w * pictureText.ratio;
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, wide, tall);
  c.fillStyle = INK; pictureText.type(c, rows, (wide - w * COLS) / 2, tall - h * ROWS, w, h);
}
function tick(t) {
  going = seen && !motion.calm;
  if (!going) return;
  clock += last ? Math.min(.05, (t - last) / 1000) : 0; last = t;
  if (!box.open) card();
  requestAnimationFrame(tick);
}
const start = () => { if (!going) { going = true; last = 0; requestAnimationFrame(tick); } };
card();
new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); }).observe(art);
motion.watch(start);
new ResizeObserver(card).observe(art);
}
