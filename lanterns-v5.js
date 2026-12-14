/* String-light Chinese lanterns swagging across the top of every page,
   just under the nav bar. The band (<div class="lantern-band">) and
   lanterns-v5.css are in each page's HTML so the string is there on the very
   first paint; this script hangs the lanterns on it.

   The same string carries over from page to page: the layout comes from a
   seeded random generator whose seed is kept for the browsing session, and
   each lantern's swing is timed from when that seed was made, so after a
   click the new page shows the same lanterns, in the same places, mid-swing.
   Lanterns are CSS shapes and one tiny SVG path, no images. */
(function () {
  var SWAG = 230;           // average px between hooks
  var SAG = 22;             // typical droop of a loop
  var BAND = 150;           // px a lantern may reach below the nav (band + page padding)
  var DIP = 34;             // px a lantern may hang into the top line of text (covers part of a title, never all of it)
  var MIN_S = .55;          // smallest a lantern is ever shrunk to

  var band = document.querySelector('.lantern-band');
  if (!band) return;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) band.classList.add('lanterns-still');
  var SVG = 'http://www.w3.org/2000/svg';
  var lastW = 0;

  // One seed per browsing session (new visit, new string).
  var seed, born;
  try {
    var kept = JSON.parse(sessionStorage.getItem('lanterns') || 'null');
    if (kept && kept.seed) { seed = kept.seed; born = kept.born; }
  } catch (e) {}
  if (!seed) {
    seed = (Math.random() * 4294967296) >>> 0 || 1;
    born = Date.now();
    try { sessionStorage.setItem('lanterns', JSON.stringify({ seed: seed, born: born })); } catch (e) {}
  }

  // mulberry32: small, fast, good enough for scattering lanterns.
  var state;
  function random() {
    state = (state + 0x6D2B79F5) >>> 0;
    var t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function rand(a, b) { return a + random() * (b - a); }

  // Loops of uneven width and droop, hooks at slightly different heights,
  // and each lantern a little off-centre on its loop with its own hook
  // length, so the string looks hand-hung rather than ruled.
  function drape(w) {
    state = seed;        // same seed + same width = same string
    var since = (Date.now() - born) / 1000;
    var xs = [-2], x = -2;
    while (x < w) { x += SWAG * rand(.65, 1.35); xs.push(Math.min(x, w + 2)); }
    if (w + 2 - xs[xs.length - 2] < SWAG * .45) xs.splice(xs.length - 2, 1);   // no stub at the end
    var ys = xs.map(function () { return rand(-4, 6); });

    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'lt-wire');
    var path = document.createElementNS(SVG, 'path');
    var d = 'M' + xs[0].toFixed(1) + ' ' + ys[0].toFixed(1), loops = [];
    for (var i = 1; i < xs.length; i++) {
      var x0 = xs[i - 1], y0 = ys[i - 1], x1 = xs[i], y1 = ys[i];
      // Some loops barely dip, others hang slack.
      var sag = SAG * (random() < .35 ? rand(.25, .6) : rand(.8, 2)) * Math.sqrt((x1 - x0) / SWAG);
      var cx = (x0 + x1) / 2 + (x1 - x0) * rand(-.12, .12), cy = Math.max(y0, y1) + sag * 2;
      d += ' Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + x1.toFixed(1) + ' ' + y1.toFixed(1);
      loops.push([x0, y0, cx, cy, x1, y1]);
    }
    path.setAttribute('d', d);
    svg.appendChild(path);
    band.textContent = '';
    band.appendChild(svg);

    // About one lantern per 140px of width, shared out over the loops:
    // wider loops tend to get two, some loops get none, none get more than 3.
    // The page's content column (same on every page): loops in the side
    // margins can carry big clusters; loops over the column stay light.
    var root = getComputedStyle(document.documentElement);
    var col = (parseFloat(root.getPropertyValue('--shell')) || 54) * (parseFloat(root.fontSize) || 16);
    var colL = (w - Math.min(w, col)) / 2, colR = w - colL;
    function inMargin(q) { var mid = (q[0] + q[4]) / 2; return mid < colL || mid > colR; }

    // Clustered: lanterns gather in twos and threes, more of the loops go
    // bare, and the side-margin loops get the biggest groups.
    var total = Math.round(w / 140), counts = loops.map(function () { return 0; });
    var bare = loops.map(function (q) { return !inMargin(q) && random() < .35; });
    // ...but never so many bare loops that the lanterns have nowhere to go.
    function room() { return loops.reduce(function (a, q, li) { return a + (bare[li] ? 0 : inMargin(q) ? 4 : 2); }, 0); }
    for (var b = 0; b < bare.length && room() < total; b++) bare[b] = false;
    for (var c = 0; c < total; c++) {
      var best = -1, bestScore = -1;
      loops.forEach(function (q, li) {
        var cap = inMargin(q) ? 4 : 2;
        if (counts[li] >= cap || bare[li]) return;
        var score = (q[4] - q[0]) / Math.sqrt(counts[li] + 1) * (inMargin(q) ? 1.7 : 1) * rand(.6, 1.4);
        if (score > bestScore) { bestScore = score; best = li; }
      });
      if (best < 0) break;
      counts[best]++;
    }

    var prev = '';
    loops.forEach(function (q, li) {
      var n = counts[li];
      for (var k = 0; k < n; k++) {
        // Clusters bunch toward the middle of their loop.
        var t = n === 1 ? rand(.36, .64) : .5 + (k / (n - 1) - .5) * (n > 2 ? .5 : .32) + rand(-.03, .03), u = 1 - t;
        var px = u * u * q[0] + 2 * u * t * q[2] + t * t * q[4];
        var py = u * u * q[1] + 2 * u * t * q[3] + t * t * q[5];
        var type = pickType(prev); prev = type.name;
        // Same size range as before; shrink a lantern (and its hook) if it
        // would hang past the bottom of the band.
        var big = inMargin(q);
        var s = big ? rand(.8, 1.35) : n > 1 ? rand(.6, 1) : rand(.7, 1.2);
        var hook = n > 1 ? rand(4, 34) : rand(4, 22);   // staggered drops within a cluster
        var reach = big ? BAND + 40 : BAND;
        if (type.h * s > reach - py - hook) { hook = 4; s = Math.max(MIN_S, Math.min(s, (reach - py - hook) / type.h)); }
        var sw = rand(3.4, 6);   // one swing; a full there-and-back is 2 * sw
        var l = document.createElement('span');
        l.className = 'lantern ' + type.cls;
        l.style.cssText =
          '--s:' + s.toFixed(2) + ';' +
          '--hook:' + hook.toFixed(0) + 'px;' +
          '--px:' + px.toFixed(1) + 'px;' +
          '--py:' + (py - 1).toFixed(1) + 'px;' +
          '--tilt:' + rand(-7, 7).toFixed(1) + 'deg;' +      // resting angle
          '--hl:' + rand(32, 68).toFixed(0) + '%;' +         // which way it's turned
          '--sw:' + sw.toFixed(2) + 's;' +
          '--delay:' + (-((rand(0, 5) + since) % (2 * sw))).toFixed(2) + 's;' +
          '--deg:' + rand(2, 5).toFixed(1) + 'deg;';
        l.dataset.q = q.map(function (v) { return v.toFixed(1); }).join(',');
        l.dataset.t = t.toFixed(3);
        l.innerHTML = '<i class="lt-hook"></i>' + type.html();
        band.appendChild(l);
      }
    });
  }

  // Lantern styles, sampled from Tony's references. h = px tall at size 1.
  var CHARS = ['福', '平', '安', '吉', '祥', '喜', '余', '春'];
  function ch() { return CHARS[Math.floor(random() * CHARS.length)]; }
  var TYPES = [
    { name: 'silk', weight: 3, h: 97, cls: 't-silk', html: function () {
      return '<i class="lt-cap top"></i><i class="lt-body"></i><i class="lt-cap bottom"></i><i class="lt-fringe"></i><i class="lt-cord" style="--len:2px"></i><i class="lt-bead"></i><i class="lt-tassel"></i>'; } },
    { name: 'round', weight: 3, h: 102, cls: 't-round', html: function () {
      return '<i class="lt-cap wide top"></i><i class="lt-body"><b class="lt-band top"></b><b class="lt-band bottom"></b></i><i class="lt-cap wide bottom"></i><i class="lt-fringe"></i><i class="lt-cord red" style="--len:3px"></i><i class="lt-knot"></i><i class="lt-tassel full orange"></i>'; } },
    { name: 'honey', weight: 2, h: 96, cls: 't-honey', html: function () {
      return '<i class="lt-frill"></i><i class="lt-body"></i><i class="lt-cord red" style="--len:4px"></i><i class="lt-tag">福</i><i class="lt-cord" style="--len:5px"></i><i class="lt-bead"></i><i class="lt-tassel full"></i>'; } },
    { name: 'paper', weight: 3, h: 92, cls: 't-paper', html: function () {
      var tall = random() < .4, red = random() < .4;
      this.cls = 't-paper' + (tall ? ' tall' : '') + (red ? ' red' : '');
      this.h = tall ? 104 : 92;
      var text = tall ? ch() + '<br>' + ch() : ch();
      return '<i class="lt-handle"></i><i class="lt-cap top"></i><i class="lt-body"><b class="lt-char">' + text + '</b></i><i class="lt-cap bottom"></i><i class="lt-cord red" style="--len:6px"></i><i class="lt-tassel full"></i>'; } },
    { name: 'coin', weight: 1, h: 92, cls: 't-coin', html: function () {
      return '<i class="lt-flower"></i><i class="lt-body"></i><i class="lt-cord red" style="--len:3px"></i><i class="lt-knot"></i><i class="lt-tassel full"></i>'; } }
  ];
  function pickType(prev) {
    var pool = TYPES.filter(function (t) { return t.name !== prev; });
    var sum = pool.reduce(function (a, t) { return a + t.weight; }, 0), r = random() * sum;
    for (var i = 0; i < pool.length; i++) { r -= pool[i].weight; if (r <= 0) break; }
    var t = pool[Math.min(i, pool.length - 1)];
    // html() may pick a variant and update cls/h, so call it first.
    var html = t.html();
    return { name: t.name, cls: t.cls, h: t.h, html: function () { return html; } };
  }

  // The band lies over the page, so keep lanterns off the page's text
  // (see the zone below) and off anything clickable: shrink a lantern (shorter hook
  // first) until it clears, and take it down if even the smallest won't.
  var CLICKABLE = 'a[href], button, input, select, textarea, label, summary, iframe, [role="button"], [tabindex]';
  function hits(r, rects) {
    for (var i = 0; i < rects.length; i++) {
      var q = rects[i];
      if (r.left < q.right + 6 && r.right > q.left - 6 && r.top < q.bottom + 6 && r.bottom > q.top - 6) return true;
    }
    return false;
  }
  function clearLinks() {
    // The page content may be mid-way through its rise-in (transitions.css);
    // measure links where they will come to rest.
    var main = document.querySelector('main'), lift = 0;
    if (main) { var m = getComputedStyle(main).transform; if (m && m !== 'none') lift = new DOMMatrix(m).m42; }
    var rects = [];
    document.querySelectorAll(CLICKABLE).forEach(function (el) {
      if (el.closest('.nav, .lantern-band, .cookie, .cookie-bar')) return;
      var r = el.getBoundingClientRect();
      // Skip big picture links (the resume card): a lantern over their top
      // edge leaves them easy to click, and pointer-events: none lets clicks through.
      if (!r.width || !r.height || r.height > 250) return;
      var dy = main && main.contains(el) ? lift : 0;
      rects.push({ left: r.left, right: r.right, top: r.top - dy, bottom: r.bottom - dy });
    });
    // Keep clear of the page's text with one zone that is the same on every
    // page, so the string looks identical wherever you go: the content
    // column, from a little below where its first line of text can start
    // (lanterns may overlap part of a title, never cover it). Lanterns over the
    // column must end above that; lanterns in the side margins hang freely.
    // (Every page uses the same .shell column, so this zone never changes.)
    if (main) {
      var mr = main.getBoundingClientRect(), cs = getComputedStyle(main);
      rects.push({
        left: mr.left + parseFloat(cs.paddingLeft),
        right: mr.right - parseFloat(cs.paddingRight),
        top: mr.top - lift + parseFloat(cs.paddingTop) + DIP,
        bottom: 1e6
      });
      // The far right of the column holds links on some pages (Resume's
      // "Download PDF"): no dipping there, on every page alike.
      rects.push({
        left: mr.right - parseFloat(cs.paddingRight) - 190,
        right: mr.right - parseFloat(cs.paddingRight),
        top: mr.top - lift + parseFloat(cs.paddingTop) - 4,
        bottom: 1e6
      });
    }
    var lanterns = band.querySelectorAll('.lantern');
    for (var i = 0; i < lanterns.length; i++) {
      var l = lanterns[i];
      // Measure at the resting tilt (not mid-swing), so every page and every
      // load makes the same choices; the padding covers the swing.
      l.style.animation = 'none';
      l.style.transform = 'translate(var(--px), var(--py)) rotate(var(--tilt))';
      var box = function () {
        var r = l.getBoundingClientRect(), pad = r.height * .1;
        return { left: r.left - pad, right: r.right + pad, top: r.top, bottom: r.bottom + 2 };
      };
      if (!l.dataset.s0) { l.dataset.s0 = l.style.getPropertyValue('--s'); l.dataset.h0 = l.style.getPropertyValue('--hook'); l.dataset.p0 = l.style.getPropertyValue('--px') + ' ' + l.style.getPropertyValue('--py'); }
      var s = parseFloat(l.dataset.s0), p0 = l.dataset.p0.split(' ');
      l.style.setProperty('--s', s); l.style.setProperty('--hook', l.dataset.h0);
      l.style.setProperty('--px', p0[0]); l.style.setProperty('--py', p0[1]);
      l.style.display = '';
      if (hits(box(), rects)) {
        // 1) shorter hook, 2) slide along the wire towards the nearer hook,
        // where the wire is highest, 3) smaller, 4) take it down.
        l.style.setProperty('--hook', '4px');
        var q = l.dataset.q.split(',').map(Number), t = +l.dataset.t, dir = t < .5 ? -1 : 1;
        while (hits(box(), rects) && t > .1 && t < .9) {
          t += dir * .03;
          var u = 1 - t;
          l.style.setProperty('--px', (u * u * q[0] + 2 * u * t * q[2] + t * t * q[4]).toFixed(1) + 'px');
          l.style.setProperty('--py', (u * u * q[1] + 2 * u * t * q[3] + t * t * q[5] - 1).toFixed(1) + 'px');
        }
        while (s > MIN_S && hits(box(), rects)) { s = Math.max(MIN_S, s - .05); l.style.setProperty('--s', s.toFixed(2)); }
        if (hits(box(), rects)) l.style.display = 'none';
      }
      l.style.animation = '';
      l.style.transform = '';
    }
  }

  function layout() {
    var w = document.documentElement.clientWidth;
    if (w && w !== lastW) { lastW = w; drape(w); }
    clearLinks();
  }
  // Fonts and images can move the links after first paint: check again.
  window.addEventListener('load', clearLinks);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(clearLinks);
  document.addEventListener('DOMContentLoaded', clearLinks);

  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 150); });
  layout();
})();
