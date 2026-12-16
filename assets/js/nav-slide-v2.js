/* Floating nav hover highlight (styles in site-extras-v2.css): one soft
   tile that glides to whichever link you point at or tab to, and fades
   out when you leave the bar. */
(function () {
  var nav = document.querySelector('.nav-links');
  if (!nav) return;
  var links = [].slice.call(nav.querySelectorAll('a'));
  var bar = document.createElement('span');
  bar.className = 'nav-bar instant';
  bar.setAttribute('aria-hidden', 'true');
  nav.appendChild(bar);
  var shown = false;

  function moveTo(a) {
    var r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
    // First appearance: jump into place and fade in; after that, glide.
    if (!shown) bar.classList.add('instant');
    bar.style.width = r.width + 'px';
    bar.style.height = r.height + 'px';
    bar.style.transform = 'translate(' + (r.left - n.left) + 'px,' + (r.top - n.top) + 'px)';
    bar.style.opacity = '1';
    if (!shown) { void bar.offsetWidth; bar.classList.remove('instant'); }
    shown = true;
  }
  function hide() { bar.style.opacity = '0'; shown = false; }

  links.forEach(function (a) {
    a.addEventListener('mouseenter', function () { moveTo(a); });
    a.addEventListener('focus', function () { moveTo(a); });
  });
  nav.addEventListener('mouseleave', hide);
  nav.addEventListener('focusout', function (e) { if (!nav.contains(e.relatedTarget)) hide(); });
})();
