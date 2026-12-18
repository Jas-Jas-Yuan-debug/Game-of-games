import { THREE } from './vendor.js';

// Subpixel positions in units of a single pass's pixels. Two samples use the
// diagonal pair. Four cover all four quadrants of the pixel.
const offsets = [[-.25, -.25], [.25, .25], [-.25, .25], [.25, -.25]];

// Start at the two-pass size used by Retina Ultra on an M4. Probing a 36 MP
// default framebuffer first creates a much larger transient MSAA allocation.
function initialPassLimit(gl) {
  if (!gl.getContextAttributes()?.antialias) return Infinity;
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
  return gpu && /\bApple M4(?:[,)]|$)/.test(gpu) ? 18e6 : Infinity;
}

export class FrameSampler {
  constructor(renderer) {
    this.renderer = renderer;
    this.singlePassLimit = Infinity;
    this.initialPassLimit = initialPassLimit(renderer.getContext());
    this.recoveryPassLimit = Infinity;
    this.textures = [];
    this.samples = 1;
    this.additionalPass = false;
    this.screenCamera = new THREE.Camera();
    renderer.domElement.addEventListener('webglcontextlost', () => {
      const area = this.width * this.height;
      if (this.samples < 4 && area * this.samples > this.initialPassLimit) {
        // A failed Ultra pass should not be retried at the same attachment size.
        // The per-canvas recovery limit survives the normal hardware re-probe.
        this.recoveryPassLimit = Math.min(this.recoveryPassLimit, Math.ceil(area / 2));
      }
      // Detach these objects from Three's old resource caches while their
      // context is lost. Deleting old handles after restoration is invalid.
      this.releasePasses();
      this.logicalWidth = this.logicalHeight = 0;
    });
  }

  setSize(width, height, ratio) {
    const renderer = this.renderer, gl = renderer.getContext();
    const requested = Math.floor(width * ratio) * Math.floor(height * ratio);
    const limit = Math.min(this.singlePassLimit, this.initialPassLimit,
      requested > this.initialPassLimit ? this.recoveryPassLimit : Infinity);
    let samples = 1;
    while (samples < 4 && requested > limit * samples) samples *= 2;

    let passRatio;
    for (;;) {
      passRatio = ratio / Math.sqrt(samples);
      const desiredWidth = Math.floor(width * passRatio), desiredHeight = Math.floor(height * passRatio);
      const canvas = renderer.domElement;
      // Locomotion changes also update the FOV. Setting either canvas dimension
      // resets its physical backing store, even when the assigned value is identical.
      const sameSize = this.logicalWidth === width && this.logicalHeight === height &&
        this.passRatio === passRatio && canvas.width === desiredWidth && canvas.height === desiredHeight &&
        gl.drawingBufferWidth === this.width && gl.drawingBufferHeight === this.height;
      if (!sameSize) {
        if (this.samples > 1 && (samples !== this.samples || desiredWidth !== this.width || desiredHeight !== this.height)) {
          this.releasePasses();
        }
        renderer.setDrawingBufferSize(width, height, passRatio);
      }
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      if (!w || !h) return;
      if (w >= canvas.width && h >= canvas.height) break;
      // Browsers may enforce an additional area limit below their advertised
      // WebGL dimension limits. Split the work while preserving the full view.
      this.singlePassLimit = Math.min(this.singlePassLimit, w * h);
      if (samples === 4) break;
      samples *= 2;
    }
    this.width = gl.drawingBufferWidth;
    this.height = gl.drawingBufferHeight;
    this.logicalWidth = width;
    this.logicalHeight = height;
    this.passRatio = passRatio;
    renderer.setViewport(0, 0, this.width / passRatio, this.height / passRatio);
    if (samples === this.samples && (samples === 1 ||
        (this.textures[0].image.width === this.width && this.textures[0].image.height === this.height))) return;
    this.releasePasses();
    this.samples = samples;
    if (samples === 1) return;

    const uniforms = {};
    for (let i = 0; i < samples; i++) {
      const texture = new THREE.FramebufferTexture(this.width, this.height);
      this.textures.push(texture);
      uniforms['frame' + i] = {value: texture};
    }
    const material = new THREE.ShaderMaterial({
      uniforms, defines: {SAMPLES: samples},
      depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
      vertexShader: `
        varying vec2 coord;
        void main() { coord = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        varying vec2 coord;
        uniform sampler2D frame0, frame1;
        #if SAMPLES == 4
          uniform sampler2D frame2, frame3;
        #endif
        void main() {
          vec4 sum = sRGBTransferEOTF(texture2D(frame0, coord)) + sRGBTransferEOTF(texture2D(frame1, coord));
          #if SAMPLES == 4
            sum += sRGBTransferEOTF(texture2D(frame2, coord)) + sRGBTransferEOTF(texture2D(frame3, coord));
          #endif
          gl_FragColor = sum / float(SAMPLES);
          #include <colorspace_fragment>
        }`
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
  }

  releasePasses() {
    for (const texture of this.textures) texture.dispose();
    this.textures = [];
    if (this.quad) {
      this.quad.material.dispose();
      this.quad.geometry.dispose();
      this.quad = null;
    }
    this.samples = 1;
  }

  render(scene, camera) {
    const renderer = this.renderer;
    if (this.samples === 1) {
      renderer.render(scene, camera);
      return;
    }
    const projection = camera.projectionMatrix, e = projection.elements;
    const x = e[8], y = e[9];
    // Render the same simulation instant with the original materials and exposure.
    // All copies stay on the GPU. Restore the camera before the next game tick.
    try {
      for (let i = 0; i < this.samples; i++) {
        this.additionalPass = i > 0;
        e[8] = x + 2 * offsets[i][0] / this.width;
        e[9] = y + 2 * offsets[i][1] / this.height;
        camera.projectionMatrixInverse.copy(projection).invert();
        renderer.render(scene, camera);
        renderer.copyFramebufferToTexture(this.textures[i]);
      }
    } finally {
      e[8] = x;
      e[9] = y;
      camera.projectionMatrixInverse.copy(projection).invert();
      this.additionalPass = false;
    }
    renderer.render(this.quad, this.screenCamera);
  }
}
