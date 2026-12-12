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

## 2. Gate 4R Botanical Evolution & Continuous GPU Morphing (`uFormMorph`)
In Gate 4R (`p = 0.708 .. 1.000`, strictly after Image07 + Note 7 finish), `PetalMaterial.ts` and `FlowerEngine.ts` evolve the same 38 persistent petals continuously across three floral architectures without swapping models:
- **`uFormMorph = 0.0` (Living Rosebud -> Crimson Bloom -> Detached Vortex, `0.708..0.858`):** Golden-angle crimson/blush rose with calyx, sepals, stem leaves, and depth-write-safe detached swirling petals (`depthWrite = false`, `renderOrder = 3` when separating).
- **`uFormMorph -> 1.0` (Secondary Luminous Blush Lotus, `0.858..0.902`):** Detached petals reassemble radially into cupped lotus tiers with elevated calyx tilt and pearlescent blush-ivory & champagne rim translucency.
- **`uFormMorph -> 2.0` (Celestial Nighttime Orbital Star Flower, `0.902..1.000`):** Petals lengthen into slender tapered star-tips arranged in a hovering orbital crown around a glowing sapphire-silver stamen core while stem foliage gracefully fades clear.
- Analytical GPU finite-difference surface normals (`du`, `dv` cross product) keep wrap diffuse, SSS, and Fresnel rim shading physically coherent across every intermediate morph stage.

## 3. Tradeoffs
- Petal-to-celestial transition keeps particle emission aligned via cached closed-bud/detached-petal snapshots paired with `FlowerEngine` GPU deformation (`60 FPS` target with `<16 draw calls` on Radeon 610M).
- Additional garden species, birthday cake, and finale tree remain deferred to Gate 5.
