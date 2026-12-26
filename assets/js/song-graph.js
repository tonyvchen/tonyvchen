/* Turns a song's notes (from song-midi.js) into a Desmos graph that plays it.
   The main part of the chorus becomes a loop, and each instrument in it, except the singer, becomes one function
   (a chord takes one for each of its notes). The notes are packed into the digits of a few numbers, and a handful
   of formulas, the same for every song, turn those digits into a pitch and a loudness. Desmos draws the function
   and plays it with tone(frequency, gain). */
const songGraph = (() => {
const MOST = 10;  // the most lines with a pitch: a chord of three notes takes three

/* What each family of instruments sounds like. dull: how fast its overtones get quieter.
   fade: seconds until it dies away. level: how loud it is next to the others. */
const PIANO = { dull: 2, fade: 1.2, level: 1 }, PLUCK = { dull: 1.8, fade: 1, level: 1 }, BELL = { dull: 3, fade: 1, level: 1 };
const families = [
  PIANO, BELL, { dull: 1.7, fade: 8, level: .55 }, PLUCK, { dull: 1.4, fade: 2, level: .8 }, { dull: 1.9, fade: 8, level: .6 },
  { dull: 2.2, fade: 8, level: .6 }, { dull: 1.6, fade: 5, level: .55 }, { dull: 1.9, fade: 5, level: .65 }, { dull: 2.6, fade: 6, level: .9 },
  { dull: 1.7, fade: 5, level: .55 }, { dull: 2.2, fade: 8, level: .5 }, { dull: 2.2, fade: 5, level: .35 }, PLUCK, BELL, null,  // the last family is sound effects
];
const special = { 29: { dull: 1.5, fade: 5, level: .45 }, 30: { dull: 1.5, fade: 5, level: .45 }, 45: PLUCK, 46: PLUCK, 47: BELL };
const NAMES = ['Piano', 'Bells', 'Organ', 'Guitar', 'Bass', 'Strings', 'Choir', 'Brass', 'Reed', 'Flute', 'Lead', 'Pad', 'Synth', 'Plucked', 'Percussion'];
const nameOf = program => ({ 46: 'Harp', 47: 'Timpani', 48: 'Strings', 49: 'Strings', 50: 'Synth', 51: 'Synth', 55: 'Hit', 62: 'Synth', 63: 'Synth' })[program] || NAMES[program >> 3];

/* Drums: which MIDI keys they are, and what a hit sounds like. a is the time since the hit in units of 0.05 seconds,
   so that the pitch of a kick can fall, and R is sixteen random numbers that spread a sound over many pitches. */
const drums = [
  { name: 'Kick', keys: [35, 36], fade: .16, level: 1.4, sound: '50+70e^{-a}' },
  { name: 'Snare', keys: [37, 38, 39, 40], fade: .12, level: .13, sound: '190+4000R^2' },
  { name: 'Hihat', keys: [42, 44, 54, 69, 70, 82], fade: .07, level: .05, sound: '6000+4000R' },
  { name: 'Cymbal', keys: [46, 49, 51, 52, 53, 55, 57, 59], fade: .35, level: .035, sound: '4000+5000R' },
  { name: 'Toms', keys: [41, 43, 45, 47, 48, 50], fade: .2, level: 1, sound: '90+50e^{-a}' },
];

const by = f => (a, b) => f(a) - f(b);
const sum = list => list.reduce((s, x) => s + x, 0);
const short = (x, places = 2) => String(+x.toFixed(places)).replace(/^(-?)0\./, '$1.');

/* ---- choosing the loop ---- */
/* The notes by instrument. */
function instruments(notes) {
  const all = new Map();
  for (const n of notes) {
    const drum = n.drum && drums.find(d => d.keys.includes(n.key)), voice = special[n.program] || families[n.program >> 3];
    if (!n.gain || (n.drum ? !drum : !voice || n.key < 21 || n.key > 108)) continue;
    const id = n.drum ? drum.name : `${n.channel}/${n.program}`;
    if (!all.has(id)) all.set(id, { id, drum, voice: drum || voice, name: n.drum ? drum.name : nameOf(n.program), notes: [] });
    all.get(id).notes.push(n);
  }
  return [...all.values()];
}
/* Some files say 4/4, or nothing, when the song has 5, 6 or 7 beats in a bar: see how far apart the notes repeat. */
function meter(notes, bars) {
  if (!bars.length || bars.some(b => b.beats !== 4)) return bars;
  const id = (n, later) => `${n.channel}/${n.key}@${Math.round((n.start + later) * 4)}`, seen = new Set(notes.map(n => id(n, 0)));
  const same = later => notes.filter(n => seen.has(id(n, later))).length / notes.length, four = Math.max(same(8), same(16));
  const beats = [5, 6, 7].find(b => same(2 * b) > Math.max(.3, 1.5 * four)), from = bars[0].at;
  return beats ? Array.from({ length: Math.ceil((bars.at(-1).at + 4 - from) / beats) }, (_, i) => ({ at: from + i * beats, beats })) : bars;
}
/* What each instrument plays in each bar: its notes, and the same notes as "pitch@half beat" texts to compare. */
function parts(all, bars) {
  return all.map(g => {
    const list = bars.map(() => ({ notes: [], texts: new Set() }));
    let b = 0;
    for (const n of g.notes) {
      while (b < bars.length - 1 && n.start >= bars[b + 1].at - .1) b++;
      list[b].notes.push(n); list[b].texts.add(`${n.key % 12}@${Math.round((n.start - bars[b].at) * 2)}`);
    }
    return list;
  });
}
/* How alike two bars are, from 0 to 1: the share of their notes that are in both. */
function alike(a, b) {
  let both = 0, most = 0;
  a.forEach((x, k) => { most += Math.max(x.size, b[k].size); for (const t of x) if (b[k].has(t)) both++; });
  return most ? both / most : 0;
}
/* Which instrument has the tune: most likely one that plays single notes, as high as a voice, but not all the time. */
function singer(all, part) {
  const score = all.map((g, k) => {
    if (g.drum || g.name === 'Bass') return 0;
    const keys = g.notes.map(n => n.key), middle = sum(keys) / keys.length, played = part[k].filter(p => p.notes.length).length / part[k].length;
    const single = new Set(g.notes.map(n => Math.round(n.start * 4))).size / keys.length;
    return single ** 2 * (middle > 54 && middle < 84 ? 1 : .3) * Math.min(1, played * 2) * (played > .9 ? .6 : 1) * Math.min(1, new Set(keys).size / 10);
  });
  return part[score.indexOf(Math.max(...score))];
}
/* The main part of the chorus: four bars (or eight) where the song is loud, the tune is high and busy, and which come
   back later. Music without drums, bass or guitar rarely has a chorus, so there it is the first theme that comes back.
   chorus: the beats where the file itself says "chorus", if it does. */
function hook(all, bars, tempos = [], chorus = []) {
  const part = parts(all, bars), tune = singer(all, part), pitched = part.filter((_, k) => !all[k].drum);
  const band = all.some(g => g.drum || g.name === 'Bass' || g.name === 'Guitar');
  const mean = list => sum(list) / (list.length || 1), length = (i, count) => Math.ceil(sum(bars.slice(i, i + count).map(b => b.beats)));
  let size = 1;  // how many bars the loop has
  while (size < bars.length && bars[0].beats * size * 2 <= 16) size *= 2;
  const last = bars.length - size, steps = [...Array(size).keys()];
  if (last < 1) return { from: bars[0]?.at || 0, beats: length(0, size) || 16 };

  const known = new Map();
  const same = (i, j) => {
    if (i < 0 || j < 0) return 0;
    const id = Math.min(i, j) * bars.length + Math.max(i, j), texts = b => pitched.map(p => p[b].texts), sung = b => [tune[b].texts];
    /* The tune counts for half, because a verse and a chorus often share their chords. */
    if (!known.has(id)) known.set(id, tune[i].notes.length + tune[j].notes.length ? (alike(texts(i), texts(j)) + alike(sung(i), sung(j))) / 2 : alike(texts(i), texts(j)));
    return known.get(id);
  };
  const match = (i, j) => mean(steps.map(k => same(i + k, j + k)));
  /* Measures every loop, then says which share of the song has less than it. */
  const rank = measure => {
    const each = bars.map((_, b) => measure(b)), loops = bars.slice(0, last + 1).map((_, i) => mean(steps.map(k => each[i + k])));
    return loops.map(x => loops.filter(y => y < x - 1e-9).length / loops.length);
  };
  const loud = rank(b => sum(all.map((g, k) => g.voice.level * sum(part[k][b].notes.map(n => n.gain * (g.drum ? .5 : Math.sqrt(Math.min(4, n.end - n.start))))))));
  const busy = rank(b => tune[b].notes.length), high = rank(b => mean(tune[b].notes.map(n => n.key)));
  /* Something new at a bar: instruments that come in or stop, or a cymbal crash. */
  const crash = b => all.some((g, k) => g.drum && part[k][b].notes.some(n => (n.key === 49 || n.key === 57) && n.start < bars[b].at + .15));
  const fresh = bars.map((_, b) => b ? Math.min(1, 4 * mean(part.map(p => !p[b].notes.length !== !p[b - 1].notes.length ? 1 : 0))) + (crash(b) ? .5 : 0) : 1);

  const spots = loud.map((_, i) => {
    const again = [];  // where else it comes, far enough away to be another part of the song
    for (let j = 0; j <= last; j++) if (Math.abs(j - i) >= 2 * size && !(j - again.at(-1) < 2 * size) && match(i, j) > .5) again.push(j);
    const back = again.length ? Math.min(3, again.length) / 3 : -1, at = i / bars.length, end = at < .1 || at > .9 - size / bars.length;
    /* A part starts where something new comes in, and where the bars before it are not the same each time. */
    const start = .5 * fresh[i] + mean(again.map(j => match(i, j) - same(i - 1, j - 1)));
    return { i, again, score: band ? loud[i] + .6 * busy[i] + .6 * high[i] + .4 * back + .25 * start - (end ? .4 : 0) : back + .5 * loud[i] + .5 * busy[i] + .3 * start - 2 * at };
  }).filter(({ i }) => steps.every(k => bars[i + k].beats === bars[i].beats));
  if (!spots.length) return { from: bars[0].at, beats: length(0, size) };
  const top = spots.reduce((a, b) => b.score > a.score ? b : a);
  const { i, again } = spots.find(s => (s === top || top.again.includes(s.i)) && s.score > top.score - .25);  // the first time it comes, unless that is much thinner
  /* Up to half a loop earlier or later, if that is where most of its repeats bring something new. */
  const begin = d => mean([i, ...again].map(j => fresh[j + d] || 0)) + (d ? 0 : .2);
  const named = bars.findLastIndex(b => b.at <= chorus[0] + .1);
  const from = named >= 0 && named <= last ? named : i + steps.map(k => k - size / 2 + 1).filter(d => i + d >= 0 && i + d <= last).reduce((a, d) => begin(d) > begin(a) ? d : a, 0);

  /* Eight bars if the song is fast and the bass or the chords go somewhere else in the second four. */
  const bpm = tempos.filter(t => t.at <= bars[from].at).at(-1)?.bpm || 0, next = from + size;
  const low = b => Math.min(...pitched.flatMap(p => p[b].notes.filter(n => n.start < bars[b].at + .3).map(n => n.key))) % 12;
  const more = length(from, size) * 60 / bpm < 9 && next <= last && length(next, size) === length(from, size) && steps.filter(k => low(from + k) !== low(next + k)).length >= size / 2;
  return { from: bars[from].at, beats: length(from, more ? 2 * size : size) };
}
/* Some songs were played by hand, so their notes drift off the beat. Finds the stretch and shift that put them back on it. */
function straighten(starts) {
  let best = { score: -Infinity, scale: 1, shift: 0 };
  for (let k = -50; k <= 50; k++) for (let shift = -.24; shift < .25; shift += .02) {
    const scale = 1 + k * .002, wave = f => sum(starts.map(x => Math.cos(2 * Math.PI * f * (x * scale - shift)))) / starts.length;
    const score = .5 * wave(4) + .3 * wave(2) + .2 * wave(1) - (k ? .03 : 0) - (Math.abs(shift) > .01 ? .03 : 0);
    if (score > best.score) best = { score, scale, shift };
  }
  return best;
}

/* ---- choosing what to play ---- */
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];
const near = (a, b) => Math.abs(a.start - b.start) < .24;
/* The notes that start together, as lists. */
const together = notes => { const at = new Map(); for (const n of notes) { const t = Math.round(n.start * 8); (at.get(t) || at.set(t, []).get(t)).push(n); } return [...at.values()]; };
const SUNG = /\b(vocals?|vox|voice|melody|singer|sung)\b/i, VOICE = p => p >= 52 && p <= 54 || p === 85;
/* How much an instrument looks like someone singing: one note at a time, in the range of a voice, in an uneven rhythm
   that seldom repeats. Most files also put the singer on channel 4, or on a voice or a wind instrument. */
function sings(g, from) {
  const { channel, program, track } = g.notes[0], chords = together(g.notes), gaps = new Map(), bars = new Map(), seen = new Map(), count = (map, k) => map.set(k, (map.get(k) || 0) + 1);
  const key = middle(g.notes.map(n => n.key));
  if (g.drum || g.solo < .9 || key < 52 || key > 84 || program >> 3 === 4) return 0;
  chords.forEach((c, i) => i && count(gaps, Math.round((c[0].start - chords[i - 1][0].start) * 4)));
  for (const n of g.notes) { const b = Math.floor((n.start - from + .1) / 4); bars.set(b, `${bars.get(b) || ''} ${n.key}@${Math.round((n.start - from - 4 * b) * 4)}`); }
  for (const text of bars.values()) count(seen, text);
  const even = Math.max(0, ...gaps.values()) / chords.length, again = sum([...seen.values()].filter(c => c > 3)) / bars.size;
  return (channel === 3 ? 2 : 0) + (SUNG.test(track) ? 3 : 0) + (VOICE(program) ? 2 : program >= 64 && program < 80 ? 1.5 : program >> 3 === 10 ? .5 : 0)
    + (even < .5 ? 1 : even < .6 ? .5 : 0) + (again < .5 ? .5 : again > .9 ? -.5 : 0);
}
/* Gives each instrument a role: bass, chords, riff or melody. The melody, and whatever sings along with it, is left out,
   unless it is an instrumental or too little would remain. */
function roles(all, loop, from) {
  for (const g of all) { const chords = together(g.notes); g.solo = chords.filter(c => new Set(c.map(n => n.key % 12)).size < 2).length / chords.length; }
  const parts = loop.filter(g => !g.drum), whole = g => all.find(a => a.id === g.id);
  for (const g of parts) {
    g.key = middle(g.notes.map(n => n.key)); g.gain = middle(g.notes.map(n => n.gain)); g.role = whole(g).solo < .7 ? 'chords' : 'riff'; g.sings = sings(whole(g), from);
  }
  const bass = parts.filter(g => g.role === 'riff' && (g.name === 'Bass' || g.key < 50)).sort(by(g => g.key + (g.name === 'Bass' ? 0 : 24)))[0];
  if (bass) bass.role = 'bass';
  const tune = parts.filter(g => g !== bass && g.sings >= 2.5).sort((a, b) => b.sings - a.sings)[0], singers = parts.filter(g => VOICE(g.notes[0].program)).length;
  /* No drums, or only two or three instruments, and nothing called a voice: that is a piece without a singer. Three voices are a choir. */
  if (tune && singers < 3 && (singers || SUNG.test(tune.notes[0].track) || all.some(g => g.drum) && all.filter(g => !g.drum).length > 3)) {
    const along = g => {
      if (g === tune) return true;
      if (g === bass || whole(g).solo < .8 && !VOICE(g.notes[0].program)) return false;
      const chords = together(g.notes);
      return chords.filter(c => tune.notes.some(n => near(n, c[0]) && c.some(o => (o.key - n.key) % 12 === 0))).length > .7 * chords.length;
    };
    const out = parts.filter(along), rest = parts.filter(g => !out.includes(g));
    if (rest.length > 1 && rest.some(g => g.role !== 'riff')) for (const g of out) g.role = 'melody';
  }
  return parts;
}
/* Splits the parts into lines of one note at a time, and picks the ones that add the most to what is already there,
   so that two instruments with the same notes count once. */
function pick(parts) {
  const weigh = list => sum(list.map(n => Math.sqrt(Math.max(.25, Math.min(4, n.end - n.start))))), first = { bass: 9, chords: 3, riff: 3 }, picked = [];
  let left = parts.filter(g => g.role !== 'melody').flatMap(g => {
    const size = together(g.notes).map(c => new Set(c.map(n => n.key)).size).sort((a, b) => a - b), most = g.role === 'bass' ? 1 : Math.min(4, size[Math.floor(.9 * size.length)]);
    return voices(g.notes, most, g.role === 'bass').map((notes, i) => ({ ...g, part: g, notes, first: !i }));
  });
  const heard = (n, octaves) => picked.some(l => l.notes.some(o => near(o, n) && (octaves ? (o.key - n.key) % 12 === 0 && (o.key < 48) === (n.key < 48) : o.key === n.key)));
  while (picked.length < MOST && left.length) {
    for (const l of left) {
      const fresh = l.notes.filter(n => !heard(n));
      /* Mostly doubled: keep only the notes that are not there yet. */
      if (fresh.length < .5 * l.notes.length) l.notes = fresh;
      l.worth = (weigh(fresh.filter(n => !heard(n, true))) + .3 * weigh(fresh.filter(n => heard(n, true)))) * (l.first ? first[l.role] : 1);
    }
    left = left.filter(l => l.worth && l.notes.length >= Math.min(2, l.part.notes.length)).sort((a, b) => b.worth - a.worth);
    if (left.length) picked.push(left.shift());
  }
  /* Louder and quieter instruments stay so, but only a little. The notes of a chord share its loudness. */
  const usual = middle(picked.map(l => l.gain)), main = picked.find(l => l.role === 'chords')?.id, order = parts.map(g => g.id);
  for (const l of picked) l.level = LEVELS[l.role === 'chords' && l.id !== main ? 'more' : l.role] / Math.sqrt(picked.filter(o => o.id === l.id).length) * soften(l.gain / usual);
  const rank = l => ['bass', 'chords', 'riff'].indexOf(l.role) * 100 + order.indexOf(l.id);
  return picked.sort((a, b) => rank(a) - rank(b) || middle(b.notes.map(n => n.key)) - middle(a.notes.map(n => n.key)));
}
const LEVELS = { bass: 1, chords: .9, more: .75, riff: .9, drum: .5 }, soften = x => Math.max(.75, Math.min(1.3, x ** .3));

/* ---- one instrument as steps, then as numbers ---- */
/* Splits chords: the top notes are the first line, the next ones down the second, and so on. */
function voices(notes, most, low) {
  const chords = new Map(), lines = Array.from({ length: most }, () => []);
  for (const n of notes) { const at = Math.round(n.start * 8); (chords.get(at) || chords.set(at, []).get(at)).push(n); }
  for (const all of chords.values()) {
    const chord = all.sort((a, b) => b.key - a.key).filter((n, i) => !i || n.key !== all[i - 1].key);
    /* A low note on its own belongs to the line that was last near it. */
    if (chord.length === 1 && most > 1) {
      const near = lines.filter(l => l.length).sort(by(l => Math.abs(l.at(-1).key - chord[0].key)))[0];
      if (!near || Math.abs(near.at(-1).key - chord[0].key) < 13) { (near || lines[0]).push(chord[0]); continue; }
      lines[near.at(-1).key > chord[0].key ? most - 1 : 0].push(chord[0]); continue;
    }
    if (most === 1) { lines[0].push(low ? chord.at(-1) : chord[0]); continue; }
    chord.slice(0, most - 1).forEach((n, i) => lines[i].push(n));
    if (chord.length >= most) lines[most - 1].push(chord.at(-1));
  }
  return lines.filter(l => l.length);
}
/* Reads a line at even steps round the loop: its pitch, and how loud it is (0 in a rest). */
function sample(line, beats, bpm, voice) {
  const fits = g => line.filter(n => Math.abs(n.start - Math.round(n.start * g) / g) > .05).length <= .05 * line.length && new Set(line.map(n => Math.round(n.start * g))).size > .92 * line.length;
  const grid = [1, 2, 3, 4, 6].find(fits) || 8, count = beats * grid;
  const key = Array(count).fill(null), loud = Array(count).fill(0), at = new Map();
  for (const n of line) { const s = Math.round(n.start * grid) % count, old = at.get(s); if (!old || n.gain > old.gain) at.set(s, n); }
  const starts = [...at.keys()].sort((a, b) => a - b);
  starts.forEach((s, i) => {
    const n = at.get(s), next = i + 1 < starts.length ? starts[i + 1] : starts[0] + count;
    const length = Math.min(next - s, voice.sound ? 1 : Math.max(1, Math.round((n.end - n.start) * grid)));
    for (let k = 0; k < length; k++) { key[(s + k) % count] = n.key; loud[(s + k) % count] = n.gain * Math.exp(-k * 60 / bpm / grid / voice.fade); }
  });
  return { grid, key, loud, fresh: key.map((k, s) => at.has(s)) };
}
/* Packs a line into numbers, eight steps in each. Every step is a digit in base 64: 0 holds the last note, 1 to 31
   is a new note, counted up from the line's lowest pitch, and 32 to 63 is the same but silent, for a rest. */
const BACK = 32;  // how many steps back the formulas look for the start of a note
function pack({ key, loud, fresh, grid }, beats, drum) {
  const count = key.length, used = key.filter((k, s) => fresh[s]), fit = b => used.filter(k => k > b && k < b + 32).length;
  /* A line wider than 31 keys: start where the fewest notes have to move by an octave. */
  const base = drum ? 0 : [...new Set(used)].map(k => k - 1).sort((a, b) => fit(b) - fit(a) || a - b)[0];
  const note = k => { let d = k - base; while (d > 31) d -= 12; while (d < 1) d += 12; return d; };
  /* Start from a note, so that a rest or a held note at the start of the loop knows what came before it. */
  const first = fresh.indexOf(true), digits = Array(count).fill(0);
  let last = 0, silent = false, since = 0;
  for (let i = 0; i < count; i++) {
    const s = (first + i) % count, rest = !loud[s] && !drum;
    since++;
    if (fresh[s]) { last = note(key[s]); digits[s] = last; since = 0; }
    else if (rest !== silent || since === BACK - 1) { digits[s] = last + (rest || drum ? 32 : 0); since = 0; }
    silent = rest;
  }
  /* If the line nearly repeats sooner, write only the part that repeats. */
  let part = digits;
  for (let p = grid; p < count; p++) {
    if (count % p) continue;
    const votes = Array.from({ length: p }, (_, s) => { const seen = new Map(); for (let t = s; t < count; t += p) seen.set(digits[t], (seen.get(digits[t]) || 0) + 1); return [...seen].sort((a, b) => b[1] - a[1])[0]; });
    if (count - sum(votes.map(v => v[1])) <= .05 * digits.filter(d => d && d < 32).length) { part = votes.map(v => v[0]); break; }
  }
  const numbers = [];
  for (let s = 0; s < part.length; s += 8) numbers.push(part.slice(s, s + 8).reduce((n, d, i) => n + d * 64 ** i, 0));
  return { digits: part, numbers, base };
}
/* The same formulas as in the graph (see "The formulas" below), for the popup's picture. */
const smooth = x => Math.exp(-Math.exp(-16 * (x - .6)));
function follow({ digits }) {
  const wrap = s => ((s % digits.length) + digits.length) % digits.length;
  const back = n => { let k = 0; while (k < BACK && !digits[wrap(n - k)]) k++; return k; };
  const pitch = n => digits[wrap(n - back(n))] % 32;
  return {
    pitch: u => { const n = Math.floor(u); return pitch(n) + (pitch(n + 1) - pitch(n)) * smooth(u - n); },
    loud: (u, r) => { const n = Math.floor(u), k = back(n), t = u - n + k; return digits[wrap(n - k)] < 32 ? Math.exp(-r * t) * (1 - Math.exp(-20 * t)) * (digits[wrap(n + 1)] ? 1 - (u - n) ** 16 : 1) : 0; },
  };
}

const COLORS = ['#c74440', '#2d70b3', '#388c46', '#fa7e19', '#6042a6', '#1a9c9c', '#b5338a', '#8a6d1f'];

/* Takes what songMidi.read() returns. Gives back the Desmos calculator state, which is what Desmos's own Save
   button would store, and the curves it draws, for the popup's picture. */
function graph({ notes, tempos, bars, chorus }, title) {
  const all = instruments(notes);
  if (!all.length) throw new Error('silent');
  const { from, beats } = hook(all, meter(notes, bars), tempos, chorus), inside = n => n.start >= from - .5 && n.start < from + beats + .5;
  const { scale, shift } = straighten(all.flatMap(g => g.notes.filter(inside).map(n => n.start - from)));
  /* The average speed over the loop: beats divided by minutes. */
  const minutes = sum(tempos.map((t, i) => Math.max(0, Math.min(from + beats, tempos[i + 1]?.at ?? Infinity) - Math.max(from, i ? t.at : -Infinity)) / t.bpm));
  const bpm = Math.round(beats / minutes * scale);
  const loop = all.map(g => ({ ...g, notes: g.notes.filter(inside).map(n => ({ ...n, start: (n.start - from) * scale - shift, end: (n.end - from) * scale - shift })).filter(n => n.start > -.12 && n.start < beats - .12) })).filter(g => g.notes.length);

  const lines = pick(roles(all, loop, from));
  const kit = drums.flatMap(d => loop.filter(g => g.drum === d)), hit = middle(kit.map(g => middle(g.notes.map(n => n.gain))));
  lines.push(...kit.map(g => ({ ...g, role: 'drum', level: LEVELS.drum * soften(middle(g.notes.map(n => n.gain)) / hit) })));
  const used = {};
  lines.forEach((l, i) => {
    used[l.name] = (used[l.name] || 0) + 1;
    if (used[l.name] > 1) l.name += used[l.name];
    const steps = sample(l.notes, beats, bpm, l.voice), { grid, loud } = steps, peak = Math.max(...loud);
    l.grid = grid; l.color = COLORS[i % COLORS.length]; l.peak = l.level * l.voice.level;
    l.steps = loud.map(v => v / peak);
    Object.assign(l, pack(l.drum ? { ...steps, key: steps.key.map(() => 1) } : steps, beats, l.drum));
  });
  /* Every song about as loud as the next, and quiet enough
     that Desmos never has to squash the loudest moments, which would distort them. */
  let most2 = .1;
  for (let t = 0; t < beats; t += .25) most2 = Math.max(most2, sum(lines.map(l => l.drum ? 0 : (l.peak * l.steps[Math.floor(t * l.grid)]) ** 2)));
  const full = .88 / Math.sqrt(most2);

  const keys = lines.flatMap(l => l.drum ? [] : l.notes.map(n => n.key)), low = Math.min(...keys, 60), top = Math.max(...keys, 72) + 5;
  const gap = 5, bottom = low - 4 - gap * kit.length;
  lines.filter(l => l.drum).forEach((l, i) => { l.y = bottom + gap * i; });

  let id = 0;
  const put = (latex, more) => ({ type: 'expression', id: String(++id), color: '#2d70b3', latex, hidden: true, ...more });
  const show = (latex, more) => put(latex, { hidden: false, ...more });
  const say = text => ({ type: 'text', id: String(++id), text });
  const folder = (name, collapsed, items) => {
    const f = { type: 'folder', id: String(++id), title: name, collapsed };
    return [f, ...items().map(e => ({ ...e, folderId: f.id }))];
  };
  const cases = list => `\\left\\{${list.join(',')}\\right\\}`;
  const slider = max => ({ slider: { hardMin: true, hardMax: true, min: '0', max } });
  const tall = top - bottom, button = (label, when, to) => show(`(${beats / 2},${short(bottom - .2 * tall)})${cases([`p=${when}`])}`, {
    color: '#c74440', pointSize: '44', pointOpacity: '1', label, showLabel: true, labelSize: '1.4', labelOrientation: 'below',
    clickableInfo: { enabled: true, latex: `p\\to ${to}` } });
  const m = l => l.digits.length;
  const sound = l => {
    const speed = `\\frac{60}{${l.grid}B}`, now = `N_{${l.name}},${l.grid}c,${m(l)}`, loud = `${short(l.peak * full, 3)}pvV(${now},\\frac{60}{${short(l.voice.fade * l.grid)}B})`;
    if (l.drum) return `\\operatorname{tone}(${l.drum.sound.replace('-a', `-20T(${now})${speed}`)},${loud})`;
    return `\\operatorname{tone}(440\\cdot2^{\\frac{P(N_{${l.name}},\\operatorname{floor}(${l.grid}c),${m(l)})+${l.base}-69}{12}}h,${loud}h^{-${short(l.voice.dull)}})`;
  };
  const list = [
    say(`${title}: the main part of the chorus, without the singing\n\n1. Click the speaker icon above to turn the sound on.\n2. Click the red button on the graph to play.`),
    ...folder('The song: one function for each instrument, or for each note of its chords', false, () => [
      say(`x is time in beats, and f(x) is the pitch, counted in piano keys (60 is middle C). N holds the instrument's notes as the digits of a number.`),
      ...lines.flatMap(l => [
        put(`N_{${l.name}}=[${l.numbers.join(',')}]`),
        l.drum ? show(`f_{${l.name}}(x)=${short(l.y)}+3V(N_{${l.name}},${l.grid}x,${m(l)},1.5)`, { color: l.color, lineWidth: '2' })
          : show(`f_{${l.name}}(x)=${l.base}+F(N_{${l.name}},${l.grid}x,${m(l)})`, { color: l.color, lineWidth: '3' }),
      ]),
    ]),
    ...folder('The formulas: the same for every song', false, () => [
      say('D is digit n of N, counting in base 64. 0 holds the last note, 1 to 31 is a new note, and 32 to 63 is a rest.'),
      put('D(N,n)=\\operatorname{mod}(\\operatorname{floor}(\\frac{N[\\operatorname{floor}(\\frac{n}{8})+1]}{64^{\\operatorname{mod}(n,8)}}),64)'),
      say('L is how many steps ago the note at step n began. The song repeats every m steps.'),
      put(`L(N,n,m)=\\min([k+999\\cdot0^{D(N,\\operatorname{mod}(n-k,m))}\\operatorname{for}k=[0...${BACK - 1}]])`),
      put('G(N,n,m)=D(N,\\operatorname{mod}(n-L(N,n,m),m))'),
      say('F is the pitch: one smooth curve that slides into each new note.'),
      put('P(N,n,m)=\\operatorname{mod}(G(N,n,m),32)'),
      put('F(N,u,m)=P(N,\\operatorname{floor}(u),m)+(P(N,\\operatorname{floor}(u)+1,m)-P(N,\\operatorname{floor}(u),m))e^{-e^{-16(\\operatorname{mod}(u,1)-0.6)}}'),
      say('T is how many steps ago the note began. V is how loud it is: a quick rise, a slow fade, and a soft stop just before the next note.'),
      put('T(N,u,m)=\\operatorname{mod}(u,1)+L(N,\\operatorname{floor}(u),m)'),
      put('S(N,u,m)=1-(1-0^{D(N,\\operatorname{mod}(\\operatorname{floor}(u)+1,m))})\\operatorname{mod}(u,1)^{16}'),
      put('V(N,u,m,r)=0^{\\operatorname{floor}(\\frac{G(N,\\operatorname{floor}(u),m)}{32})}S(N,u,m)e^{-rT(N,u,m)}(1-e^{-20T(N,u,m)})'),
    ]),
    ...folder('The player', true, () => [
      say('c is the time now, in beats. h adds quieter notes at 2, 3, 4… times the frequency, which is what makes it sound like an instrument. R is random numbers, which spread a drum over many pitches at once.'),
      put('p=0'), put('c=0', slider(String(beats))), put('v=1', slider('1')), put(`B=${bpm}`, slider('300')), put('h=[1...6]'), put('R=\\operatorname{random}(16,1)'),
      ...lines.map(l => show(sound(l))),
      show(`x=c${cases([`y>${short(bottom - 2)}`])}`, { color: '#000000', lineOpacity: '0.4', lineWidth: '2' }),
      button('Play', 0, 1), button('Pause', 1, 0),
    ]),
  ];
  return { beats, top, bottom: bottom - 2, lines, curves: lines.map(l => { const { pitch, loud } = follow(l); return { color: l.color, drum: !!l.drum, at: l.drum ? x => l.y + 3 * loud(l.grid * x, 1.5) : x => l.base + pitch(l.grid * x) }; }), state: {
    version: 11, randomSeed: '0123456789abcdef0123456789abcdef',
    graph: { viewport: { xmin: -.02 * beats, xmax: 1.02 * beats, ymin: bottom - .42 * tall, ymax: top }, showGrid: false, showXAxis: false, showYAxis: false, squareAxes: false },
    expressions: { list, ticker: { handlerLatex: `c\\to\\operatorname{mod}(c+p\\frac{\\operatorname{dt}}{1000}\\frac{B}{60},${beats})`, minStepLatex: '', playing: true, open: true } },
  } };
}
return { graph };
})();
if (typeof module === 'object') module.exports = songGraph;
