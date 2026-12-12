# WHERE YOU BLOOM — Cinematic Rendering Laboratory (`?lab=graphics`)

- **Purpose:** Provide an isolated, GPU-shared visual calibration workspace inside the persistent production `RenderEngine` so developers and testers on physical smartphones can compare particle photography, botanical geometry, materials, and atmospheres side-by-side without scrolling through the 23-beat story.
- **Entry Points:**
  - Production/Local Mobile Lab: `/?lab=graphics` (and `/?lab=graphics&scene=photo` / `rose` / `celestial` etc.)
  - Safe Non-Private Test Mode (playbooks & Playwright): `/?lab=graphics&synthetic=1`
  - Hardware & Budget Telemetry HUD: `/?diagnostics=1` (includes 1-tap `Lab` button + resolution, particle count, point size, and render mode overrides).

---

## 1. Eight Isolated Inspection Scenes

Implemented cleanly inside [`RenderEngine.ts`](../src/engine/RenderEngine.ts) (`renderGraphicsLabScene`) and [`GraphicsLabOverlay.tsx`](../src/components/GraphicsLabOverlay.tsx) using the single persistent `THREE.WebGLRenderer`:

1. **`typography` (`1. Type`):** `"Happy Birthday"` serif particle silhouette centered safely for `360–430 px` portrait viewports ([`TextGlyphSampler.ts`](../src/engine/formations/TextGlyphSampler.ts)).
2. **`photo` (`2. Photo`):** Direct A/B comparison laboratory for **Particle-Only Photography** (solid `PhotoSurface` disabled).
3. **`heart-tap` (`3. Heart Tap`):** Interactive or gentle-pulse Inigo-Quilez Heart SDF cutout (~`14.5%` photo width) separating particles cleanly into ambient space and recovering smoothly.
4. **`rose` (`4. Rose`):** Living procedural crimson rose (`32–42` instanced GPU petals, `26×30` UV tessellation, green moss sepals/calyx, 24 instanced stamen filaments, radial optical core halo) with `Front`, `3/4 View`, `Top Macro`, and `Side` camera presets + `Improved vs Baseline` toggle.
5. **`petals` (`5. Petals`):** Swirling detached 3D petals (`separationProgress = 0.56`) testing oblique Fresnel catchlights, subsurface transmittance, and interior contrast against crimson-violet air.
6. **`atmosphere` (`6. Atmosphere`):** Dedicated evaluation of the three signature worlds (`Botanical Crimson`, `Celestial Midnight`, `Photographic Stillness`) with optical halo ON/OFF toggle.
7. **`celestial` (`7. Celestial`):** Full luminous Sapphire Star Flower morphology (`formMorph = 2.0`), rounded teardrop tips (`PetalMaterial.ts`), and tucked radial stamens.
8. **`combined` (`8. Orbit`):** Celestial Star Flower framed by the 7 orbiting particle photographs ([`MemoryOrbitEngine.ts`](../src/engine/orbit/MemoryOrbitEngine.ts)) kept clear of the central flower cone.

---

## 2. Laboratory 01 — Particle-Only Photography Comparison

Implemented inside [`ParticleEngine.ts`](../src/engine/ParticleEngine.ts) (`SHARED_VERTEX_PREAMBLE` + `InstancedMesh` sharing identical underlying GPU `Float32Array` buffers with zero duplicate CPU copies) and [`PhotoSampler.ts`](../src/engine/PhotoSampler.ts):

| Mode (`ParticleRenderMode`) | Technique | Visual Result on `390×844` Chromium | Tradeoff / Best Use |
|---|---|---|---|
| **`adaptive-splat`** *(Default)* | `THREE.Points` with screen-area-calibrated diameter (`uPhotoScreenHeightPx` + `uActiveCount`) and `vPointPx` antialiased edge (`smoothstep`) | Eliminates dark corner pinholes & salt-and-pepper stipple cleanly; crisp contiguous portrait reconstruction | Best balance across `26k`–`64k` mobile budgets (`3 draw calls`, `60 FPS`) |
| **`gaussian-splat`** | Weighted exponential radial weight (`exp(-dot * 14.0)`) with wider `1.88×` pitch radius | Softer painterly light-field glow; subtly diffuses sharp facial boundaries | Ideal when artistic glow is preferred over crisp silhouette edges |
| **`instanced-quad`** | Shared `THREE.InstancedMesh` oriented diamond/silk micro-tile quads rotated gently by edge gradient + seed | Tactile crystalline facet aesthetic (`2` triangles per particle); slightly heavier vertex shading | Distinctive stylized close-up; heavier than `Points` on low-end mobile GPUs |
| **`legacy-soft`** *(Baseline A/B)* | Original Gate 4R fixed-density point sizing (`uDensityScale = sqrt(16k/n)`) with wide radial feather (`vSoftness = 0.32`) | Visible dark background bleed-through gaps (`~30%+` pinholes in shadow regions) | Kept strictly as **Before** A/B baseline |

Additionally, `PhotoSampler.ts` now uses low-discrepancy R2/golden-ratio stratified cell offsets (`0.48` span) + edge-gradient contrast nudging (`0.38`) so progressive prefix slices (`26k` -> `38k` -> `64k`) maintain smooth halftone distribution without diagonal Moiré banding.

---

## 3. Laboratory 02 & 03 — Botanical Craft & Procedural vs. Blender Evaluation

- **Upgrades verified in Q4 (`lab-02-rose-improved.png`, `lab-02-petals.png`, `lab-04-celestial-fixed.png`):**
  1. **Zero GLSL ES `NaN` risks:** Guarded all `pow(base, exp)` (`safePow` / `safePowF`) and `atan(y, x)` calls across `PetalMaterial.ts`, `ParticleEngine.ts`, `EnvironmentDirector.ts` (`horizonBand`), and `MemoryOrbitEngine.ts`.
  2. **Detached Petal Dimensionality (`Media 10c649ba` Defect Fix):** Eliminated background rose stipple-grid bleed inside [`UniverseChoreography.ts`](../src/engine/UniverseChoreography.ts) (`particleAmbientMix = 0.88->1.0`, `hideForObjects = 0.98`), boosted edge Fresnel highlights, fill bounce light, and interior AO recovery on detached petals (`vDetach * imp`).
  3. **Natural Stamen Crown & Foliage Visibility:** Brightened foliage emissive/diffuse (`#537949` / `#1a2c15`) so calyx, sepals, and stem leaves read organically, and replaced the bare center sphere with `24` curved instanced golden/sapphire stamen filaments + additive optical halo sprite.
  4. **Smooth Lotus / Celestial Tips:** Rewrote `lotusBase` & `celBase` in `PetalMaterial.ts` with smooth quadratic teardrop rounding instead of apex vertex collapse.

### Procedural vs. Hybrid Blender Assessment
- **Findings:** With `26×30` parametric GPU curvature, micro-fluted folds, apex dimpling, instanced 24-filament stamen crown, and clean finite-difference normal clamping, our procedural botanical system produces smooth organic layered roses, swirling silk petals, and star-like celestial blooms at **`~1,216`–`50k` GPU triangles, `1` instanced petal draw call, and zero GLB asset bandwidth cost**.
- **If Blender Hybrid Assets Are Ever Desired Later (Optional):**
  - Export **1 single clean canonical hero petal mesh** (`.glb`, Draco or uncompressed WebGL-ready, `< 1,200` tris, `Y+` tip `[0..1]`, `X` half-width `[-1..+1]` mapped to UV `position.xy` so our existing `evalPetalWorld` & `uFormMorph` shaders still deform every instance reversibly in real time!), plus **1 low-poly calyx/receptacle mesh** (`< 800` tris) embedded cleanly without external texture dependencies. Do **not** export baked skeletal animation or static `40-petal` baked glTFs (which break individual petal separation and morph transitions).

---

## 4. Laboratory 04 — Environments & Mobile Composition

- **Three Curated Signature Moods (`EnvironmentDirector.ts`):**
  - **`Botanical Crimson`:** Deep claret shadow (`#11030a`) -> burgundy horizon (`#3b0c1f`) -> warm champagne pollen (`#f4cf99`).
  - **`Celestial Midnight`:** Deep indigo zenith (`#03081a`) -> twilight sapphire (`#0d1d47`) -> silver-blue aura (`#689cf4`).
  - **`Photographic Stillness`:** Neutral plum-charcoal vignette (`#080d14` / `#1a1f2d`) protecting natural portrait skin tones.
- **Mobile Composition Fixes:**
  - `index.html` uses `viewport-fit=cover`; `index.css` hides scrollbar width (`scrollbar-width: none`) while preserving native touch scroll so WebGL canvas uses full **`390×844`** width without losing `10 px` gutters.
  - `MemoryOrbitEngine.ts` lifts foreground orbital cards gently into an upper/lower halo around the celestial flower cone (`lab-04-combined-fixed.png`), preventing cards from covering the flower core on portrait viewports.

---

## 5. Physical Smartphone A/B Verification Guide

Open the deployed preview or HTTPS local server on your smartphone with:
1. **`/?lab=graphics&scene=photo`** -> Tap **`Adaptive Splat`** vs **`Legacy Baseline`** vs **`Billboard Quad`** to compare clarity on your actual screen.
2. **`/?lab=graphics&scene=rose`** & **`scene=celestial`** -> Tap **`Botanical: Improved`** vs **`Botanical: Baseline`**, and **`Optical: ON`** vs **`OFF`**.
3. **`/?diagnostics=1`** -> Check `CSS / Visual VP`, `Draw Buffer (MP)`, `DPR (Native / Eff.)`, `Quality Reasons`, `Errors`, and test `Low / Mid / High` and `1.0×–2.0×` DPR overrides directly on your GPU.
