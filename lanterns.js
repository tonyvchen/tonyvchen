/* Floating Chinese lanterns in the empty side margins on desktop.
   Nothing loads (not even lanterns.css) on narrow screens, on slow
   connections, when the visitor asks to save data, or on very low-memory
   devices. Lanterns are CSS shapes only, no images. */
(function () {
  var MIN_MARGIN = 80;      // px of free space a side needs before lanterns show
  var PER_SIDE = 9;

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
      // One shared trip time per side, with each lantern a fixed step behind
      // the last, so the stream never bunches up or leaves a gap.
      var d = rand(34, 40);
      for (var i = 0; i < PER_SIDE; i++) {
        var l = document.createElement('span');
        l.className = 'lantern';
        l.style.cssText =
          '--x:' + rand(4, 60).toFixed(1) + '%;' +
          '--s:' + rand(.8, 1.45).toFixed(2) + ';' +
          '--o:' + rand(.8, 1).toFixed(2) + ';' +
          '--d:' + (d + rand(-1.5, 1.5)).toFixed(1) + 's;' +
          '--delay:' + (-(i + rand(0, .5)) * d / PER_SIDE).toFixed(1) + 's;' +
          '--sw:' + rand(3.5, 6.5).toFixed(1) + 's;' +
          '--sx:' + rand(6, 14).toFixed(0) + 'px;' +
          '--y:' + rand(6, 84).toFixed(0) + 'vh;';
        l.innerHTML = '<span class="lantern-sway"><i class="lt-cap top"></i><span class="lantern-body"></span><i class="lt-cap bottom"></i><i class="lt-tassel"></i></span>';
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
  }

  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 150); });
  layout();
})();
