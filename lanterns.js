/* Chinese lanterns hanging on strings in the empty side margins on desktop,
   just under the nav bar.
   Nothing loads (not even lanterns.css) on narrow screens, on slow
   connections, when the visitor asks to save data, or on very low-memory
   devices. Lanterns are CSS shapes only, no images. */
(function () {
  var MIN_MARGIN = 80;      // px of free space a side needs before lanterns show
  var PER_SIDE = 5;

  try {
    var c = navigator.connection;
    if (c) {
      if (c.saveData) return;
      if (/^(slow-2g|2g|3g)$/.test(c.effectiveType || '')) return;
    }
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return;
  } catch (e) {}

  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      // Spread across the strip, alternating short and long strings so the
      // lanterns sit at different heights instead of in a row.
      for (var i = 0; i < PER_SIDE; i++) {
        var l = document.createElement('span');
        var len = (i % 2 ? rand(150, 330) : rand(20, 140)) * (innerHeight / 860);
        l.className = 'lantern';
        l.style.cssText =
          '--x:' + (6 + i * (64 / (PER_SIDE - 1)) + rand(-4, 4)).toFixed(1) + '%;' +
          '--s:' + rand(.85, 1.35).toFixed(2) + ';' +
          '--o:' + rand(.85, 1).toFixed(2) + ';' +
          '--len:' + Math.round(len) + 'px;' +
          '--sw:' + rand(3.2, 5.5).toFixed(1) + 's;' +
          '--delay:' + (-rand(0, 5)).toFixed(1) + 's;' +
          '--deg:' + rand(2.5, 5).toFixed(1) + 'deg;';
        l.innerHTML = '<i class="lt-string"></i><i class="lt-cap top"></i><span class="lantern-body"></span><i class="lt-cap bottom"></i><i class="lt-tassel"></i>';
        side.appendChild(l);
      }
      document.body.appendChild(side);
      return side;
    });
  }

  function layout() {
    var m = margins();
    if (!m) return;
    var show = Math.min(m[0], m[1]) >= MIN_MARGIN;
    if (show && !sides) build();
    if (!sides) return;
    sides[0].style.width = m[0] + 'px';
    sides[1].style.width = m[1] + 'px';
    sides[0].hidden = sides[1].hidden = !show;
    var nav = document.querySelector('.nav');
    var top = nav ? Math.round(nav.getBoundingClientRect().height) : 0;
    sides[0].style.setProperty('--lantern-top', top + 'px');
    sides[1].style.setProperty('--lantern-top', top + 'px');
  }

  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 150); });
  layout();
})();
