/* Fun page quick-access rail: highlight the section in view and
   scroll smoothly (unless the visitor prefers reduced motion). */
(function () {
  var links = Array.prototype.slice.call(document.querySelectorAll('.fun-rail ol a'));
  if (!links.length) return;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('.fun-rail a').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href').slice(1);
      var el = id === 'top' ? document.body : document.getElementById(id);
      if (!el) return;
      e.preventDefault();
      if (id === 'top') window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', id === 'top' ? location.pathname : '#' + id);
    });
  });

  var sections = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  function update() {
    // The current section is the last one whose top has passed a line
    // a third of the way down the viewport; at the very bottom, the last one.
    var line = window.innerHeight / 3, current = 0;
    sections.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= line) current = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = sections.length - 1;
    links.forEach(function (a, i) {
      if (i === current) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();

/* Spotify player: load it only once it's close to being on screen.
   Browsers' own lazy loading starts iframes far off screen, and earlier
   still on slow connections, so the player used to load with the page. */
(function () {
  var frames = Array.prototype.slice.call(document.querySelectorAll('iframe[data-src]'));
  if (!frames.length) return;
  function load(f) {
    if (!f.getAttribute('data-src')) return;
    f.src = f.getAttribute('data-src');
    f.removeAttribute('data-src');
  }
  if (!('IntersectionObserver' in window)) { frames.forEach(load); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { load(e.target); io.unobserve(e.target); }
    });
  }, { rootMargin: '100px 0px' });
  frames.forEach(function (f) { io.observe(f); });
})();
