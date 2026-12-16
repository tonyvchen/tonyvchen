/* Sliding underline for the top nav links (styles in site-extras.css).
   The line sits under the current page's link, glides to a link you point
   at, and returns when you move away. Going to another page, it starts
   where it was on the page you left and slides over, so it travels with
   you between pages. */
(function () {
  var nav = document.querySelector('.nav-links');
  if (!nav) return;
  var links = [].slice.call(nav.querySelectorAll('a'));
  var current = links.filter(function (a) { return a.getAttribute('aria-current') === 'page'; })[0];
  var bar = document.createElement('span');
  bar.className = 'nav-bar instant';
  bar.setAttribute('aria-hidden', 'true');
  nav.appendChild(bar);
  nav.classList.add('slide');
  var at = null;

  function moveTo(a, instant) {
    if (!a) { bar.style.opacity = '0'; at = null; return; }
    if (instant) bar.classList.add('instant');
    var r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
    var cs = getComputedStyle(a);
    // Same place and width as the old underline: under the link's whole box.
    bar.style.width = r.width + 'px';
    bar.style.transform = 'translate(' + (r.left - n.left) + 'px,' + (r.bottom - n.top - parseFloat(cs.borderBottomWidth)) + 'px)';
    bar.style.opacity = '1';
    at = a;
    if (instant) { void bar.offsetWidth; bar.classList.remove('instant'); }
  }

  // Start where the line was on the previous page, if we came from one.
  var from = null;
  try { from = sessionStorage.getItem('nav-bar-from'); sessionStorage.removeItem('nav-bar-from'); } catch (e) {}
  var start = links.filter(function (a) { return a.getAttribute('href') === from; })[0];
  moveTo(start || current, true);
  if (start && start !== current) {
    requestAnimationFrame(function () { requestAnimationFrame(function () { moveTo(current); }); });
  }

  links.forEach(function (a) {
    a.addEventListener('mouseenter', function () { moveTo(a); });
    a.addEventListener('focus', function () { moveTo(a); });
    a.addEventListener('click', function () {
      try { if (at) sessionStorage.setItem('nav-bar-from', at.getAttribute('href')); } catch (e) {}
    });
  });
  nav.addEventListener('mouseleave', function () { moveTo(current); });
  nav.addEventListener('focusout', function (e) { if (!nav.contains(e.relatedTarget)) moveTo(current); });

  // Keep it under the right link when the layout shifts (resize, fonts).
  var place = function () { moveTo(at || current, true); };
  window.addEventListener('resize', place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
  window.addEventListener('pageshow', place);
})();
