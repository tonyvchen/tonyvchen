/* Fun page: the Song to Desmos popup. A song comes in as a file or through the microphone,
   song-graph.js turns it into a Desmos graph, HELPER saves the graph and the page moves to it. */
{
const HELPER = 'https://song.tonychen.cc';  // tools/song-to-desmos.js
const LONGEST = 600;  // seconds
const $ = id => document.getElementById(id);
const box = $('song'), status = $('song-status'), view = $('song-view'), pick = $('song-pick'), mic = $('song-mic');
const START = 'Pick any song and get a Desmos graph that plays it.';
const say = text => { status.textContent = text; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* One wave as a dot: the same colors and heights the Desmos graph uses. */
function dot(c, x, y, r, octave, alpha) {
  c.globalAlpha = alpha;
  c.fillStyle = `hsl(${300 - 34 * octave} 70% 52%)`;
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
}

let job = 0, stop = null, ready = null;  // job: which conversion is current. ready: a finished graph not yet saved.
function reset() {
  job++; ready = null;
  if (stop) stop(true);
  say(START); view.hidden = true; $('song-do').hidden = mic.hidden = false;
  pick.textContent = 'Choose a song'; mic.textContent = 'Record with the microphone';
}
function fail(text, retry) {
  say(text); $('song-do').hidden = false; mic.hidden = !!retry;
  pick.textContent = retry ? 'Try again' : 'Choose another song';
}

async function convert(blob, title) {
  const mine = ++job, gone = () => mine !== job;
  ready = null; $('song-do').hidden = true; say('Opening the song…');
  let sound;
  try {
    const whole = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    if (gone()) return;
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(Math.min(whole.duration, LONGEST) * songGraph.RATE)), songGraph.RATE), src = off.createBufferSource();
    src.buffer = whole; src.connect(off.destination); src.start();
    sound = (await off.startRendering()).getChannelData(0);
  } catch (e) {
    if (!gone()) fail('That file couldn’t be opened. Try an MP3, M4A or WAV. Songs saved from Apple Music or Spotify are locked and won’t work.');
    return;
  }
  if (gone()) return;
  const c = view.getContext('2d'), { width: w, height: h } = view;
  c.globalAlpha = 1; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); view.hidden = false;
  let shown = -1, column = -1;
  try {
    const song = await songGraph.listen(sound, (done, waves) => {
      if (gone()) throw new Error('closed');
      const percent = Math.floor(done * 100), x = Math.floor(done * w / 12);
      if (percent !== shown) { shown = percent; say(`Listening to ${title}… ${percent}%`); }
      if (x === column) return;
      column = x;
      for (const { f, g } of waves) { const o = Math.log2(f / 27.5); dot(c, x * 12, h * (1 - (o + .3) / 9), 2 + 16 * Math.sqrt(g), o, Math.min(.9, .2 + g * 3)); }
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
  $('song-do').hidden = true; say('Saving the graph to Desmos…');
  try {
    const r = await fetch(HELPER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: graph });
    const { url } = await r.json();
    if (mine !== job) return;
    if (!/^https:\/\/www\.desmos\.com\/calculator\/\w+$/.test(url)) throw new Error('no link');
    say('Opening Desmos. Click the speaker icon there to turn the sound on, then press Play.');
    setTimeout(() => { if (mine === job) location.href = url; }, calm ? 0 : 1800);
  } catch (e) {
    if (mine === job) fail('Desmos didn’t save the graph. Check your connection and try again.', true);
  }
}

async function record() {
  const mine = ++job;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) { if (mine === job) say('The microphone is blocked. Allow it for this site, or choose a file.'); return; }
  const parts = [], rec = new MediaRecorder(stream), began = Date.now();
  const clock = () => { const s = Math.floor((Date.now() - began) / 1000); say(`Recording… ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); if (s >= LONGEST) stop(); };
  const timer = setInterval(clock, 250);
  let dropped = mine !== job;
  stop = quit => { stop = null; dropped = !!quit; clearInterval(timer); rec.stop(); stream.getTracks().forEach(t => t.stop()); };
  rec.ondataavailable = e => parts.push(e.data);
  rec.onstop = () => { if (!dropped) { mic.textContent = 'Record with the microphone'; pick.hidden = false; convert(new Blob(parts, { type: rec.mimeType }), 'your recording'); } };
  rec.start();
  if (dropped) { stop(true); return; }
  clock(); pick.hidden = true; mic.textContent = 'Stop and convert';
}

const take = file => { if (file) { if (stop) stop(true); pick.hidden = false; convert(file, file.name.replace(/\.[^.]+$/, '')); } };
$('song-card').onclick = () => { reset(); pick.hidden = false; box.showModal(); };
$('song-close').onclick = () => box.close();
box.onclick = e => { if (e.target === box && (e.offsetX < 0 || e.offsetY < 0 || e.offsetX > box.clientWidth || e.offsetY > box.clientHeight)) box.close(); };
box.addEventListener('close', reset);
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
