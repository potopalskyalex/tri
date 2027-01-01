// Стартова tri: історія «Шлях знака». Сторінка гортається, великий знак стоїть на місці
// і на кожному розділі перетікає в інший. На першому екрані знаки міняються самі,
// а в останньому розділі камера відʼїжджає і показує весь каталог.
(function () {
  "use strict";
  var root = document.documentElement, canvas = document.querySelector(".film"), ctx = canvas.getContext("2d"), toggle = document.querySelector(".play");
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches, HOLD = 1.6, FLOW = 1.5, M = 700, FIT = 880, SD = 600, PAD = 120;
  var SPLIT = 30, slow = 0, bg, ink, S, ox, oy, dpr, cur = 0, next = -1, p = 0, wait = 0, last = 0, busy = false, auto = !still, step = 0, zoom = 0, marks = [], baked = {};
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function unit(c) { c.setTransform(S * dpr, 0, 0, S * dpr, ox * dpr, oy * dpr); }

  /* ---------- Підготовка знака ---------- */
  function prepare(text) {
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })); }).then(function (im) {
      var c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), x, y; c.width = c.height = M; g.drawImage(im, 0, 0, M, M);
      var d = g.getImageData(0, 0, M, M).data, x0 = M, x1 = 0, y0 = M, y1 = 0;
      function full(px, py) { px = Math.round(px); py = Math.round(py); return px >= 0 && py >= 0 && px < M && py < M && d[(py * M + px) * 4 + 3] > 127; }
      for (y = 0; y < M; y++) for (x = 0; x < M; x++) if (full(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      var k = Math.min(FIT / (y1 - y0), FIT / (x1 - x0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, m = { im: im, k: k * M, x: 500 - cx * k, y: 500 - cy * k };
      m.field = field(m); return m;
    });
  }
  // Відстань до краю знака, потрібна для перетікання
  function field(m) {
    var c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }), z = SD / (1000 + 2 * PAD), i, L = SD * SD; c.width = c.height = SD;
    g.drawImage(m.im, (m.x + PAD) * z, (m.y + PAD) * z, m.k * z, m.k * z); var d = g.getImageData(0, 0, SD, SD).data, o = new Float64Array(L), e = new Float64Array(L), r = new Float32Array(L);
    for (i = 0; i < L; i++) { var a = d[i * 4 + 3] / 255, w = 0.5 - a; o[i] = a === 0 ? 1e20 : w > 0 ? w * w : 0; e[i] = a === 1 ? 1e20 : w < 0 ? w * w : 0; }
    edt(o); edt(e); for (i = 0; i < L; i++) r[i] = (Math.sqrt(o[i]) - Math.sqrt(e[i])) / z; return r;
  }
  function edt(f) {
    var v = new Uint16Array(SD), z = new Float64Array(SD + 1), g = new Float64Array(SD), pass, i;
    for (pass = 0; pass < 2; pass++) for (i = 0; i < SD; i++) {
      var off = pass ? i * SD : i, st = pass ? 1 : SD, k = 0, q, s, r; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (q = 0; q < SD; q++) g[q] = f[off + q * st];
      for (q = 1; q < SD; q++) { do { r = v[k]; s = (g[q] - g[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
      for (q = 0, k = 0; q < SD; q++) { while (z[k + 1] < q) k++; r = v[k]; f[off + q * st] = g[r] + (q - r) * (q - r); }
    }
  }

  /* ---------- Суцільний знак ---------- */
  function sprite(i) {
    if (baked[i]) return baked[i]; var c = document.createElement("canvas"), g = c.getContext("2d"), m = marks[i]; c.width = canvas.width; c.height = canvas.height; unit(g);
    g.drawImage(m.im, m.x, m.y, m.k, m.k); g.globalCompositeOperation = "source-in"; g.fillStyle = ink; g.fillRect(-3000, -3000, 7000, 7000); return (baked[i] = c);
  }
  function solid(i, alpha) { if (alpha <= 0) return; ctx.save(); ctx.globalAlpha = clamp(alpha); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(sprite(i), 0, 0); ctx.restore(); }

  /* ---------- Перетікання (WebGL) ---------- */
  var glc = document.createElement("canvas"), gl = glc.getContext("webgl2", { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }), prog, loc = {};
  function glInit() {
    if (!gl) return; prog = gl.createProgram();
    [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}"], [gl.FRAGMENT_SHADER, `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D fA,fB; uniform float T,px,H; uniform vec2 org; uniform vec3 ink,bg; uniform float K; out vec4 o;
float sd(sampler2D f,vec2 p){vec2 q=clamp(p,vec2(-110.),vec2(1110.));return textureLod(f,(q+120.)/1240.,0.).r+length(p-q);}
float ease(float x){x=clamp(x,0.,1.);return x*x*x*(x*(x*6.-15.)+10.);}
float shape(vec2 p,float u,float m){
 float R=72.*m,w=0.,d=0.;
 if(R<.5) return mix(sd(fA,p),sd(fB,p),u);
 for(int i=0;i<48;i++){float k=sqrt((float(i)+.5)/48.),a=float(i)*2.39996,g=exp(-2.*k*k);vec2 q=p+R*k*vec2(cos(a),sin(a));d+=g*mix(sd(fA,q),sd(fB,q),u);w+=g;}
 return d/w-5.*m;
}
float cover(float d){return clamp(.5-d/max(fwidth(d),px*.25),0.,1.);}
void main(){
 vec2 p=(vec2(gl_FragCoord.x,H-gl_FragCoord.y)-org)*px;
 float u=ease((T-.3*clamp(p.y/1000.,0.,1.))/1.2),m=4.*u*(1.-u);
 // Аберація: канали розходяться від центру, як у лінзі. У спокої зсуву немає, знак чистий.
 vec2 off=(p-500.)/500.*K*m;
 float d=shape(p,u,m),a=cover(d),L=length(off);
 if(L<px*.5||abs(d)>L*2.+40.){o=vec4(ink*a,a);return;}
 float dr=shape(p-off,u,m),db=shape(p+off,u,m);
 // Край кожного каналу тим мʼякший, чим далі він зсунувся, тому виходить спектр, а не смуги.
 float soft=max(px,L*1.1),r=clamp(.5-dr/soft,0.,1.),b=clamp(.5-db/soft,0.,1.);
 float g=clamp(.5-d/max(px,L*.55),0.,1.),A=max(r,max(g,b)); vec3 c=vec3(r,g,b);
 o=vec4(clamp(bg*(A-c)+ink*c,0.,1.),A);
}`]].forEach(function (e) { var s = gl.createShader(e[0]); gl.shaderSource(s, e[1]); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); });
    gl.linkProgram(prog); gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
    ["fA", "fB", "T", "px", "H", "org", "ink", "bg", "K"].forEach(function (k) { loc[k] = gl.getUniformLocation(prog, k); });
  }
  function upload(m) { if (!gl) return; gl.activeTexture(gl.TEXTURE0); m.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, SD, SD, 0, gl.RED, gl.FLOAT, m.field); [[10241, 9729], [10240, 9729], [10242, 33071], [10243, 33071]].forEach(function (e) { gl.texParameteri(gl.TEXTURE_2D, e[0], e[1]); }); }
  function flow(p, a, b) {
    if (!gl) { solid(a, 1 - p / FLOW); solid(b, p / FLOW); return; }
    if (glc.width !== canvas.width || glc.height !== canvas.height) { glc.width = canvas.width; glc.height = canvas.height; }
    gl.viewport(0, 0, glc.width, glc.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, marks[a].tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, marks[b].tex);
    gl.uniform1i(loc.fA, 0); gl.uniform1i(loc.fB, 1); gl.uniform1f(loc.T, p); gl.uniform1f(loc.px, 1 / (S * dpr)); gl.uniform1f(loc.H, glc.height); gl.uniform2f(loc.org, ox * dpr, oy * dpr);
    [["ink", ink], ["bg", bg]].forEach(function (c) { gl.uniform3fv(loc[c[0]], [1, 3, 5].map(function (i) { return parseInt(c[1].substr(i, 2), 16) / 255; })); });
    gl.uniform1f(loc.K, SPLIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(glc, 0, 0); ctx.restore();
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
  try { glInit(); } catch (e) { gl = null; } // без шейдера знаки просто змінюють один одного
  label(); theme(); resize(); onScroll();
  JSON.parse(canvas.dataset.signs).reduce(function (chain, u) { // по одному, щоб перший знак зʼявився одразу
    return chain.then(function () { return fetch(u); }).then(function (r) { return r.text(); }).then(prepare).then(function (m) { upload(m); marks.push(m); if (!busy) draw(); wake(); return new Promise(function (ok) { setTimeout(ok, 0); }); }).catch(function () {}); // знак, що не завантажився, пропускаємо
  }, Promise.resolve());
})();
