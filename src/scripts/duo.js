/** Герои крупно: спрайты игры с картами нормалей, их освещает огонёк под курсором. */
import {
  CustomBlending, DoubleSide, LinearFilter, LinearSRGBColorSpace, Mesh, NearestFilter, NoColorSpace, OneFactor, OneMinusSrcAlphaFactor,
  OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, TextureLoader, Vector2, WebGLRenderer,
} from 'three';

const VERT = 'varying vec2 p; void main(){ p = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }';
const HERO = `
precision highp float; varying vec2 p; uniform sampler2D map, nmap; uniform vec2 size, light; uniform float k, breathe;
void main(){
  vec2 q = p*size; q.y -= breathe*clamp(1. - q.y/(size.y*.62), 0., 1.)*1.2;
  vec2 w = max(fwidth(q), 1e-4), s = floor(q + .5); // ровные пиксели при любом масштабе
  vec4 c = texture2D(map, (s + clamp((q - s)/w, -.5, .5))/size); if (c.a < .02) discard;
  vec3 n = texture2D(nmap, (floor(q) + .5)/size).rgb*2. - 1.;
  vec3 L = vec3(light - floor(q) - .5, 58.); L.y = -L.y; float d = length(L); L /= d;
  float f = floor(max(dot(n, L), 0.)*k/(1. + d*d/26000.)*26. + .5)/26.;
  float m = floor(max(dot(n, normalize(vec3(-.55, .7, .3))), 0.)*9. + .5)/9.;
  gl_FragColor = vec4(c.rgb*(vec3(.27, .30, .37) + vec3(1.18, .80, .50)*f*1.18 + vec3(.34, .42, .56)*m*.8), c.a);
}`;
const FLOOR = `
precision highp float; varying vec2 p; uniform vec2 view, light, feet[2]; uniform float px, k;
float hash(vec2 q){ q = fract(q*vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x*q.y); }
void main(){
  vec2 h = floor(p*view/px)*px + .5*px; float line = feet[0].y; // пол в тех же крупных пикселях
  float y = h.y - line + 14.*px, a = 0.;
  if (y > 0.){ vec2 d = vec2((h.x - light.x)/1.9, y*3.2 - 10.*px); a = exp(-length(d)/(95.*px))*.55*k;
    for (int i = 0; i < 2; i++){ float s = h.x - feet[i].x, away = sign(feet[i].x - light.x), len = min(abs(feet[i].x - light.x)*.5 + 30.*px, 150.*px);
      float t = s*away/len; float w = (13. + 12.*max(t, 0.))*px; float sh = smoothstep(1., .2, abs(y - 14.*px - t*3.*px)/w*2.2)*smoothstep(-.35, .05, t)*smoothstep(1., .1, t); a *= 1. - sh*.8; } }
  a = floor(a*14. + hash(floor(h/px))*.9)/14.;
  float r = length(h - light)/px; float g = exp(-r/16.)*.9 + exp(-r/60.)*.22;
  vec3 col = vec3(1., .66, .36)*a*.55 + vec3(1., .74, .46)*g*k; gl_FragColor = vec4(col, 0.);
}`;

export async function duo(root) {
  const canvas = root.querySelector('canvas'), figs = [...root.querySelectorAll('[data-hero]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gl; try { gl = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' }); } catch { return; }
  gl.outputColorSpace = LinearSRGBColorSpace; gl.setClearColor(0, 0);
  const scene = new Scene(), cam = new OrthographicCamera(0, 1, 0, 1, -10, 10), loader = new TextureLoader();
  const tex = async (url) => { const t = await loader.loadAsync(url), normal = url.includes('-n.'); t.flipY = false; t.premultiplyAlpha = !normal; t.colorSpace = NoColorSpace; t.minFilter = t.magFilter = normal ? NearestFilter : LinearFilter; t.generateMipmaps = false; return t; };
  const mat = (fragmentShader, uniforms) => new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, transparent: true, premultipliedAlpha: true, depthTest: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  const light = new Vector2(), want = new Vector2(), k = { value: 1 };
  const floor = new Mesh(new PlaneGeometry(1, 1), mat(FLOOR, { view: { value: new Vector2() }, light: { value: light }, feet: { value: [new Vector2(), new Vector2()] }, px: { value: 1 }, k }));
  scene.add(floor);
  const heroes = await Promise.all(figs.map(async (el, i) => {
    const [map, nmap] = await Promise.all([tex(el.dataset.hero), tex(el.dataset.hero.replace('.webp', '-n.webp'))]);
    const m = new Mesh(new PlaneGeometry(1, 1), mat(HERO, { map: { value: map }, nmap: { value: nmap }, size: { value: new Vector2(map.image.width, map.image.height) }, light: { value: new Vector2() }, k, breathe: { value: 0 } }));
    m.renderOrder = 1 + i; m.scale.y = -1; scene.add(m); return { el, m, w: map.image.width, h: map.image.height };
  }));
  let W = 0, H = 0, px = 1, d = 1, touched = 0, seen = false, raf = 0, last = 0;
  const size = () => {
    d = Math.min(devicePixelRatio || 1, 3); W = canvas.clientWidth; H = canvas.clientHeight; gl.setPixelRatio(d); gl.setSize(W, H, false);
    Object.assign(cam, { left: 0, right: W, top: 0, bottom: H }); cam.updateProjectionMatrix();
    const box = canvas.getBoundingClientRect(), rects = heroes.map((h) => h.el.getBoundingClientRect());
    px = Math.min(...rects.map((r, i) => Math.min(r.height / heroes[i].h, r.width / heroes[i].w)));
    heroes.forEach((h, i) => {
      const r = rects[i], w = h.w * px, t = h.h * px; h.x = Math.round((r.left - box.left + (r.width - w) / 2) * d) / d; h.y = Math.round((r.bottom - box.top - t) * d) / d;
      h.m.scale.set(w, -t, 1); h.m.position.set(h.x + w / 2, h.y + t / 2, 0); floor.material.uniforms.feet.value[i].set(h.x + w / 2, h.y + t);
    });
    floor.scale.set(W, -H, 1); floor.position.set(W / 2, H / 2, -1); floor.material.uniforms.view.value.set(W, H); floor.material.uniforms.px.value = px;
  };
  const draw = (t) => {
    const s = t / 1000, a = heroes[0], b = heroes.at(-1), mid = (a.x + b.x + b.w * px) / 2;
    if (t - touched > 2600 || !touched) want.set(mid + Math.sin(s * .55) * (b.x - a.x) * .62, a.y + a.h * px * (.52 + Math.sin(s * .8) * .16));
    light.lerp(want, light.x ? .08 : 1);
    k.value = calm ? 1 : .94 + .05 * Math.sin(s * 9.1) + .04 * Math.sin(s * 15.7);
    heroes.forEach((h, i) => { const u = h.m.material.uniforms; u.light.value.set((light.x - h.x) / px, (light.y - h.y) / px); u.breathe.value = calm ? 0 : .5 + .5 * Math.sin(s * (1.5 + i * .3) + i); });
    gl.render(scene, cam);
  };
  const loop = (t) => { raf = seen ? requestAnimationFrame(loop) : 0; if (t - last < 15) return; last = t; draw(t); };
  size(); draw(performance.now()); root.classList.add('lit');
  new ResizeObserver(() => { size(); draw(performance.now()); }).observe(canvas);
  if (calm) return;
  const touch = (e) => { const r = canvas.getBoundingClientRect(); want.set(e.clientX - r.left, e.clientY - r.top); touched = performance.now(); };
  root.addEventListener('pointermove', touch); root.addEventListener('pointerdown', touch);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !raf) raf = requestAnimationFrame(loop); }).observe(root);
}
