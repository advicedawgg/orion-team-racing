// postfx.js — the ULTRA picture: bloom, boost streaks, a vignette and a light grade (THREE, browser only).
//
// main.js draws every view through post.frame(scene, cam). With post off (FANCY / FAST, 2P split screen) that is
// renderer.render() and nothing else. With post on, the scene goes into a 4x MSAA target first and a handful of
// full-screen passes put it on the canvas:
//   scene (MSAA, full res) → bright pass ½ → ¼ → ⅛ → 1/16 → tent upsamples blended back up to ½ (the bloom) → composite
// The scene target carries three's XR flag on purpose: three then treats it exactly like the canvas — every
// material tone-maps and sRGB-encodes in its own shader and `toneMapped: false` ones (sky, signs, glows) don't — so
//   1. with every effect at 0 the picture is the one FANCY draws, pixel for pixel, and
//   2. the program cache key is the same as for the canvas: switching post on or off compiles nothing.
// (`internalFormat: RGBA8` stops three picking SRGB8_ALPHA8 for the resolve texture — the shaders already encode.)
// The bloom works on those display-space values: a soft threshold on the brightest channel, so the additive flames,
// sparks, boost pads and item glows (all toneMapped:false, near 1.0) bloom hard and lit surfaces only at their
// highlights. Per-track strength: track env `bloom` / `bloomThr` (trackmesh.js THEMES, main.js loadTrack).
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// bright pass + first downsample (5 taps of the bilinear-filtered scene). What blooms: pixels whose brightest channel
// is near 1 — weighted up when they are colourful (flames, sparks, boost pads, item glows) and down when they are
// white (clouds, snow, kerbs, road lines), and almost off for the sky itself (the sky dome writes alpha 0).
const FRAG_BRIGHT = `
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThr; uniform float uKnee; uniform float uSky; uniform float uWhite; varying vec2 vUv;
vec3 bright(vec2 uv){
  vec4 t = texture2D(tMap, uv); vec3 c = t.rgb;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float w = smoothstep(uThr, uThr + uKnee, mx) * mix(uWhite, 1.0, smoothstep(0.12, 0.5, (mx - mn) / max(mx, 0.001))) * mix(uSky, 1.0, t.a);
  return c * w;
}
void main(){
  vec3 c = bright(vUv) * 4.0 + bright(vUv + uTexel) + bright(vUv - uTexel) + bright(vUv + vec2(uTexel.x, -uTexel.y)) + bright(vUv - vec2(uTexel.x, -uTexel.y));
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;
// dual-filter downsample / upsample (Marius Bjørge, "Bandwidth-efficient rendering")
const FRAG_DOWN = `
uniform sampler2D tMap; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv).rgb * 4.0 + texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb
    + texture2D(tMap, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tMap, vUv - vec2(uTexel.x, -uTexel.y)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;
const FRAG_UP = `
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uScatter; varying vec2 vUv;
void main(){
  vec2 h = uTexel;
  vec3 c = texture2D(tMap, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture2D(tMap, vUv + vec2(h.x * 2.0, 0.0)).rgb
    + texture2D(tMap, vUv + vec2(0.0, h.y * 2.0)).rgb + texture2D(tMap, vUv + vec2(0.0, -h.y * 2.0)).rgb
    + (texture2D(tMap, vUv + vec2(-h.x, h.y)).rgb + texture2D(tMap, vUv + vec2(h.x, h.y)).rgb
    + texture2D(tMap, vUv + vec2(h.x, -h.y)).rgb + texture2D(tMap, vUv + vec2(-h.x, -h.y)).rgb) * 2.0;
  gl_FragColor = vec4(c / 12.0, uScatter);   // blended over the sharper mip: mix(sharp, wide, scatter) — energy stays put
}`;
const FRAG_OUT = `
uniform sampler2D tScene; uniform sampler2D tBloom;
uniform float uBloom; uniform float uVig; uniform float uSat; uniform float uCon; uniform float uBoost;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 d = vUv - 0.5; float r2 = dot(d, d);
  vec3 c = texture2D(tScene, vUv).rgb;
  if (uBoost > 0.003) {                       // boost: the edges of the picture streak toward the middle (the kart stays sharp)
    vec2 st = d * (uBoost * 0.05 * smoothstep(0.04, 0.42, r2));
    c = c * 0.34 + texture2D(tScene, vUv - st * 0.34).rgb * 0.26 + texture2D(tScene, vUv - st * 0.67).rgb * 0.22 + texture2D(tScene, vUv - st).rgb * 0.18;
  }
  vec3 b = min(texture2D(tBloom, vUv).rgb * uBloom, vec3(1.0));
  c = 1.0 - (1.0 - c) * (1.0 - b);            // screen: glows add up without clipping flat
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = mix(c, c * c * (3.0 - 2.0 * c), uCon);  // a touch of S-curve
  c *= 1.0 - uVig * smoothstep(0.12, 0.62, r2);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither: no banding in the sky under the vignette
  gl_FragColor = vec4(c, 1.0);
}`;

/** Defaults of the look; a track's env overrides bloom / bloomThr (see setLook). */
export const LOOK = { bloom: 0.85, thr: 0.72, knee: 0.26, scatter: 0.62, sky: 0.08, white: 0.22, vig: 0.24, sat: 1.06, con: 0.14 };
const LEVELS = 4;   // bloom mip chain: ½, ¼, ⅛, 1/16 of the drawing buffer

export function createPost(renderer) {
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mk = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...extra });
  const M = {
    bright: mk(FRAG_BRIGHT, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uThr: { value: LOOK.thr }, uKnee: { value: LOOK.knee }, uSky: { value: LOOK.sky }, uWhite: { value: LOOK.white } }),
    down: mk(FRAG_DOWN, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } }),
    up: mk(FRAG_UP, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uScatter: { value: LOOK.scatter } }, { blending: THREE.NormalBlending, transparent: true }),
    out: mk(FRAG_OUT, { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: LOOK.bloom }, uVig: { value: LOOK.vig }, uSat: { value: LOOK.sat }, uCon: { value: LOOK.con }, uBoost: { value: 0 } }),
  };
  const quad = new THREE.Mesh(tri, M.out); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  let rtScene = null, chain = [], w = 0, h = 0;
  // half floats keep the dim tail of a glow smooth; 8-bit works too
  const hf = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');

  function alloc() {
    renderer.getDrawingBufferSize(size);
    const W = Math.max(8, size.x | 0), H = Math.max(8, size.y | 0);
    if (rtScene && W === w && H === h) return;
    w = W; h = H;
    if (!rtScene) {
      rtScene = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, colorSpace: THREE.SRGBColorSpace,
        depthBuffer: true, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      rtScene.texture.internalFormat = 'RGBA8';
      rtScene.texture.name = 'post-scene';
      rtScene.isXRRenderTarget = true;          // see the header: render into it exactly as into the canvas
      for (let i = 0; i < LEVELS; i++) {
        const t = new THREE.WebGLRenderTarget(8, 8, { type: hf ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
          generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        t.texture.name = 'post-bloom' + i; chain.push(t);
      }
    } else rtScene.setSize(w, h);
    for (let i = 0; i < LEVELS; i++) chain[i].setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)));
  }
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); raw(qScene, qCam); }
  // the quad passes use the render() captured at boot: a test tool that wraps renderer.render later (playtest,
  // realflow) still sees exactly one call per view — the scene pass — not nine
  const raw = renderer.render.bind(renderer);

  const post = {
    /** main.js: on = the quality tier wants post AND this is a single full-canvas view. */
    on: false,
    /** 0..1, eased by the chase camera (its boost FOV kick): streaks the picture's edges. */
    boost: 0,
    look: { ...LOOK },
    /** Per-track look (main.js loadTrack): env.bloom / env.bloomThr, anything missing = the default. */
    setLook(env = {}) {
      post.look = { ...LOOK, ...(env.bloom != null ? { bloom: env.bloom } : {}), ...(env.bloomThr != null ? { thr: env.bloomThr } : {}), ...(env.vignette != null ? { vig: env.vignette } : {}) };
    },
    /** Draw one view. Everything main.js renders goes through here. */
    frame(scene, cam) {
      if (!post.on) { renderer.render(scene, cam); return; }
      alloc();
      const info = renderer.info, auto = info.autoReset;
      if (auto) { info.autoReset = false; info.reset(); }       // info() = the whole frame, quad passes included
      const autoClear = renderer.autoClear;
      renderer.setRenderTarget(rtScene);
      renderer.render(scene, cam);
      renderer.autoClear = false;                                // every quad pass covers its whole target
      const L = post.look;
      M.bright.uniforms.tMap.value = rtScene.texture; M.bright.uniforms.uTexel.value.set(1 / w, 1 / h);
      M.bright.uniforms.uThr.value = L.thr; M.bright.uniforms.uKnee.value = L.knee; M.bright.uniforms.uSky.value = L.sky; M.bright.uniforms.uWhite.value = L.white;
      pass(M.bright, chain[0]);
      for (let i = 1; i < LEVELS; i++) {
        M.down.uniforms.tMap.value = chain[i - 1].texture; M.down.uniforms.uTexel.value.set(0.5 / chain[i - 1].width, 0.5 / chain[i - 1].height);
        pass(M.down, chain[i]);
      }
      for (let i = LEVELS - 1; i > 0; i--) {                     // blend each wider mip into the sharper one above it
        M.up.uniforms.tMap.value = chain[i].texture; M.up.uniforms.uTexel.value.set(0.5 / chain[i].width, 0.5 / chain[i].height);
        M.up.uniforms.uScatter.value = L.scatter;
        pass(M.up, chain[i - 1]);
      }
      const U = M.out.uniforms;
      U.tScene.value = rtScene.texture; U.tBloom.value = chain[0].texture;
      U.uBloom.value = L.bloom; U.uVig.value = L.vig; U.uSat.value = L.sat; U.uCon.value = L.con; U.uBoost.value = post.boost;
      pass(M.out, null);
      renderer.autoClear = autoClear;
      if (auto) info.autoReset = true;
    },
    /** Compile the pass shaders and allocate the targets now (startRace warm-up), so the first ULTRA frame isn't the slow one. */
    warm(scene, cam) { if (post.on) post.frame(scene, cam); },
    dispose() { rtScene?.dispose(); for (const t of chain) t.dispose(); rtScene = null; chain = []; w = h = 0; },
    get targets() { return rtScene ? [rtScene, ...chain] : []; },
  };
  return post;
}
