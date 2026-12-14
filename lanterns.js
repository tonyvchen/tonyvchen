/* Floating lanterns in the empty side margins on desktop.
   ~10 small CSS elements, no images. Skipped on narrow screens,
   when the visitor asks to save data, and on very low-memory devices. */
(function () {
  var MIN_MARGIN = 80;      // px of free space a side needs before lanterns show
  var PER_SIDE = 5;
  try {
    if (navigator.connection && navigator.connection.saveData) return;
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return;
  } catch (e) {}

  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var sides = null;

  // Same layout every load is fine, but a little variety looks more natural.
  function rand(a, b) { return a + Math.random() * (b - a); }

  function build() {
    sides = ['left', 'right'].map(function (name) {
      var side = document.createElement('div');
      side.className = 'lantern-side ' + name + (still ? ' lanterns-still' : '');
      side.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < PER_SIDE; i++) {
        var d = rand(26, 42);
        var l = document.createElement('span');
        l.className = 'lantern';
        l.style.cssText =
          '--x:' + rand(12, 72).toFixed(1) + '%;' +
          '--s:' + rand(.7, 1.35).toFixed(2) + ';' +
          '--o:' + rand(.75, 1).toFixed(2) + ';' +
          '--d:' + d.toFixed(1) + 's;' +
          // Negative delays start each lantern part-way up so the sky is never empty.
          '--delay:' + (-(i / PER_SIDE) * d - rand(0, 4)).toFixed(1) + 's;' +
          '--sw:' + rand(3.5, 6.5).toFixed(1) + 's;' +
          '--sx:' + rand(6, 16).toFixed(0) + 'px;' +
          '--y:' + rand(8, 82).toFixed(0) + 'vh;';
        l.innerHTML = '<span class="lantern-sway"><span class="lantern-body"></span></span>';
        side.appendChild(l);
      }
      document.body.appendChild(side);
      return side;
    });
  }

  function layout() {
    var main = document.querySelector('main');
    if (!main) return;
    // Free space = everything outside main's content box, less a small gap.
    var r = main.getBoundingClientRect(), cs = getComputedStyle(main), GAP = 16;
    var left = Math.floor(r.left + parseFloat(cs.paddingLeft) - GAP);
    var right = Math.floor(document.documentElement.clientWidth - r.right + parseFloat(cs.paddingRight) - GAP);
    var show = Math.min(left, right) >= MIN_MARGIN;
    if (show && !sides) build();
    if (!sides) return;
    sides[0].style.width = left + 'px';
    sides[1].style.width = right + 'px';
    sides[0].hidden = sides[1].hidden = !show;
  }

  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(layout, 150); });
  layout();
})();
