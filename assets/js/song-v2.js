/* Fun page: the Song to Desmos popup. A song is looked up by name in BitMidi's library, or comes in as a MIDI
   file. song-midi.js reads its notes, and song-graph.js finds the chorus and writes each instrument in it, and
   the tune that is sung, as one function. HELPER saves the graph and the page moves to it. */
{
const HELPER = 'https://song.tonychen.cc';  // tools/song-helper
const LIBRARY = 'https://bitmidi.com';
const $ = id => document.getElementById(id);
const box = $('song'), status = $('song-status'), view = $('song-view'), pick = $('song-pick'), list = $('song-list'), form = $('song-search');
const say = text => { status.textContent = text; };

/* The path of one curve from beat `from` to beat `to`. place() turns a point of it into a place on the canvas. */
function trace(curve, from, to, place) {
  const path = new Path2D();
  for (let i = Math.ceil(from * 24); i < to * 24; i++) path.lineTo(...place(i / 24, curve.at(i / 24)));
  path.lineTo(...place(to, curve.at(to)));
  return path;
}
function ink(c, curve, path, width) {
  c.strokeStyle = curve.color; c.lineWidth = curve.drum ? width * .6 : width; c.lineJoin = c.lineCap = 'round';
  c.stroke(path);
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
  $('song-name').value = ''; list.replaceChildren(); list.hidden = view.hidden = true;
  say(''); show('start');
}
function fail(text) { view.hidden = true; say(text); show('start'); list.hidden = !list.firstChild; }

/* ---- finding a song by name ---- */
const plain = text => ' ' + text.normalize('NFKD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
const SMALL = new Set(['the', 'a', 'an', 'by', 'of', 'and', 'in', 'on', 'to', 'song']);
/* File names in the library look like "A HA.Take on me  K.mid" or "Hotel-California-(Unplugged).mid". */
const tidy = name => name.replace(/\.midi?$/i, '').replace(/\s+[KL]$/, '').replace(/_/g, ' ').replace(/(\S)-(?=\S)/g, '$1 ')
  .replace(/^([^a-z]{2,}?)\.(?=[^\s.])/, '$1 - ').replace(/\s+/g, ' ').trim();
async function find(words) {
  const mine = ++job, wanted = plain(words).trim().split(' '), keys = wanted.filter(w => !SMALL.has(w)), need = keys.length ? keys : wanted;
  list.replaceChildren(); list.hidden = true;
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
  for (const curve of curves) ink(c, curve, trace(curve, 0, beats * done, place), 7);
}
function convert(data, title) {
  const mine = ++job;
  ready = null; show('work'); say(`Turning ${title} into a graph…`);
  status.focus();  // the button that was pressed is gone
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
    if (!motion.calm) {
      const began = performance.now();
      const draw = now => { if (mine !== job) return; const done = Math.min(1, Math.max(0, now - began) / 1600); picture(graph, done); if (done < 1) requestAnimationFrame(draw); };
      draw(began);
    }
    save();
  }, 50);
}

async function save() {
  const mine = job, graph = ready;
  show('work'); say('Saving the graph to Desmos…'); status.focus();
  try {
    const r = await fetch(HELPER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: graph, signal: AbortSignal.timeout(30000) });
    const { url } = await r.json();
    if (mine !== job) return;
    if (!/^https:\/\/www\.desmos\.com\/calculator\/\w+$/.test(url)) throw new Error('no link');
    say('Opening Desmos. Press the speaker icon there to turn the sound on, then press Play.');
    setTimeout(() => { if (mine === job) location.href = url; }, 2200);
  } catch (e) {
    if (mine === job) { show('retry'); say('Desmos didn’t save the graph. Check your connection and try again.'); }
  }
}

async function take(file) {
  if (file) convert(await file.arrayBuffer(), file.name.replace(/\.[^.]+$/, ''));
}
$('song-card').onclick = () => { reset(); box.showModal(); $('song-name').focus(); };
$('song-close').onclick = () => box.close();
/* Close on a press outside the popup, but not when someone drags out of it while selecting text. */
const outside = e => { const r = box.getBoundingClientRect(); return e.target === box && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
let pressed = false;
box.onpointerdown = e => { pressed = outside(e); };
box.onclick = e => { if (pressed && outside(e)) box.close(); };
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
const art = $('song-art'), PACE = 1.6, LOOP = 16;  // PACE: beats a second. LOOP: beats until the tune repeats.
/* A line that stays flat on each note and slides into the next. Each note is its height and how many beats it lasts. */
const tune = (color, notes) => {
  const keys = notes.flatMap(([key, beats]) => Array(beats * 2).fill(key));
  return { color, at: x => {
    const n = Math.floor(x * 2), key = keys[n % keys.length], next = keys[(n + 1) % keys.length];
    return key + (next - key) * Math.exp(-Math.exp(-16 * (x * 2 - n - .6)));
  } };
};
/* A drum's line, with a quick bump that fades after each hit: one every `each` beats, starting at beat `first`. */
const hits = (color, y, each, first) => ({ color, drum: true, at: x => { const t = (x + each - first) % each; return y + 4 * (Math.exp(-3 * t) - Math.exp(-50 * t)); } });
const cardCurves = [
  tune('#fa7e19', [[76, 1.5], [79, 1], [78, .5], [76, 1], [74, 2], [71, 1], [74, 1], [76, 1.5], [82, 1], [79, .5], [78, 1], [79, 2], [74, 1], [71, 1]]),
  tune('#388c46', [[67, 3], [66, 1], [69, 4], [67, 2], [64, 3], [66, 3]]), tune('#2d70b3', [[60, 2.5], [62, 1.5], [57, 3], [59, 1]]),
  tune('#c74440', [[45, 1], [52, .5], [45, 1.5], [49, .5], [50, .5], [43, 1], [50, .5], [43, .5], [47, 1], [45, 1]]),
  hits('#1a9c9c', 36, .5, 0), hits('#b5338a', 30, 2, 1),
];
let paths;
function paint(time) {
  const r = Math.min(devicePixelRatio, 2), w = art.clientWidth, h = art.clientHeight, beat = Math.max(34, w / 15), line = w * .24;
  if (!w) return;
  /* The lines are worked out once for each size of the card. After that they only move. */
  if (!paths || art.width !== Math.round(w * r) || art.height !== Math.round(h * r)) {
    art.width = Math.round(w * r); art.height = Math.round(h * r);
    paths = cardCurves.map(curve => trace(curve, 0, LOOP * 2, (x, y) => [x * beat, h * (.95 - .74 * (y - 30) / 55)]));
  }
  const c = art.getContext('2d'), now = 4 + time * PACE % LOOP;
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
  c.translate(line - now * beat, 0);
  cardCurves.forEach((curve, i) => ink(c, curve, paths[i], Math.max(2.5, h / 110)));
  c.setTransform(r, 0, 0, r, 0, 0); c.fillStyle = '#888'; c.fillRect(line - 1, h * .16, 2, h * .81);
}
let seen = false, going = false, last = 0, time = 0;
function run(t) {
  going = seen && !motion.calm;
  if (!going) return;
  time += last ? Math.min(.05, (t - last) / 1000) : 0; last = t;
  if (!box.open) paint(time);
  requestAnimationFrame(run);
}
const start = () => { if (!going) { going = true; last = 0; requestAnimationFrame(run); } };
paint(0);
new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); }).observe(art);
motion.watch(start);
addEventListener('resize', () => { if (!going) paint(time); });
}
