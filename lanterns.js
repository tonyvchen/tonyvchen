/* String-light Chinese lanterns swagging across the top of the page,
   just under the nav bar (desktop widths only).
   Nothing loads (not even lanterns.css) on narrow screens, on slow
   connections, when the visitor asks to save data, or on very low-memory
   devices. Lanterns are CSS shapes and one tiny SVG path, no images. */
(function () {
  var MIN_WIDTH = 900;      // px of viewport width before the string shows
  var SWAG = 230;           // target px between hooks; one lantern per loop
  var SAG = 24;             // how far each loop droops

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

  function drape(w) {
    var loops = Math.max(3, Math.round(w / SWAG)), step = w / loops;
    var svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'lt-wire');
    var path = document.createElementNS(SVG, 'path');
    // Hooks sit just above the band's top edge; each loop droops between two.
    var d = 'M-2 -2';
    for (var i = 1; i <= loops; i++) {
      d += ' Q' + ((i - .5) * step).toFixed(1) + ' ' + (SAG * 2) + ' ' + (i === loops ? w + 2 : i * step).toFixed(1) + ' -2';
    }
    path.setAttribute('d', d);
    svg.appendChild(path);
    band.textContent = '';
    band.appendChild(svg);
    for (i = 0; i < loops; i++) {
      // Lantern hangs from the low point of each loop.
      var l = document.createElement('span');
      l.className = 'lantern';
      l.style.cssText =
        '--s:' + rand(.68, .9).toFixed(2) + ';' +
        '--px:' + ((i + .5) * step).toFixed(1) + 'px;' +
        '--py:' + (SAG - 3) + 'px;' +
        '--sw:' + rand(3.2, 5.2).toFixed(1) + 's;' +
        '--delay:' + (-rand(0, 5)).toFixed(1) + 's;' +
        '--deg:' + rand(3, 6).toFixed(1) + 'deg;';
      l.innerHTML = '<i class="lt-hook"></i><span class="lantern-body"></span>';
      band.appendChild(l);
    }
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
