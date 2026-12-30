/**
 * Хаб игры как объёмная сцена.
 *
 * Исходная картинка 640×360 разложена на слои (небо, замок, море, берег с деревьями,
 * крона, костёр). Каждый слой натянут на свою плоскость на своей глубине так, что из
 * исходной точки камеры всё совпадает с картинкой пиксель в пиксель, а при движении
 * камеры появляется настоящий параллакс.
 */
import {
  BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, LinearFilter, LinearSRGBColorSpace,
  Mesh, NoColorSpace, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Points, Scene,
  RedFormat, ShaderMaterial, TextureLoader, Vector2, WebGLRenderer,
} from 'three';

const W = 640, H = 360;   // размер исходной сцены в её пикселях
const F = 640;            // фокусное расстояние в тех же пикселях
const V0 = 208;           // линия горизонта (уровень глаз)
const D0 = 640, VB = 302; // глубина и строка основания деревьев
const FAR = 14000;

const ground = (v) => (v <= VB ? D0 : (D0 * (VB - V0)) / (v - V0));
const sea = (v) => Math.min(FAR - 500, (D0 * (VB - V0)) / Math.max(v - V0, 0.5));

/* ---------- шейдеры ---------- */
const VERT = /* glsl */`
varying vec3 vW;
void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

const HEAD = /* glsl */`
precision highp float;
varying vec3 vW;
uniform sampler2D map;
uniform vec2 size, cell, org, frame;
uniform float t, flick;
const float F = ${F}., V0 = ${V0}.;
const vec2 FIRE = vec2(192., 292.);
vec2 hub(){ return vec2(320. + F*vW.x/-vW.z, V0 - F*vW.y/-vW.z); }
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float bayer(vec2 p){ // 4x4
  vec2 q = mod(floor(p), 4.); float x = q.x, y = q.y;
  float a = mod(x, 2.), b = mod(y, 2.), c = floor(x/2.), d = floor(y/2.);
  float m = 4.*(a + b*2. - 2.*a*b*1.5) ;
  m = (a*3. + b*2. - a*b*4.)*4. + (c*3. + d*2. - c*d*4.);
  return (m + .5)/16.;
}
// чёткие «толстые» пиксели со сглаженной кромкой при любом масштабе
vec4 fat(sampler2D tx, vec2 p){
  vec2 w = max(fwidth(p), 1e-4), s = floor(p + .5);
  vec2 q = clamp(s + clamp((p - s)/w, -.5, .5), vec2(.5), cell - .5);
  return texture2D(tx, (frame*cell + q)/size);
}`;

const FRAG = {
  sky: HEAD + /* glsl */`
  void main(){
    vec2 h = hub(); vec4 c = fat(map, h - org); vec2 ip = floor(h);
    float m = distance(h, vec2(441., 75.)), star = smoothstep(.98, .82, c.a); // звёзды помечены в альфа-канале
    c.rgb /= max(c.a, .5);
    c.rgb *= mix(1., .4 + 1.5*hash(ip + floor(t*1.4 + hash(ip)*9.)), star);
    c.rgb += vec3(.045, .075, .10)*exp(-max(m - 48., 0.)/46.)*(.5 + .5*sin(t*.45))*step(48., m);
    gl_FragColor = vec4(c.rgb, 1.);
  }`,
  castle: HEAD + /* glsl */`
  uniform float lit; uniform sampler2D win;
  float lamp(vec2 q){ float s = texture2D(win, (floor(q) + .5)/cell).r; return step(.002, s)*smoothstep(s, s + .06, lit); }
  void main(){
    vec2 h = hub(); vec4 c = fat(map, h - org); vec2 ip = floor(h);
    // окна: у каждого свой порог, поэтому замок загорается постепенно
    vec2 q = h - org, w0 = max(fwidth(q), 1e-4), s0 = floor(q + .5); vec2 g = s0 + clamp((q - s0)/w0, -.5, .5);
    vec2 f = fract(g - .5), b = floor(g - .5) + .5;
    float on1 = mix(mix(lamp(b), lamp(b + vec2(1, 0)), f.x), mix(lamp(b + vec2(0, 1)), lamp(b + vec2(1, 1)), f.x), f.y);
    float halo = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) halo += lamp(floor(q) + vec2(x, y))/(1.5 + float(x*x + y*y));
    vec3 warm = vec3(1., .62, .26)*(.86 + .14*hash(floor(q/2.) + floor(t*3.)));
    c.rgb = mix(c.rgb, warm*c.a, on1) + vec3(.34, .15, .04)*halo*.30*c.a;
    gl_FragColor = c;
  }`,
  sea: HEAD + /* glsl */`
  void main(){ vec2 h = hub(); vec4 c = fat(map, h - org);
    float d = distance(vec2(h.x, h.y*1.6), vec2(FIRE.x + 14., 286.*1.6));
    c.rgb += vec3(.30, .10, .02)*flick*smoothstep(110., 20., d)*step(bayer(h), .55)*.35;
    gl_FragColor = vec4(c.rgb, 1.); }`,
  near: HEAD + /* glsl */`
  void main(){
    vec2 h = hub(); vec4 c = fat(map, h - org);
    float warm = smoothstep(.02, .22, c.r - c.b);
    float d = distance(vec2(h.x, h.y*1.5), vec2(FIRE.x, 312.*1.5));
    float k = floor((flick*smoothstep(260., 30., d))*5. + bayer(h))/5.;
    c.rgb *= 1. + warm*(k*.55 - .18);
    float down = floor(smoothstep(336., 384., h.y)*9. + bayer(h))/9.; // ниже рисунка берег тонет в темноте
    gl_FragColor = vec4(mix(c.rgb, vec3(.008, .024, .047)*c.a, down), c.a);
  }`,
  /* окно проводницы: само окно и тёплый свет вокруг него */
  her: HEAD + /* glsl */`
  void main(){
    vec2 q = hub() - org; vec4 c = fat(map, q);
    vec2 g = floor(q) + .5, o = max(abs(g - cell*.5) - cell*.5, 0.);
    float halo = exp(-length(o)/3.)*.46 + exp(-length(o)/9.)*.12;
    halo = floor(halo*40. + bayer(q))/40.*flick*smoothstep(40., 26., length(o));
    float inside = step(0., q.x)*step(0., q.y)*step(q.x, cell.x)*step(q.y, cell.y)*c.a;
    gl_FragColor = vec4(mix(vec3(1., .46, .13)*halo, c.rgb*(.55 + .5*flick), inside), inside);
  }`,
  plain: HEAD + /* glsl */`void main(){ gl_FragColor = fat(map, hub() - org); }`,
  hero: HEAD + /* glsl */`
  uniform sampler2D nmap; uniform float flip, dens, breathe, show; uniform vec2 light; uniform float lightK, amb;
  void main(){
    vec2 h = hub(); vec2 p = (h - org)*dens;
    // дыхание: верх фигуры опускается на долю пикселя
    float k = clamp(1. - p.y/(cell.y*.62), 0., 1.);
    p.y -= breathe*k*1.2;
    if (flip > .5) p.x = cell.x - p.x;
    vec4 c = fat(map, p); if (c.a < .02) discard;
    vec3 n = texture2D(nmap, (floor(clamp(p, vec2(.5), cell - .5)) + .5)/cell).rgb*2. - 1.;
    if (flip > .5) n.x = -n.x;
    vec3 L = vec3(light - h, 34.); L.y = -L.y; float dist = length(L); L /= dist;
    float f = max(dot(n, L), 0.)*lightK/(1. + dist*dist/5200.);
    f = floor(f*flick*12. + .5)/12.;
    float mo = max(dot(n, normalize(vec3(.62, .62, .25))), 0.); mo = floor(mo*9. + .5)/9.;
    vec3 lit = vec3(.33, .39, .50)*amb + vec3(1.20, .62, .28)*f*1.7 + vec3(.30, .42, .58)*mo*amb;
    gl_FragColor = vec4(c.rgb*lit, c.a)*show;
  }`,
  shadow: HEAD + /* glsl */`
  uniform vec2 at; uniform float dir;
  void main(){
    vec2 h = floor(hub()) + .5; vec2 q = h - at; q.x *= dir;
    float a = smoothstep(1., .15, length(vec2((q.x - 12.)/ (q.x > 12. ? 46. : 26.), q.y/6.5)));
    a = floor(a*3. + bayer(h))/3.;
    gl_FragColor = vec4(0., 0., .01, 1.)*a*.62;
  }`,
};

/* окна замка: x, y в пикселях слоя */
const WINDOWS = [
  [127, 74], [133, 46], [134, 60], [97, 72], [98, 86], [96, 104], [104, 88], [107, 100], [113, 76], [113, 92], [84, 112], [84, 122], [92, 118],
  [65, 116], [71, 118], [77, 114], [99, 112], [99, 123], [106, 114], [120, 78], [145, 77], [152, 77], [159, 76], [121, 90], [139, 87], [145, 87], [150, 87], [156, 87],
  [168, 80], [165, 95], [168, 95], [120, 102], [127, 102], [136, 99], [143, 99], [150, 99], [157, 99], [172, 92], [118, 114], [124, 114], [140, 113], [147, 113], [151, 113],
  [157, 113], [166, 113], [174, 116], [182, 110], [119, 124], [127, 122], [144, 122], [151, 122], [159, 122], [170, 124], [178, 124], [190, 120], [209, 122],
];
function lamps(w, h) {
  const a = new Uint8Array(w * h), n = WINDOWS.length;
  // порядок вперемешку, но одинаковый при каждом открытии
  WINDOWS.forEach(([x, y], i) => { const k = 12 + Math.round((((i * 37) % n) / n) * 225); a[y * w + x] = k; if ((x * 7 + y) % 3) a[(y + 1) * w + x] = k; });
  const t = new DataTexture(a, w, h, RedFormat); t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/* Окно проводницы в главной башне: на свету видна её тень */
const HER = { u: 424 + 124, v: 28 + 58, d: 3200, w: 5, h: 9 };
function lancet() {
  const ink = { o: [255, 190, 96], y: [255, 226, 158], k: [24, 11, 12], b: [52, 17, 20], '.': [0, 0, 0, 0] };
  const rows = ['..o..', '.oyo.', 'oyyyo', 'oyyyo', 'oykyo', 'oykyo', 'okkko', 'okbko', 'obbbo'];
  const t = new DataTexture(new Uint8Array(rows.flatMap((r) => [...r].flatMap((c) => (ink[c].length > 3 ? ink[c] : [...ink[c], 255])))), HER.w, HER.h);
  t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t;
}

/* ---------- геометрия слоя ---------- */
function sheet(u0, u1, vs, depth) {
  const pos = [], idx = [];
  vs.forEach((v, i) => {
    const d = depth(v);
    for (const u of [u0, u1]) pos.push(((u - 320) * d) / F, ((V0 - v) * d) / F, -d);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  return g;
}
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/* ---------- сцена ---------- */
export async function createHub(canvas, { base = '/game/' } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'low-power' });
  renderer.outputColorSpace = LinearSRGBColorSpace; // цвета рисунка идут как есть
  renderer.setClearColor(new Color(0x02060c), 1);
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 1, 20000);
  camera.matrixAutoUpdate = true;

  const loader = new TextureLoader();
  const load = async (n) => {
    const x = await loader.loadAsync(`${base}${n}.webp`);
    x.flipY = false; x.premultiplyAlpha = !n.endsWith('-n'); x.colorSpace = NoColorSpace;
    x.minFilter = x.magFilter = LinearFilter; x.generateMipmaps = false;
    return x;
  };
  // первый кадр собирается из лёгких слоёв, тяжёлая анимация воды и листвы приходит следом
  const names = ['sky', 'castle', 'water-1', 'near', 'leaves-1', 'fire', 'knight', 'knight-n'];
  const tex = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await load(n)])));

  const shared = { t: { value: 0 }, flick: { value: 1 } };
  const layers = [];
  function layer(kind, map, geo, { org = [0, 0], cell, extra = {}, opaque = false } = {}) {
    const im = tex[map]?.image; const size = im ? [im.width, im.height] : [1, 1];
    const mat = new ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG[kind], depthTest: false, depthWrite: false,
      transparent: !opaque, premultipliedAlpha: true,
      blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: {
        ...shared, map: { value: tex[map] ?? null }, size: { value: new Vector2(...size) },
        cell: { value: new Vector2(...(cell ?? size)) }, org: { value: new Vector2(...org) },
        frame: { value: new Vector2(0, 0) }, ...extra,
      },
    });
    const m = new Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = layers.length;
    scene.add(m); layers.push(m); return m;
  }
  const at = (d) => () => d;
  layer('sky', 'sky', sheet(-60, W + 60, [-30, 216], at(FAR)), { opaque: true });
  const castle = layer('castle', 'castle', sheet(424, W + 40, [28, 211], at(3200)), { org: [424, 28], extra: { lit: { value: 0 }, win: { value: lamps(216, 183) } } });
  tex.her = lancet();
  layer('her', 'her', sheet(HER.u - 40, HER.u + 45, [HER.v - 40, HER.v + 49], at(HER.d)), { org: [HER.u, HER.v] });
  const water = layer('sea', 'water-1', sheet(-40, W + 40, [210, 211, 212, 213, 214, 216, 218, 221, ...range(225, 313, 22)], sea), { org: [0, 210], cell: [640, 104], opaque: true });
  layer('near', 'near', sheet(-30, W + 30, [-20, VB, ...range(VB + 2, 372, 24), 420, 560], ground));
  const leaves = layer('plain', 'leaves-1', sheet(0, 224, [0, 186], at(D0)), { cell: [224, 186] });

  const alive = new Set();
  const swap = async (m, n) => {
    const x = await load(n), u = m.material.uniforms;
    renderer.initTexture(x); u.map.value.dispose(); u.map.value = x; u.size.value.set(x.image.width, x.image.height); alive.add(m);
  };
  const moving = () => Promise.all([swap(water, 'water'), swap(leaves, 'leaves')]);

  // рыцарь: спрайт 252 px, в сцене вдвое мельче пикселя фона, как в игре 1280×720
  const SP = { knight: [81, 256] };
  const heroes = {};
  function hero(name, u, v, flip, away) {
    const [w, h] = SP[name], dens = 2, d = ground(v);
    layer('shadow', null, sheet(u - 90, u + 90, [v - 9, v + 9], at(d)), { extra: { at: { value: new Vector2(u, v - 1) }, dir: { value: away } } });
    const ox = u - w / dens / 2, oy = v - h / dens + 1;
    heroes[name] = layer('hero', name, sheet(ox, ox + w / dens, [oy, oy + h / dens], at(d)), {
      org: [ox, oy], extra: {
        nmap: { value: tex[`${name}-n`] }, flip: { value: flip }, dens: { value: dens }, breathe: { value: 0 }, show: { value: 1 },
        light: { value: new Vector2(192, 284) }, lightK: { value: 1 }, amb: { value: 1 },
      },
    });
  }
  hero('knight', 126, 328, 0, -1);
  const fire = layer('plain', 'fire', sheet(138, 246, [232, 328], at(ground(318))), { org: [138, 232], cell: [108, 96] });

  /* искры */
  const N = 46, seed = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) seed[i] = Math.random();
  const eg = new BufferGeometry();
  eg.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3));
  eg.setAttribute('s', new BufferAttribute(seed, 4));
  const em = new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true, premultipliedAlpha: true,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { ...shared, px: { value: 4 } },
    vertexShader: /* glsl */`
      attribute vec4 s; uniform float t, px; varying float a; varying float k;
      void main(){
        float life = 2.2 + s.x*3.4, p = fract(t/life + s.y); k = p;
        float d = ${ground(318).toFixed(1)} + (s.z - .5)*70.;
        float u = 192. + (s.w - .5)*22. + sin(t*(.9 + s.z) + s.x*20.)*(2. + p*13.) + p*p*26.*(s.x - .25);
        float v = 284. - p*(70. + 120.*s.z);
        u = floor(u) + .5; v = floor(v) + .5;
        vec3 w = vec3((u - 320.)*d/${F}., (${V0}. - v)*d/${F}., -d);
        gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.);
        gl_PointSize = px*(s.z > .8 ? 1.5 : 1.)*(p > .75 ? .75 : 1.);
        a = (1. - smoothstep(.55, 1., p))*step(.03, p);
      }`,
    fragmentShader: /* glsl */`
      precision mediump float; varying float a; varying float k;
      void main(){ vec3 c = mix(vec3(1., .82, .45), vec3(.92, .26, .07), smoothstep(.05, .7, k)); gl_FragColor = vec4(c*a, a*.5); }`,
  });
  const embers = new Points(eg, em); embers.frustumCulled = false; embers.renderOrder = 99; scene.add(embers);

  /* ---------- камера ---------- */
  const cam = { u: 320, v: 180, d: D0, ax: 0.5, ay: 0.5, h: 340, tx: 0, ty: 0, tz: 0, low: 0 }; // low: сколько темноты можно показать под рисунком
  let vw = 1, vh = 1, dpr = 1, budget = 3.8e6; // предел пикселей за кадр
  /** Подгоняет холст под экран. Ответ: изменился ли размер (на телефоне строка адреса его не меняет). */
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1, r = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(budget / (w * h)));
    if (w === vw && h === vh && r === dpr) return false;
    vw = w; vh = h; dpr = r;
    renderer.setPixelRatio(dpr); renderer.setSize(vw, vh, false); return true;
  }
  const proj = (u, v, d, c) => [320 + (F * (((u - 320) * d) / F - c.tx)) / (d + c.tz), V0 - (F * (((V0 - v) * d) / F - c.ty)) / (d + c.tz)];
  function place(c) {
    const asp = vw / vh, G = ground(H);
    const edges = [G, D0, FAR].filter((d) => d + c.tz > 40); // то, что осталось за спиной, кадр не ограничивает
    const lo = Math.max(...edges.map((d) => proj(0, 200, d, c)[0])), hi = Math.min(...edges.map((d) => proj(W, 200, d, c)[0]));
    const top = Math.max(proj(0, 0, FAR, c)[1], 0), bot = G + c.tz > 40 ? proj(0, H, G, c)[1] + (c.low || 0) : 1e6;
    let h = Math.min(c.h, bot - top, (hi - lo) / asp), w = h * asp;
    const [pu, pv] = proj(c.u, c.v, c.d, c);
    const x = Math.min(Math.max(pu - c.ax * w, lo), hi - w), y = Math.min(Math.max(pv - c.ay * h, top), bot - h);
    camera.position.set(c.tx, c.ty, c.tz);
    camera.projectionMatrix.makePerspective((x - 320) / F, (x + w - 320) / F, (V0 - y) / F, (V0 - y - h) / F, 1, 20000);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    em.uniforms.px.value = Math.max(1, Math.round((vh * dpr) / h));
    return { x, y, w, h };
  }

  /* ---------- время ---------- */
  const setFrame = (m, k, cols) => m.material.uniforms.frame.value.set(k % cols, Math.floor(k / cols));
  function tick(time) {
    const k = Math.floor(time * 8);
    const s = k % 80;
    if (alive.has(water)) setFrame(water, s <= 40 ? s : 80 - s, 3);
    if (alive.has(leaves)) setFrame(leaves, k % 40, 8);
    setFrame(fire, k % 20, 5);
    const q = Math.floor(time * 10);
    const r = Math.sin(q * 12.9898) * 43758.5453, n = r - Math.floor(r);
    shared.flick.value = 0.82 + 0.12 * Math.sin(q * 0.9) + 0.14 * (n - 0.5) * 2;
    shared.t.value = time;
    heroes.knight.material.uniforms.breathe.value = 0.5 + 0.5 * Math.sin(time * 1.5);
  }
  function render(time) { tick(time); const win = place(cam); renderer.render(scene, camera); return win; }
  resize();
  const lighter = () => { budget = Math.max(6e5, budget * .6); resize(); };
  return { cam, render, resize, lighter, moving, heroes, castle, scene, proj, ground, renderer, dispose: () => renderer.dispose(), get aspect() { return vw / vh; } };
}
