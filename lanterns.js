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
  var LANTERN_H = 97;       // px tall at --s:1, rims to tassel tip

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

    loops.forEach(function (q) {
      // 1 to 3 lanterns per loop (wider loops can hold more), spread out
      // along it with some jitter so they never line up evenly.
      var room = (q[4] - q[0]) / SWAG;
      var n = Math.max(1, Math.min(3, Math.round(rand(.8, 2.4) * room)));
      for (var k = 0; k < n; k++) {
        var t = n === 1 ? rand(.36, .64) : .2 + (.6 * k / (n - 1)) + rand(-.06, .06), u = 1 - t;
        var px = u * u * q[0] + 2 * u * t * q[2] + t * t * q[4];
        var py = u * u * q[1] + 2 * u * t * q[3] + t * t * q[5];
        // Wide spread of sizes; shrink a lantern (and its hook) if it would
        // hang past the bottom of the band.
        var s = n > 1 ? rand(.45, 1) : rand(.55, 1.25);
        var hook = rand(4, 22);
        var room2 = BAND - py - hook;
        if (LANTERN_H * s > room2) { hook = 4; s = Math.max(.4, Math.min(s, (BAND - py - hook) / LANTERN_H)); }
        var l = document.createElement('span');
        l.className = 'lantern';
        l.style.cssText =
          '--s:' + s.toFixed(2) + ';' +
          '--hook:' + hook.toFixed(0) + 'px;' +
          '--px:' + px.toFixed(1) + 'px;' +
          '--py:' + (py - 1).toFixed(1) + 'px;' +
          '--sw:' + rand(3.4, 6).toFixed(1) + 's;' +
          '--delay:' + (-rand(0, 5)).toFixed(1) + 's;' +
          '--deg:' + rand(2, 5.5).toFixed(1) + 'deg;';
        l.innerHTML = '<i class="lt-hook"></i><i class="lt-cap top"></i><span class="lantern-body"></span><i class="lt-cap bottom"></i><i class="lt-fringe"></i><i class="lt-bead"></i><i class="lt-tassel"></i>';
        band.appendChild(l);
      }
    });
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
