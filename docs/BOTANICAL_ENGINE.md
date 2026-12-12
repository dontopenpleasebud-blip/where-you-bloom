# Botanical engine specification (Gate 3)

## 1. Architecture & modules
Implemented under `src/engine/botanical/`:
- `PetalGeometry.ts`:
  - Generates one shared indexed parametric UV-space `THREE.BufferGeometry` (`24 × 26` grid = `675` vertices / `1,248` triangles per petal) reused across all petals via `THREE.InstancedMesh`.
  - Computes deterministic golden-angle phyllotaxis petal configurations (`buildRosePetalConfigs(count)`, default `38` petals, range `12–54`) with monotonically nested radial offsets (`radialOffset`), base inclinations (`baseTilt`), asymmetric organic scaling (`widthScale`, `lengthScale`), maximum chalice opening angles (`maxOpenAngle`), staggered detachment order (`detachOrder`), and bounded vortex flight vectors (`flightYaw`, `flightLift`, `flightSpread`).
  - Exposes exact CPU deformation twin `evaluatePetalWorldPoint(u, v, petal, rose, out)` used by `FlowerFormationSampler.ts` so GPU particles align directly onto the mathematical rose surfaces.
- `PetalMaterial.ts`:
  - Custom `THREE.ShaderMaterial` (`DoubleSide`, `transparent: true`, `depthWrite: true`) evaluating the exact GPU parametric surface in `evalPetalWorld(u, v)`: obovate circular upper arch (`domeTop`), concentric variable-radius cylindrical wrapping (`wrapRadius`), plump closed-bud waist swelling & inward top clasp (`budTipClasp`), outward chalice unfolding (`localOpen * maxOpenAngle`), gentle breeze oscillation, and tap-wave shivering.
  - Analytical GPU finite-difference surface normals (`du`, `dv` cross product per deformed vertex) keep specular wrap diffuse, inner-whorl ruby ambient bounce translucency, irregular organic rose veining, and backlit subsurface scattering (`sss`, `rimSss`, `fresnel`) physically coherent throughout opening and detachment.
  - Supports dynamic lighting uniforms synced from `EnvironmentDirector` (`uKeyLightDir`, `uKeyLightColor`, `uKeyIntensity`, `uRimLightColor`), celestial palette transition (`uCelestialShift`), and tap response (`uTapStrength`, `uTapWorldPos`).
- `FlowerEngine.ts`:
  - Assembles the single living rose organism (`headGroup` + `root`): `38` instanced petals (`1` draw call), curved stem (`CatmullRomCurve3` + `TubeGeometry`), receptacle calyx cup (`LatheGeometry`), `5` articulated `YXZ`-ordered sepals that clasp the closed bud vertically and part outward as petals unfurl, `3` curved veins-folded stem leaves, and an inner stamen heart that fades gracefully as petals detach into flight.
  - Exposed in isolated Gate 3A development inspection mode (`?inspect=flower` or Controls drawer) and synchronized directly inside `RenderEngine`'s master animation loop for Gate 3B.
- `FlowerFormationSampler.ts`:
  - Deterministically samples equal-count (`16k / 34k / 64k`) 3D surface positions & linear-sRGB rose colors across all `petalConfigs` using low-discrepancy Fibonacci `(u, v)` sequences weighted gently toward petal rims.
  - Outputs BOTH `positions` (closed rosebud snapshot at `bloom=0, sep=0`) and `detachedPositions` (flying petal vortex snapshot at `bloom=0.96, sep=0.62`), computed only at init or quality preset change (zero per-frame CPU resampling).
- `BotanicalChoreography.ts`:
  - Pure stateless evaluator (`evaluateBotanicalChoreography(progress)`) driving the `0..1` Gate 3B master sequence reversibly with synchronized weights: `sharpPhotoOpacity`, `flowerOpacity`, `flowerScale`, `bloomProgress`, `separationProgress`, `celestialShift`, `macroWeight`, `vortexEnergy`, `restingCalmness`, `particleVisibility`, and normalized `5`-world `envWeights`.

## 2. Tradeoffs & deferred scope
- Petal-to-celestial particle emission samples the deterministic detached-petal configuration (`sep=0.62, bloom=0.96`) in static VRAM attributes (`aTargetCelestial`) rather than recomputing per-frame GPU petal world matrices into particles. At `16k–64k` particles this keeps WebGL 2 throughput at ~60 FPS (`16.7 ms` median) with zero CPU-to-GPU buffer uploads, while achieving a smooth visual handoff between `p = 0.77` and `p = 0.855`.
- Additional botanical species (lotus, enchanted garden flora, memory tree) remain deferred to Gate 4 / Gate 5.
