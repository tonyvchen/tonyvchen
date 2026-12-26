/* Turns a song's notes (from song-midi.js) into a Desmos graph that plays it.
   Every instrument becomes a function of time, f(x), whose value is the pitch it plays at beat x. Bars that
   come back in the song are written once and reused. The same functions are drawn as lines and played with
   Desmos's tone(frequency, gain). */
const songGraph = (() => {
const MOST = 14;       // the most lines of pitched notes
const LONGEST = 1200;  // beats, about ten minutes

/* What each family of instruments sounds like. dull: how fast its overtones get quieter.
   fade: seconds until it dies away, or 0 if it holds. level: how loud it is next to the others. */
const PIANO = { dull: 1.5, fade: 1.3, level: 1 }, PLUCK = { dull: 1.2, fade: .9, level: 1 }, BELL = { dull: 2.6, fade: .8, level: 1 };
const families = [
  PIANO, BELL, { dull: 1, fade: 0, level: .6 }, PLUCK, { dull: 1.3, fade: 1.8, level: 1.2 }, { dull: 1.2, fade: 0, level: .7 },
  { dull: 1.4, fade: 0, level: .6 }, { dull: 1, fade: 0, level: .65 }, { dull: 1.3, fade: 0, level: .75 }, { dull: 2.2, fade: 0, level: 1 },
  { dull: 1.1, fade: 0, level: .6 }, { dull: 1.5, fade: 0, level: .5 }, { dull: 1.5, fade: 0, level: .3 }, PLUCK, BELL, null,  // the last family is sound effects
];
const special = { 29: { dull: .9, fade: 0, level: .5 }, 30: { dull: .9, fade: 0, level: .5 }, 45: PLUCK, 46: PLUCK, 47: BELL };

/* Drums: which MIDI keys they are, where their line is drawn, and the sound t seconds after a hit. */
const drums = [
  { name: 'Bass drum', keys: [35, 36], row: 0, sound: ['50+90e^{-35t}', '1.3e^{-10t}'] },
  { name: 'Snare', keys: [37, 38, 39, 40], row: 3, sound: ['[185,332,1430,2310,3370,4710]', '0.3e^{-14t}'] },
  { name: 'Hi-hat', keys: [42, 44, 54, 69, 70, 82], row: 6, sound: ['[5230,6470,7910,8830]', '0.09e^{-32t}'] },
  { name: 'Cymbal', keys: [46, 49, 51, 52, 53, 55, 57, 59], row: 9, sound: ['[3170,4390,5870,7310]', '0.08e^{-4t}'] },
  { name: 'Toms', keys: [41, 43, 45, 47, 48, 50], row: 12, sound: ['90+60e^{-20t}', '0.8e^{-7t}'] },
];
const NAMES = ['Piano', 'Bells', 'Organ', 'Guitar', 'Bass', 'Strings', 'Choir', 'Brass', 'Reed', 'Flute', 'Synth lead', 'Synth pad', 'Synth', 'Plucked', 'Percussion'];

const by = f => (a, b) => f(a) - f(b);
const sum = list => list.reduce((s, x) => s + x, 0);
const short = x => String(+x.toFixed(3)).replace(/^(-?)0\./, '$1.');

/* ---- splitting the song into lines that play one note at a time ---- */
function split(notes) {
  /* Notes land on a grid, so that a bar played the same way twice is the same bar. */
  const near = notes.filter(n => Math.abs(n.start * 12 - Math.round(n.start * 12)) < .25).length / notes.length;
  const grid = near > .8 ? 12 : 24, snap = x => Math.round(x * grid) / grid;
  const groups = new Map();
  for (const n of notes) {
    const drum = n.drum && drums.find(d => d.keys.includes(n.key)), voice = special[n.program] || families[n.program >> 3];
    if (n.drum ? !drum : !voice || n.key < 21 || n.key > 108) continue;
    const id = n.drum ? drum.name : `${n.channel}/${n.program}`, start = snap(n.start);
    if (!groups.has(id)) groups.set(id, { id, drum, voice, name: n.drum ? drum.name : NAMES[n.program >> 3], notes: [] });
    groups.get(id).notes.push({ key: n.key, exact: n.start, start, end: Math.max(start + 1 / grid, snap(n.end)), gain: n.gain });
  }
  const lines = [];
  for (const g of groups.values()) {
    if (g.drum) { lines.push({ ...g, notes: hits(g) }); continue; }
    /* Chords: the top note goes in the first line, the next in the second, and so on. */
    const chords = new Map();
    for (const n of g.notes) (chords.get(n.start) || chords.set(n.start, []).get(n.start)).push(n);
    const ways = [[], [], [], []];
    for (const start of [...chords.keys()].sort((a, b) => a - b)) {
      let chord = chords.get(start).sort((a, b) => b.key - a.key).filter((n, i, all) => !i || n.key !== all[i - 1].key);
      if (chord.length > ways.length) chord = [...chord.slice(0, ways.length - 1), chord.at(-1)];
      const free = ways.map((w, i) => i).filter(i => !ways[i].length || ways[i].at(-1).end <= start + .13);
      const taken = new Set();
      chord.forEach((n, i) => {
        const way = [i, ...free].find(w => free.includes(w) && !taken.has(w)) ?? ways.findIndex((w, k) => k >= i && !taken.has(k));
        const at = way < 0 ? ways.findIndex((w, k) => !taken.has(k)) : way, last = ways[at].at(-1);
        taken.add(at);
        if (last && last.end > start - .13) last.end = start;
        ways[at].push(n);
      });
    }
    ways.forEach((w, i) => { if (w.length) lines.push({ ...g, name: i ? `${g.name}, note ${i + 1}` : g.name, notes: w }); });
  }
  /* Keep the lines that matter most, and only one of any two that play the same thing. */
  for (const l of lines) l.weight = sum(l.notes.map(n => n.gain * Math.sqrt(n.end - n.start))) * (l.drum ? 1 : l.voice.level);
  const kept = [];
  for (const l of lines.filter(l => !l.drum).sort((a, b) => b.weight - a.weight)) {
    if (kept.length === MOST) break;
    const has = new Set(l.notes.map(n => n.key + '@' + n.start));
    if (!kept.some(k => k.notes.filter(n => has.has(n.key + '@' + n.start)).length > .85 * l.notes.length)) kept.push(l);
  }
  return [...kept, ...lines.filter(l => l.drum)].map(steady);
}
/* Puts a line's notes on the coarsest grid that keeps their timing. Desmos has to look through every step of every
   line each time it moves the song along, so fewer steps make it play more smoothly. */
function steady(line) {
  const close = g => line.notes.filter(n => Math.abs(n.exact - Math.round(n.exact * g) / g) < .045).length > .93 * line.notes.length
    && new Set(line.notes.map(n => Math.round(n.exact * g))).size > .97 * line.notes.length;
  const grid = [1, 2, 3, 4, 6, 8].find(close) || 12, at = new Map();
  for (const n of line.notes) at.set(Math.round(n.exact * grid), n);
  const starts = [...at.keys()].sort((a, b) => a - b);
  return { ...line, grid, notes: starts.map((s, i) => ({ ...at.get(s), start: s / grid,
    end: Math.min(Math.max(s + 1, Math.round(at.get(s).end * grid)), starts[i + 1] ?? Infinity) / grid })) };
}
function hits(g) {
  const at = new Map();
  for (const n of g.notes) if (!(at.get(n.start)?.gain > n.gain)) at.set(n.start, n);
  const all = [...at.values()].sort((a, b) => a.start - b.start);
  return all.map((n, i) => ({ ...n, key: g.drum.row + 1, end: Math.min(n.start + 1, all[i + 1]?.start ?? Infinity) }));
}

/* ---- writing a line as functions ---- */
/* One bar of a line, as a function of the beat within the bar: (pitch, the beat the note began). In a rest the
   pitch is negative, which means the line stays where it was but makes no sound. */
function bar(notes, from, size) {
  const inside = notes.filter(n => n.end > from + .001 && n.start < from + size - .001);
  if (!inside.length) return '';
  const parts = [];
  const rest = n => `(-${n.key},0)`;
  let at = 0, held = inside[0];
  for (const n of inside) {
    const a = n.start - from, b = Math.min(size, n.end - from);
    if (a > at + .13) parts.push([a, rest(held)]); else if (parts.length) parts.at(-1)[0] = a;
    parts.push([b, `(${n.key},${short(a)})`, n.key, a]);
    at = b; held = n;
  }
  /* The same note at a steady beat needs no list of cases at all. */
  const steps = parts.map(p => p[3]), step = steps[1] - steps[0];
  if (parts.length > 2 && size - at < .13 && parts.every((p, i) => p[2] === parts[0][2] && Math.abs(p[3] - i * step) < .002))
    return `(${parts[0][2]},${short(step)}\\operatorname{floor}(\\frac{x}{${short(step)}}))`;
  const cases = parts.map(([b, value]) => `x<${short(b)}:${value}`);
  if (at < size - .13) cases.push(rest(held)); else cases.push(cases.pop().replace(/^.*?:/, ''));
  return cases.length === 1 ? cases[0] : `\\left\\{${cases.join(',')}\\right\\}`;
}
function write(lines, beats, size) {
  const bars = new Map(), count = Math.ceil(beats / size);
  const written = lines.map(l => {
    const run = [];
    for (let i = 0; i < count; i++) {
      const text = bar(l.notes, i * size, size);
      if (text && !bars.has(text)) bars.set(text, bars.size + 1);
      const value = text ? `b_{${bars.get(text)}}(m(x))` : '', last = run.at(-1);
      if (last && last.value === value) last.end = (i + 1) * size; else run.push({ value, end: (i + 1) * size });
    }
    /* A whole bar of rest: stay at the last pitch, or wait at the first one. */
    for (const r of run) if (!r.value) r.value = `(-${(l.notes.findLast(n => n.start < r.end - .001) || l.notes[0]).key},0)`;
    return run;
  });
  return { size, bars, written, cost: sum([...bars.keys()].map(t => t.length + 40)) + sum(written.map(r => r.length * 30)) };
}

/* A number that changes now and then during the song, as a function of the beat. Changes under `least` are ignored. */
function steps(points, least) {
  const run = [];
  for (const { end, value } of points) {
    const last = run.at(-1);
    if (last && Math.abs(Math.log(value / last.value)) < least) last.end = end; else run.push({ end, value });
  }
  return run.length === 1 ? short(run[0].value) : `\\left\\{${run.map((r, i) => (i < run.length - 1 ? `c<${short(r.end)}:` : '') + short(r.value)).join(',')}\\right\\}`;
}

const COLORS = ['#c74440', '#2d70b3', '#388c46', '#6042a6', '#fa7e19', '#1a9c9c', '#b5338a', '#8a6d1f'];

/* Takes what songMidi.read() returns. Gives back the Desmos calculator state, which is what Desmos's own Save
   button would store, and the lines it draws, for the popup's picture. */
function graph({ notes, tempos }, title) {
  const lines = split(notes.filter(n => n.start < LONGEST));
  if (!lines.length) throw new Error('silent');
  const beats = Math.ceil(Math.max(...lines.map(l => Math.max(...l.notes.map(n => n.end)))));
  const { size, bars, written } = [3, 4, 6, 8, 16].map(size => write(lines, beats, size)).sort(by(w => w.cost))[0];
  const page = size % 4 ? 12 : 16;

  /* How loud each line is, bar by bar, scaled so that the loudest moment comes out just under full volume. */
  const levels = lines.map(l => {
    let last = 0;
    const all = Array.from({ length: Math.ceil(beats / size) }, (_, i) => {
      const now = l.notes.filter(n => n.start >= i * size - .001 && n.start < (i + 1) * size - .001);
      if (now.length) last = sum(now.map(n => n.gain)) / now.length * (l.drum ? 1 : l.voice.level);
      return { end: (i + 1) * size, value: last };
    });
    const first = all.find(v => v.value).value;
    return all.map(v => ({ ...v, value: v.value || first }));
  });
  const power = new Float32Array(beats * 4 + 4);
  lines.forEach((l, i) => { for (const n of l.notes) for (let t = Math.ceil(n.start * 4); t < n.end * 4; t++) power[t] += levels[i][Math.min(levels[i].length - 1, Math.floor(t / 4 / size))].value ** 2; });
  const scale = .42 / Math.sqrt(Math.max(...power));

  const low = Math.min(...lines.filter(l => !l.drum).flatMap(l => l.notes.map(n => n.key)), 60), base = low - 18;  // where the drums sit, under the lowest note
  const top = Math.max(...lines.filter(l => !l.drum).flatMap(l => l.notes.map(n => n.key)), 72) + 4;

  /* What the graph draws: one line for each instrument. */
  const shown = lines.map((l, i) => ({ ...l, i, color: COLORS[i % COLORS.length], y: l.drum && base + l.drum.row })).filter((l, i) => lines.findIndex(k => k.id === l.id) === i);

  let id = 0;
  const put = (latex, more) => ({ type: 'expression', id: String(++id), color: '#2d70b3', latex, hidden: true, ...more });
  const show = (latex, more) => put(latex, { hidden: false, ...more });
  const say = text => ({ type: 'text', id: String(++id), text });
  const folder = (name, items) => {
    const f = { type: 'folder', id: String(++id), title: name, collapsed: true };
    return [f, ...items().map(e => ({ ...e, folderId: f.id }))];
  };
  const cases = list => `\\left\\{${list.join(',')}\\right\\}`;
  /* The graph shows a page of the song at a time. A line is worked out two pages at a time, starting at its own R,
     and moves on to the next page `late` beats after the picture does, so that Desmos never has to work them all out at once. */
  const next = 'C(\\operatorname{dt})', turns = Math.min(page, lines.length), late = i => Math.floor(i % turns * page / turns);
  const turn = (R, late) => {
    const to = `${R}\\to ${page}\\operatorname{floor}(\\frac{${next}${late ? `-${late}` : ''}}{${page}})`;
    return cases([`${next}<${R}${late ? `+${late}` : ''}:${to}`, `${next}\\ge ${R}+${page + late}:${to}`]);
  };
  const read = (i, x) => `A_{${i + 1}}[\\operatorname{floor}(${lines[i].grid}(${x}-R_{${i % turns}}))+1]`;  // the same as f_i(x), but already worked out
  const slider = max => ({ slider: { hardMin: true, hardMax: true, min: '0', max } });
  const button = (label, when, to) => show(`(0.5T,-7)${cases([`p=${when}`])}`, {
    color: '#c74440', pointSize: '44', pointOpacity: '1', label, showLabel: true, labelSize: '1.4', labelOrientation: 'below',
    clickableInfo: { enabled: true, latex: `p\\to${to}` } });
  const sound = (l, i) => {
    const P = `P_{${i + 1}}`, loud = `pvV_{${i + 1}}`;
    if (!l.drum) return `\\operatorname{tone}(k(${P})h,${loud}${l.voice.fade ? `d(${P},${short(l.voice.fade)})h^{-${short(l.voice.dull)}-u(${P})}` : `o(${P})h^{-${short(l.voice.dull)}}`})`;
    const at = text => text.replace(/(\d)t\}/g, `$1u(${P})}`);
    return `\\operatorname{tone}(${at(l.drum.sound[0])},${loud}${cases([`${P}.x>0:${at(l.drum.sound[1])}`, '0'])})`;
  };
  const list = [
    say(`${title}\n\n1. Click the speaker icon above to turn the sound on.\n2. Click the red button on the graph to play.\n\nDrag the blue dot to skip around.`),
    ...folder('The song: one function per instrument', () => [
      say('x is time in beats. Each function gives a point: the pitch at that time (negative during a rest), and the beat of the bar when the note began. The b functions are bars, reused wherever the song repeats them.'),
      ...lines.flatMap((l, i) => [say(l.name), put(`f_{${i + 1}}(x)=${written[i].length === 1 ? written[i][0].value : cases(written[i].map((r, k, all) => (k < all.length - 1 ? `x<${r.end}:` : '') + r.value))}`, { color: COLORS[i % COLORS.length] })]),
    ]),
    ...folder(`The ${bars.size} different bars`, () => [...bars].map(([text, n]) => put(`b_{${n}}(x)=${text}`))),
    ...folder('Drawing', () => [
      put('R=0'), put(`X(x)=R+\\frac{${page}x}{T}`),
      put('l(A,n)=(1-\\operatorname{mod}(n,1))\\operatorname{abs}(A[\\operatorname{floor}(n)].x)+\\operatorname{mod}(n,1)\\operatorname{abs}(A[\\operatorname{floor}(n)+1].x)'),
      say('One line for each instrument. Chords are drawn by their top note, and a drum is a flat line that gets thicker when it is hit.'),
      ...shown.map(l => show(`y=${l.drum ? l.y : `l(A_{${l.i + 1}},${l.grid}(X(x)-R_{${l.i % turns}})+1)`}${cases(['0\\le x\\le T'])}`, {
        color: l.color, lineWidth: l.drum ? `1.5+${cases([`P_{${l.i + 1}}.x>0:7e^{-9u(P_{${l.i + 1}})}`, '0'])}` : '3', lineOpacity: '0.9' })),
      show(`x=T\\frac{\\operatorname{mod}(c,${page})}{${page}}${cases([`${base}<y<${top}`])}`, { color: '#000000', lineOpacity: '0.4', lineWidth: '2' }),
      show(`y=2${cases(['0\\le x\\le T'])}`, { lineOpacity: '0.35', lineWidth: '6' }),
      show('(c,2)', { pointSize: '20', dragMode: 'X' }),
      button('Play', 0, 1), button('Pause', 1, 0),
    ]),
    ...folder('Sound', () => [
      say('A note is a sine wave plus quieter ones at 2, 3, 4… times its frequency. How quickly those fade is what makes a piano a piano.'),
      put('p=0'), put('c=0', slider('T')), put('v=1', slider('2')), put(`T=${beats}`),
      put(`C(t)=${cases([`p=1:${cases(['c<T:c+\\frac{t}{1000}\\frac{B}{60}', '0'])}`, 'c'])}`),
      say('Working out a whole function takes Desmos a moment. So A holds the values of f for the next two pages, and the sound and the drawing read them from there.'),
      ...Array.from({ length: turns }, (_, i) => put(`R_{${i}}=${late(i) ? -page : 0}`)),
      put(`m(x)=\\operatorname{mod}(x,${size})`), put('h=[1...6]'),
      put(`B=${steps(tempos.map((t, i) => ({ end: tempos[i + 1] ? tempos[i + 1].at : beats, value: t.bpm })), .02)}`),
      put('k(P)=440\\cdot2^{\\frac{P.x-69}{12}}'), put('u(P)=\\frac{60}{B}(m(c)-P.y)'),
      put(`d(P,a)=${cases(['P.x>0:e^{-\\frac{u(P)}{a}2^{\\frac{P.x-60}{24}}}', '0'])}`),
      put(`o(P)=${cases(['P.x>0:\\min(1,0.3+15u(P))', '0'])}`),
      ...lines.flatMap((l, i) => [put(`A_{${i + 1}}=[f_{${i + 1}}(R_{${i % turns}}+\\frac{a+0.2}{${l.grid}})\\operatorname{for}a=[0...${2 * page * l.grid - 1}]]`), put(`P_{${i + 1}}=${read(i, 'c')}`), put(`V_{${i + 1}}=${steps(levels[i].map(v => ({ ...v, value: v.value * scale })), .3)}`), show(sound(l, i))]),
    ]),
  ];
  return { lines: shown, beats, page, top, bottom: base, state: {
    version: 11, randomSeed: '0123456789abcdef0123456789abcdef',
    graph: { viewport: { xmin: -.03 * beats, xmax: 1.03 * beats, ymin: -18, ymax: top }, showGrid: false, showXAxis: false, showYAxis: false, squareAxes: false },
    expressions: { list, ticker: { handlerLatex: `c\\to ${next},${turn('R', 0)},${Array.from({ length: turns }, (_, i) => turn(`R_{${i}}`, late(i))).join(',')}`, minStepLatex: '', playing: true, open: true } },
  } };
}
return { graph, COLORS };
})();
if (typeof module === 'object') module.exports = songGraph;
