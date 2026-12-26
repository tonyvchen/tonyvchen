/* Turns recorded sound into a Desmos graph that plays it.
   Any sound is a sum of sine waves, and Desmos can play sine waves with tone(frequency, gain).
   listen() finds the loudest waves in the song, many times a second. graph() writes them out
   as a Desmos calculator state. fun-song.js is the popup that uses both. */
const songGraph = (() => {
const RATE = 22050;          // samples per second recording() expects, one channel
const LOW = 27.5, STEPS = 96;  // pitch p means LOW * 2^(p / STEPS) Hz: an eighth of a semitone per step
const FLOOR = 0.6;           // decibels per loudness step; 99 is the loudest, 0 is silence
const LIST = 10000;          // the longest list Desmos allows

/* How much of each pitch there is in n samples around the middle one (an FFT). */
function makeFFT(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint16Array(n), win = new Float32Array(n);
  const bits = Math.log2(n), re = new Float32Array(n), im = new Float32Array(n), mag = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  for (let i = 0; i < n; i++) {
    win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n);
    for (let b = 0; b < bits; b++) if (i >> b & 1) rev[i] |= 1 << (bits - 1 - b);
  }
  return (x, mid) => {
    const from = Math.round(mid - n / 2);
    for (let i = 0; i < n; i++) { re[rev[i]] = (x[from + i] || 0) * win[i]; im[i] = 0; }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let a = 0; a < n; a += size) for (let j = 0, k = 0; j < half; j++, k += step) {
        const p = a + j, q = p + half, r = re[q] * cos[k] + im[q] * sin[k], s = im[q] * cos[k] - re[q] * sin[k];
        re[q] = re[p] - r; im[q] = im[p] - s; re[p] += r; im[p] += s;
      }
    }
    for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]) * 4 / n;  // a sine of size 1 reads as 1
    return mag;
  };
}

/* How well people hear each pitch (the standard A-weighting curve), so quiet bass doesn't crowd out a voice. */
const ear = f => { const s = f * f; return 1.26 * 148693636 * s * s / ((s + 424.36) * Math.sqrt((s + 11599.29) * (s + 544496.41)) * (s + 148693636)); };

/* Longer songs get fewer waves, so that the finished graph stays small enough for Desmos. */
function plan(seconds) {
  const fps = seconds <= 250 ? 30 : seconds <= 400 ? 24 : 20;
  return { fps, tones: Math.max(12, Math.min(40, Math.floor(260000 / (fps * seconds)))) };
}

/* Low notes need a long look to tell them apart. High ones need a short look to keep drums crisp. */
const looks = [[4096, 40, 700], [2048, 700, 2500], [1024, 2500, 9500]].map(([n, lo, hi]) => ({ n, lo, hi, fft: makeFFT(n) }));

function peaks(x, mid) {
  const found = [];
  for (const { n, lo, hi, fft } of looks) {
    const m = fft(x, mid), hz = RATE / n;
    for (let i = Math.max(2, Math.ceil(lo / hz)); i * hz < hi; i++) {
      if (m[i] < 2e-4 || m[i] <= m[i - 1] || m[i] < m[i + 1]) continue;
      const a = Math.log(m[i - 1] + 1e-9), b = Math.log(m[i]), c = Math.log(m[i + 1] + 1e-9), d = .5 * (a - c) / (a - 2 * b + c);
      found.push({ f: (i + d) * hz, g: Math.exp(b - .25 * (a - c) * d) });
    }
  }
  return found;
}

/* The waves people would notice most. */
function loudest(found, count, blur) {
  for (const p of found) p.w = p.g * Math.sqrt(ear(p.f));
  found.sort((a, b) => b.w - a.w);
  const kept = [];
  for (const p of found) {
    if (kept.length === count) break;
    /* Skip a wave that a louder neighbour would drown out anyway. `blur`: how close (in octaves) two peaks
       in a recording can be and still be one wave. */
    if (!kept.some(q => { const r = Math.abs(Math.log2(p.f / q.f)); return r < blur || (r < .12 && p.w < q.w * .06); })) kept.push(p);
  }
  return kept;
}

/* A recording: { seconds, at }, where at(t) lists the waves t seconds in. x holds samples at RATE. */
const recording = x => ({ seconds: x.length / RATE, blur: .03, at: t => peaks(x, t * RATE) });

/* Takes a recording or a song from song-midi.js. Calls heard(how far along, the waves just found) for every frame.
   Returns { fps, tones, frames, notes, volume }: `tones` numbers per frame, each pitch * 100 + loudness. */
async function listen({ seconds, at: waves, blur = .01 }, heard = () => {}) {
  const { fps, tones } = plan(seconds), frames = Math.floor(seconds * fps);
  const freq = new Float32Array(frames * tones), gain = new Float32Array(frames * tones);
  let top = 0;
  for (let t = 0; t < frames; t++) {
    if (t % 40 === 0) await new Promise(r => setTimeout(r));  // let the page breathe
    const now = loudest(waves((t + .5) / fps), tones, blur), at = t * tones, free = new Set(Array(tones).keys());
    /* A held note keeps its place in the list, so Desmos carries on the same wave instead of restarting it. */
    heard((t + 1) / frames, now);
    const later = [];
    for (const p of now) {
      let best = -1, near = Math.max(blur, .02) * 1.6;
      if (t) for (const s of free) {
        const far = gain[at - tones + s] ? Math.abs(Math.log2(p.f / freq[at - tones + s])) : 1;
        if (far < near) { near = far; best = s; }
      }
      if (best < 0) later.push(p); else { free.delete(best); freq[at + best] = p.f; gain[at + best] = p.g; }
    }
    const rest = [...free].sort((a, b) => t ? gain[at - tones + a] - gain[at - tones + b] : 0);
    for (const s of rest) {
      const p = later.shift();
      freq[at + s] = p ? p.f : t ? freq[at - tones + s] : 440;
      gain[at + s] = p ? p.g : 0;
    }
    for (let s = 0; s < tones; s++) top = Math.max(top, gain[at + s]);
  }
  if (!top) throw new Error('silent');
  const notes = new Uint32Array(frames * tones);
  for (let i = 0; i < notes.length; i++) {
    const p = Math.max(0, Math.round(Math.log2(freq[i] / LOW) * STEPS)), db = 20 * Math.log10(gain[i] / top);
    notes[i] = p * 100 + (gain[i] ? Math.max(0, Math.round(99 + db / FLOOR)) : 0);
  }
  /* As loud as it can be without the waves adding up past full volume. */
  let loud = 0;
  for (let t = 0; t < frames; t++) {
    let sum = 0;
    for (let s = 0; s < tones; s++) sum += (gain[t * tones + s] / top) ** 2;
    loud = Math.max(loud, sum);
  }
  return { fps, tones, frames, notes, volume: Math.min(1.5, 1.1 / Math.sqrt(loud)) };
}

/* The picture shows less than the sound holds, or Desmos would spend its time drawing instead of playing:
   ten columns a second, each the loudest moment of its tenth, and only its DOTS loudest waves. */
const DOTS = 10, WIDE = 24, PAST = 6;  // columns on screen, and how many of them have already played
function picture({ fps, tones, frames, notes }) {
  const columns = Math.ceil(frames / fps * 10), out = new Uint32Array((columns + WIDE) * DOTS);  // blank at both ends
  for (let c = 0; c < columns; c++) {
    let best = [], most = -1;
    for (let t = Math.floor(c * fps / 10); t < Math.min(frames, (c + 1) * fps / 10); t++) {
      const now = [...notes.subarray(t * tones, (t + 1) * tones)], sum = now.reduce((s, x) => s + x % 100, 0);
      if (sum > most) { most = sum; best = now; }
    }
    out.set(best.sort((a, b) => b % 100 - a % 100).slice(0, DOTS), (PAST + c) * DOTS);
  }
  return out;
}

/* The Desmos calculator state: what its own Save button would store. */
function graph(song, title) {
  const { fps, tones, frames, notes, volume } = song, dots = picture(song), length = +(frames / fps).toFixed(2);
  const L = '\\left', R = '\\right', B = L + '\\{', E = R + '\\}';
  const fn = (name, ...a) => `\\operatorname{${name}}${L}(${a.join(',')}${R})`;
  let id = 0;
  const put = (latex, more) => ({ type: 'expression', id: String(++id), color: '#2d70b3', latex, hidden: true, ...more });
  const show = (latex, more) => put(latex, { hidden: false, ...more });
  const say = text => ({ type: 'text', id: String(++id), text });
  const folder = (name, items) => {
    const f = { type: 'folder', id: String(++id), title: name, collapsed: true };
    return [f, ...items().map(e => ({ ...e, folderId: f.id }))];
  };
  const slide = (max, more) => ({ slider: { hardMin: true, hardMax: true, min: '0', max, ...more } });
  /* A song is longer than one Desmos list can be, so it is cut into several, S_0, S_1 and so on. row() reads
     `count` numbers in a row, starting at number `from` (a multiple of `step`). The lists overlap by a row, so a
     row is always inside one list and Desmos only has to look in that one, which keeps playback smooth. */
  const size = (count, step) => Math.floor((LIST - count) / step) * step;
  const lists = (name, all, count, step) => {
    const cut = size(count, step);
    return Array.from({ length: Math.ceil(all.length / cut) }, (_, k) => put(`${name}_{${k}}=${L}[${all.subarray(k * cut, (k + 1) * cut + count).join(',')}${R}]`));
  };
  const row = (to, name, all, from, count, step) => {
    const cut = size(count, step), k = `k_{${name}}`, j = `j_{${name}}`;
    return [put(`${k}=${fn('floor', `\\frac{${from}}{${cut}}`)}`), put(`${j}=${from}-${cut}${k}+${L}[1...${count}${R}]`),
      put(`${to}=${B}${Array.from({ length: Math.ceil(all.length / cut) }, (_, i) => `${k}=${i}:${name}_{${i}}${L}[${j}${R}]`).join(',')}${E}`)];
  };
  const button = (label, when, to) => show(`${L}(0.5T,-2.1${R})${B}p=${when}${E}`, {
    color: '#c74440', pointSize: '44', pointOpacity: '1', label, showLabel: true, labelSize: '1.4', labelOrientation: 'below',
    clickableInfo: { enabled: true, latex: `p\\to${to}` } });
  const list = [
    say(`${title}\n\n1. Click the speaker icon above to turn the sound on.\n2. Click the red button on the graph to play.\n\nDrag the blue dot to skip around.`),
    show(fn('tone', 'F', 'pA')),
    ...folder('How it works', () => [
      say('Any sound is a stack of sine waves. The lists S hold the loudest waves in the song, many times a second. Each number is pitch × 100 + loudness, and tone() plays them all at once.'),
      put('p=0'), put('c=0', slide('T')), put(`v=${volume.toFixed(3)}`, slide('2')),
      put(`T=${length}`),
      put(`i=${fn('min', fn('floor', `${fps}c`), frames - 1)}`),
      ...row('N', 'S', notes, `${tones}i`, tones, tones),
      put(`F=${LOW}\\cdot2^{\\frac{${fn('floor', '\\frac{N}{100}')}}{${STEPS}}}`),
      put(`g${L}(x${R})=${B}x>0:10^{${FLOOR / 20}${L}(x-99${R})},0${E}`),
      put(`A=vg${L}(${fn('mod', 'N', '100')}${R})`),
    ]),
    ...folder('Picture', () => [
      say('The same waves as dots, thinned out to ten columns a second: across is time, up is pitch, and bigger is louder.'),
      put(`b=${fn('floor', '10c')}`),
      ...row('D', 'V', dots, `${DOTS}b`, WIDE * DOTS, DOTS),
      put(`K=b+${fn('floor', `\\frac{${L}[0...${WIDE * DOTS - 1}${R}]}{${DOTS}}`)}`),
      put(`H=\\frac{${fn('floor', '\\frac{D}{100}')}}{${STEPS}}`),
      put(`O=g${L}(${fn('mod', 'D', '100')}${R})`),
      put(`C=${fn('hsv', '300-34H', '0.75', '0.85')}`),
      show(`${L}(T\\frac{K-10c}{${WIDE}},H${R})`, { colorLatex: 'C', pointSize: '5+22O^{0.5}', pointOpacity: '0.15+0.8O^{0.35}' }),
      show(`x=\\frac{${PAST}T}{${WIDE}}${B}0<y<9${E}`, { color: '#000000', lineOpacity: '0.35', lineWidth: '2' }),
      show(`y=-0.8${B}0\\le x\\le T${E}`, { color: '#2d70b3', lineOpacity: '0.35', lineWidth: '6' }),
      show(`${L}(c,-0.8${R})`, { color: '#2d70b3', pointSize: '20', dragMode: 'X' }),
      button('Play', 0, 1), button('Pause', 1, 0),
    ]),
    ...folder('Song data', () => [...lists('S', notes, tones, tones), ...lists('V', dots, WIDE * DOTS, DOTS)]),
  ];
  return {
    version: 11, randomSeed: '0123456789abcdef0123456789abcdef',
    graph: { viewport: { xmin: -.04 * length, xmax: 1.04 * length, ymin: -3.4, ymax: 9.4 }, showGrid: false, showXAxis: false, showYAxis: false, squareAxes: false },
    expressions: { list, ticker: { handlerLatex: `c\\to${B}p=1:${B}c<T:c+\\frac{\\operatorname{dt}}{1000},0${E},c${E}`, minStepLatex: '', playing: true, open: true } },
  };
}
return { RATE, recording, listen, graph };
})();
if (typeof module === 'object') module.exports = songGraph;
