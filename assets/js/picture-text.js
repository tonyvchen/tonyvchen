/* Turns a picture into plain typed characters. No braille, no blocks.
   Each character cell is one of two things:
   - a line, where the picture has an outline: the character whose shape fits that piece of outline best;
   - a shade, everywhere else: denser letters for darker areas, and a space for light ones. */
const pictureText = (() => {
const CW = 6, CH = 11;                      // how many samples of the picture each character covers
const LINES = '_-¯/\\|()!TLI.\'';  // characters that can stand for a piece of outline
const SHADES = ' ·:!I0NM';                  // from light to dark
const STEPS = [.4, .47, .54, .6, .67, .76, .87];  // how dark a cell has to be for each shade after the space
const EVEN = .38;                          // how much to even out the light: 0 is not at all
const FONT = '"SF Mono",SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono","Roboto Mono",monospace';

/* A blur along the rows, then the columns. */
function blur(src, w, h, sigma, out = new Float32Array(src.length)) {
  const r = Math.ceil(sigma * 2.2), k = [];
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += k[i + r] = Math.exp(-i * i / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const mid = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++) {
    let v = 0;
    if (x >= r && x < w - r) for (let i = -r; i <= r; i++) v += src[o + x + i] * k[i + r];
    else for (let i = -r; i <= r; i++) v += src[o + Math.min(w - 1, Math.max(0, x + i))] * k[i + r];
    mid[o + x] = v;
  }
  out.fill(0);
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) {
    const from = Math.min(h - 1, Math.max(0, y + i)) * w, o = y * w, f = k[i + r];
    for (let x = 0; x < w; x++) out[o + x] += mid[from + x] * f;
  }
  return out;
}

/* What each line character looks like in the visitor's own font, softened so a near miss still counts. */
let shapes;
function learn() {
  if (shapes) return shapes;
  const c = Object.assign(document.createElement('canvas'), { width: CW * 4, height: CH * 4 }).getContext('2d', { willReadFrequently: true });
  shapes = [...LINES].map(char => {
    c.fillStyle = '#000'; c.fillRect(0, 0, CW * 4, CH * 4);
    c.fillStyle = '#fff'; letter(c, char, 0, 0, CW * 4, CH * 4);
    const px = c.getImageData(0, 0, CW * 4, CH * 4).data, small = new Float32Array(CW * CH);
    for (let i = 0; i < px.length; i += 4) { const p = i / 4; small[(p / (CW * 16) | 0) * CW + (p % (CW * 4) >> 2)] += px[i] / 4080; }
    return { char, v: unit(blur(small, CW, CH, .9)) };
  });
  return shapes;
}
function unit(v) { let s = 0; for (const a of v) s += a * a; s = Math.sqrt(s) || 1; return v.map(a => a / s); }

/* Typing: the font is sized so one character is exactly one cell wide. */
let advance;
function setFont(c, w) {
  if (!advance) { c.font = `bold 100px ${FONT}`; advance = c.measureText('M').width / 100; }
  c.font = `bold ${w / advance}px ${FONT}`; c.textBaseline = 'alphabetic';
}
function letter(c, char, x, y, w, h) { setFont(c, w); c.fillText(char, x, y + h * .76); }

/* How many rows a picture of this shape needs. */
const rowsFor = (width, height, cols) => Math.max(1, Math.round(cols * height / width * CW / CH));

const pad = document.createElement('canvas'), ctx = pad.getContext('2d', { willReadFrequently: true });
/* source: an image, video or canvas. mask (optional): a canvas whose alpha is 255 where the person is.
   memory (optional, for video): an object kept between frames, which steadies the picture.
   Returns an array of strings, one for each row. */
function convert(source, cols, { mirror = false, mask = null, memory = null } = {}) {
  const sw = source.videoWidth || source.naturalWidth || source.width, sh = source.videoHeight || source.naturalHeight || source.height;
  const rows = rowsFor(sw, sh, cols), w = cols * CW, h = rows * CH, size = w * h;
  const read = what => {
    ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0);
    ctx.drawImage(what, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  if (pad.width !== w || pad.height !== h) { pad.width = w; pad.height = h; }
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);  // see-through pictures sit on white
  let px = read(source), light = new Float32Array(size), keep = null;
  for (let i = 0; i < size; i++) light[i] = (px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114) / 255;
  if (mask) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
    px = read(mask); keep = new Float32Array(size);
    for (let i = 0; i < size; i++) keep[i] = Math.min(1, Math.max(0, (px[i * 4 + 3] / 255 - .35) / .3));
  }
  if (memory) {
    if (memory.light?.length === size) for (let i = 0; i < size; i++) light[i] = memory.light[i] += (light[i] - memory.light[i]) * .55;
    else memory.light = light.slice();
  }

  /* Stretch the light so the darkest part is black and the lightest is white, then lift local contrast. */
  const count = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < size; i += 3) if (!keep || keep[i] > .5) { count[Math.min(255, light[i] * 255 | 0)]++; total++; }
  const at = share => { let n = 0; for (let i = 0; i < 256; i++) if ((n += count[i]) >= total * share) return i / 255; return 1; };
  let lo = total ? at(.02) : 0, hi = total ? at(.97) : 1, mid = total ? at(.5) : .5;
  if (hi - lo < .15) { lo = Math.max(0, mid - .3); hi = lo + .6; }
  if (memory) { const m = memory.levels ||= [lo, hi, mid]; [lo, hi, mid].forEach((v, i) => { m[i] += (v - m[i]) * .15; }); [lo, hi, mid] = m; }
  const bend = Math.min(1.5, Math.max(.6, Math.log(.56) / Math.log(Math.min(.95, Math.max(.05, (mid - lo) / (hi - lo))))));
  for (let i = 0; i < size; i++) {
    light[i] = Math.pow(Math.min(1, Math.max(0, (light[i] - lo) / (hi - lo))), bend);
    if (keep) light[i] = 1 - keep[i] * (1 - light[i]);
  }

  /* Even out the light: big bright and dark areas move toward the middle, so faces keep their features. */
  const big = new Float32Array(cols * rows), part = new Float32Array(cols * rows), span = Math.max(3, Math.min(cols, rows) * .13);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = y * w + x, cellAt = (y / CH | 0) * cols + (x / CW | 0), k = keep ? keep[o] + .001 : 1;
    big[cellAt] += light[o] * k; part[cellAt] += k;
  }
  const around = blur(big, cols, rows, span), weight = blur(part, cols, rows, span);
  for (let y = 0; y < h; y++) {
    const v = Math.min(rows - 1, Math.max(0, (y + .5) / CH - .5)), r0 = v | 0, r1 = Math.min(rows - 1, r0 + 1), fy = v - r0;
    for (let x = 0; x < w; x++) {
      const u = Math.min(cols - 1, Math.max(0, (x + .5) / CW - .5)), c0 = u | 0, c1 = Math.min(cols - 1, c0 + 1), fx = u - c0;
      const get = (r, c) => around[r * cols + c] / weight[r * cols + c], o = y * w + x;
      const near = (get(r0, c0) * (1 - fx) + get(r0, c1) * fx) * (1 - fy) + (get(r1, c0) * (1 - fx) + get(r1, c1) * fx) * fy;
      light[o] = Math.min(1, Math.max(0, light[o] - EVEN * (near - .58) * (keep ? keep[o] : 1)));
    }
  }

  /* Outlines: thin dark strokes, or the dark side of an edge, found as the difference of two blurs. */
  const fine = blur(light, w, h, 1.3), wide = blur(light, w, h, 2.6), line = new Float32Array(size);
  let rim = null, rimWide = null;
  if (keep) { rim = blur(keep, w, h, 1.3); rimWide = blur(keep, w, h, 2.6); }
  for (let i = 0; i < size; i++) {
    let v = (wide[i] - fine[i] - .012) * 22;
    if (rim) v = Math.max(v, (rim[i] - rimWide[i] - .04) * 14);
    line[i] = v < 0 ? 0 : v > 1 ? 1 : v;
  }

  const known = learn(), text = [], cell = new Float32Array(CW * CH);
  for (let r = 0; r < rows; r++) {
    let out = '';
    for (let c = 0; c < cols; c++) {
      let dark = 0, ink = 0, sq = 0;
      for (let y = 0; y < CH; y++) for (let x = 0, o = (r * CH + y) * w + c * CW; x < CW; x++) {
        dark += 1 - fine[o + x];
        const v = cell[y * CW + x] = line[o + x];
        ink += v; sq += v * v;
      }
      dark /= CW * CH; ink /= CW * CH;
      let char = '';
      if (ink > .06 + Math.max(0, dark - .45) * .7 && dark < .72) {
        let best = 0;
        for (const s of known) {
          let fit = 0;
          for (let i = 0; i < cell.length; i++) fit += cell[i] * s.v[i];
          if ('TLI'.includes(s.char)) fit *= .92;  // busy shapes have to fit clearly better than plain strokes
          if (fit > best) { best = fit; char = s.char; }
        }
        if (best / Math.sqrt(sq) < .62) char = '';
      }
      if (!char) { let s = 0; while (s < STEPS.length && dark > STEPS[s]) s++; char = SHADES[s]; }
      out += char;
    }
    text.push(out);
  }
  return text;
}

/* Types the rows onto a canvas, each character w by h pixels, starting at x, y. */
function type(c, text, x, y, w, h) {
  setFont(c, w);
  text.forEach((row, r) => { for (let i = 0; i < row.length; i++) if (row[i] !== ' ') c.fillText(row[i], x + i * w, y + r * h + h * .76); });
}
return { convert, type, rowsFor, ratio: CH / CW };
})();
