// Підключати в <head> без defer: тема має стати на місце до першого кадру.
// Типову тему задає data-theme на <html>, вибір людини її перекриває.
// Вибір лежить у cookie для .bendband.net, щоб він діяв на всіх сайтах bendband.
(function () {
  "use strict";

  var root = document.documentElement;
  var saved = document.cookie.match(/(?:^|; )bb-theme=(dark|light)(?:;|$)/);
  if (saved) root.dataset.theme = saved[1];

  function save(theme) {
    var shared = /(^|\.)bendband\.net$/.test(location.hostname) ? "; Domain=bendband.net; Secure" : "";
    document.cookie = "bb-theme=" + theme + "; Path=/; Max-Age=31536000; SameSite=Lax" + shared;
  }

  document.addEventListener("DOMContentLoaded", function () {
    var button = document.querySelector(".theme");
    if (!button) return;
    function label() {
      var text = root.dataset.theme === "dark" ? "Увімкнути світлу тему" : "Увімкнути темну тему";
      button.setAttribute("aria-label", text);
      button.dataset.tip = text;
    }
    label();
    button.addEventListener("click", function () {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      save(root.dataset.theme);
      label();
    });
  });
})();
