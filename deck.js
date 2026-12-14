/* Home photo deck: a looping slideshow drawn as a hand of cards.
   The front card is upright, the next two fan out behind it. Every few
   seconds the front card is dealt off and tucked in at the back.
   Click (or Enter/Space) deals the next one; hovering pauses it. */
(function () {
  var deck = document.getElementById('deck');
  if (!deck) return;
  var cards = Array.prototype.slice.call(deck.querySelectorAll('.card'));
  if (cards.length < 2) return;

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DELAY = 3800, OUT_MS = 650;
  var order = cards.map(function (_, i) { return i; });
  var busy = false, timer = null, paused = false;

  function layout() {
    order.forEach(function (cardIndex, pos) {
      var c = cards[cardIndex];
      c.setAttribute('data-pos', pos < 3 ? String(pos) : 'back');
      c.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true');
    });
  }

  function next() {
    if (busy) return;
    busy = true;
    var front = cards[order[0]];
    front.setAttribute('data-pos', 'out');
    // Everyone else moves up one place while the front card flies off.
    order.push(order.shift());
    fetchAhead();
    order.forEach(function (cardIndex, pos) {
      if (pos === order.length - 1) return;
      var c = cards[cardIndex];
      c.setAttribute('data-pos', pos < 3 ? String(pos) : 'back');
      c.setAttribute('aria-hidden', pos === 0 ? 'false' : 'true');
    });
    setTimeout(function () {
      // Snap the dealt card to the back without animating the return.
      front.classList.add('no-anim');
      front.setAttribute('data-pos', 'back');
      front.setAttribute('aria-hidden', 'true');
      void front.offsetWidth;
      front.classList.remove('no-anim');
      busy = false;
    }, reduce ? 0 : OUT_MS);
  }

  function schedule() {
    clearTimeout(timer);
    if (reduce || paused) return;
    timer = setTimeout(function () { next(); schedule(); }, DELAY);
  }

  deck.tabIndex = 0;
  deck.addEventListener('click', function () { next(); schedule(); });
  deck.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); schedule(); }
  });
  deck.addEventListener('mouseenter', function () { paused = true; clearTimeout(timer); });
  deck.addEventListener('mouseleave', function () { paused = false; schedule(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearTimeout(timer); else schedule();
  });

  // Photos after the first wait in data-src until they are about to be seen:
  // the two fanned out behind the front card, plus the next one to come up.
  // On slow wifi this keeps the first load to what's on screen.
  var AHEAD = 4;
  function fetchCard(c) {
    var src = c.getAttribute('data-src');
    if (!src) return;
    var set = c.getAttribute('data-srcset');
    if (set) c.srcset = set;
    c.src = src;
    c.removeAttribute('data-src');
    c.removeAttribute('data-srcset');
  }
  function fetchAhead() {
    for (var i = 0; i < AHEAD && i < order.length; i++) fetchCard(cards[order[i]]);
  }

  layout();
  // Let the front photo and the page finish first, then fetch the next few.
  if (document.readyState === 'complete') fetchAhead();
  else window.addEventListener('load', fetchAhead);
  deck.classList.add('is-ready');
  schedule();
})();
