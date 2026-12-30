/**
 * Окно-логотип: из арки льётся свет. Чистый WebGL без библиотек.
 * Геометрия арки посчитана по контуру логотипа: все дуги одного радиуса 371.
 */
const FRAG = `
precision highp float;
#define LEAD .42
uniform vec2 res, org; uniform float S, t, dawn; uniform vec2 aim;
float hash(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a*noise(p); p = p*2.03 + 17.7; a *= .5; } return s; }
float lancet(vec2 p){ float x = abs(abs(p.x) - 100.); return p.y < 0. ? length(vec2(x + 300., p.y)) - 371. : x - 71.; }
float crown(vec2 p){ float x = abs(p.x); float a = length(vec2(x + 200., p.y)) - 371.;
  float b = dot(vec2(x - 66., p.y + 196.), vec2(.844, .536)); float c = x - 66. - (p.y + 196.)*.069; return max(a, max(b, c)); }
float gem(vec2 p){ return abs(p.x)/41. + abs(p.y + 196.)/67. - 1.; }
float open_(vec2 p, float w, float o){
  return smoothstep(w, -w, min(lancet(p), crown(p)) - o)*(1. - smoothstep(236., 262., p.y)); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y); p = (p - org)/S;
  const float base = 256.;
  vec2 L = vec2(aim.x*60., -170. + aim.y*30.);
  float dep = max(p.y - base, 0.), under = step(base, p.y);
  float grain = hash(gl_FragCoord.xy + fract(t*7.)*97.);
  // свет за проёмами
  float cl = fbm(vec2(p.x*.0058 + t*.020, min(p.y, base)*.0085 - t*.010));
  float halo = exp(-length((p - vec2(L.x*.5, -190.))*vec2(1., .72))/185.);
  float sky = (.20 + 1.75*halo)*(.55 + .85*cl);
  float g = open_(p, 1.5, 4.);
  vec2 k = vec2(p.x/71. + p.y/116., p.x/71. - p.y/116.); // свинцовая сетка ромбами
  float lead = smoothstep(.008, .034, min(abs(fract(k.x) - .5), abs(fract(k.y) - .5)));
  sky *= mix(1. - LEAD, 1., lead);
  // отражение в мокром камне
  float wv = noise(vec2(p.x*.016, dep*.085 - t*.30)) - .5 + .45*(noise(vec2(p.x*.05, dep*.24 + t*.45)) - .5);
  vec2 q = vec2(p.x + wv*(3. + dep*.16), base - dep*1.22);
  float rf = open_(q, 5. + dep*.16, 0.)*(.30 + 1.1*exp(-length((q - vec2(0., -190.))*vec2(1., .72))/230.))*exp(-dep/210.);
  // лучи: идём от точки к источнику и копим просветы
  const int N = 32; vec2 st = (L - p)/float(N)*.95; vec2 r = p + st*grain;
  float acc = 0., w = 1., W = 0.;
  for (int i = 0; i < N; i++){ acc += open_(r, 7., 0.)*w; W += w; w *= .965; r += st; }
  acc /= W;
  vec2 d = p - L; float dist = length(d); vec2 dir = d/max(dist, 1.);
  float beam = .46 + .60*noise(dir*6.5 + vec2(t*.07, 9.)) + .46*noise(dir*17. + vec2(31., t*.11));
  float dust = .60 + .80*fbm(p*.0050 + vec2(-t*.022, t*.012));
  float sh = acc*beam*dust*exp(-dist/560.)*1.5;
  float star = exp(-length(vec2(p.x*1.25 - L.x*.2, p.y + 196.))/50.)*.45;
  float v = sh*.62 + star + g*sky*(1. - under) + rf*.50*under;
  v = 1. - exp(-v*dawn*1.55);
  vec3 col = mix(vec3(.043, .043, .047), vec3(.925, .940, .965), v);
  col += (grain - .5)*.026;
  gl_FragColor = vec4(col, 1.);
}`;

export function createPortal(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['res', 'org', 'S', 't', 'dawn', 'aim'].map((n) => [n, gl.getUniformLocation(pr, n)]));
  let budget = matchMedia('(pointer: coarse)').matches ? 2.6e5 : 5.2e5; // сколько пикселей считаем за кадр
  function draw({ x, y, scale, t, dawn, aim }) {
    // свет мягкий, поэтому холст меньше экрана, а чёткий край даёт SVG поверх
    const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(1, Math.sqrt(budget / (w * h)));
    const W = Math.round(w * k), H = Math.round(h * k);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U.res, W, H); gl.uniform2f(U.org, x * k, y * k); gl.uniform1f(U.S, scale * k);
    gl.uniform1f(U.t, t); gl.uniform1f(U.dawn, dawn); gl.uniform2f(U.aim, aim[0], aim[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  draw.lighter = () => { budget = Math.max(7e4, budget * .6); };
  return draw;
}
