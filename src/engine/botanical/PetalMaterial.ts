import * as THREE from 'three';

const PETAL_VERTEX_SHADER = /* glsl */ `
  attribute vec4 aPetalConfig; // x: layerNorm, y: goldenAngle, z: widthScale, w: lengthScale
  attribute vec4 aPetalStyle;  // x: seed01, y: baseTilt, z: radialOffset, w: maxOpenAngle
  attribute vec4 aPetalDetach; // x: detachOrder, y: flightYaw, z: flightLift, w: flightSpread

  uniform float uBloomProgress;
  uniform float uSeparationProgress;
  uniform float uPetalWidth;
  uniform float uCurvature;
  uniform float uCupping;
  uniform float uEdgeCurl;
  uniform float uWindStrength;
  uniform float uTime;
  uniform float uMotionScale;
  uniform float uTapStrength;
  uniform vec3 uTapWorldPos;
  uniform float uCelestialShift;
  uniform float uFormMorph; // 0 = Rose, 1 = Luminous Lotus, 2 = Celestial Star Flower
  uniform float uImprovedBotanical; // 1.0 = upgraded geometry/lighting, 0.0 = baseline A/B comparison

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vLayer;
  varying float vSeed;
  varying float vDetach;

  float smoothStepVal(float e0, float e1, float x) {
    float t = clamp((x - e0) / max(0.0001, e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  float safePow(float base, float expVal) {
    return pow(max(base, 0.0001), expVal);
  }

  vec3 evalPetalWorld(float u, float v) {
    float layer = aPetalConfig.x;
    float goldenAngle = aPetalConfig.y;
    float widthScale = aPetalConfig.z;
    float lengthScale = aPetalConfig.w;

    float seed = aPetalStyle.x;
    float baseTilt = aPetalStyle.y;
    float radialOffset = aPetalStyle.z;
    float maxOpenAngle = aPetalStyle.w;

    float openStart = (1.0 - layer) * 0.20;
    float openEnd = min(1.0, openStart + 0.68);
    float localOpen = smoothStepVal(openStart, openEnd, uBloomProgress);

    float lotusM = smoothStepVal(0.0, 1.0, min(1.0, uFormMorph));
    float celM = smoothStepVal(1.0, 2.0, uFormMorph);
    float imp = clamp(uImprovedBotanical, 0.0, 1.0);

    // Morph petal silhouette smoothly with smooth non-degenerate tip bevels (no vertex pinches)
    float vClamped = clamp(v, 0.0, 1.0);
    float roseWidth = 0.08 + 0.92 * safePow(smoothStepVal(0.0, 0.78, vClamped), 0.78);
    float lotusBase = mix(
      sin(vClamped * 3.14159265 * 0.92) * 1.08,
      0.11 + 0.97 * smoothStepVal(0.0, 0.36, vClamped) * (1.0 - 0.86 * smoothStepVal(0.62, 1.0, vClamped)),
      imp
    );
    float celBase = mix(
      safePow(sin(vClamped * 3.14159265), 0.72) * 0.68,
      (0.06 + 0.64 * safePow(sin(vClamped * 3.14159265), 0.85)) * sqrt(max(0.04, 1.0 - vClamped * vClamped * 0.92)),
      imp
    );
    float celNeedle = mix(lotusBase, celBase, celM);
    float widthProfile = mix(roseWidth, celNeedle, lotusM);

    // Soft rose obovate apex dimple & natural asymmetric scallop
    float notchDip = imp * (1.0 - lotusM) * smoothStepVal(0.84, 1.0, vClamped) * (0.045 * (1.0 - u * u) - 0.018 * abs(u));
    float domeTop = sqrt(max(0.0, 1.0 - 0.84 * u * u));
    float asym = 1.0 + u * (seed - 0.5) * 0.08;

    float baseW = 0.44 * widthScale * uPetalWidth * asym * mix(1.0, 0.88, celM * 0.65);
    float baseL = 0.92 * lengthScale * mix(1.0, 1.12, lotusM * (1.0 - celM)) * mix(1.0, 1.32, celM);

    float arcSpread = baseW * widthProfile * (0.72 + 0.28 * localOpen);
    float wrapRadius = max(
      0.09,
      radialOffset * 1.12 + 0.052 + sin(vClamped * 3.14159265 * 0.85) * 0.065 + localOpen * 0.22 + celM * 0.14
    );
    float wrapAngle = clamp((u * arcSpread) / wrapRadius, -1.38, 1.38);
    float xLocal = sin(wrapAngle) * wrapRadius;
    float wrapDepthZ = -(1.0 - cos(wrapAngle)) * wrapRadius;

    float yRaw = (vClamped * mix(0.58 + 0.42 * domeTop, 0.35 + 0.65 * sin(vClamped * 1.570796), lotusM) - notchDip) * baseL;

    float bellyCurve = sin(vClamped * 3.14159265 * 0.82) * (0.045 + 0.032 * (1.0 - localOpen)) * uCurvature;
    float budTipClasp = -safePow(vClamped, 1.8) * 0.085 * (1.0 - localOpen) * (1.0 - lotusM);
    float cupProfile = sin(vClamped * 3.14159265 * 0.88);
    float cupZ = -(1.0 - u * u) * (0.045 + 0.030 * (1.0 - localOpen) + lotusM * 0.055) * uCupping * cupProfile;

    // Micro organic lengthwise flute folds for velvet depth
    float flute = imp * sin(u * 3.14159265 * 2.5 + seed * 6.28) * 0.012 * smoothStepVal(0.25, 0.95, vClamped);

    float lipZone = safePow(smoothStepVal(0.56, 1.0, vClamped), 2.15);
    float tipReflex = lipZone * (0.45 + 0.55 * (1.0 - u * u)) * (0.058 + imp * 0.036) * uEdgeCurl * (0.06 + 0.94 * localOpen) * (1.0 - lotusM * 0.55);
    tipReflex -= celM * lipZone * 0.065;
    float marginCurl = lipZone * smoothStepVal(0.42, 1.0, abs(u)) * (0.038 + imp * 0.022) * uEdgeCurl * localOpen;

    float zLocal = wrapDepthZ + bellyCurve + budTipClasp + cupZ + tipReflex + marginCurl + flute;

    float windPhase = uTime * 1.10 * uMotionScale + goldenAngle;
    float windBend = sin(windPhase) * 0.032 * uWindStrength * uMotionScale * (0.35 + 0.65 * layer) * v;
    float tapWave = uTapStrength * 0.085 * uMotionScale * sin(uTime * 7.2 - layer * 4.2) * v;

    float lotusTilt = mix(baseTilt, 0.22 + (1.0 - layer) * 0.28, lotusM * 0.85) + celM * (0.28 + (1.0 - layer) * 0.22);
    float tiltAngle = lotusTilt + localOpen * maxOpenAngle * mix(0.68 + 0.32 * v, 0.72, lotusM) + windBend + tapWave;
    float cosT = cos(tiltAngle);
    float sinT = sin(tiltAngle);

    float yTilted = yRaw * cosT - zLocal * sinT;
    float zTilted = yRaw * sinT + zLocal * cosT + radialOffset;

    float twist = u * 0.05 * (seed - 0.5) * v;
    float angle = goldenAngle + twist + celM * uTime * 0.14 * uMotionScale * mix(0.2, 1.0, 1.0 - layer);
    float cosA = cos(angle);
    float sinA = sin(angle);

    vec3 pos = vec3(
      xLocal * cosA + zTilted * sinA,
      yTilted - 0.09 + (1.0 - layer) * 0.07,
      -xLocal * sinA + zTilted * cosA
    );

    float sepDelay = aPetalDetach.x * 0.42;
    float sepT = smoothStepVal(sepDelay, min(1.0, sepDelay + 0.58), uSeparationProgress);
    if (sepT > 0.0001) {
      float tumble = sepT * (1.25 + seed * 1.65);
      float cT = cos(tumble);
      float sT = sin(tumble);
      vec3 centered = pos - vec3(0.0, 0.25, 0.0);
      pos = vec3(
        centered.x,
        centered.y * cT - centered.z * sT,
        centered.y * sT + centered.z * cT
      ) + vec3(0.0, 0.25, 0.0);

      pos.z += sin(uTime * 2.2 * uMotionScale + v * 2.8 + seed * 9.0) * 0.035 * sepT;

      float spiral = sepT * (1.8 + seed * 1.4) + aPetalDetach.y + uTime * 0.22 * uMotionScale * sepT;
      float radialOut = safePow(sepT, 0.85) * aPetalDetach.w;
      pos.x += cos(spiral) * radialOut * 1.15;
      pos.y += sin(sepT * 3.14159265 * 0.85) * 0.18 + sepT * aPetalDetach.z;
      pos.z += sin(spiral) * radialOut * 0.72;
    }

    return pos;
  }

  void main() {
    float u = position.x;
    float v = position.y;
    vUv = uv;
    vLayer = aPetalConfig.x;
    vSeed = aPetalStyle.x;

    float sepDelay = aPetalDetach.x * 0.42;
    vDetach = smoothStepVal(sepDelay, min(1.0, sepDelay + 0.58), uSeparationProgress);

    vec3 p0 = evalPetalWorld(u, v);
    vec3 du = u < 0.97
      ? (evalPetalWorld(min(0.998, u + 0.022), v) - p0)
      : (p0 - evalPetalWorld(u - 0.022, v));
    vec3 dv = v < 0.97
      ? (evalPetalWorld(u, min(0.998, v + 0.022)) - p0)
      : (p0 - evalPetalWorld(u, v - 0.022));
    vec3 crossed = cross(du, dv);
    vec3 localNormal = normalize(length(crossed) > 0.00001 ? crossed : vec3(0.0, 1.0, 0.0));

    if (uTapStrength > 0.001) {
      vec3 worldRough = (modelMatrix * vec4(p0, 1.0)).xyz;
      float tapDist = length(worldRough.xy - uTapWorldPos.xy);
      float tapFalloff = smoothstep(1.4, 0.05, tapDist) * uTapStrength * uMotionScale;
      p0 += localNormal * tapFalloff * 0.04 * sin(uTime * 10.0 - tapDist * 4.0);
    }

    vec4 worldPos = modelMatrix * vec4(p0, 1.0);
    vWorldPos = worldPos.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * localNormal);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const PETAL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uBaseColor;
  uniform vec3 uMidColor;
  uniform vec3 uTipColor;
  uniform vec3 uCelestialColor;
  uniform vec3 uKeyLightDir;
  uniform vec3 uKeyLightColor;
  uniform vec3 uRimLightDir;
  uniform vec3 uRimLightColor;
  uniform float uKeyIntensity;
  uniform float uOpacity;
  uniform float uCelestialShift;
  uniform float uFormMorph;
  uniform float uTapStrength;
  uniform float uImprovedBotanical;

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vLayer;
  varying float vSeed;
  varying float vDetach;

  float safePowF(float base, float expVal) {
    return pow(max(base, 0.0001), expVal);
  }

  void main() {
    if (uOpacity <= 0.004) discard;

    vec3 N = normalize(vNormalWorld);
    if (!gl_FrontFacing) {
      N = -N;
    }
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyLightDir);
    vec3 Lrim = normalize(uRimLightDir);
    vec3 Lfill = normalize(vec3(-0.6, 0.25, 0.72));

    float u = vUv.x * 2.0 - 1.0;
    float v = vUv.y;
    float imp = clamp(uImprovedBotanical, 0.0, 1.0);

    // Delicate organic botanical venation
    float veinCoord = abs(u) * (2.2 - v * 0.8) - safePowF(v, 0.72) * 1.05;
    float veinA = sin(veinCoord * 15.0 + sin(v * 10.0 + u * 4.5) * 1.2 + vSeed * 5.0) * 0.5 + 0.5;
    float veinB = sin(veinCoord * 31.0 - v * 8.0 + u * 9.0 + vSeed * 11.0) * 0.5 + 0.5;
    float veinDetail = mix(veinA, veinB, 0.42);

    vec3 petalTint = mix(uBaseColor, uMidColor, smoothstep(0.14, 0.68, v));
    petalTint = mix(petalTint, uTipColor, smoothstep(0.72, 0.99, v));
    float whorlDepth = mix(0.60, 1.06, vLayer * 0.72 + v * 0.28);
    petalTint *= whorlDepth * mix(0.96 + 0.05 * veinDetail, 0.93 + 0.11 * veinDetail, imp);

    // Sacred Blush Lotus morph -> Celestial Sapphire Star Flower morph
    float lotusTintW = clamp(uFormMorph, 0.0, 1.0) * (1.0 - smoothstep(1.0, 1.85, uFormMorph)) * 0.88;
    petalTint = mix(petalTint, mix(vec3(0.90, 0.48, 0.64), vec3(0.99, 0.92, 0.85), smoothstep(0.22, 0.95, v)), lotusTintW);
    petalTint = mix(petalTint, uCelestialColor * (0.48 + 0.68 * v), max(uCelestialShift, smoothstep(1.0, 1.85, uFormMorph)));

    float wrapDiff = max(0.0, (dot(N, L) + 0.44) / 1.44);
    float fillDiff = max(0.0, (dot(N, Lfill) + 0.35) / 1.35) * imp;
    float innerAO = mix(0.24, 1.0, smoothstep(0.06, 0.84, v) * (0.34 + 0.66 * vLayer));
    // Keep detached petals visibly shaded instead of disappearing into flat silhouettes
    innerAO = mix(innerAO, max(innerAO, 0.72), vDetach * imp);

    float thinness = smoothstep(0.28, 0.96, v) * (0.45 + 0.55 * abs(u));
    vec3 backVec = normalize(L + N * 0.45);
    float sss = safePowF(clamp(dot(V, -backVec), 0.0, 1.0), 2.5) * thinness;
    float rimSss = safePowF(clamp(dot(V, -normalize(Lrim + N * 0.35)), 0.0, 1.0), 2.2) * thinness;

    float fresnel = safePowF(max(0.0, 1.0 - max(dot(N, V), 0.0)), 3.1);
    float velvetSpec = safePowF(max(dot(N, normalize(L + V)), 0.0), 18.0) * mix(0.045, 0.09, imp) * (0.7 + 0.3 * veinDetail);
    float edgeHighlight = smoothstep(0.75, 0.98, abs(u)) * 0.14 * imp + smoothstep(0.88, 1.0, v) * 0.16 * imp;

    vec3 innerBounce = mix(vec3(0.32, 0.04, 0.12), vec3(0.14, 0.22, 0.46), uCelestialShift);
    vec3 litColor = petalTint * (0.16 + wrapDiff * uKeyIntensity * 0.78 + fillDiff * 0.24) * innerAO;
    litColor += innerBounce * (1.0 - innerAO) * (0.52 + 0.48 * wrapDiff);
    litColor += petalTint * uKeyLightColor * (sss * mix(0.36, 0.52, imp) * uKeyIntensity);
    litColor += uRimLightColor * (rimSss * mix(0.30, 0.46, imp) + fresnel * mix(0.18, 0.36, imp) * (0.35 + 0.65 * v));
    litColor += uKeyLightColor * (velvetSpec + edgeHighlight * (0.45 + 0.55 * wrapDiff));

    // Subtle separation contrast border so tumbling vortex petals read as sculptural ribbons
    litColor += uKeyLightColor * (vDetach * imp * fresnel * 0.28);
    litColor += uRimLightColor * (uTapStrength * 0.14 * smoothstep(0.45, 1.0, v));

    float detachFade = 1.0 - smoothstep(0.82, 1.0, vDetach) * 0.58;
    float alpha = clamp(uOpacity * detachFade, 0.0, 1.0);

    gl_FragColor = vec4(litColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface PetalMaterialHandle {
  material: THREE.ShaderMaterial;
  dispose: () => void;
}

export function createPetalMaterial(): PetalMaterialHandle {
  const material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true,
    uniforms: {
      uBloomProgress: { value: 0.65 },
      uSeparationProgress: { value: 0 },
      uPetalWidth: { value: 1.0 },
      uCurvature: { value: 1.0 },
      uCupping: { value: 1.0 },
      uEdgeCurl: { value: 1.0 },
      uWindStrength: { value: 1.0 },
      uTime: { value: 0 },
      uMotionScale: { value: 1.0 },
      uTapStrength: { value: 0 },
      uTapWorldPos: { value: new THREE.Vector3(0, 0, 0) },
      uBaseColor: { value: new THREE.Color('#420d1d') },
      uMidColor: { value: new THREE.Color('#a42e4d') },
      uTipColor: { value: new THREE.Color('#eba4af') },
      uCelestialColor: { value: new THREE.Color('#6f9ae8') },
      uKeyLightDir: { value: new THREE.Vector3(0.55, 0.82, 0.45).normalize() },
      uKeyLightColor: { value: new THREE.Color('#ffe0c4') },
      uRimLightDir: { value: new THREE.Vector3(-0.75, 0.35, -0.75).normalize() },
      uRimLightColor: { value: new THREE.Color('#eb93aa') },
      uKeyIntensity: { value: 1.1 },
      uOpacity: { value: 1.0 },
      uCelestialShift: { value: 0.0 },
      uFormMorph: { value: 0.0 },
      uImprovedBotanical: { value: 1.0 },
    },
    vertexShader: PETAL_VERTEX_SHADER,
    fragmentShader: PETAL_FRAGMENT_SHADER,
  });

  return {
    material,
    dispose: () => material.dispose(),
  };
}
