/* Page transitions (see site-v14.css). Loaded in <head>, before the
   page first paints, so it can tell a view-transition arrival apart from
   a plain load. */
(function () {
  var root = document.documentElement;

  // No transition while motion is off.
  window.addEventListener('pageswap', function (e) { if (e.viewTransition && motion.calm) e.viewTransition.skipTransition(); });

  // Arrived via a cross-document view transition: the CSS ::view-transition
  // animation does the rise, so skip the plain on-load one.
  window.addEventListener('pagereveal', function (e) {
    if (e.viewTransition) root.classList.add('pt-vt');
  });

  // Back/forward cache restores the page as it was when we left: undo the fade.
  window.addEventListener('pageshow', function () { root.classList.remove('pt-leaving'); });

  // Browsers that do cross-document view transitions need nothing more.
  if ('onpagereveal' in window) return;

  // Others: fade the content up, then follow the link.
  document.addEventListener('click', function (e) {
    if (motion.calm || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download')) return;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search) return;  // same page / #anchor
    e.preventDefault();
    root.classList.add('pt-leaving');
    setTimeout(function () { location.href = url.href; }, 180);
  });
})();
