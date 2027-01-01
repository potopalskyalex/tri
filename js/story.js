// Стартова tri: історія «Шлях знака». Сторінка гортається, великий знак стоїть на місці
// і на кожному розділі перетікає в інший. На першому екрані знаки міняються самі,
// а в останньому розділі камера відʼїжджає і показує весь каталог.
(function () {
  "use strict";
  var root = document.documentElement, canvas = document.querySelector(".film"), ctx = canvas.getContext("2d"), toggle = document.querySelector(".play");
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches, HOLD = 1.6, FLOW = Morph.FLOW, FIT = Morph.FIT;
  var SPLIT = Morph.SPLIT, slow = 0, bg, ink, S, ox, oy, dpr, cur = 0, next = -1, p = 0, wait = 0, last = 0, busy = false, auto = !still, step = 0, zoom = 0, marks = [], baked = {};
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function unit(c) { c.setTransform(S * dpr, 0, 0, S * dpr, ox * dpr, oy * dpr); }

  /* ---------- Суцільний знак ---------- */
  function sprite(i) {
    if (baked[i]) return baked[i]; var c = document.createElement("canvas"), g = c.getContext("2d"), m = marks[i]; c.width = canvas.width; c.height = canvas.height; unit(g);
    g.drawImage(m.im, m.x, m.y, m.k, m.k); g.globalCompositeOperation = "source-in"; g.fillStyle = ink; g.fillRect(-3000, -3000, 7000, 7000); return (baked[i] = c);
  }
  function solid(i, alpha) { if (alpha <= 0) return; ctx.save(); ctx.globalAlpha = clamp(alpha); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(sprite(i), 0, 0); ctx.restore(); }

  function flow(p, a, b) {
    var f = Morph.render(canvas.width, canvas.height, marks[a], marks[b], p, S * dpr, ox * dpr, oy * dpr, ink, bg, SPLIT);
    if (!f) { solid(a, 1 - p / FLOW); solid(b, p / FLOW); return; }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(f, 0, 0); ctx.restore();
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, canvas.width, canvas.height); if (!marks.length) return; unit(ctx);
    if (next >= 0) flow(p, cur, next); else if (zoom > 0) wall(); else solid(cur, 1);
  }

  // Увесь каталог рівними рядами. Знак, що стояв, стає на своє місце посередині.
  function wall() {
    var total = marks.length, cols = Math.ceil(Math.sqrt(total)), rows = [], left = total, i, r, c; // 14 знаків: 3, 4, 4, 3
    for (r = Math.ceil(total / cols); r > 0; r--) rows.push(Math.ceil(left / r)), left -= rows[rows.length - 1];
    rows.sort(function (a, b) { return a - b; }); rows = rows.filter(function (_, k) { return k % 2 === 0; }).concat(rows.filter(function (_, k) { return k % 2; }).reverse());
    var size = 1000 / Math.max(cols, rows.length), cells = [], mid = Math.floor((rows.length - 1) / 2), home = 0;
    for (r = 0; r < rows.length; r++) for (c = 0; c < rows[r]; c++) { if (r === mid && c === Math.floor((rows[r] - 1) / 2)) home = cells.length; cells.push([500 + (c - (rows[r] - 1) / 2) * size, 500 + (r - (rows.length - 1) / 2) * size]); }
    var unitScale = size * 0.78 / FIT, far = 1 / unitScale, e = zoom * zoom * (3 - 2 * zoom), q = Math.pow(far, 1 - e), f = cells[home], back = (far - q) / (far - 1), n = 0;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingQuality = "high";
    for (i = 0; i < total; i++) {
      var own = i === cur, cell = own ? f : cells[n === home ? ++n : n]; if (!own) n++;
      var X = q * (cell[0] - f[0]) + 500 + (f[0] - 500) * back, Y = q * (cell[1] - f[1]) + 500 + (f[1] - 500) * back, k = q * unitScale, u = S * dpr;
      ctx.globalAlpha = own ? 1 : clamp((zoom - 0.25) / 0.5); if (ctx.globalAlpha > 0) ctx.drawImage(sprite(i), (X - 500 * k + ox / S * (1 - k)) * u, (Y - 500 * k + oy / S * (1 - k)) * u, canvas.width * k, canvas.height * k);
    }
    ctx.restore();
  }

  /* ---------- Історія ---------- */
  var path = document.querySelector(".path"), parts = [].slice.call(path.querySelectorAll("article"));
  function wanted() { // який знак має стояти зараз
    if (step > 0) return step < marks.length ? step : cur;
    return auto && wait >= HOLD && marks.length > 1 ? (cur + 1) % marks.length : step === 0 && !auto && cur >= marks.length ? 0 : cur;
  }
  function atWall() { return step === parts.length - 1 && next < 0 && wanted() === cur; }
  function onScroll() {
    var r = path.getBoundingClientRect(), i = Math.max(0, Math.min(parts.length - 1, Math.floor(-r.top / (r.height - innerHeight) * parts.length)));
    if (i !== step || !parts[i].classList.contains("is-on")) { step = i; wait = 0; parts.forEach(function (e, k) { e.className = k === i ? "is-on" : k < i ? "is-past" : ""; }); }
    wake();
  }
  function wake() { if (!busy && marks.length) { busy = true; last = performance.now(); requestAnimationFrame(tick); } }
  function tick(now) {
    var dt = Math.max(0, Math.min(0.1, (now - last) / 1000)), w; last = now; w = wanted();
    var open = atWall();
    if (still) zoom = open ? 1 : 0; else zoom = clamp(zoom + dt * (open ? 1 / 1.3 : -1 / 0.5));
    if (next < 0 && w !== cur && zoom === 0) { if (still) cur = w; else { next = w; p = 0; } }
    if (next >= 0 && SPLIT) { slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 1); if (slow > 12) SPLIT = 0; } // повільний пристрій: лишаємо просте перетікання
    if (next >= 0) { p += dt * (step > 0 && w !== next ? 2.5 : 1); if (p >= FLOW) { cur = next; next = -1; p = 0; wait = 0; } } // гортають швидко: доганяємо
    else if (step === 0) wait += dt;
    draw(); if (next >= 0 || wanted() !== cur || (atWall() ? zoom < 1 : zoom > 0) || (step === 0 && auto)) requestAnimationFrame(tick); else busy = false;
  }

  /* ---------- Керування ---------- */
  function theme() { ink = getComputedStyle(root).getPropertyValue("--ink").trim(); bg = getComputedStyle(root).getPropertyValue("--bg").trim(); baked = {}; if (!busy) draw(); }
  function resize() {
    var r = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    S = Math.min(r.width, r.height) / 1000; ox = (r.width - 1000 * S) / 2; oy = (r.height - 1000 * S) / 2; baked = {}; if (!busy) draw();
  }
  function label() { toggle.setAttribute("aria-label", auto ? "Зупинити анімацію" : "Увімкнути анімацію"); toggle.classList.toggle("paused", !auto); }
  toggle.addEventListener("click", function () { auto = !auto; still = false; wait = HOLD; label(); wake(); });
  addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", function () { resize(); onScroll(); });
  new MutationObserver(theme).observe(root, { attributeFilter: ["data-theme"] });
  window.znak = { state: function () { return { split: SPLIT, step: step, zoom: zoom, cur: cur, next: next, busy: busy, marks: marks.length }; } }; // для перевірки
  label(); theme(); resize(); onScroll();
  JSON.parse(canvas.dataset.signs).reduce(function (chain, u) { // по одному, щоб перший знак зʼявився одразу
    return chain.then(function () { return fetch(u); }).then(function (r) { return r.text(); }).then(Morph.prepare).then(function (m) { marks.push(m); if (!busy) draw(); wake(); return new Promise(function (ok) { setTimeout(ok, 0); }); }).catch(function () {}); // знак, що не завантажився, пропускаємо
  }, Promise.resolve());
})();
