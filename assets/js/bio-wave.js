/* Home page: let the bio's lines start and end in gently wandering places,
   like the text in a picture book, instead of one straight left edge.
   Two invisible floats with wavy shape-outside edges sit on either side of
   the paragraphs; the text flows between them, so it rewraps on its own.
   All styling is set here. */
(function () {
  var bio = document.querySelector('.home-text .bio');
  if (!bio || !('shapeOutside' in document.documentElement.style)) return;
  var left = document.createElement('div'), right = document.createElement('div');
  [left, right].forEach(function (d, i) {
    d.setAttribute('aria-hidden', 'true');
    d.style.cssText = 'float:' + (i ? 'right' : 'left') + ';pointer-events:none;';
    bio.insertBefore(d, bio.firstChild);
  });
  // Fixed waves (same on every visit): a slow swell plus a quicker ripple.
  function off(n, a, p1, p2) {
    var v = .5 + .28 * Math.sin(n * .9 + p1) + .22 * Math.sin(n * 2.3 + p2);
    return Math.max(0, a * v);
  }
  var lastW = 0;
  function shape() {
    var w = bio.clientWidth;
    if (!w || w === lastW) return;
    lastW = w;
    var p = bio.querySelector('p');
    var L = parseFloat(getComputedStyle(p).lineHeight) || 30;
    var fs = parseFloat(getComputedStyle(p).fontSize) || 17;
    // How far a line may wander in from each side: up to ~6em, and never
    // more than a sixth of the column, so text always spans its middle two
    // thirds.
    var A = Math.min(6 * fs, w / 6);
    var draw = function (H) {
      var n = Math.ceil(H / L) + 2, lp = [], rp = [];
      for (var k = 0; k <= n * 2; k++) {
        var y = k * L / 2, line = k / 2;
        lp.push(off(line, A, .3, 1.7).toFixed(1) + 'px ' + y.toFixed(1) + 'px');
        rp.push((A - off(line, A, 2.4, .2)).toFixed(1) + 'px ' + y.toFixed(1) + 'px');
      }
      var h = n * L;
      left.style.width = right.style.width = A + 'px';
      left.style.height = right.style.height = h + 'px';
      left.style.shapeOutside = 'polygon(0 0, ' + lp.join(', ') + ', 0 ' + h + 'px)';
      right.style.shapeOutside = 'polygon(' + A + 'px 0, ' + rp.join(', ') + ', ' + A + 'px ' + h + 'px)';
    };
    // The floats' height follows the text, which follows the floats: settle
    // it in two passes, then trim the floats to the text so nothing below moves.
    left.style.height = right.style.height = '0px';
    var textH = function () { var ps = bio.querySelectorAll('p'); return ps[ps.length - 1].getBoundingClientRect().bottom - ps[0].getBoundingClientRect().top; };
    draw(textH()); draw(textH());
    var h = Math.ceil(textH());
    left.style.height = right.style.height = h + 'px';
  }
  shape();
  var q = false;
  window.addEventListener('resize', function () { if (q) return; q = true; requestAnimationFrame(function () { q = false; shape(); }); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = 0; shape(); });
})();
