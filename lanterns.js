/* String-light Chinese lanterns draped down the empty side margins on
   desktop, just under the nav bar.
   Nothing loads (not even lanterns.css) on narrow screens, on slow
   connections, when the visitor asks to save data, or on very low-memory
   devices. Lanterns are CSS shapes and one tiny SVG path, no images. */
(function () {
  var MIN_MARGIN = 80;      // px of free space a side needs before lanterns show
  var SWAGS = 2;            // drooping loops of wire per side
  var PER_SWAG = 2;         // lanterns hanging on each loop

  try {
    var c = navigator.connection;
    if (c) {
      if (c.saveData) return;
      if (/^(slow-2g|2g|3g)$/.test(c.effectiveType || '')) return;
    }
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return;
  } catch (e) {}

  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SVG = 'http://www.w3.org/2000/svg';
  var sides = null;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function margins() {
    var main = document.querySelector('main');
    if (!main) return null;
    // Free space = everything outside main's content box, less a small gap.
    var r = main.getBoundingClientRect(), cs = getComputedStyle(main), GAP = 16;
    return [
      Math.floor(r.left + parseFloat(cs.paddingLeft) - GAP),
      Math.floor(document.documentElement.clientWidth - r.right + parseFloat(cs.paddingRight) - GAP)
    ];
  }

  function build() {
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'lanterns.css';
    document.head.appendChild(css);

    sides = ['left', 'right'].map(function (name) {
      var side = document.createElement('div');
      side.className = 'lantern-side ' + name + (still ? ' lanterns-still' : '');
      side.setAttribute('aria-hidden', 'true');
      var svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('class', 'lt-wire');
      var path = document.createElementNS(SVG, 'path');
      svg.appendChild(path);
      side.appendChild(svg);
      var lanterns = [];
      for (var i = 0; i < SWAGS * PER_SWAG; i++) {
        var l = document.createElement('span');
        l.className = 'lantern';
        l.style.cssText =
          '--s:' + rand(.9, 1.25).toFixed(2) + ';' +
          '--sw:' + rand(3.2, 5.2).toFixed(1) + 's;' +
          '--delay:' + (-rand(0, 5)).toFixed(1) + 's;' +
          '--deg:' + rand(3, 6).toFixed(1) + 'deg;';
        l.innerHTML = '<i class="lt-hook"></i><span class="lantern-body"></span>';
        side.appendChild(l);
        lanterns.push(l);
      }
      side._path = path;
      side._lanterns = lanterns;
      side._outerLeft = name === 'left';
      document.body.appendChild(side);
      return side;
    });
  }

  // Wire zig-zags down the strip in drooping loops: from a hook near the
  // outer edge, sagging across to a lower hook near the inner edge, and back.
  function drape(side, w, h) {
    var outer = side._outerLeft ? .14 * w : .86 * w;
    var inner = side._outerLeft ? .86 * w : .14 * w;
    var step = Math.min(h * .27, 260);
    var pts = [[outer, -4]];
    for (var i = 1; i <= SWAGS; i++) pts.push([i % 2 ? inner : outer, i * step]);
    var d = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var sag = Math.max(a[1], b[1]) + step * .45;   // dip below the lower hook
      d += ' Q' + ((a[0] + b[0]) / 2) + ' ' + sag + ' ' + b[0] + ' ' + b[1];
    }
    side._path.setAttribute('d', d);
    var total = side._path.getTotalLength(), n = side._lanterns.length;
    side._lanterns.forEach(function (l, k) {
      // Spread evenly along the wire, staying off the hooks.
      var swag = Math.floor(k / PER_SWAG), pos = k % PER_SWAG;
      var t = (swag + (pos + 1) / (PER_SWAG + 1)) / SWAGS;
      var p = side._path.getPointAtLength(t * total);
      l.style.setProperty('--px', p.x.toFixed(1) + 'px');
      l.style.setProperty('--py', p.y.toFixed(1) + 'px');
    });
  }

  function layout() {
    var m = margins();
    if (!m) return;
    var show = Math.min(m[0], m[1]) >= MIN_MARGIN;
    if (show && !sides) build();
    if (!sides) return;
    var nav = document.querySelector('.nav');
    var top = nav ? Math.round(nav.getBoundingClientRect().height) : 0;
    sides.forEach(function (side, i) {
      side.hidden = !show;
      side.style.width = m[i] + 'px';
      side.style.setProperty('--lantern-top', top + 'px');
      if (show) drape(side, m[i], innerHeight - top);
    });
  }

  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 150); });
  layout();
})();
