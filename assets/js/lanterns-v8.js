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
  var RISE = 160;           // the strings run this far up, past the top of the window
  var OVER = .38;           // each loop reaches this share of its width past its neighbours' hooks, so they cross
  // q[6] = the old loop's share of a (wider) crossing loop: lanterns stay on that lower part
  function tt(t, q) { return .5 + (t - .5) * (q[6] || 1); }
  var BAND = 150;           // px a lantern may reach below the nav (band + page padding)
  var DIP = 80;             // px a lantern may hang into the top of the page text (may cover much of a title)
  var CORE = 1440;          // the formation is laid out once, at this width
  var EXTRA = 900;          // px of extra string past each end, for wider screens
  var FORMATION = 9;        // which fixed formation to hang (see PR)
  var MIN_S = .8;           // smallest a lantern ever is (all lanterns 0.8 to 1.35)

  var band = document.querySelector('.lantern-band');
  if (!band) return;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) band.classList.add('lanterns-still');
  var SVG = 'http://www.w3.org/2000/svg';
  var stage, lastKey = '';

  // One fixed formation, the same on every page and every visit (no
  // randomness at load). Only the swing timing is kept for the session, so
  // the lanterns carry on mid-swing from page to page.
  var seed = window.__lanternSeed || FORMATION, born;
  try { born = +sessionStorage.getItem('lantern-born'); } catch (e) {}
  if (!born) {
    born = Date.now();
    try { sessionStorage.setItem('lantern-born', String(born)); } catch (e) {}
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

    // Every loop runs from above the top of the window down to its low
    // point and back up, reaching past its neighbours so the strings cross.
    // The low point stays where the plain swag had it.
    // Most loops cross their neighbours, by varying amounts; about one in
    // four just meets them at the top instead (fixed per loop, by position).
    function cross(x0, y0, cx, cy, x1, y1) {
      var mx = .25 * x0 + .5 * cx + .25 * x1, my = .25 * y0 + .5 * cy + .25 * y1;
      var h = ((Math.round(mx) * 2654435761) >>> 0) % 1000 / 1000;
      var f = h < .25 ? 0 : OVER * (.65 + h * .7);
      var ov = Math.abs(x1 - x0) * f, sg = x1 > x0 ? 1 : -1;
      var a = x0 - sg * ov, b = x1 + sg * ov;
      return [a, -RISE, 2 * mx - .5 * (a + b), 2 * my + RISE, b, -RISE, 1 / (1 + 2 * f)];
    }
    function seg(q) {
      return 'M' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ' Q' + q[2].toFixed(1) + ' ' + q[3].toFixed(1) + ' ' + q[4].toFixed(1) + ' ' + q[5].toFixed(1) + ' ';
    }
    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'lt-wire');
    var path = document.createElementNS(SVG, 'path');
    var d = '', loops = [];
    for (var i = 1; i < xs.length; i++) {
      var x0 = xs[i - 1], y0 = ys[i - 1], x1 = xs[i], y1 = ys[i];
      // Some loops barely dip, others hang slack.
      var sag = SAG * (random() < .35 ? rand(.25, .6) : rand(.8, 2)) * Math.sqrt((x1 - x0) / SWAG);
      var cx = (x0 + x1) / 2 + (x1 - x0) * rand(-.12, .12), cy = Math.max(y0, y1) + sag * 2;
      var cq = cross(x0, y0, cx, cy, x1, y1);
      d += seg(cq);
      loops.push(cq);
    }
    path.setAttribute('d', d);
    svg.appendChild(path);
    // Everything hangs on a stage of fixed width centred on the page (the
    // content column is centred too), so resizing the window never rebuilds
    // or moves the string relative to the page: narrower windows just crop
    // its outer ends.
    band.textContent = '';
    stage = document.createElement('div');
    stage.className = 'lt-stage';
    stage.style.cssText = 'position:absolute;top:0;height:100%;width:' + w + 'px;left:calc(50% - ' + (w / 2) + 'px);';
    band.appendChild(stage);
    stage.appendChild(svg);

    // About one lantern per 140px of width, shared out over the loops:
    // wider loops tend to get two, some loops get none, none get more than 3.
    // The page's content column (same on every page): loops in the side
    // margins can carry big clusters; loops over the column stay light.
    var root = getComputedStyle(document.documentElement);
    var col = (parseFloat(root.getPropertyValue('--shell')) || 54) * (parseFloat(root.fontSize) || 16);
    var colL = (w - Math.min(w, col)) / 2, colR = w - colL;
    var rem = parseFloat(root.fontSize) || 16;
    var textL = colL + Math.min(2 * rem, Math.max(1.1 * rem, .05 * w));   // where page titles start
    function inMargin(q) { var mid = (q[0] + q[4]) / 2; return mid < colL || mid > colR; }

    // Clustered: lanterns gather in twos and threes, more of the loops go
    // bare, and the side-margin loops get the biggest groups.
    // Every loop carries at least one lantern; the rest gather into clusters.
    var total = Math.max(Math.round(w / 140), loops.length), counts = loops.map(function () { return 1; });
    var bare = loops.map(function () { return false; });
    for (var c = loops.length; c < total; c++) {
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

    var prev = '', hung = [];
    function hang(q, n, k) {
      // Clusters bunch toward the middle of their loop.
      var t = tt(n === 1 ? rand(.36, .64) : .5 + (k / (n - 1) - .5) * (n > 2 ? .5 : .32) + rand(-.03, .03), q), u = 1 - t;
      // A lantern that would hang over the start of the page title moves
      // left along its wire, so it only just grazes the first letter.
      var bx = function (t) { var u = 1 - t; return u * u * q[0] + 2 * u * t * q[2] + t * t * q[4]; };
      var graze = false, tg = t;
      if (bx(t) > textL - 8 && bx(t) < textL + 170 && q[0] < textL - 6) {
        while (tg > tt(.06, q) && bx(tg) > textL - 6) tg -= .005;
        // ...unless another lantern already hangs there
        if (!hung.some(function (x) { return Math.abs(x - bx(tg)) < 28; })) { t = tg; u = 1 - t; graze = true; }
      }
      hung.push(bx(t));
      var px = u * u * q[0] + 2 * u * t * q[2] + t * t * q[4];
      var py = u * u * q[1] + 2 * u * t * q[3] + t * t * q[5];
      var type = pickType(prev); prev = type.name;
      // Same size range as before; shrink a lantern (and its hook) if it
      // would hang past the bottom of the band.
      var big = inMargin(q);
      var s = rand(MIN_S, 1.35);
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
      l.dataset.q = q.map(function (v) { return v.toFixed(4); }).join(',');
      l.dataset.t = t.toFixed(3);
      l.dataset.n = n;
      if (graze) l.dataset.graze = '1';   // meant to overlap the title's first letter: left as placed
      l.innerHTML = '<i class="lt-hook"></i>' + type.html();
      stage.appendChild(l);
    }
    loops.forEach(function (q, li) {
      for (var k = 0; k < counts[li]; k++) hang(q, counts[li], k);
    });

    // Past the ends of the core string (screens wider than CORE): more
    // loops, each with a cluster, from their own fixed seed so the core
    // formation is untouched.
    state = (seed * 7919 + 13) >>> 0;
    [-1, 1].forEach(function (side) {
      var x0 = side < 0 ? -2 : w + 2, y0 = side < 0 ? ys[0] : ys[ys.length - 1];
      var ed = '';
      while (side < 0 ? x0 > -EXTRA : x0 < w + EXTRA) {
        var x1 = x0 + side * SWAG * rand(.65, 1.35), y1 = rand(-4, 6);
        var sag = SAG * rand(.8, 2) * Math.sqrt(Math.abs(x1 - x0) / SWAG);
        var cx = (x0 + x1) / 2, cy = Math.max(y0, y1) + sag * 2;
        var q = side < 0 ? cross(x1, y1, cx, cy, x0, y0) : cross(x0, y0, cx, cy, x1, y1);
        ed += seg(q);
        var n = 1 + Math.floor(random() * 3);
        for (var k = 0; k < n; k++) hang(q, n, k);
        x0 = x1; y0 = y1;
      }
      var ep = document.createElementNS(SVG, 'path');
      ep.setAttribute('d', ed);
      svg.appendChild(ep);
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
    function hits(r, rects) {
    for (var i = 0; i < rects.length; i++) {
      var q = rects[i];
      if (r.left < q.right + 6 && r.right > q.left - 6 && r.top < q.bottom + 6 && r.bottom > q.top - 6) return true;
    }
    return false;
  }
  function clearLinks() {
    // Keep clear of the page's text with one zone that is the same on every
    // page, so the string looks identical wherever you go: the content
    // column (every page uses the same .shell column, which starts right at
    // the top of the band), from a little below where its first line of text
    // can start. Worked out from a hidden .shell probe, so it is known before
    // the page content exists and nothing changes after the first paint.
    var probe = document.createElement('div');
    probe.className = 'shell';
    probe.style.cssText = 'position:absolute;left:0;right:0;top:0;visibility:hidden;';
    band.appendChild(probe);
    var mr = probe.getBoundingClientRect(), cs = getComputedStyle(probe);
    var colL = mr.left + parseFloat(cs.paddingLeft), colR = mr.right - parseFloat(cs.paddingRight);
    var textTop = band.getBoundingClientRect().top + parseFloat(cs.paddingTop);
    band.removeChild(probe);
    // Narrow windows (the column fills the screen): titles sit right under
    // the string, so lanterns may barely dip at all, and any that would
    // cover text come down, even a loop's only one.
    var narrow = colR - colL > document.documentElement.clientWidth - 140;
    // The stage and the column are both centred, so unless the column's own
    // size changed, every answer below is the same as last time: skip.
    // Below 1200px wide the whole string shrinks with the window (smoothly,
    // never below half size), so small screens keep a full string of
    // lanterns in the little room above the titles.
    var k = Math.round(Math.max(.5, Math.min(1, document.documentElement.clientWidth / 1200)) * 100) / 100;
    var key = (colR - colL) + '/' + cs.paddingTop + '/' + narrow + '/' + k;
    if (key === lastKey) return;
    lastKey = key;
    edges(narrow);
    stage.style.transform = k < 1 ? 'scale(' + k + ')' : '';
    stage.style.transformOrigin = '50% 0';
    var dip = narrow ? 26 : DIP;   // narrow: over the little line above a title, not the title
    var rects = [
      // lanterns may dip DIP px into the top of the text...
      { left: colL, right: colR, top: textTop + dip, bottom: 1e6 },
      // ...except over the far right of the column, where Resume's
      // "Download PDF" link sits (kept strict on every page alike).
      { left: colR - 190, right: colR, top: textTop - 4, bottom: 1e6 }
    ];
    var lanterns = stage.querySelectorAll('.lantern');
    // Where each lantern hangs, so a moved lantern never lands on another.
    var xs = [].map.call(lanterns, function (l) { return parseFloat(l.dataset.p0 ? l.dataset.p0 : l.style.getPropertyValue('--px')); });
    var crowded = function (i, x) {
      for (var j = 0; j < xs.length; j++) if (j !== i && Math.abs(xs[j] - x) < 28) return true;
      return false;
    };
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
      if ((narrow || !l.dataset.graze) && hits(box(), rects)) {
        // 1) shorter hook, 2) slide along the wire (nearer hook first, where
        // the wire is highest, then the other way), 3) smallest size and slide
        // again, 4) take it down, unless it is the only lantern on its loop:
        // every loop keeps one, at its highest point.
        l.style.setProperty('--hook', '4px');
        var q = l.dataset.q.split(',').map(Number), t0 = +l.dataset.t, dir = t0 < .5 ? -1 : 1;
        var at = function (t) {
          var u = 1 - t;
          l.style.setProperty('--px', (u * u * q[0] + 2 * u * t * q[2] + t * t * q[4]).toFixed(1) + 'px');
          l.style.setProperty('--py', (u * u * q[1] + 2 * u * t * q[3] + t * t * q[5] - 1).toFixed(1) + 'px');
        };
        var spots = [];
        for (var d = 0; d <= .9; d += .03) { spots.push(t0 + dir * d); spots.push(t0 - dir * d); }
        spots = spots.filter(function (t) { return t >= tt(.06, q) && t <= tt(.94, q); });
        var placed = function () {
          for (var k = 0; k < spots.length; k++) {
            at(spots[k]);
            if (!hits(box(), rects) && (k === 0 || !crowded(i, parseFloat(l.style.getPropertyValue('--px'))))) return true;
          }
          return false;
        };
        if (!placed()) {
          s = MIN_S; l.style.setProperty('--s', s.toFixed(2));
          if (!placed()) {
            if (narrow || +l.dataset.n > 1) l.style.display = 'none';
            else {
              // the loop's only lantern stays: at its higher end, or the
              // other end if a lantern already hangs there
              var hi = tt(q[1] < q[5] ? .06 : .94, q);
              at(hi);
              if (crowded(i, parseFloat(l.style.getPropertyValue('--px')))) at(1 - hi);
            }
          }
        }
      }
      l.style.animation = '';
      l.style.transform = '';
      xs[i] = l.style.display === 'none' ? -1e4 : parseFloat(l.style.getPropertyValue('--px'));
    }
  }

  // On narrow windows (phones) the string itself gets small, so two big
  // lanterns hang at the very edges of the screen, partly off it, where
  // they only just reach the first letter of a line.
  var edgeL, edgeR;
  function edges(narrow) {
    if (!edgeL) {
      var make = function (type, x, tilt, delay) {
        var l = document.createElement('span');
        l.className = 'lantern lt-edge ' + type.cls;
        l.style.cssText = '--s:1.15;--hook:10px;--py:-1px;--tilt:' + tilt + 'deg;--hl:45%;--sw:4.6s;--delay:' + delay + 's;--deg:3deg;--px:' + x;
        l.innerHTML = '<i class="lt-hook"></i>' + type.html();
        band.appendChild(l);
        return l;
      };
      edgeL = make(TYPES[1], '-5px', 3, -1.3);
      edgeR = make(TYPES[0], '0px', -3, -3.1);
    }
    edgeR.style.setProperty('--px', (band.clientWidth + 5) + 'px');
    edgeL.style.display = edgeR.style.display = narrow ? '' : 'none';
  }

  // Lay the string out once; on resize only re-check what may cover text
  // (that only changes once the content column itself starts to narrow).
  drape(CORE);
  var queued = false;
  window.addEventListener('resize', function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; clearLinks(); });
  });
  clearLinks();
})();
