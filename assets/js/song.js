/* Fun page: the Song to Desmos popup. A song is looked up by name in BitMidi's library, or comes in as a MIDI
   file. song-midi.js reads its notes and song-graph.js writes each instrument as a sum of sine waves. HELPER
   saves the graph and the page moves to it. */
{
const HELPER = 'https://song.tonychen.cc';  // tools/song-helper
const LIBRARY = 'https://bitmidi.com';
const $ = id => document.getElementById(id);
const box = $('song'), status = $('song-status'), view = $('song-view'), pick = $('song-pick'), list = $('song-list'), form = $('song-search');
const say = text => { status.textContent = text; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Draws one curve from x = from to x = to. place() turns a point of it into a place on the canvas. */
function trace(c, curve, from, to, place, width) {
  c.strokeStyle = curve.color; c.lineWidth = curve.drum ? width * .6 : width; c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  for (let i = 0, many = Math.max(2, Math.ceil((to - from) * 24)); i <= many; i++) { const x = from + (to - from) * i / many; c.lineTo(...place(x, curve.at(x))); }
  c.stroke();
}

let job = 0, ready = null;  // job: which conversion is current. ready: a finished graph not yet saved.
/* What the popup shows: 'start' (search and file), 'work' (nothing to press) or 'retry'. */
function show(mode) {
  form.hidden = mode !== 'start'; $('song-do').hidden = mode === 'work';
  pick.textContent = mode === 'retry' ? 'Try again' : 'Use a MIDI file';
  if (mode !== 'start') list.hidden = true;
}
function reset() {
  job++; ready = null;
  $('song-name').value = ''; list.hidden = view.hidden = true;
  say(''); show('start');
}
function fail(text) { view.hidden = true; say(text); show('start'); }

/* ---- finding a song by name ---- */
const plain = text => ' ' + text.normalize('NFKD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
const SMALL = new Set(['the', 'a', 'an', 'by', 'of', 'and', 'in', 'on', 'to', 'song']);
/* File names in the library look like "A HA.Take on me  K.mid" or "Hotel-California-(Unplugged).mid". */
const tidy = name => name.replace(/\.midi?$/i, '').replace(/\s+[KL]$/, '').replace(/_/g, ' ').replace(/(\S)-(?=\S)/g, '$1 ')
  .replace(/^([^a-z]{2,}?)\.(?=[^\s.])/, '$1 - ').replace(/\s+/g, ' ').trim();
async function find(words) {
  const mine = ++job, wanted = plain(words).trim().split(' '), keys = wanted.filter(w => !SMALL.has(w)), need = keys.length ? keys : wanted;
  list.hidden = true;
  if (!wanted[0]) { say('Type the name of a song first.'); return; }
  say('Searching…');
  try {
    const pages = await Promise.all([0, 1, 2].map(async page => {
      const r = await fetch(`${LIBRARY}/api/midi/search?q=${encodeURIComponent(words)}&page=${page}`);
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).result.results;
    }));
    if (mine !== job) return;
    const best = new Map();
    for (const m of pages.flat()) {
      const title = tidy(m.name), text = plain(title), miss = need.filter(w => !text.includes(` ${w} `)).length;
      if (miss > (need.length > 2 ? 1 : 0)) continue;
      const exact = text.includes(plain(words)), same = text.replace(/ \d+ $/, ' '), old = best.get(same);
      const found = { id: m.id, title: title.replace(/ \d$/, ''), rank: m.plays, fit: exact ? 2 : miss ? 0 : 1 };
      if (!old || found.rank > old.rank) best.set(same, found);
    }
    /* Show the best kind of match there is: the exact name, else every word, else all words but one. */
    const all = [...best.values()], fit = Math.max(...all.map(m => m.fit));
    const songs = all.filter(m => m.fit === fit).sort((a, b) => b.rank - a.rank).slice(0, 6);
    if (!songs.length) { say(`Couldn’t find “${words}”. The library is thin on newer songs. If you have a MIDI file of it, you can use that.`); return; }
    say(fit === 0 ? 'No exact match. These are close:' : 'Pick a version:');
    list.replaceChildren(...songs.map(song => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.textContent = song.title; b.onclick = () => fetchSong(song); li.append(b);
      return li;
    }));
    list.hidden = false;
  } catch (e) {
    if (mine === job) say('The song library isn’t answering. Try again in a moment.');
  }
}
async function fetchSong(song) {
  const mine = ++job;
  say(`Getting ${song.title}…`);
  try {
    const r = await fetch(`${LIBRARY}/uploads/${song.id}.mid`);
    if (!r.ok) throw new Error(r.status);
    const data = await r.arrayBuffer();
    if (mine !== job) return;
    const { seconds } = songMidi.read(data);
    /* Some versions are only a riff. Ask before using one. */
    if (seconds < 25 && !song.warned) { song.warned = true; say(`That version is only ${Math.round(seconds)} seconds long. Press it again to use it anyway, or pick another.`); return; }
    convert(data, song.title);
  } catch (e) {
    if (mine === job) say('That version couldn’t be opened. Pick another.');
  }
}

/* ---- turning it into a graph ---- */
/* Draws the graph's curves, up to `done` (0 to 1) of the way across. */
function picture({ curves, beats, top, bottom }, done) {
  const c = view.getContext('2d'), { width: w, height: h } = view, place = (x, y) => [x / beats * w, h * (.95 - .9 * (y - bottom) / (top - bottom))];
  c.globalAlpha = 1; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.globalAlpha = .9;
  for (const curve of curves) trace(c, curve, 0, beats * done, place, 7);
}
function convert(data, title) {
  const mine = ++job;
  ready = null; show('work'); say(`Turning ${title} into functions…`);
  /* Let the popup show that before the work starts. */
  setTimeout(() => {
    if (mine !== job) return;
    let graph;
    try {
      if (!songMidi.is(data)) { fail('That isn’t a MIDI file. Look for one ending in .mid.'); return; }
      graph = songGraph.graph(songMidi.read(data), title);
      picture(graph, 1);
      const hash = [...crypto.getRandomValues(new Uint8Array(10))].map(n => (n % 36).toString(36)).join('');
      ready = JSON.stringify({ hash, type: 'quick-link', product: 'graphing', lang: 'en', state: JSON.stringify(graph.state), thumbnailData: view.toDataURL('image/png') });
    } catch (e) {
      fail(e.message === 'silent' ? 'That one has no notes Desmos can play. Pick another.' : 'Something went wrong with that song. Try another one.');
      return;
    }
    view.hidden = false;
    if (!calm) {
      const began = performance.now();
      const draw = now => { if (mine !== job) return; const done = Math.min(1, Math.max(0, now - began) / 1600); picture(graph, done); if (done < 1) requestAnimationFrame(draw); };
      draw(began);
    }
    save();
  }, 50);
}

async function save() {
  const mine = job, graph = ready;
  show('work'); say('Saving the graph to Desmos…');
  try {
    const r = await fetch(HELPER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: graph });
    const { url } = await r.json();
    if (mine !== job) return;
    if (!/^https:\/\/www\.desmos\.com\/calculator\/\w+$/.test(url)) throw new Error('no link');
    say('Opening Desmos. Click the speaker icon there to turn the sound on, then press Play.');
    setTimeout(() => { if (mine === job) location.href = url; }, calm ? 0 : 1800);
  } catch (e) {
    if (mine === job) { show('retry'); say('Desmos didn’t save the graph. Check your connection and try again.'); }
  }
}

async function take(file) {
  if (file) convert(await file.arrayBuffer(), file.name.replace(/\.[^.]+$/, ''));
}
$('song-card').onclick = () => { reset(); box.showModal(); $('song-name').focus(); };
$('song-close').onclick = () => box.close();
box.onclick = e => { if (e.target === box && (e.offsetX < 0 || e.offsetY < 0 || e.offsetX > box.clientWidth || e.offsetY > box.clientHeight)) box.close(); };
box.addEventListener('close', reset);
form.onsubmit = e => { e.preventDefault(); find($('song-name').value.trim()); };
pick.onclick = () => { if (ready) save(); else $('song-file').click(); };
$('song-file').onchange = e => { take(e.target.files[0]); e.target.value = ''; };
box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
box.ondragleave = () => box.classList.remove('over');
box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); take(e.dataTransfer.files[0]); };
/* Coming back from Desmos with the Back button. */
addEventListener('pageshow', e => { if (e.persisted && box.open) box.close(); });

/* ---- the card: a made-up tune drifting past the line, the way the finished graph looks ---- */
const art = $('song-art'), PACE = 1.6, w = Math.PI / 8;  // PACE: beats a second. The tune repeats every 16 beats.
const waves = (color, y, list, drum) => ({ color, drum, at: x => y + list.reduce((sum, [size, k, turn]) => sum + size * Math.sin(k * w * x + turn), 0) });
const cardCurves = [
  waves('#c74440', 78, [[3.2, 1, .4], [2.4, 3, 1.1], [1.6, 5, 2.6], [1.1, 8, .2], [.7, 11, 1.7]]), waves('#388c46', 66, [[2.6, 2, 2.2], [1.4, 3, .5], [1, 6, 1.3]]),
  waves('#fa7e19', 60, [[2, 1, 3.6], [1.1, 4, .9]]), waves('#2d70b3', 47, [[3, 4, 0], [2.1, 8, 1.2], [1.2, 12, 2.9]]),
  waves('#6042a6', 36, [[.8, 8, 1.6], [.4, 16, 1.6]], true), waves('#1a9c9c', 32, [[.9, 4, 1.6], [.6, 12, 1.6]], true),
];
function paint(time) {
  const r = Math.min(devicePixelRatio, 2), w = art.clientWidth, h = art.clientHeight;
  if (!w) return;
  if (art.width !== Math.round(w * r) || art.height !== Math.round(h * r)) { art.width = Math.round(w * r); art.height = Math.round(h * r); }
  const c = art.getContext('2d'), beat = Math.max(34, w / 15), line = w * .24, now = time * PACE, wide = Math.max(2.5, h / 80);
  const at = (b, y) => [line + (b - now) * beat, h * (.95 - .74 * (y - 30) / 55)];
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
  for (const curve of cardCurves) trace(c, curve, now - line / beat - .1, now + (w - line) / beat + .1, at, wide);
  c.globalAlpha = .4; c.fillStyle = getComputedStyle(art).color; c.fillRect(line - 1, h * .16, 2, h * .8); c.globalAlpha = 1;
}
let seen = false, last = 0, time = 0;
function run(t) {
  if (!seen) return;
  time += last ? Math.min(.05, (t - last) / 1000) : 0; last = t;
  if (!box.open) paint(time);
  requestAnimationFrame(run);
}
if (calm) { paint(0); addEventListener('resize', () => paint(0)); }
else new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { last = 0; requestAnimationFrame(run); } }).observe(art);
}
