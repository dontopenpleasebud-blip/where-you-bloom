import * as THREE from 'three';

export interface RibbonStrandSpec {
  index: number;
  baseY: number;
  baseZ: number;
  ampX: number;
  ampY: number;
  widthScale: number;
  phaseOffset: number;
  twistTurns: number;
}

export interface RibbonDeformParams {
  revealProgress: number; // 0: weaving across frame -> 1: parted gently outward
  waveAmp: number;
  widthMultiplier: number;
  elapsedSeconds: number;
  motionScale: number;
}

const RIBBON_SPECS: readonly RibbonStrandSpec[] = [
  { index: 0, baseY: 0.42, baseZ: 0.38, ampX: 2.35, ampY: 0.48, widthScale: 0.22, phaseOffset: 0.0, twistTurns: 1.4 },
  { index: 1, baseY: 0.14, baseZ: 0.52, ampX: 2.55, ampY: 0.42, widthScale: 0.26, phaseOffset: 1.35, twistTurns: -1.6 },
  { index: 2, baseY: -0.14, baseZ: 0.45, ampX: 2.45, ampY: 0.46, widthScale: 0.24, phaseOffset: 2.6, twistTurns: 1.8 },
  { index: 3, baseY: -0.44, baseZ: 0.30, ampX: 2.20, ampY: 0.38, widthScale: 0.19, phaseOffset: 3.9, twistTurns: -1.2 },
  { index: 4, baseY: 0.65, baseZ: 0.22, ampX: 2.15, ampY: 0.35, widthScale: 0.16, phaseOffset: 5.1, twistTurns: 1.1 },
];

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(0.0001, e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic CPU silk ribbon evaluator (also mirrored by GPU shader) used by
 * automated regression tests to assert bounded, finite silk deformation curves.
 */
export function evaluateRibbonWorldPoint(
  u: number,
  v: number,
  spec: RibbonStrandSpec,
  params: RibbonDeformParams,
  out: THREE.Vector3,
): THREE.Vector3 {
  const reveal = Math.max(0, Math.min(1, params.revealProgress));
  const openShift = smoothstep(0.32, 0.92, reveal);
  const tPhase = params.elapsedSeconds * 1.15 * params.motionScale + spec.phaseOffset;

  const s = u * 2 - 1;
  const xSpine = s * spec.ampX + Math.sin(u * Math.PI * 1.5 + tPhase * 0.4) * 0.24;
  // Sweep ribbons gently vertically out of center viewport as openShift -> 1
  const dirSign = spec.baseY >= 0 ? 1 : -1;
  const partY = dirSign * openShift * 1.48;
  const ySpine =
    spec.baseY +
    partY +
    Math.sin(u * Math.PI * 2.2 + tPhase) * spec.ampY * 0.55 * params.waveAmp;
  const zSpine =
    spec.baseZ +
    Math.cos(u * Math.PI * 1.6 - tPhase * 0.7) * 0.38 -
    openShift * 0.35;

  const widthTaper = Math.sin(u * Math.PI) * spec.widthScale * params.widthMultiplier;
  const twist = u * spec.twistTurns * Math.PI + Math.sin(tPhase * 0.6) * 0.35;
  const halfW = v * widthTaper;

  out.set(
    xSpine + Math.sin(twist) * 0.06 * halfW,
    ySpine + Math.cos(twist) * halfW,
    zSpine + Math.sin(twist) * halfW,
  );
  return out;
}

const RIBBON_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aRibbonMeta; // x: baseY, y: baseZ, z: ampX, w: ampY
  attribute vec3 aRibbonStyle; // x: widthScale, y: phaseOffset, z: twistTurns

  uniform float uTime;
  uniform float uMotionScale;
  uniform float uRevealProgress;
  uniform float uWaveAmp;
  uniform float uWidthScale;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  float smoothStepVal(float e0, float e1, float x) {
    float t = clamp((x - e0) / max(0.0001, e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  vec3 evalRibbon(float u, float v) {
    float baseY = aRibbonMeta.x;
    float baseZ = aRibbonMeta.y;
    float ampX = aRibbonMeta.z;
    float ampY = aRibbonMeta.w;
    float wScale = aRibbonStyle.x;
    float phase = aRibbonStyle.y;
    float twistTurns = aRibbonStyle.z;

    float openShift = smoothStepVal(0.32, 0.92, clamp(uRevealProgress, 0.0, 1.0));
    float tPhase = uTime * 1.15 * uMotionScale + phase;

    float s = u * 2.0 - 1.0;
    float xSpine = s * ampX + sin(u * 4.71239 + tPhase * 0.4) * 0.24;
    float dirSign = baseY >= 0.0 ? 1.0 : -1.0;
    float ySpine = baseY + dirSign * openShift * 1.48
      + sin(u * 6.9115 + tPhase) * ampY * 0.55 * uWaveAmp;
    float zSpine = baseZ + cos(u * 5.0265 - tPhase * 0.7) * 0.38 - openShift * 0.35;

    float widthTaper = sin(clamp(u, 0.0, 1.0) * 3.14159265) * wScale * uWidthScale;
    float twist = u * twistTurns * 3.14159265 + sin(tPhase * 0.6) * 0.35;
    float halfW = v * widthTaper;

    return vec3(
      xSpine + sin(twist) * 0.06 * halfW,
      ySpine + cos(twist) * halfW,
      zSpine + sin(twist) * halfW
    );
  }

  void main() {
    float u = position.x;
    float v = position.y;
    vUv = vec2(u, v * 0.5 + 0.5);

    vec3 p0 = evalRibbon(u, v);
    vec3 du = u < 0.98 ? evalRibbon(u + 0.015, v) - p0 : p0 - evalRibbon(u - 0.015, v);
    vec3 dv = v < 0.9 ? evalRibbon(u, v + 0.08) - p0 : p0 - evalRibbon(u, v - 0.08);
    vec3 nLocal = normalize(cross(du, dv) + vec3(0.0, 0.0, 0.0001));

    vec4 worldPos = modelMatrix * vec4(p0, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * nLocal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RIBBON_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uKeyLightDir;
  uniform vec3 uSilkColorA;
  uniform vec3 uSilkColorB;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    if (uOpacity <= 0.004) discard;

    vec3 N = normalize(vNormalWorld);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyLightDir);

    float wrap = max(0.0, (dot(N, L) + 0.45) / 1.45);
    float sheen = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    float tipFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float edgeSoft = smoothstep(0.0, 0.16, min(vUv.y, 1.0 - vUv.y));

    vec3 silkBase = mix(uSilkColorA, uSilkColorB, vUv.x * 0.65 + sheen * 0.35);
    vec3 col = silkBase * (0.28 + wrap * 0.72) + vec3(0.99, 0.90, 0.84) * (sheen * 0.42);
    float alpha = uOpacity * tipFade * edgeSoft * 0.92;
    if (alpha <= 0.004) discard;

    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Reusable single-draw-call deformable silk ribbon engine (5 curved translucent bands)
 * with analytical finite-difference GPU normals, wind waves, and portrait parting reveals.
 */
export class LivingRibbonEngine {
  private readonly mesh: THREE.Mesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private disposed = false;

  constructor() {
    this.geometry = this.buildMergedRibbonGeometry(RIBBON_SPECS);
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uMotionScale: { value: 1 },
        uRevealProgress: { value: 0 },
        uWaveAmp: { value: 1 },
        uWidthScale: { value: 1 },
        uOpacity: { value: 0 },
        uKeyLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.5).normalize() },
        uSilkColorA: { value: new THREE.Color('#c86d88') },
        uSilkColorB: { value: new THREE.Color('#f4d8c4') },
      },
      vertexShader: RIBBON_VERTEX_SHADER,
      fragmentShader: RIBBON_FRAGMENT_SHADER,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }

  public getObject(): THREE.Mesh {
    return this.mesh;
  }

  public getSpecs(): readonly RibbonStrandSpec[] {
    return RIBBON_SPECS;
  }

  public update(params: {
    visibility: number;
    revealProgress: number;
    waveAmp: number;
    widthScale: number;
    elapsedSeconds: number;
    reducedMotion: boolean;
    keyLightDir?: THREE.Vector3;
  }): void {
    if (this.disposed) return;

    const vis = Math.max(0, Math.min(1, params.visibility));
    if (vis <= 0.004) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;

    const u = this.material.uniforms;
    u.uOpacity.value = vis;
    u.uRevealProgress.value = Math.max(0, Math.min(1, params.revealProgress));
    u.uWaveAmp.value = params.waveAmp;
    u.uWidthScale.value = params.widthScale;
    u.uTime.value = params.elapsedSeconds;
    u.uMotionScale.value = params.reducedMotion ? 0.14 : 1.0;
    if (params.keyLightDir) {
      u.uKeyLightDir.value.copy(params.keyLightDir);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.geometry.dispose();
    this.material.dispose();
  }

  private buildMergedRibbonGeometry(specs: readonly RibbonStrandSpec[]): THREE.BufferGeometry {
    const segU = 56;
    const segV = 4;
    const cols = segU + 1;
    const rows = segV + 1;
    const vertsPerStrand = cols * rows;
    const trisPerStrand = segU * segV * 2;

    const totalVerts = specs.length * vertsPerStrand;
    const positions = new Float32Array(totalVerts * 3);
    const meta = new Float32Array(totalVerts * 4);
    const style = new Float32Array(totalVerts * 3);
    const indices = new Uint16Array(specs.length * trisPerStrand * 3);

    let vPtr = 0;
    let iPtr = 0;

    for (let sIdx = 0; sIdx < specs.length; sIdx++) {
      const spec = specs[sIdx];
      const baseVertex = sIdx * vertsPerStrand;

      for (let r = 0; r < rows; r++) {
        const v = (r / segV) * 2 - 1;
        for (let c = 0; c < cols; c++) {
          const u = c / segU;
          const v3 = vPtr * 3;
          const v4 = vPtr * 4;

          positions[v3] = u;
          positions[v3 + 1] = v;
          positions[v3 + 2] = 0;

          meta[v4] = spec.baseY;
          meta[v4 + 1] = spec.baseZ;
          meta[v4 + 2] = spec.ampX;
          meta[v4 + 3] = spec.ampY;

          style[v3] = spec.widthScale;
          style[v3 + 1] = spec.phaseOffset;
          style[v3 + 2] = spec.twistTurns;

          vPtr += 1;
        }
      }

      for (let r = 0; r < segV; r++) {
        for (let c = 0; c < segU; c++) {
          const a = baseVertex + r * cols + c;
          const b = a + 1;
          const c0 = a + cols;
          const d = c0 + 1;
          indices[iPtr++] = a;
          indices[iPtr++] = b;
          indices[iPtr++] = d;
          indices[iPtr++] = a;
          indices[iPtr++] = d;
          indices[iPtr++] = c0;
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('aRibbonMeta', new THREE.BufferAttribute(meta, 4));
    geom.setAttribute('aRibbonStyle', new THREE.BufferAttribute(style, 3));
    geom.setIndex(new THREE.BufferAttribute(indices, 1));
    return geom;
  }
}
