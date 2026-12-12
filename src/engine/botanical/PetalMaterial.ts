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

    // Morph petal silhouette smoothly from broad obovate rose -> cupped sacred lotus -> elongated star flower
    float vClamped = clamp(v, 0.0, 1.0);
    float roseWidth = 0.08 + 0.92 * pow(smoothStepVal(0.0, 0.78, vClamped), 0.78);
    float lotusTaper = sin(vClamped * 3.14159265 * 0.92) * 1.08;
    float celNeedle = mix(lotusTaper, pow(sin(vClamped * 3.14159265), 0.72) * 0.68, celM);
    float widthProfile = mix(roseWidth, celNeedle, lotusM);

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

    float yRaw = vClamped * mix(0.58 + 0.42 * domeTop, 0.35 + 0.65 * sin(vClamped * 1.570796), lotusM) * baseL;

    float bellyCurve = sin(vClamped * 3.14159265 * 0.82) * (0.045 + 0.032 * (1.0 - localOpen)) * uCurvature;
    float budTipClasp = -pow(vClamped, 1.8) * 0.085 * (1.0 - localOpen) * (1.0 - lotusM);
    float cupProfile = sin(vClamped * 3.14159265 * 0.88);
    float cupZ = -(1.0 - u * u) * (0.045 + 0.030 * (1.0 - localOpen) + lotusM * 0.055) * uCupping * cupProfile;

    float lipZone = pow(smoothStepVal(0.56, 1.0, vClamped), 2.15);
    float tipReflex = lipZone * (0.45 + 0.55 * (1.0 - u * u)) * 0.058 * uEdgeCurl * (0.06 + 0.94 * localOpen) * (1.0 - lotusM * 0.55);
    tipReflex -= celM * lipZone * 0.065; // celestial tips arch subtly upward like starlight rays
    float marginCurl = lipZone * smoothStepVal(0.42, 1.0, abs(u)) * 0.038 * uEdgeCurl * localOpen;

    float zLocal = wrapDepthZ + bellyCurve + budTipClasp + cupZ + tipReflex + marginCurl;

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
      float radialOut = pow(sepT, 0.85) * aPetalDetach.w;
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
      ? (evalPetalWorld(u + 0.022, v) - p0)
      : (p0 - evalPetalWorld(u - 0.022, v));
    vec3 dv = v < 0.97
      ? (evalPetalWorld(u, v + 0.022) - p0)
      : (p0 - evalPetalWorld(u, v - 0.022));
    vec3 localNormal = normalize(cross(du, dv) + vec3(0.0, 0.0001, 0.0));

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

  varying vec2 vUv;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vLayer;
  varying float vSeed;
  varying float vDetach;

  void main() {
    if (uOpacity <= 0.004) discard;

    vec3 N = normalize(vNormalWorld);
    if (!gl_FrontFacing) {
      N = -N;
    }
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uKeyLightDir);
    vec3 Lrim = normalize(uRimLightDir);

    float u = vUv.x * 2.0 - 1.0;
    float v = vUv.y;

    // Soft organic irregular rose veining (no uniform vertical stripes)
    float veinCoord = abs(u) * (2.2 - v * 0.8) - pow(v, 0.72) * 1.05;
    float veinA = sin(veinCoord * 15.0 + sin(v * 10.0 + u * 4.5) * 1.2 + vSeed * 5.0) * 0.5 + 0.5;
    float veinB = sin(veinCoord * 31.0 - v * 8.0 + u * 9.0 + vSeed * 11.0) * 0.5 + 0.5;
    float veinDetail = mix(veinA, veinB, 0.42);

    vec3 petalTint = mix(uBaseColor, uMidColor, smoothstep(0.16, 0.70, v));
    petalTint = mix(petalTint, uTipColor, smoothstep(0.74, 0.99, v));
    float whorlDepth = mix(0.62, 1.04, vLayer * 0.72 + v * 0.28);
    petalTint *= whorlDepth * (0.96 + 0.05 * veinDetail);

    petalTint = mix(petalTint, mix(vec3(0.92, 0.56, 0.68), vec3(0.99, 0.90, 0.82), smoothstep(0.25, 0.95, v)), clamp(uFormMorph, 0.0, 1.0) * (1.0 - smoothstep(1.0, 1.85, uFormMorph)) * 0.85);
    petalTint = mix(petalTint, uCelestialColor * (0.55 + 0.55 * v), max(uCelestialShift, smoothstep(1.0, 1.85, uFormMorph)));

    float wrapDiff = max(0.0, (dot(N, L) + 0.42) / 1.42);
    float innerAO = mix(0.28, 1.0, smoothstep(0.08, 0.85, v) * (0.36 + 0.64 * vLayer));

    float thinness = smoothstep(0.32, 0.96, v) * (0.45 + 0.55 * abs(u));
    vec3 backVec = normalize(L + N * 0.45);
    float sss = pow(clamp(dot(V, -backVec), 0.0, 1.0), 2.6) * thinness;
    float rimSss = pow(clamp(dot(V, -normalize(Lrim + N * 0.35)), 0.0, 1.0), 2.4) * thinness;

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    float velvetSpec = pow(max(dot(N, normalize(L + V)), 0.0), 16.0) * 0.045 * (0.7 + 0.3 * veinDetail);

    // Rich ruby-crimson interior bounce instead of dull desaturated shadow
    vec3 innerBounce = mix(vec3(0.30, 0.035, 0.11), vec3(0.12, 0.18, 0.38), uCelestialShift);
    vec3 litColor = petalTint * (0.18 + wrapDiff * uKeyIntensity * 0.78) * innerAO;
    litColor += innerBounce * (1.0 - innerAO) * (0.55 + 0.45 * wrapDiff);
    litColor += petalTint * uKeyLightColor * (sss * 0.36 * uKeyIntensity);
    litColor += uRimLightColor * (rimSss * 0.30 + fresnel * 0.18 * (0.35 + 0.65 * v));
    litColor += uKeyLightColor * velvetSpec;

    litColor += uRimLightColor * (uTapStrength * 0.12 * smoothstep(0.45, 1.0, v));

    float detachFade = 1.0 - smoothstep(0.78, 1.0, vDetach) * 0.65;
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
    },
    vertexShader: PETAL_VERTEX_SHADER,
    fragmentShader: PETAL_FRAGMENT_SHADER,
  });

  return {
    material,
    dispose: () => material.dispose(),
  };
}
