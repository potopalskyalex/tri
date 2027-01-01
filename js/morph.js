// Перетікання одного знака в інший з хроматичною аберацією. Спільне для стартової (story.js) і сторінок тризубів (flip.js).
(function () {
  "use strict";
  var M = 700, FIT = 880, SD = 600, PAD = 120;

  /* ---------- Підготовка знака ---------- */
  function prepare(text, whole) { // whole: знак лишається на своєму місці в полотні, без підгонки розміру
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = no; im.src = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" })); }).then(function (im) {
      if (whole) { var w = { im: im, k: 1000, x: 0, y: 0 }; w.field = field(w); return w; }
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
  function upload(m) { gl.activeTexture(gl.TEXTURE0); m.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, m.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, SD, SD, 0, gl.RED, gl.FLOAT, m.field); [[10241, 9729], [10240, 9729], [10242, 33071], [10243, 33071]].forEach(function (e) { gl.texParameteri(gl.TEXTURE_2D, e[0], e[1]); }); }
  // Кадр перетікання: p від 0 до FLOW, scale – пікселів полотна на одиницю знака (1000 на весь знак), x і y – де його кут.
  // Повертає полотно з кадром або null, якщо WebGL немає.
  function render(w, h, a, b, p, scale, x, y, ink, bg, split) {
    if (!gl || gl.isContextLost()) return null;
    if (!a.tex) upload(a); if (!b.tex) upload(b);
    if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; }
    gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.tex);
    gl.uniform1i(loc.fA, 0); gl.uniform1i(loc.fB, 1); gl.uniform1f(loc.T, p); gl.uniform1f(loc.px, 1 / scale); gl.uniform1f(loc.H, h); gl.uniform2f(loc.org, x, y);
    [["ink", ink], ["bg", bg]].forEach(function (c) { gl.uniform3fv(loc[c[0]], [1, 3, 5].map(function (i) { return parseInt(c[1].substr(i, 2), 16) / 255; })); });
    gl.uniform1f(loc.K, split); gl.drawArrays(gl.TRIANGLES, 0, 3); return glc;
  }

  try { glInit(); } catch (e) { gl = null; } // без шейдера знаки просто змінюють один одного
  window.Morph = { FLOW: 1.5, FIT: FIT, PAD: PAD, SPLIT: 30, ready: !!gl, prepare: prepare, render: render };
})();
