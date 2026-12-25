// Texturen einmal beim Start auf der Grafikkarte malen, danach kosten sie im Bild fast nichts.
import * as THREE from 'three';

export const NOISE = /* glsl */ `
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 17.17)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; mat2 m = mat2(.8,.6,-.6,.8); for(int i=0;i<6;i++){ s += a*vn(p); p = m*p*2.03+3.1; a *= .5; } return s; }
// periodisches Rauschen für Kacheln
float pvn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h1(mod(i,n)), h1(mod(i+vec2(1,0),n)), f.x), mix(h1(mod(i+vec2(0,1),n)), h1(mod(i+vec2(1,1),n)), f.x), f.y); }
float pfbm(vec2 p, float n){ float a = .5, s = 0.; for(int i=0;i<6;i++){ s += a*pvn(p, n); p *= 2.; n *= 2.; a *= .5; } return s; }
`;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
quad.frustumCulled = false;

export function pass(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget, mat: THREE.Material, clear = true) {
  const auto = renderer.autoClear; renderer.autoClear = clear;
  quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, cam); renderer.setRenderTarget(null); renderer.autoClear = auto;
}
/** `body` setzt `vec4 o` aus `vec2 uv` (0..1). */
export function bake(renderer: THREE.WebGLRenderer, size: number, body: string, opt: { srgb?: boolean; repeat?: boolean; uniforms?: Record<string, THREE.IUniform>; extra?: string } = {}) {
  const t = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: 8 });
  if (opt.repeat) t.texture.wrapS = t.texture.wrapT = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ uniforms: opt.uniforms ?? {}, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 uv_; void main(){ uv_ = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 uv_; ${NOISE} ${opt.extra ?? ''} void main(){ vec2 uv = uv_; vec4 o = vec4(0.,0.,0.,1.); ${body} gl_FragColor = o; }` });
  pass(renderer, t, m); m.dispose();
  return t;
}
