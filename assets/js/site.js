/* Theme toggle. The no-flash script in each page's <head> has already
   set data-theme before paint; this only handles the button. */
(function () {
  var btn = document.getElementById('theme-toggle');
  if (!btn) return;

  function label() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.setAttribute('title', dark ? 'Light mode' : 'Dark mode');
  }

  label();

  btn.addEventListener('click', function () {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    // Only remember the theme if the visitor accepted cookies.
    try { if (localStorage.getItem('cookie-consent') === 'accepted') localStorage.setItem('theme', next); } catch (e) {}
    label();
  });

  // Follow the OS only while the visitor hasn't chosen for themselves.
  try {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (e) {
      if (localStorage.getItem('theme')) return;
      document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
      label();
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch (e) {}
})();

/* Cookie notice. Shown on the first visit until the visitor picks one.
   Accept: the theme choice is remembered between visits.
   Decline: nothing is stored except the answer itself. */
(function () {
  var KEY = 'cookie-consent';
  try { if (localStorage.getItem(KEY)) return; } catch (e) { return; }

  var bar = document.createElement('div');
  bar.className = 'cookie-bar';
  bar.setAttribute('role', 'dialog');
  bar.setAttribute('aria-label', 'Cookie preferences');
  bar.innerHTML =
    '<p>This site uses cookies and local storage to remember preferences like light or dark mode.</p>' +
    '<div class="cookie-actions">' +
      '<button type="button" class="cookie-decline">Decline</button>' +
      '<button type="button" class="cookie-accept">Accept</button>' +
    '</div>';

  function choose(value) {
    try {
      localStorage.setItem(KEY, value);
      if (value === 'declined') localStorage.removeItem('theme');
    } catch (e) {}
    bar.remove();
  }

  bar.querySelector('.cookie-accept').addEventListener('click', function () { choose('accepted'); });
  bar.querySelector('.cookie-decline').addEventListener('click', function () { choose('declined'); });
  document.body.appendChild(bar);
})();
