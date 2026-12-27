/* The motion switch in the nav. Loaded first in <head>, so a page that should hold still never
   paints a moving frame. While motion is off, <html> has the class "calm" and motion.calm is true.
   Until the visitor picks, the system's "reduce motion" setting decides. */
(function () {
  var root = document.documentElement, system = matchMedia('(prefers-reduced-motion: reduce)'), watchers = [];
  function read(where) { try { return window[where].getItem('motion'); } catch (e) { return null; } }
  function write(where, v) { try { window[where].setItem('motion', v); } catch (e) {} }
  function accepted() { try { return localStorage.getItem('cookie-consent') === 'accepted'; } catch (e) { return false; } }

  var motion = window.motion = {
    calm: false,
    choice: null,  // 'on' or 'off' once the visitor has picked
    /* fn runs each time motion is turned on or off. */
    watch: function (fn) { watchers.push(fn); },
    /* The choice always lasts until the tab closes, or it would be lost on the next page.
       It is kept for later visits only if cookies were accepted. */
    toggle: function () {
      var v = motion.calm ? 'on' : 'off';
      write('sessionStorage', v);
      if (accepted()) write('localStorage', v);
      motion.choice = v;
      apply();
    }
  };
  function load() { motion.choice = read('sessionStorage') || read('localStorage') || motion.choice; apply(); }
  function apply() {
    var calm = motion.choice ? motion.choice === 'off' : system.matches;
    if (calm === motion.calm) return;
    motion.calm = calm;
    root.classList.toggle('calm', calm);
    watchers.forEach(function (fn) { fn(); });
  }
  load();
  system.addEventListener('change', apply);
  /* The Back button can restore a page from before the switch was used. */
  addEventListener('pageshow', function (e) { if (e.persisted) load(); });
})();
