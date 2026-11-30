// Живая Земля на фоне: вид с орбиты, рисует видеокарта (WebGL2).
//
// Каждый пиксель — луч из камеры. Попал в шар — берём цвет из снимков NASA Blue Marble
// (поверхность, облака, ночные огни, маска воды) и освещаем. Прошёл рядом — свечение
// атмосферы над краем. Поверх — солнце, которое встаёт из-за края Земли.
// Планета медленно поворачивается под камерой: мы как будто летим на станции.
// Облака плывут чуть быстрее поверхности, лучи солнца слегка мерцают.
//
// Если WebGL2 нет, текстуры не загрузились или в системе включено «уменьшение движения»,
// остаётся неподвижная картинка bg-portrait.webp / bg-landscape.webp.
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = document.getElementById("scenePar");
  if (reduce || !host) return;
  const canvas = document.createElement("canvas");
  canvas.id = "earthGL";
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return;

  // Две постановки камеры: узкий экран телефона и широкий экран компьютера.
  // alt — высота над поверхностью в радиусах Земли, horizon — где край планеты по высоте кадра.
  const VIEWS = {
    narrow: { alt: 0.55, fovy: 64, horizon: 0.3 },
    wide: { alt: 0.22, fovy: 46, horizon: 0.42 },
  };
  const LAT0 = 33, LON0 = 52, AZ = 48; // над Каспием, взгляд на северо-восток через Казахстан
  const LIGHT_AZ = 62, FLARE_AZ = 7;
  const SPIN = 0.0022; // радиан в секунду: Земля уплывает под камерой навстречу горизонту

  const VS = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform vec3 uC, uF, uR, uU, uSun, uFlare, uAxis;
uniform float uRot, uTime, uPix;
uniform sampler2D uDay, uClouds, uNight, uWater;
out vec4 outColor;
const float PI = 3.14159265, TAU = 6.2831853;
vec3 rot(vec3 v, vec3 a, float ang){ float c = cos(ang), s = sin(ang); return v*c + cross(a, v)*s + a*dot(a, v)*(1.0 - c); }
vec4 tex(sampler2D t, vec2 uv, vec2 dx, vec2 dy){ return textureGrad(t, uv, dx, dy); }
void main(){
  vec2 ndc = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  vec3 d = normalize(uF + ndc.x * uR + ndc.y * uU);
  float b = dot(uC, d), c = dot(uC, uC) - 1.0;
  float m = sqrt(max(dot(uC, uC) - b*b, 0.0));
  // мягкий край планеты шириной в пиксель
  float cover = b < 0.0 ? clamp(0.5 - (m - 1.0) / uPix, 0.0, 1.0) : 0.0;
  vec3 col = vec3(0.0);
  {
    float t = -b - sqrt(max(b*b - c, 0.0));
    vec3 n = normalize(uC + t * d);
    vec3 q = rot(n, uAxis, -uRot); // точка на вращающейся планете
    vec2 uv = vec2(atan(q.y, q.x) / TAU + 0.5, 0.5 - asin(clamp(q.z, -1.0, 1.0)) / PI);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    if (abs(dx.x) > 0.5) dx.x -= sign(dx.x); // шов на 180-м меридиане
    if (abs(dy.x) > 0.5) dy.x -= sign(dy.x);
    vec3 dayc = tex(uDay, uv, dx, dy).rgb;
    dayc = pow(clamp((dayc - 0.03) * 1.25, 0.0, 1.0), vec3(1.05));
    float lum = (dayc.r + dayc.g + dayc.b) / 3.0;
    dayc = clamp(vec3(lum) + (dayc - lum) * 1.35, 0.0, 1.0);
    vec2 cuv = uv + vec2(uTime * 0.00012, 0.0); // облака плывут чуть быстрее поверхности
    float cl = tex(uClouds, cuv, dx, dy).r;
    vec3 lights = tex(uNight, uv, dx, dy).rgb;
    float wat = tex(uWater, uv, dx, dy).r;
    float ndl = dot(n, uSun);
    float dayk = smoothstep(0.0, 1.0, clamp((ndl + 0.08) / 0.30, 0.0, 1.0));
    float lit = pow(clamp(ndl, 0.0, 1.0), 0.7);
    vec3 surf = dayc * (0.015 + 0.95 * lit) + vec3(0.02, 0.10, 0.25) * wat * lit * 0.6;
    vec3 h = normalize(uSun - d);
    surf += pow(clamp(dot(n, h), 0.0, 1.0), 120.0) * wat * dayk * 1.6 * vec3(1.0, 0.85, 0.6);
    float clk = clamp((cl - 0.12) * 1.3, 0.0, 1.0);
    surf = surf * (1.0 - clk * 0.8) + (0.02 + 0.95 * lit) * vec3(1.0, 0.98, 0.96) * clk * 0.8;
    surf += clamp(lights * 1.1 - 0.1, 0.0, 1.0) * vec3(1.0, 0.78, 0.45) * (1.0 - dayk) * (1.0 - cl * 0.7);
    float mu = clamp(-dot(d, n), 0.0, 1.0);
    float haze = pow(1.0 - mu, 6.0);
    vec3 hazeCol = vec3(0.30, 0.55, 1.0) * (0.15 + 0.9 * clamp(ndl + 0.25, 0.0, 1.0));
    surf = surf * (1.0 - haze * 0.5) + hazeCol * haze * 0.7;
    col += surf * cover;
  }
  // атмосфера над краем
  float height = b < 0.0 ? m - 1.0 : length(uC) - 1.0;
  vec3 nc = normalize(uC + max(-b, 0.0) * d);
  float ndlc = dot(nc, uSun);
  float sunlit = clamp(ndlc + 0.35, 0.0, 1.2);
  float atm = exp(-max(height, 0.0) / 0.009) * (1.0 - cover);
  vec3 atmCol = vec3(0.22, 0.5, 1.0) * sunlit + vec3(0.03, 0.05, 0.14);
  vec3 warm = exp(-pow(ndlc - 0.02, 2.0) / 0.004) * vec3(1.0, 0.55, 0.2);
  col += atm * (atmCol * 1.2 + warm * 1.4);
  float rim = exp(-pow(height / 0.0022, 2.0)) * (1.0 - cover);
  col += rim * vec3(0.6, 0.8, 1.0) * clamp(sunlit, 0.15, 1.0) * 0.9;
  // солнце у края: ядро, ореол (слегка дышит) и лучи (слегка мерцают)
  float dd = dot(d, uFlare);
  float breathe = 0.9 + 0.1 * sin(uTime * 0.6);
  float core = exp((dd - 1.0) / 0.00035);
  float halo = (exp((dd - 1.0) / 0.006) * 0.55 + exp((dd - 1.0) / 0.04) * 0.10) * breathe;
  col += core * 3.2 * vec3(1.0, 0.96, 0.88) + halo * vec3(1.0, 0.72, 0.42);
  vec3 fr = normalize(cross(uFlare, uU)), fu = cross(fr, uFlare);
  float ang = atan(dot(d, fu), dot(d, fr));
  float shimmer = 0.85 + 0.15 * sin(uTime * 0.9 + ang * 5.0);
  float rays = (pow(abs(cos(ang * 3.0)), 220.0) + 0.45 * pow(abs(cos(ang * 3.0 + PI / 6.0)), 260.0)) * exp((dd - 1.0) / 0.0022) * 0.55 * shimmer;
  rays += pow(abs(cos(ang)), 900.0) * exp((dd - 1.0) / 0.03) * 0.35;
  col += rays * vec3(1.0, 0.9, 0.75);
  col += exp((dd - 1.0) / 0.03) * atm * 1.2 * vec3(1.0, 0.6, 0.25);
  col = 1.0 - exp(-col * 1.35);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 1.05));
    outColor = vec4(col, 1.0);
}`;

  // ---------- векторная математика ----------
  const V = {
    add: (a, b) => a.map((x, i) => x + b[i]), mul: (a, k) => a.map((x) => x * k),
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); },
  };
  const rad = (x) => (x * Math.PI) / 180;
  const unit = (lat, lon) => [Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat))];
  const rotv = (v, axis, deg) => { const a = rad(deg), c = Math.cos(a), s = Math.sin(a); return V.add(V.add(V.mul(v, c), V.mul(V.cross(axis, v), s)), V.mul(axis, V.dot(axis, v) * (1 - c))); };

  let cam = null;
  function camera(w, h, px = 0, py = 0) {
    const view = w / h >= 1 ? VIEWS.wide : VIEWS.narrow;
    const up0 = unit(LAT0, LON0), C = V.mul(up0, 1 + view.alt);
    const lon0 = rad(LON0), lat0 = rad(LAT0);
    const east = [-Math.sin(lon0), Math.cos(lon0), 0];
    const north = [-Math.sin(lat0) * Math.cos(lon0), -Math.sin(lat0) * Math.sin(lon0), Math.cos(lat0)];
    let horiz = V.add(V.mul(north, Math.cos(rad(AZ))), V.mul(east, Math.sin(rad(AZ))));
    const dip = Math.acos(1 / (1 + view.alt)), tanHalf = Math.tan(rad(view.fovy) / 2);
    const pitch = dip + Math.atan((0.5 - view.horizon) * 2 * tanHalf) + rad(py);
    const look = rotv(horiz, up0, px); // небольшой поворот за мышью
    const f = V.add(V.mul(look, Math.cos(pitch)), V.mul(up0, -Math.sin(pitch)));
    const r = V.norm(V.cross(f, up0)), u = V.cross(r, f);
    const sunH = rotv(horiz, up0, LIGHT_AZ);
    const sun = V.norm(V.add(V.mul(sunH, Math.cos(rad(8))), V.mul(up0, Math.sin(rad(8)))));
    const fh = rotv(horiz, up0, FLARE_AZ), fdip = dip - rad(0.25);
    const flare = V.norm(V.add(V.mul(fh, Math.cos(fdip)), V.mul(up0, -Math.sin(fdip))));
    const axis = V.norm(V.cross(horiz, up0)); // вращаем планету так, чтобы земля плыла к нам от горизонта
    return { C, f, R: V.mul(r, tanHalf * (w / h)), U: V.mul(u, tanHalf), sun, flare, axis, tanHalf, alt: view.alt };
  }

  // ---------- сборка шейдеров ----------
  function shader(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, "aPos"); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  } catch (e) { console.warn("Земля на WebGL не собралась, остаётся картинка:", e); return; }
  const U = {};
  for (const n of ["uSize", "uC", "uF", "uR", "uU", "uSun", "uFlare", "uAxis", "uRot", "uTime", "uPix", "uDay", "uClouds", "uNight", "uWater"]) U[n] = gl.getUniformLocation(prog, n);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  function loadTex(url, unit) {
    return new Promise((ok, fail) => {
      const img = new Image(); img.decoding = "async";
      img.onload = () => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        ok();
      };
      img.onerror = fail; img.src = url;
    });
  }

  let W = 0, H = 0, dpr = 1, rotation = 0, lastT = 0, lastDraw = 0, started = 0;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; } }, { passive: true });

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = host.clientWidth; H = host.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    cam = camera(W, H);
    // звёздам на холсте нужна та же Земля, чтобы они не падали на планету
    window.earthHit = (x, y) => hits(x + 40, y + 40);
    dispatchEvent(new Event("earth:layout"));
  }
  function hits(x, y) { // попадает ли точка экрана (в пикселях холста CSS) на планету или в атмосферу
    const nx = (x / W) * 2 - 1, ny = 1 - (y / H) * 2;
    const d = V.norm(V.add(V.add(cam.f, V.mul(cam.R, nx)), V.mul(cam.U, ny)));
    const b = V.dot(cam.C, d), m = Math.sqrt(Math.max(V.dot(cam.C, cam.C) - b * b, 0));
    return b < 0 && m < 1.03;
  }

  function draw(t) {
    requestAnimationFrame(draw);
    if (document.hidden) { lastT = t; return; }
    if (t - lastDraw < 33) return; // 30 кадров в секунду хватает
    const dt = lastT ? Math.min(t - lastT, 100) / 1000 : 0; lastT = t; lastDraw = t;
    rotation += SPIN * dt;
    mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;
    const c = Math.abs(mouse.sx) + Math.abs(mouse.sy) > 0.001 ? camera(W, H, mouse.sx * -2.2, mouse.sy * 1.4) : cam;
    gl.useProgram(prog);
    gl.uniform2f(U.uSize, canvas.width, canvas.height);
    gl.uniform3fv(U.uC, c.C); gl.uniform3fv(U.uF, c.f); gl.uniform3fv(U.uR, c.R); gl.uniform3fv(U.uU, c.U);
    gl.uniform3fv(U.uSun, c.sun); gl.uniform3fv(U.uFlare, c.flare); gl.uniform3fv(U.uAxis, c.axis);
    gl.uniform1f(U.uRot, rotation); gl.uniform1f(U.uTime, t / 1000);
    gl.uniform1f(U.uPix, (Math.sqrt(V.dot(c.C, c.C) - 1) * 2 * c.tanHalf) / canvas.height);
    gl.uniform1i(U.uDay, 0); gl.uniform1i(U.uClouds, 1); gl.uniform1i(U.uNight, 2); gl.uniform1i(U.uWater, 3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!started) { started = t; requestAnimationFrame(() => document.getElementById("scene").classList.add("gl-on")); }
  }

  Promise.all([loadTex("earth/day.webp", 0), loadTex("earth/clouds.webp", 1), loadTex("earth/night.webp", 2), loadTex("earth/water.webp", 3)])
    .then(() => {
      host.appendChild(canvas);
      resize();
      addEventListener("resize", resize);
      canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); document.getElementById("scene").classList.remove("gl-on"); });
      requestAnimationFrame(draw);
    })
    .catch((e) => console.warn("Текстуры Земли не загрузились, остаётся картинка:", e));
})();
