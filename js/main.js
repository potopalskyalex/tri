(function () {
  "use strict";

  var detail = document.querySelector(".detail");
  if (!detail) return;

  function go(url) {
    if (!url || url === "#") return;
    if (window.flipTo) window.flipTo(url); // знак перетікає в наступний, див. flip.js
    else window.location.href = url;
  }

  // Keyboard navigation
  window.addEventListener("keydown", function (e) {
    // Leave browser shortcuts such as Alt+Left (back) alone
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "ArrowLeft") go(detail.dataset.prev);
    if (e.key === "ArrowRight") go(detail.dataset.next);
  });

  // Swipe navigation (touch)
  var startX = null;
  var startY = null;
  var THRESHOLD = 50;

  detail.addEventListener(
    "touchstart",
    function (e) {
      var t = e.changedTouches[0];
      startX = t.clientX;
      startY = t.clientY;
    },
    { passive: true }
  );

  detail.addEventListener(
    "touchend",
    function (e) {
      if (startX === null) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      startX = null;

      if (Math.abs(dx) < THRESHOLD || Math.abs(dx) < Math.abs(dy)) return;

      if (dx < 0) {
        go(detail.dataset.next); // swipe left -> next
      } else {
        go(detail.dataset.prev); // swipe right -> prev
      }
    },
    { passive: true }
  );
})();
