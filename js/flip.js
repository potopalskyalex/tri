// Сторінка тризуба: стрілки, клавіші й свайп змінюють тризуб на місці, і знак перетікає в наступний.
// Якщо щось не вдалося (немає WebGL, сторінка не завантажилася), браузер просто переходить за посиланням.
(function () {
  "use strict";
  var root = document.documentElement, main = document.querySelector(".detail");
  if (!main || !window.Morph || !Morph.ready || !window.fetch || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var SPEED = 1.3, BOX = 1000 + 2 * Morph.PAD, pages = {}, running = null, queued = null, token = 0, split = Morph.SPLIT, slow = 0;

  function art(el) { return el.querySelector(".detail-artwork.artwork-mask"); }
  function sign(el) { // знак зі сторінки, готовий до перетікання
    var a = art(el), url = a && /url\(["']?([^"')]+)/.exec(a.style.maskImage || a.style.webkitMaskImage);
    if (!url) return Promise.reject(new Error("no sign"));
    return fetch(new URL(url[1], location.href)).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) { return Morph.prepare(t, true); });
  }
  function page(url) {
    if (!pages[url]) {
      pages[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) {
        var doc = new DOMParser().parseFromString(t, "text/html"), el = doc.querySelector(".detail");
        return sign(el).then(function (m) { return { main: el, title: doc.title, mark: m }; });
      });
      pages[url].catch(function () { delete pages[url]; });
    }
    return pages[url];
  }
  function near() { [main.dataset.next, main.dataset.prev].forEach(function (u) { page(new URL(u, location.href).href).catch(function () {}); }); } // сусідні готуємо наперед

  function go(href, back) {
    var url = new URL(href, location.href).href, mine = ++token;
    if (running) { queued = [url, back]; running.fast = true; return; } // гортають швидко: доганяємо
    Promise.all([page(here), page(url)]).then(function (r) { if (mine === token) flip(r[0], r[1], url, back); }, function () { if (mine === token) { if (back) location.reload(); else location.href = url; } });
  }

  function flip(from, to, url, back) {
    var old = art(main).getBoundingClientRect(), card = main.querySelector(".detail-card"), fresh = document.importNode(to.main.querySelector(".detail-card"), true);
    if (!back) history.pushState(null, "", url);
    here = url; document.title = to.title; card.replaceChildren.apply(card, [].slice.call(fresh.childNodes));
    ["prev", "next"].forEach(function (k) { main.dataset[k] = to.main.dataset[k]; main.querySelector(".nav-" + k).setAttribute("href", to.main.querySelector(".nav-" + k).getAttribute("href")); });
    if (!back) scrollTo({ top: 0, behavior: "instant" });
    [].forEach.call(card.children, function (e) { if (!e.contains(art(main))) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: "ease-out" }); });

    var mask = art(main), now = mask.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), size = now.width, film = document.createElement("canvas"), ctx = film.getContext("2d");
    var dx = old.left - now.left, dy = old.top - now.top, css = getComputedStyle(root), ink = css.getPropertyValue("--art").trim(), bg = css.getPropertyValue("--bg").trim();
    film.className = "flip"; film.setAttribute("aria-hidden", "true"); film.width = film.height = Math.round(size * BOX / 1000 * dpr); film.style.width = film.style.height = size * BOX / 1000 + "px";
    mask.parentNode.append(film); mask.style.visibility = "hidden";
    var scale = film.width / BOX, run = running = { fast: false }, p = 0, last = performance.now();
    function frame(t) {
      var dt = Math.max(0, Math.min(0.1, (t - last) / 1000)), e, f; last = t; p += dt * SPEED * (run.fast ? 2.5 : 1);
      if (split) { slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 1); if (slow > 12) split = 0; } // повільний пристрій: без аберації
      f = p < Morph.FLOW && Morph.render(film.width, film.height, from.mark, to.mark, p, scale, Morph.PAD * scale, Morph.PAD * scale, ink, bg, split);
      if (!f) { film.remove(); mask.style.visibility = ""; running = null; near(); if (queued) { var q = queued; queued = null; go(q[0], q[1]); } return; }
      e = 1 - Math.pow(1 - p / Morph.FLOW, 3); ctx.clearRect(0, 0, film.width, film.height); ctx.drawImage(f, 0, 0);
      film.style.transform = "translate(-50%,-50%) translate(" + dx * (1 - e) + "px," + dy * (1 - e) + "px)"; requestAnimationFrame(frame);
    }
    frame(last);
  }

  var here = location.href.split("#")[0];
  pages[here] = sign(main).then(function (m) { return { main: main.cloneNode(true), title: document.title, mark: m }; }); pages[here].catch(function () {});
  main.querySelector(".detail-card").setAttribute("aria-live", "polite");
  main.addEventListener("click", function (e) {
    var a = e.target.closest(".nav-arrow"); if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); go(a.href);
  });
  addEventListener("popstate", function () { if (location.href.split("#")[0] !== here) go(location.href.split("#")[0], true); });
  window.flipTo = go; // для клавіш і свайпу в main.js
  if (document.readyState === "complete") near(); else addEventListener("load", near);
})();
