// Najwyższy poziom grafiki: poświata wokół jasnych miejsc i smugi światła między drzewami.
// Liczone z gotowego obrazu w ośmiokrotnie mniejszej skali, a na końcu dodawane do ekranu.

import * as THREE from 'three';

const FULL = 'varying vec2 q; void main(){ q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, options) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL, fragmentShader: `varying vec2 q;\n${fragmentShader}`, depthTest: false, depthWrite: false, ...options });

export class Glow {
  constructor(renderer) {
    this.renderer = renderer;
    this.camera = new THREE.Camera(); this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const target = () => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: false });
    this.half = target(); this.bright = target(); this.side = target(); this.soft = target(); this.rays = target();
    const map = () => ({ value: null }), px = { value: new THREE.Vector2() };
    this.sun = { value: new THREE.Vector3() };
    // Cztery próbki z wygładzaniem obejmują cały kwadrat 4 na 4, więc drobne światełka nie migoczą.
    const four = 'uniform sampler2D map; uniform vec2 px; vec3 four(){ return 0.25 * (texture2D(map, q + px * vec2(-1.0, -1.0)).rgb + texture2D(map, q + px * vec2(1.0, -1.0)).rgb + texture2D(map, q + px * vec2(-1.0, 1.0)).rgb + texture2D(map, q + px).rgb); }';
    this.shrink = pass({ map: map(), px }, `${four} void main(){ gl_FragColor = vec4(four(), 1.0); }`);
    this.pick = pass({ map: map(), px: { value: new THREE.Vector2() }, from: { value: 0.8 } }, `${four} uniform float from; void main(){ vec3 c = four(); float k = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(from, 1.0, k), 1.0); }`);
    this.blur = pass({ map: map(), step1: { value: new THREE.Vector2() } }, 'uniform sampler2D map; uniform vec2 step1; void main(){ vec3 c = texture2D(map, q).rgb * 0.2; c += (texture2D(map, q + step1 * 1.4).rgb + texture2D(map, q - step1 * 1.4).rgb) * 0.2; c += (texture2D(map, q + step1 * 3.3).rgb + texture2D(map, q - step1 * 3.3).rgb) * 0.13; c += (texture2D(map, q + step1 * 5.6).rgb + texture2D(map, q - step1 * 5.6).rgb) * 0.07; gl_FragColor = vec4(c, 1.0); }');
    this.shaft = pass({ map: map(), sun: this.sun, wide: { value: 1.5 } }, `uniform sampler2D map; uniform vec3 sun; uniform float wide;
      void main(){ vec2 d = (sun.xy - q) * 0.062, p = q + d * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5); vec3 c = vec3(0.0); float w = 1.0;
        for (int i = 0; i < 14; i++) { c += texture2D(map, p).rgb * w * smoothstep(0.42, 0.0, length((p - sun.xy) * vec2(wide, 1.0))); w *= 0.94; p += d; }
        gl_FragColor = vec4(c * sun.z / 9.5, 1.0); }`);
    this.mix = pass({ soft: map(), rays: map(), power: { value: 0.5 } }, 'uniform sampler2D soft, rays; uniform float power; void main(){ gl_FragColor = vec4(texture2D(soft, q).rgb * power + texture2D(rays, q).rgb, 1.0); }',
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }); // rozjaśnia bez wypalania
  }
  #size() {
    const s = this.renderer.getDrawingBufferSize(S);
    if (this.w === s.x && this.h === s.y) return;
    this.w = s.x; this.h = s.y;
    this.screen?.dispose();
    this.screen = new THREE.FramebufferTexture(s.x, s.y); this.screen.minFilter = this.screen.magFilter = THREE.LinearFilter;
    this.half.setSize(Math.ceil(s.x / 4), Math.ceil(s.y / 4));
    for (const t of [this.bright, this.side, this.soft, this.rays]) t.setSize(Math.ceil(s.x / 8), Math.ceil(s.y / 8));
    this.shaft.uniforms.wide.value = s.x / s.y;
  }
  #run(material, map, target) {
    if (map) material.uniforms.map.value = map.texture ?? map;
    this.quad.material = material;
    this.renderer.setRenderTarget(target); this.renderer.render(this.scene, this.camera);
  }
  warm() { for (const m of [this.shrink, this.pick, this.blur, this.shaft, this.mix]) { this.quad.material = m; this.renderer.compile(this.scene, this.camera); } }
  /** sun: położenie słońca na ekranie (0 do 1) i siła smug. from: od jakiej jasności zaczyna się poświata. */
  draw(sun, { power = 0.5, from = 0.8 } = {}) {
    const { renderer, bright, side, soft } = this;
    this.#size();
    renderer.copyFramebufferToTexture(this.screen);
    const auto = renderer.autoClear; renderer.autoClear = false;
    this.sun.value.copy(sun);
    this.shrink.uniforms.px.value.set(1 / this.w, 1 / this.h);
    this.#run(this.shrink, this.screen, this.half);
    this.pick.uniforms.px.value.set(0.5 / this.half.width, 0.5 / this.half.height); this.pick.uniforms.from.value = from;
    this.#run(this.pick, this.half, bright);
    this.blur.uniforms.step1.value.set(1 / bright.width, 0); this.#run(this.blur, bright, side);
    this.blur.uniforms.step1.value.set(0, 1 / bright.height); this.#run(this.blur, side, soft);
    this.#run(this.shaft, bright, this.rays);
    this.mix.uniforms.soft.value = soft.texture; this.mix.uniforms.rays.value = this.rays.texture; this.mix.uniforms.power.value = power;
    this.#run(this.mix, null, null);
    renderer.autoClear = auto;
  }
}
const S = new THREE.Vector2();
