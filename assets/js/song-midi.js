/* Turns a MIDI file (a list of notes, not a recording) into the waves song-graph.js puts in Desmos. */
const songMidi = (() => {
const is = buffer => buffer.byteLength > 14 && new DataView(buffer).getUint32(0) === 0x4d546864;  // "MThd"

/* Reads the file into notes: { key, start, end, gain, program, drum }, times in seconds. */
function read(buffer) {
  const d = new DataView(buffer), tracks = d.getUint16(10), division = d.getUint16(12), events = [];
  if (!is(buffer)) throw new Error('not a MIDI file');
  let at = 8 + d.getUint32(4), order = 0;
  for (let t = 0; t < tracks && at + 8 <= d.byteLength; t++) {
    const end = Math.min(d.byteLength, at + 8 + d.getUint32(at + 4));
    if (d.getUint32(at) !== 0x4d54726b) { at = end; t--; continue; }  // skip anything but "MTrk"
    let tick = 0, status = 0;
    at += 8;
    const number = () => { let n = 0, b; do { b = d.getUint8(at++); n = n * 128 + (b & 127); } while (b & 128); return n; };
    try {
      while (at < end) {
        tick += number();
        if (d.getUint8(at) & 128) status = d.getUint8(at++);
        if (status === 0xff) {
          const type = d.getUint8(at++), size = number();
          if (type === 0x51) events.push({ tick, order: order++, tempo: d.getUint8(at) << 16 | d.getUint16(at + 1) });
          at += size;
          if (type === 0x2f) break;
        } else if (status >= 0xf0) { const size = number(); at += size; }
        else {
          const kind = status >> 4, a = d.getUint8(at++), b = kind === 12 || kind === 13 ? 0 : d.getUint8(at++);
          events.push({ tick, order: order++, kind, channel: status & 15, a, b });
        }
      }
    } catch (e) { if (!(e instanceof RangeError)) throw e; }  // a file cut short: keep what was read
    at = end;
  }
  events.sort((x, y) => x.tick - y.tick || x.order - y.order);

  const notes = [], channels = Array.from({ length: 16 }, () => ({ program: 0, volume: 100, expression: 127, pedal: false, on: new Map(), held: [] }));
  const film = division & 0x8000, perTick = film ? 1 / ((256 - (division >> 8)) * (division & 255)) : 0;
  let time = 0, tick = 0, beat = .5;
  const release = (c, key) => {
    const note = c.on.get(key);
    if (!note) return;
    c.on.delete(key);
    if (c.pedal) c.held.push(note); else note.end = time;
  };
  for (const e of events) {
    time += (e.tick - tick) * (film ? perTick : beat / division); tick = e.tick;
    if (e.tempo) { beat = e.tempo / 1e6; continue; }
    const c = channels[e.channel];
    if (!c) continue;
    if (e.kind === 9 && e.b) {
      release(c, e.a);
      const note = { key: e.a, start: time, end: Infinity, gain: (e.b / 127) ** 1.6 * (c.volume / 127 * c.expression / 127) ** 1.6, program: c.program, drum: e.channel === 9 };
      c.on.set(e.a, note); notes.push(note);
    } else if (e.kind === 8 || e.kind === 9) release(c, e.a);
    else if (e.kind === 12) c.program = e.a;
    else if (e.kind === 11) {
      if (e.a === 7) c.volume = e.b;
      else if (e.a === 11) c.expression = e.b;
      else if (e.a === 64) { c.pedal = e.b >= 64; if (!c.pedal) c.held.splice(0).forEach(n => { n.end = time; }); }
      else if (e.a === 120 || e.a === 123) { [...c.on.keys()].forEach(k => release(c, k)); }
    }
  }
  for (const n of notes) n.end = Math.min(n.end, time);
  const first = notes.reduce((s, n) => Math.min(s, n.start), Infinity);
  if (!notes.length) throw new Error('silent');
  for (const n of notes) { n.start -= first; n.end -= first; }
  return notes;
}

/* What each family of instruments sounds like: how strong its overtones are, how many seconds it
   takes to fade (0: holds for as long as the note does) and how long it takes to come in. */
const row = (tops, fade, rise = 0, level = 1) => ({ tops, fade, rise, level });
const tops = (count, power) => Array.from({ length: count }, (_, k) => 1 / (k + 1) ** power);
const PIANO = row(tops(7, 1.4), 1.3), PLUCK = row(tops(7, 1.2), .9), BELL = row([1, 0, 0, .35, 0, 0, 0, 0, 0, .12], .7), BASS = row(tops(5, 1.2), 1.8, 0, 1.1);
const families = [
  PIANO, BELL, row([1, .7, .5, .4, 0, .25, 0, .2], 0, 0, .7), PLUCK, BASS, row(tops(7, 1.1), 0, .06, .8), row(tops(6, 1.3), 0, .09, .7), row(tops(8, .9), 0, .03, .7),
  row([1, .3, .55, .2, .3, .1, .15], 0, .03, .8), row([1, .25, .1], 0, .04), row(tops(8, 1), 0, 0, .7), row(tops(5, 1.4), 0, .15, .6), row(tops(4, 1.4), 0, .15, .35), PLUCK, BELL, null,
];
const special = { 29: row(tops(9, .8), 0, 0, .55), 30: row(tops(9, .8), 0, 0, .55), 45: PLUCK, 46: PLUCK, 47: row([1, .4], .5), 55: row(tops(7, 1), .35) };

/* Drums have no pitch, so each one is a short burst of waves that don't line up: [Hz, strength]. */
const burst = (fade, level, ...waves) => ({ fade, level, waves });
const KICK = burst(.09, 1.3, [58, 1], [95, .5]), SNARE = burst(.07, .55, [185, .9], [332, .6], [1430, .35], [2310, .4], [3370, .35], [4710, .3]);
const HAT = burst(.03, .16, [5230, .7], [6470, .8], [7910, .8], [8830, .6]), CYMBAL = burst(.35, .16, [3170, .6], [4390, .7], [5870, .8], [7310, .7]);
const tom = hz => burst(.14, .9, [hz, 1], [hz * 1.6, .35]);
const drums = { 35: KICK, 36: KICK, 37: burst(.03, .4, [820, 1], [1710, .8]), 38: SNARE, 39: burst(.05, .5, [1130, 1], [1720, .8], [2590, .5]), 40: SNARE,
  41: tom(82), 43: tom(98), 45: tom(117), 47: tom(139), 48: tom(165), 50: tom(196), 42: HAT, 44: HAT, 46: burst(.14, .16, ...HAT.waves),
  49: CYMBAL, 51: burst(.2, .12, ...CYMBAL.waves), 52: CYMBAL, 53: burst(.25, .15, [2960, 1], [4440, .6]), 55: CYMBAL, 57: CYMBAL, 59: burst(.2, .12, ...CYMBAL.waves) };
const OTHER = burst(.04, .2, [2170, .7], [3490, .7]);

/* Returns { seconds, at }: at(t) lists the waves sounding t seconds in, as song-graph.js wants them. */
function song(buffer) {
  const notes = read(buffer).sort((a, b) => a.start - b.start), seconds = notes.reduce((s, n) => Math.max(s, n.end), 0) + .4;
  let next = 0, playing = [], before = 0;
  return { seconds, at(t) {
    if (t < before) { next = 0; playing = []; }
    before = t;
    while (next < notes.length && notes[next].start <= t) playing.push(notes[next++]);
    playing = playing.filter(n => t < (n.drum ? n.start + 1.5 : n.end + .3));
    const sum = new Map();
    const add = (f, g) => {
      if (f < 28 || f > 9500 || g < 4e-4) return;
      const key = Math.round(Math.log2(f) * 48), old = sum.get(key);  // the same pitch from two instruments is one wave
      if (old) old.g = Math.hypot(old.g, g); else sum.set(key, { f, g });
    };
    for (const n of playing) {
      const age = t - n.start;
      if (n.drum) {
        const { fade, level, waves } = drums[n.key] || OTHER, g = n.gain * level * Math.exp(-age / fade);
        for (const [f, s] of waves) add(f, g * s);
        continue;
      }
      const voice = special[n.program] || families[n.program >> 3];
      if (!voice) continue;  // sound effects: birds, helicopters, applause
      const f = 440 * 2 ** ((n.key - 69) / 12), fade = voice.fade * Math.min(2, Math.max(.35, (262 / f) ** .5));
      const g = n.gain * voice.level * (fade ? Math.exp(-age / fade) : 1) * (voice.rise ? Math.min(1, .3 + age / voice.rise) : 1) * (t > n.end ? Math.exp(-(t - n.end) / .06) : 1);
      /* High overtones die away first, which is what makes a plucked string sound plucked. */
      voice.tops.forEach((s, k) => { if (s) add(f * (k + 1), g * s * (fade ? Math.exp(-age * k * .35 / fade) : 1)); });
    }
    return [...sum.values()];
  } };
}
return { is, read, song };
})();
if (typeof module === 'object') module.exports = songMidi;
