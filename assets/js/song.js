/* Fun page: the Song to Desmos popup. A song comes in by name (from BitMidi), as a file or through the
   microphone. song-midi.js and song-graph.js turn it into a Desmos graph, HELPER saves the graph and the
   page moves to it. */
{
const HELPER = 'https://song.tonychen.cc';  // tools/song-helper
const LIBRARY = 'https://bitmidi.com';
const LONGEST = 600;  // seconds
const $ = id => document.getElementById(id);
const box = $('song'), status = $('song-status'), view = $('song-view'), pick = $('song-pick'), mic = $('song-mic'), list = $('song-list'), form = $('song-search');
const say = text => { status.textContent = text; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* One wave as a dot: the same colors and heights the Desmos graph uses. */
function dot(c, x, y, r, octave, alpha) {
  c.globalAlpha = alpha;
  c.fillStyle = `hsl(${300 - 34 * octave} 70% 52%)`;
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
}

let job = 0, stop = null, ready = null;  // job: which conversion is current. ready: a finished graph not yet saved.
/* What the popup shows: 'start' (search, file, microphone), 'record', 'work' (nothing to press) or 'retry'. */
function show(mode) {
  form.hidden = mode !== 'start'; $('song-do').hidden = mode === 'work';
  pick.hidden = mode === 'record'; mic.hidden = mode === 'retry';
  pick.textContent = mode === 'retry' ? 'Try again' : 'Choose a file';
  mic.textContent = mode === 'record' ? 'Stop and convert' : 'Record with the microphone';
  if (mode !== 'start') list.hidden = true;
}
function reset() {
  job++; ready = null;
  if (stop) stop(true);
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
    if (!songs.length) { say(`Couldn’t find “${words}”. The library is thin on newer songs, but you can choose a file or play the song into the microphone.`); return; }
    say(fit === 0 ? 'No exact match. These are close:' : 'Pick a version:');
    list.replaceChildren(...songs.map(song => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.textContent = song.title; b.onclick = () => fetchSong(song); li.append(b);
      return li;
    }));
    list.hidden = false;
  } catch (e) {
    if (mine === job) say('The song library isn’t answering. Try again in a moment, or choose a file.');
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
    const { seconds } = songMidi.song(data);
    /* Some versions are only a riff. Ask before using one. */
    if (seconds < 25 && !song.warned) { song.warned = true; say(`That version is only ${Math.round(seconds)} seconds long. Press it again to use it anyway, or pick another.`); return; }
    convert(data, song.title);
  } catch (e) {
    if (mine === job) say('That version couldn’t be opened. Pick another.');
  }
}

/* ---- turning it into a graph ---- */
async function decode(data) {
  if (songMidi.is(data)) return songMidi.song(data);
  const whole = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(whole.duration, LONGEST) * songGraph.RATE)), songGraph.RATE), src = off.createBufferSource();
  src.buffer = whole; src.connect(off.destination); src.start();
  return songGraph.recording((await off.startRendering()).getChannelData(0));
}
async function convert(data, title) {
  const mine = ++job, gone = () => mine !== job;
  ready = null; show('work'); say('Opening the song…');
  let source;
  try { source = await decode(data); } catch (e) {
    if (!gone()) fail('That file couldn’t be opened. Try an MP3, M4A, WAV or MIDI file. Songs saved from Apple Music or Spotify are locked and won’t work.');
    return;
  }
  if (gone()) return;
  source.seconds = Math.min(source.seconds, LONGEST);
  const c = view.getContext('2d'), { width: w, height: h } = view;
  c.globalAlpha = 1; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); view.hidden = false;
  let shown = -1, column = -1;
  try {
    const song = await songGraph.listen(source, (done, waves) => {
      if (gone()) throw new Error('closed');
      const percent = Math.floor(done * 100), x = Math.floor(done * w / 12);
      if (percent !== shown) { shown = percent; say(`Turning ${title} into math… ${percent}%`); }
      if (x === column) return;
      column = x;
      for (const { f, g } of waves) { const o = Math.log2(f / 27.5); dot(c, x * 12, h * (1 - (o + .3) / 9), 2 + 16 * Math.sqrt(Math.min(1, g)), o, Math.min(.9, .2 + g * 3)); }
    });
    const hash = [...crypto.getRandomValues(new Uint8Array(10))].map(n => (n % 36).toString(36)).join('');
    ready = JSON.stringify({ hash, type: 'quick-link', product: 'graphing', lang: 'en',
      state: JSON.stringify(songGraph.graph(song, title)), thumbnailData: view.toDataURL('image/png') });
  } catch (e) {
    if (!gone()) fail(e.message === 'silent' ? 'That recording is silent.' : 'Something went wrong with that song. Try another one.');
    return;
  }
  save();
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

async function record() {
  const mine = ++job;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) { if (mine === job) say('The microphone is blocked. Allow it for this site, or choose a file.'); return; }
  if (mine !== job) { stream.getTracks().forEach(t => t.stop()); return; }  // closed while the browser was asking
  const parts = [], rec = new MediaRecorder(stream), began = Date.now();
  const clock = () => { const s = Math.floor((Date.now() - began) / 1000); say(`Recording… ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); if (s >= LONGEST) stop(); };
  const timer = setInterval(clock, 250);
  let dropped = false;
  stop = quit => { stop = null; dropped = !!quit; clearInterval(timer); rec.stop(); stream.getTracks().forEach(t => t.stop()); };
  rec.ondataavailable = e => parts.push(e.data);
  rec.onstop = async () => { if (!dropped) convert(await new Blob(parts).arrayBuffer(), 'your recording'); };
  rec.start(); show('record'); clock();
}

async function take(file) {
  if (!file) return;
  if (stop) stop(true);
  convert(await file.arrayBuffer(), file.name.replace(/\.[^.]+$/, ''));
}
$('song-card').onclick = () => { reset(); box.showModal(); $('song-name').focus(); };
$('song-close').onclick = () => box.close();
box.onclick = e => { if (e.target === box && (e.offsetX < 0 || e.offsetY < 0 || e.offsetX > box.clientWidth || e.offsetY > box.clientHeight)) box.close(); };
box.addEventListener('close', reset);
form.onsubmit = e => { e.preventDefault(); find($('song-name').value.trim()); };
pick.onclick = () => { if (ready) save(); else $('song-file').click(); };
mic.onclick = () => { if (stop) stop(); else record(); };
$('song-file').onchange = e => { take(e.target.files[0]); e.target.value = ''; };
box.ondragover = e => { e.preventDefault(); box.classList.add('over'); };
box.ondragleave = () => box.classList.remove('over');
box.ondrop = e => { e.preventDefault(); box.classList.remove('over'); take(e.dataTransfer.files[0]); };
/* Coming back from Desmos with the Back button. */
addEventListener('pageshow', e => { if (e.persisted && box.open) box.close(); });

/* ---- the card: a made-up tune drifting past the line, the way the finished graph looks ---- */
const art = $('song-art'), STEP = .16, chords = [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]];
function column(i) {  // the waves at step i: [octave, strength]
  const bar = Math.floor(i / 16), chord = chords[((bar % 4) + 4) % 4], beat = ((i % 16) + 16) % 16, out = [];
  const add = (note, g) => { for (let k = 1; k <= 5; k++) out.push([1 + (note / 12) + Math.log2(k), g / k ** 1.1]); };
  add(chord[0], beat % 8 < 5 ? .9 : .35);
  chord.forEach((n, k) => add(n + 24, .5 * Math.exp(-((beat + 16 - k * 3) % 8) / 4)));
  add(chord[[0, 2, 1, 3, 2, 3, 1, 2][beat >> 1]] + 36, .7 - (beat % 2) * .3);
  if (beat % 4 === 0) for (let k = 0; k < 7; k++) out.push([6.4 + k * .27, .13]);
  return out;
}
function paint(time) {
  const r = Math.min(devicePixelRatio, 2), w = art.clientWidth, h = art.clientHeight;
  if (!w) return;
  if (art.width !== Math.round(w * r) || art.height !== Math.round(h * r)) { art.width = Math.round(w * r); art.height = Math.round(h * r); }
  const c = art.getContext('2d'), gap = Math.max(20, w / 46), line = w * .24, now = time / STEP, unit = h / 330;
  c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h);
  for (let i = Math.floor(now - line / gap) - 1; i < now + (w - line) / gap + 1; i++) {
    const x = line + (i - now) * gap, hit = Math.max(0, 1 - Math.abs(i - now));
    for (const [o, g] of column(i)) dot(c, x, h * (1 - (o + .1) / 9.6), (2 + 9 * Math.sqrt(g)) * unit * (1 + .35 * hit), o, Math.min(1, .16 + .6 * Math.sqrt(g) + .3 * hit));
  }
  c.globalAlpha = .4; c.fillStyle = getComputedStyle(art).color; c.fillRect(line - 1, h * .16, 2, h * .8);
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
