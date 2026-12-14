/* Projects page: open each card's details in a <dialog>.
   The URL hash follows the open project (/projects#telescope), so a
   project can be linked to directly. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  if (typeof HTMLDialogElement !== 'function') return;  // old browsers: #id fallback

  var body = document.body;
  var opener = null;

  function byId(id) {
    var d = id && document.getElementById(id);
    return d && d.classList.contains('pmodal') ? d : null;
  }

  function open(d, fromHash) {
    if (!d || d.open) return;
    opener = document.activeElement;
    d.showModal();
    body.classList.add('pmodal-lock');
    d.scrollTop = 0;
    if (!fromHash) history.replaceState(null, '', '#' + d.id);
  }

  function clearHash() {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  }

  document.querySelectorAll('.pmodal').forEach(function (d) {
    d.querySelector('.pmodal-close').addEventListener('click', function () { d.close(); });
    // A click on the backdrop lands on the dialog element itself.
    d.addEventListener('click', function (e) {
      if (e.target !== d) return;
      var r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    });
    d.addEventListener('close', function () {
      body.classList.remove('pmodal-lock');
      clearHash();
      if (opener && opener.focus) opener.focus();
    });
  });

  document.querySelectorAll('.pcard').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      open(byId(a.getAttribute('data-project')));
    });
  });

  open(byId(location.hash.slice(1)), true);
  window.addEventListener('hashchange', function () { open(byId(location.hash.slice(1)), true); });
})();
