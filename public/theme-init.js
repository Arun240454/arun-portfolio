// Tiny render-blocking script (external file → CSP-safe) that applies the saved theme before first paint,
// so visitors who chose "daylight" never see a dark flash.
(function () {
  var d = document.documentElement;
  try {
    var t = localStorage.getItem('sw-theme');
    if (t === 'light' || t === 'dark') d.setAttribute('data-theme', t);
  } catch (e) {
    /* storage blocked — stay on the dark default */
  }
  d.classList.add('js');
})();
