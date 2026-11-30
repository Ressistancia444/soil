// Живая Земля на фоне: край планеты с орбиты на восходе, рисует видеокарта (WebGL2).
//
// Освещение и постановка камеры — как на «Визуализаторе» (VisualStudy, src/space/earth-shaders.js):
// всё считается в линейном свете, в конце сводится плавной кривой, как в камере;
// у линии дня и ночи свет красный, выше белеет; облака объёмные и отбрасывают тени;
// воздух у края синий, а возле солнца закатный; у солнца тонкие лучи, как от диафрагмы.
// Отличие: вместо придуманных материков — настоящая Земля из снимков NASA Blue Marble
// (поверхность, облака, ночные огни, маска воды). Камера над Центральной Азией.
//
// Без WebGL2, без текстур или при «уменьшении движения» остаётся картинка bg-*.webp.
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = document.getElementById("scenePar");
  if (reduce || !host) return;
  const canvas = document.createElement("canvas");
  canvas.id = "earthGL";
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false });
  if (!gl) return;

  // alt — высота над поверхностью в радиусах планеты, fov — угол обзора по вертикали,
  // roll — наклон горизонта, limb — где край планеты пересекает вертикаль кадра (-1 низ, 1 верх),
  // sunAz и sunUp — где солнце, boost — насколько выше оно «светит» на поверхность, чем видно глазом.
  const VIEWS = {
    wide: { alt: 0.26, fov: 50, roll: -0.8, limb: -0.43, sunAz: 0.2, sunUp: 0.02, boost: 0.42, rays: 1 },
    narrow: { alt: 0.2, fov: 64, roll: 0.16, limb: 0.36, sunAz: 0.1, sunUp: 0.02, boost: 0.5, rays: 0.28 },
  };
  // Над какой точкой Земли камера и куда смотрит (азимут от севера к востоку)
  const GEO = { lat: 36, lon: 54, az: 42 };
  const SPIN = 0.002; // радиан в секунду: земля плывёт под камерой

  const VS = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 uCanvas;
uniform float uDpr;
uniform vec3 uFwd, uRight, uUp; // направление взгляда; вправо и вверх уже умножены на тангенс половины обзора
uniform float uAlt;
uniform vec3 uSun;   // где солнце видно
uniform vec3 uLight; // откуда оно светит на поверхность
uniform vec2 uSunPx;
uniform float uSunVis, uRot, uTime, uRays, uFine;
uniform mat3 uGeo;   // из координат камеры в географические
uniform sampler2D uDay, uClouds, uNight, uWater;
out vec4 outColor;
const float PI = 3.14159265, TAU = 6.2831853;
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// объёмный шум: мелкие детали облаков поверх снимка, чтобы вблизи не было «клякс»
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float detail(vec3 p) { return vnoise(p * 140.0) * 0.5 + vnoise(p * 310.0) * 0.3 + vnoise(p * 700.0) * 0.2; }
// поворот планеты вокруг оси «вправо»: земля плывёт к нам от горизонта
vec3 spin(vec3 v) { float c = cos(uRot), s = sin(uRot); return vec3(v.x, c * v.y + s * v.z, -s * v.y + c * v.z); }
vec2 geoUV(vec3 p) { vec3 g = uGeo * p; return vec2(atan(g.y, g.x) / TAU + 0.5, 0.5 - asin(clamp(g.z, -1.0, 1.0)) / PI); }

void main() {
  vec2 ndc = gl_FragCoord.xy / uCanvas * 2.0 - 1.0;
  vec3 d = normalize(uFwd + ndc.x * uRight + ndc.y * uUp);
  vec3 O = vec3(0.0, 1.0 + uAlt, 0.0);
  float b = dot(O, d);
  float c = dot(O, O) - 1.0;
  float m = sqrt(max(dot(O, O) - b * b, 0.0));
  float pixel = sqrt(c) * 2.0 * length(uUp) / uCanvas.y;
  float cover = b < 0.0 ? clamp(0.5 - (m - 1.0) / pixel, 0.0, 1.0) : 0.0;

  float gamma = acos(clamp(dot(d, uSun), -1.0, 1.0));
  float nearSun = exp(-pow(gamma / 0.45, 2.0));
  float veryNear = exp(-pow(gamma / 0.13, 2.0));
  vec3 blue = vec3(0.14, 0.4, 1.0);
  float lit = (0.22 + 1.1 * nearSun + 2.6 * veryNear) * uSunVis + 0.05;
  vec3 col = vec3(0.0);

  // поверхность считаем для всех пикселей (так корректно работают производные текстур)
  float t = -b - sqrt(max(b * b - c, 0.0));
  vec3 N = normalize(O + t * d);
  vec3 P = spin(N);
  vec2 uv = geoUV(P);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  if (abs(dx.x) > 0.5) dx.x -= sign(dx.x);
  if (abs(dy.x) > 0.5) dy.x -= sign(dy.x);
  vec3 dayTex = pow(textureGrad(uDay, uv, dx, dy).rgb, vec3(2.2));
  float water = textureGrad(uWater, uv, dx, dy).r;
  float land = 1.0 - smoothstep(0.35, 0.65, water);
  vec3 ocean = mix(vec3(0.008, 0.035, 0.09), dayTex * 0.9, 0.3);
  vec3 albedo = mix(ocean, dayTex * 0.5, land);

  // облака: вторая проба чуть в сторону солнца даёт освещённый край и тень на земле
  vec3 ts = uLight - N * dot(N, uLight);
  vec2 drift = vec2(uTime * 0.00012, 0.0);
  vec3 P2 = normalize(P + spin(ts) * 0.006);
  // мелкая рябь гаснет вдали, где она меньше пикселя
  float fine = 1.0 - smoothstep(0.0006, 0.003, length(fwidth(P)));
  float cd = textureGrad(uClouds, uv + drift, dx, dy).r;
  float cd2 = textureGrad(uClouds, geoUV(P2) + drift, dx, dy).r;
  if (uFine > 0.0) {
    cd += (detail(P) - 0.5) * 0.34 * smoothstep(0.04, 0.45, cd) * fine;
    cd2 += (detail(P2) - 0.5) * 0.34 * smoothstep(0.04, 0.45, cd2) * fine;
  }
  float cloud = smoothstep(0.2, 0.8, cd);
  float relief = clamp((cd - cd2) * 6.0 + 0.55, 0.0, 1.4);
  float shadow = 1.0 - 0.32 * smoothstep(0.25, 0.75, cd2) * (1.0 - cloud);

  // свет: у линии дня и ночи красный, выше белеет
  vec3 V = -d;
  float mu = max(dot(N, V), 0.0);
  float ndl = dot(N, uLight);
  float day = smoothstep(-0.05, 0.2, ndl) * uSunVis;
  vec3 sunCol = mix(vec3(1.0, 0.42, 0.16), vec3(1.0, 0.92, 0.8), smoothstep(0.0, 0.24, ndl));
  vec3 surf = albedo * (sunCol * shadow * 1.5 + vec3(0.2, 0.42, 1.0) * 0.5) * day;
  float nh = max(dot(N, normalize(uLight + V)), 0.0);
  float glint = (pow(nh, 260.0) * 1.5 + pow(nh, 40.0) * 0.22) * (1.0 - land) * (1.0 - cloud) * shadow * day;
  surf += vec3(1.0, 0.8, 0.56) * glint;
  vec3 cloudCol = sunCol * day * (0.2 + 0.85 * relief) * (0.3 + 0.9 * cloud) + vec3(0.008, 0.012, 0.024);
  surf = mix(surf, cloudCol, pow(cloud, 0.75) * 0.97);
  // огни городов на ночной стороне
  float cityLight = dot(pow(textureGrad(uNight, uv, dx, dy).rgb, vec3(2.2)), vec3(0.33));
  // вблизи снимок огней слишком грубый и расплывается в пятна, поэтому огни видны в основном вдали
  float far = 0.15 + 0.85 * smoothstep(0.25, 0.75, 1.0 - mu);
  surf += vec3(1.0, 0.72, 0.4) * cityLight * 2.4 * (1.0 - day) * (1.0 - cloud) * far;
  // воздух: чем ближе к краю, тем толще слой на пути луча
  float air = 1.0 - exp(-0.07 / max(mu, 0.02));
  vec3 airCol = mix(blue, vec3(1.0, 0.36, 0.1), veryNear * 0.85 + nearSun * 0.12);
  float airLight = lit * mix(day * 0.6, 1.0, smoothstep(0.4, 0.97, air));
  surf = surf * (1.0 - 0.5 * air) + airCol * air * airLight * 1.1;
  col += surf * cover;

  if (cover < 1.0 && b < 0.0) {
    // атмосфера над краем: тонкая яркая линия и слабое широкое свечение
    float alt = max(m - 1.0, 0.0);
    float thin = 1.0 - exp(-5.0 * exp(-alt / 0.0035));
    float wide = exp(-alt / 0.016);
    vec3 sunset = mix(vec3(1.0, 0.36, 0.1), vec3(1.0, 0.72, 0.36), clamp(alt / 0.007, 0.0, 1.0));
    vec3 rimCol = mix(blue, sunset, (veryNear * 0.9 + nearSun * 0.25) * exp(-alt / 0.0105));
    col += rimCol * (thin * 1.1 + wide * 0.12) * lit * (1.0 - cover);
  }

  // солнце: диск, ореол и тонкие лучи постоянной ширины
  vec2 v = (gl_FragCoord.xy - uSunPx) / uDpr;
  float disc = smoothstep(0.0058, 0.0046, gamma) * 40.0 * (1.0 - cover);
  float glow = 1.4 * exp(-gamma / 0.03) + 0.13 * exp(-gamma / 0.11) + 0.01 * exp(-gamma / 0.4);
  float rays = 0.0;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float a = fi * 0.4488 + 0.35 + 0.12 * sin(fi * 12.9898);
    vec2 e = vec2(cos(a), sin(a));
    float along = abs(dot(v, e));
    float perp = abs(v.x * e.y - v.y * e.x);
    float len = 26.0 + 64.0 * fract(sin(fi * 78.233) * 43758.5453);
    float shimmer = 0.8 + 0.2 * sin(uTime * 0.35 + fi * 2.1);
    rays += exp(-perp * perp / 1.3) * exp(-along / len) * smoothstep(len * 5.0, len, along) * shimmer;
  }
  vec3 warm = vec3(1.0, 0.8, 0.55);
  vec3 sun = vec3(1.0, 0.96, 0.9) * disc;
  sun += mix(warm, vec3(1.0, 0.38, 0.14), smoothstep(0.02, 0.28, gamma)) * glow * mix(1.0, 0.3, cover);
  sun += warm * rays * 1.1 * uRays;
  col += sun * uSunVis;

  // проявка: плавная кривая яркости, чуть насыщенности, гамма, шум против полос
  col = 1.0 - exp(-max(col, 0.0));
  col = max(mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 1.14), 0.0);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
  outColor = vec4(col, 1.0);
}`;

  // ---------- математика ----------
  const dot3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rad = (x) => (x * Math.PI) / 180;
  const smoothstep = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

  // Матрица из координат камеры (y — вверх над точкой под камерой, -z — вперёд, x — вправо)
  // в географические (x — к нулевому меридиану, z — к северному полюсу). Столбцы матрицы.
  function geoMatrix() {
    const la = rad(GEO.lat), lo = rad(GEO.lon), az = rad(GEO.az);
    const up = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
    const east = [-Math.sin(lo), Math.cos(lo), 0];
    const north = [-Math.sin(la) * Math.cos(lo), -Math.sin(la) * Math.sin(lo), Math.cos(la)];
    const fwd = [0, 1, 2].map((i) => north[i] * Math.cos(az) + east[i] * Math.sin(az));
    const right = cross(fwd, up);
    const back = fwd.map((x) => -x);
    return new Float32Array([...right, ...up, ...back]);
  }
  const GEO_M = geoMatrix();

  // ---------- шейдеры ----------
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
  const ucount = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < ucount; i++) { const n = gl.getActiveUniform(prog, i).name; U[n] = gl.getUniformLocation(prog, n); }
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

  // ---------- камера, как на визуализаторе ----------
  let W = 0, H = 0, dpr = 1, frame = null;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; } }, { passive: true });

  function setup(t) {
    const v = { ...VIEWS[W < 760 ? "narrow" : "wide"] };
    v.roll += mouse.sx * 0.012;
    v.limb += mouse.sy * 0.012;
    const tanY = Math.tan(rad(v.fov) / 2), tanX = tanY * (W / H);
    const dip = Math.acos(1 / (1 + v.alt));
    const pitch = dip + Math.atan(v.limb * tanY);
    const fwd = [0, -Math.sin(pitch), -Math.cos(pitch)];
    const up0 = [0, Math.cos(pitch), -Math.sin(pitch)];
    const cr = Math.cos(v.roll), sr = Math.sin(v.roll);
    const right = [cr, sr * up0[1], sr * up0[2]];
    const up = [-sr, cr * up0[1], cr * up0[2]];
    const sunAt = (rise) => { const el = -dip + rise; return [Math.sin(v.sunAz) * Math.cos(el), Math.sin(el), -Math.cos(v.sunAz) * Math.cos(el)]; };
    const sunUp = v.sunUp + 0.0015 * Math.sin(t * 0.11);
    const sun = sunAt(sunUp), light = sunAt(sunUp + v.boost);
    const depth = dot3(sun, fwd);
    return {
      v, fwd, tanX, tanY,
      right: right.map((x) => x * tanX), up: up.map((x) => x * tanY), sun, light,
      sunPx: [(dot3(sun, right) / depth / tanX + 1) * 0.5 * canvas.width, (dot3(sun, up) / depth / tanY + 1) * 0.5 * canvas.height],
      sunVis: smoothstep(-0.006, 0.006, sunUp),
    };
  }
  // Попадает ли точка экрана на планету (с запасом на атмосферу): звёзды на холсте её обходят
  function hits(x, y) {
    if (!frame) return false;
    const nx = (x / W) * 2 - 1, ny = 1 - (y / H) * 2;
    let d = [0, 1, 2].map((i) => frame.fwd[i] + nx * frame.right[i] + ny * frame.up[i]);
    const l = Math.hypot(...d); d = d.map((q) => q / l);
    const O = [0, 1 + frame.v.alt, 0], b = dot3(O, d), m = Math.sqrt(Math.max(dot3(O, O) - b * b, 0));
    return b < 0 && m < 1.035;
  }
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, QUALITY[level].dpr);
    W = host.clientWidth; H = host.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    frame = setup(performance.now() / 1000);
    window.earthHit = (x, y) => hits(x + 40, y + 40); // холст шире экрана на 40 пикселей с каждой стороны
    dispatchEvent(new Event("earth:layout"));
  }

  // Качество подстраивается под устройство: если кадры идут медленно, снижаем чёткость
  // и убираем мелкие детали облаков. Не помогло и на самой низкой ступени — оставляем картинку.
  const QUALITY = [{ dpr: 1.5, fine: 1 }, { dpr: 1, fine: 1 }, { dpr: 0.75, fine: 0 }, { dpr: 0.5, fine: 0 }];
  let level = 0, samples = [], prevFrame = 0, stopped = false;
  function measure(now) {
    if (prevFrame && now - prevFrame < 1000) samples.push(now - prevFrame);
    prevFrame = now;
    if (samples.length < 12) return;
    const med = samples.sort((a, b) => a - b)[samples.length >> 1];
    samples = [];
    if (med <= 48) return;
    if (level < QUALITY.length - 1) { level++; resize(); return; }
    if (med > 90) { // даже самое простое качество не тянет: выключаем живую Землю
      stopped = true; canvas.remove(); document.getElementById("scene").classList.remove("gl-on");
      window.earthHit = null; dispatchEvent(new Event("earth:layout"));
    }
  }
  let rotation = 0, lastT = 0, lastDraw = 0, shown = false;
  function draw(now) {
    if (stopped) return;
    requestAnimationFrame(draw);
    if (document.hidden) { lastT = now; return; }
    if (now - lastDraw < 33) return; // 30 кадров в секунду хватает
    measure(now);
    const dt = lastT ? Math.min(now - lastT, 100) / 1000 : 0; lastT = now; lastDraw = now;
    rotation += SPIN * dt;
    mouse.sx += (mouse.x - mouse.sx) * 0.06; mouse.sy += (mouse.y - mouse.sy) * 0.06;
    const t = now / 1000;
    frame = setup(t);
    gl.useProgram(prog);
    gl.uniform2f(U.uCanvas, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, dpr);
    gl.uniform3fv(U.uFwd, frame.fwd); gl.uniform3fv(U.uRight, frame.right); gl.uniform3fv(U.uUp, frame.up);
    gl.uniform1f(U.uAlt, frame.v.alt);
    gl.uniform3fv(U.uSun, frame.sun); gl.uniform3fv(U.uLight, frame.light);
    gl.uniform2f(U.uSunPx, frame.sunPx[0], frame.sunPx[1]);
    gl.uniform1f(U.uSunVis, frame.sunVis);
    gl.uniform1f(U.uRot, rotation % (Math.PI * 2));
    gl.uniform1f(U.uTime, t % 20000);
    gl.uniform1f(U.uRays, frame.v.rays);
    gl.uniform1f(U.uFine, QUALITY[level].fine);
    gl.uniformMatrix3fv(U.uGeo, false, GEO_M);
    gl.uniform1i(U.uDay, 0); gl.uniform1i(U.uClouds, 1); gl.uniform1i(U.uNight, 2); gl.uniform1i(U.uWater, 3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!shown) { shown = true; requestAnimationFrame(() => document.getElementById("scene").classList.add("gl-on")); }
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
