/* Reads a MIDI file: a list of notes, not a recording. */
const songMidi = (() => {
const is = buffer => buffer.byteLength > 14 && new DataView(buffer).getUint32(0) === 0x4d546864;  // "MThd"

/* Returns { notes, tempos, bars, seconds, chorus }. A note is { key, start, end, gain, channel, program, drum, track },
   a tempo is { at, bpm }, a bar is { at, beats } and chorus lists where the file says that one starts.
   Times are in beats from the first note. */
function read(buffer) {
  const d = new DataView(buffer), tracks = d.getUint16(10), division = d.getUint16(12), events = [];
  if (!is(buffer)) throw new Error('not a MIDI file');
  let at = 8 + d.getUint32(4), order = 0;
  for (let t = 0; t < tracks && at + 8 <= d.byteLength; t++) {
    const end = Math.min(d.byteLength, at + 8 + d.getUint32(at + 4));
    if (d.getUint32(at) !== 0x4d54726b) { at = end; t--; continue; }  // skip anything but "MTrk"
    let tick = 0, status = 0, track = '';
    at += 8;
    const number = () => { let n = 0, b; do { b = d.getUint8(at++); n = n * 128 + (b & 127); } while (b & 128); return n; };
    try {
      while (at < end) {
        tick += number();
        if (d.getUint8(at) & 128) status = d.getUint8(at++);
        if (status === 0xff) {
          const type = d.getUint8(at++), size = number();
          if (type === 0x51) events.push({ tick, order: order++, tempo: d.getUint8(at) << 16 | d.getUint16(at + 1) });
          if (type === 0x58) events.push({ tick, order: order++, bar: d.getUint8(at) * 4 / 2 ** d.getUint8(at + 1) });
          const text = type === 3 || type === 6 || type === 7 ? String.fromCharCode(...new Uint8Array(buffer, at, Math.max(0, Math.min(size, 80, end - at)))) : '';
          if (type === 3 && !track) track = text;
          if (type > 3) {  // a marker or cue point, which may name the chorus
            if (/chorus|refrain/i.test(text) && !/pre-?\s?chorus/i.test(text)) events.push({ tick, order: order++, chorus: true });
          }
          at += size;
          if (type === 0x2f) break;
        } else if (status >= 0xf0) { const size = number(); at += size; }
        else {
          const kind = status >> 4, a = d.getUint8(at++), b = kind === 12 || kind === 13 ? 0 : d.getUint8(at++);
          events.push({ tick, order: order++, kind, channel: status & 15, a, b, track });
        }
      }
    } catch (e) { if (!(e instanceof RangeError)) throw e; }  // a file cut short: keep what was read
    at = end;
  }
  events.sort((x, y) => x.tick - y.tick || x.order - y.order);

  const notes = [], channels = Array.from({ length: 16 }, () => ({ program: 0, volume: 100, expression: 127, pedal: false, on: new Map(), held: [] }));
  /* A few files count in film frames instead of beats: call half a second a beat. */
  const perBeat = division & 0x8000 ? (256 - (division >> 8)) * (division & 255) / 2 : division;
  const chorus = [], tempos = [{ at: 0, bpm: 120 }], meters = [{ at: 0, bar: 4 }];
  let time = 0;
  const release = (c, key) => {
    const note = c.on.get(key);
    if (!note) return;
    c.on.delete(key);
    if (c.pedal) c.held.push(note); else note.end = time;
  };
  for (const e of events) {
    time = e.tick / perBeat;
    if (e.tempo) { if (!(division & 0x8000)) tempos.push({ at: time, bpm: 6e7 / e.tempo }); continue; }
    if (e.bar) { if (e.bar >= 1 && e.bar <= 8) meters.push({ at: time, bar: e.bar }); continue; }
    if (e.chorus) { chorus.push(time); continue; }
    const c = channels[e.channel];
    if (!c) continue;
    if (e.kind === 9 && e.b) {
      release(c, e.a);
      const note = { key: e.a, start: time, end: Infinity, gain: (e.b / 127) ** 1.6 * (c.volume / 127 * c.expression / 127) ** 1.6, channel: e.channel, program: c.program, drum: e.channel === 9, track: e.track };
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
  if (!notes.length) throw new Error('silent');
  /* Drop the silence before the first note, but only whole beats of it. */
  const first = Math.floor(notes.reduce((s, n) => Math.min(s, n.start), Infinity) + .02);
  for (const n of notes) { n.start -= first; n.end -= first; }
  const speeds = tempos.map(t => ({ at: Math.max(0, t.at - first), bpm: t.bpm })).filter((t, i, all) => !all[i + 1] || all[i + 1].at > t.at);
  const last = notes.reduce((s, n) => Math.max(s, n.end), 0);
  const seconds = speeds.reduce((s, t, i) => s + Math.max(0, Math.min(last, speeds[i + 1]?.at ?? last) - t.at) * 60 / t.bpm, 0);
  const bars = [];
  meters.forEach(({ at, bar }, i) => { for (let b = at; b < Math.min(meters[i + 1]?.at ?? Infinity, last + first) - .01; b += bar) bars.push({ at: b - first, beats: bar }); });
  return { notes, tempos: speeds, seconds, bars, chorus: chorus.map(at => at - first) };
}
return { is, read };
})();
if (typeof module === 'object') module.exports = songMidi;
