/* String-light Chinese lanterns swagging across the top of the page,
   just under the nav bar (desktop widths only).
   Nothing loads (not even lanterns.css) on narrow screens, on slow
   connections, when the visitor asks to save data, or on very low-memory
   devices. Lanterns are CSS shapes and one tiny SVG path, no images. */
(function () {
  var MIN_WIDTH = 900;      // px of viewport width before the string shows
  var SWAG = 230;           // average px between hooks
  var SAG = 22;             // typical droop of a loop
  var BAND = 150;           // px a lantern may reach below the nav (band + page padding)

  try {
    var c = navigator.connection;
    if (c) {
      if (c.saveData) return;
      if (/^(slow-2g|2g|3g)$/.test(c.effectiveType || '')) return;
    }
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return;
  } catch (e) {}

  var nav = document.querySelector('.nav');
  if (!nav) return;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SVG = 'http://www.w3.org/2000/svg';
  var band = null, lastW = 0;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function build() {
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'lanterns.css';
    document.head.appendChild(css);
    band = document.createElement('div');
    band.className = 'lantern-band' + (still ? ' lanterns-still' : '');
    band.setAttribute('aria-hidden', 'true');
    nav.parentNode.insertBefore(band, nav.nextSibling);
  }

  // Loops of uneven width and droop, hooks at slightly different heights,
  // and each lantern a little off-centre on its loop with its own hook
  // length, so the string looks hand-hung rather than ruled.
  function drape(w) {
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
      var sag = SAG * (Math.random() < .35 ? rand(.25, .6) : rand(.8, 2)) * Math.sqrt((x1 - x0) / SWAG);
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
    var total = Math.round(w / 140), counts = loops.map(function () { return 0; });
    for (var c = 0; c < total; c++) {
      var best = -1, bestScore = -1;
      loops.forEach(function (q, li) {
        if (counts[li] >= 3) return;
        var score = (q[4] - q[0]) / (counts[li] + 1) * rand(.6, 1.4);
        if (score > bestScore) { bestScore = score; best = li; }
      });
      if (best < 0) break;
      counts[best]++;
    }

    var prev = '';
    loops.forEach(function (q, li) {
      var n = counts[li];
      for (var k = 0; k < n; k++) {
        var t = n === 1 ? rand(.36, .64) : .2 + (.6 * k / (n - 1)) + rand(-.06, .06), u = 1 - t;
        var px = u * u * q[0] + 2 * u * t * q[2] + t * t * q[4];
        var py = u * u * q[1] + 2 * u * t * q[3] + t * t * q[5];
        var type = pickType(prev); prev = type.name;
        // Same size range as before; shrink a lantern (and its hook) if it
        // would hang past the bottom of the band.
        var s = n > 1 ? rand(.45, 1) : rand(.55, 1.25);
        var hook = rand(4, 22);
        if (type.h * s > BAND - py - hook) { hook = 4; s = Math.max(.4, Math.min(s, (BAND - py - hook) / type.h)); }
        var l = document.createElement('span');
        l.className = 'lantern ' + type.cls;
        l.style.cssText =
          '--s:' + s.toFixed(2) + ';' +
          '--hook:' + hook.toFixed(0) + 'px;' +
          '--px:' + px.toFixed(1) + 'px;' +
          '--py:' + (py - 1).toFixed(1) + 'px;' +
          '--tilt:' + rand(-7, 7).toFixed(1) + 'deg;' +      // resting angle
          '--hl:' + rand(32, 68).toFixed(0) + '%;' +         // which way it's turned
          '--sw:' + rand(3.4, 6).toFixed(1) + 's;' +
          '--delay:' + (-rand(0, 5)).toFixed(1) + 's;' +
          '--deg:' + rand(2, 5).toFixed(1) + 'deg;';
        l.innerHTML = '<i class="lt-hook"></i>' + type.html();
        band.appendChild(l);
      }
    });
  }

  // Lantern styles, sampled from Tony's references. h = px tall at size 1.
  var CHARS = ['福', '平', '安', '吉', '祥', '喜', '余', '春'];
  function ch() { return CHARS[Math.floor(Math.random() * CHARS.length)]; }
  var TYPES = [
    { name: 'silk', weight: 3, h: 97, cls: 't-silk', html: function () {
      return '<i class="lt-cap top"></i><i class="lt-body"></i><i class="lt-cap bottom"></i><i class="lt-fringe"></i><i class="lt-cord" style="--len:2px"></i><i class="lt-bead"></i><i class="lt-tassel"></i>'; } },
    { name: 'round', weight: 3, h: 102, cls: 't-round', html: function () {
      return '<i class="lt-cap wide top"></i><i class="lt-body"><b class="lt-band top"></b><b class="lt-band bottom"></b></i><i class="lt-cap wide bottom"></i><i class="lt-fringe"></i><i class="lt-cord red" style="--len:3px"></i><i class="lt-knot"></i><i class="lt-tassel full orange"></i>'; } },
    { name: 'honey', weight: 2, h: 96, cls: 't-honey', html: function () {
      return '<i class="lt-frill"></i><i class="lt-body"></i><i class="lt-cord red" style="--len:4px"></i><i class="lt-tag">福</i><i class="lt-cord" style="--len:5px"></i><i class="lt-bead"></i><i class="lt-tassel full"></i>'; } },
    { name: 'paper', weight: 3, h: 92, cls: 't-paper', html: function () {
      var tall = Math.random() < .4, red = Math.random() < .4;
      this.cls = 't-paper' + (tall ? ' tall' : '') + (red ? ' red' : '');
      this.h = tall ? 104 : 92;
      var text = tall ? ch() + '<br>' + ch() : ch();
      return '<i class="lt-handle"></i><i class="lt-cap top"></i><i class="lt-body"><b class="lt-char">' + text + '</b></i><i class="lt-cap bottom"></i><i class="lt-cord red" style="--len:6px"></i><i class="lt-tassel full"></i>'; } },
    { name: 'coin', weight: 1, h: 92, cls: 't-coin', html: function () {
      return '<i class="lt-flower"></i><i class="lt-body"></i><i class="lt-cord red" style="--len:3px"></i><i class="lt-knot"></i><i class="lt-tassel full"></i>'; } }
  ];
  function pickType(prev) {
    var pool = TYPES.filter(function (t) { return t.name !== prev; });
    var sum = pool.reduce(function (a, t) { return a + t.weight; }, 0), r = Math.random() * sum;
    for (var i = 0; i < pool.length; i++) { r -= pool[i].weight; if (r <= 0) break; }
    var t = pool[Math.min(i, pool.length - 1)];
    // html() may pick a variant and update cls/h, so call it first.
    var html = t.html();
    return { name: t.name, cls: t.cls, h: t.h, html: function () { return html; } };
  }

  function layout() {
    var w = document.documentElement.clientWidth;
    var show = w >= MIN_WIDTH;
    if (show && !band) build();
    if (!band) return;
    band.hidden = !show;
    if (show && w !== lastW) { lastW = w; drape(w); }
  }

  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 150); });
  layout();
})();
