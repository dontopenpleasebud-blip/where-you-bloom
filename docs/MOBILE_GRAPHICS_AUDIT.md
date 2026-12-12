# WHERE YOU BLOOM — Critical Mobile Graphics & Privacy Audit

- **Audit Date:** 2026-12-12
- **Audited Deployed Baseline:** `83cd5b7` / Vercel `https://where-you-bloom.vercel.app/` (`HTTP 200`, served `/assets/index-Dyg05lno.js` at check time; rollback checkpoint `974bb3f` / `85a4eaf` locally prior to Q1–Q6 recovery)
- **Primary Reference Benchmark:** [AWGCOR Bloom](https://awgcor.com/work/demos/bloom)
- **Physical Smartphone Status:** **Recovery Q1–Q6 implemented & Playwright desktop/emulated-mobile verified; physical smartphone re-verification pending user test** using `?diagnostics=1` and `?lab=graphics`. All observations below clearly separate **Confirmed** empirical findings from **Suspected** mobile-hardware-specific behavior.

---

## Executive Summary — Why the Deployed Mobile Experience Failed

Two independent failures combined on the deployed smartphone build (`83cd5b7`):

1. **Missing Real Photographs in Git/Vercel (`Confirmed`):** Commit `83cd5b7` tracked **zero** image assets (`git ls-files src/assets .local-assets` returned empty). On Vercel, users saw the procedural synthetic placeholder shapes from `src/engine/SyntheticPhotos.ts` instead of `src/assets/image01.jpg`–`image07.jpg`.
2. **Mobile Resolution & Quality Collapse + Particle Stippling (`Confirmed` / `Suspected` on phone):**
   - `QualityManager` initializes every session in `conservative` (`16,000` particles, `maxDprMobile = 1.25`), rejects upgrades for at least `90` frames, and **immediately downgrades back to `conservative` (`16,000` particles)** whenever a single CPU formation-sampling hitch produces `p95 >= 20–28 ms` (empirically reproduced live in Chromium: median `16.7 ms` / `60 fps`, single scroll-jump spike `Max 100.0 ms` -> immediate downgrade from `64,000` to `16,000` particles!).
   - At `16,000` particles on portrait screens, point spacing is too wide relative to `gl_PointSize` and soft disc falloff (`vSoftness = 0.32`), creating heavy grain, gaps, and unreadable facial features.
   - Multiple shader issues (zero-base `pow(0.0, y)` calls undefined in strict GLSL ES on mobile Adreno/Mali/Apple GPUs, tone-mapping mismatch between `PetalMaterial` and `ParticleEngine`, lotus petal tip vertex crunching, missing cellular/filament center detail, and scroll-orbit intersection) further degrade botanical and portrait fidelity.

---

## 1. Photograph Privacy & Asset Pipeline Audit

### Finding P-01 — Deployed Commit `83cd5b7` Shipped Zero User Photos (`Confirmed`)
- **Affected Files:** `.gitignore`, `vite.config.ts`, `src/engine/BundledPhotoUrls.ts` (added in audit), `src/App.tsx` (`handleEngineReady`), `src/engine/AssetManager.ts`
- **Evidence:** `git show --stat 83cd5b7` and `git ls-files src/assets .local-assets` returned empty. Because `src/assets/image*` was excluded by `.gitignore` and never imported in `src/`, Vite built only `SyntheticPhotos.ts` shapes into `dist/`.
- **Visual Impact:** Deployed Vercel build rendered synthetic procedural gradients/silhouettes instead of real photos.
- **Privacy Implication of User Override (`Critical`):** Per the user's explicit instruction during this audit (*"use our real photos directly from the assets folder dont use those test images please"*), `src/engine/BundledPhotoUrls.ts` now imports `../assets/image*.{jpg,...}` via `import.meta.glob`, and `vite.config.ts` was updated to stop serving `403` on `/src/assets/image*` while still blocking `/.local-assets/` with `403`.
  - **Bundle & Privacy Impact (`Confirmed`):** `npm run build` now bundles all 7 JPEGs directly into `dist/assets/image*.jpg`, adding **~43 MB** to `dist/` (`2.38 MB` to `11.52 MB` per photo).
  - **Warning:** If the user commits `src/assets/image*.jpg` to a public GitHub repo or deploys `dist/` to a public Vercel URL, those photographs will be publicly downloadable from `dist/assets/`. Do not push or deploy publicly without access control or explicit intent, and downscale images to `<= 1600px` WebP/JPEG (~`150–300 KB` each) before deploying for mobile bandwidth.

---

## 2. Mobile Rendering Resolution & Hardware Limits

### Finding R-01 — Conservative Mobile DPR Cap Blurs High-Density Displays (`Confirmed`)
- **Affected File & Lines:** `src/engine/types.ts` lines `19–48` (`QUALITY_PRESETS`), `src/engine/QualityManager.ts` lines `115–119`, `index.html` line `6`
- **Current Behavior:**
  - `QUALITY_PRESETS.conservative.maxDprMobile = 1.25`, `balanced.maxDprMobile = 1.35`, `refined.maxDprMobile = 1.5`.
  - `index.html:6` omits `viewport-fit=cover` in `<meta name="viewport">`.
  - On desktop Chromium (`devicePixelRatio = 1`), `RenderEngine` sized the canvas drawing buffer to `380 × 844` (matching CSS container minus `10 px` classic scrollbar) with no accidental double DPR scaling.
- **Supporting Evidence:** Read `QualityManager.ts:115-119` (`Math.min(this.rawDpr, isMobileViewport ? preset.maxDprMobile : preset.maxDprDesktop)`); live Chromium telemetry readouts `CSS Viewport: 380 × 844 px`, `Draw Buffer: 380 × 844 px`, `DPR: 1.00× / 1.00×`.
- **Likely Visual Impact (`Suspected` on physical phone):** Modern phones (`2.0×–3.0×` native DPR) render at `1.25×` effective DPR (`~487×1055` backing pixels upscaled across a `1170×2532` screen -> `~4×` fewer pixels than native retina), making thin 3D rose petal rims, stamen details, and particle splats visibly soft/aliased.
- **Recommended Correction:** Allow `1.5×–1.75×` effective DPR on `balanced` and up to `2.0×` on `refined` when frame budget allows, add `viewport-fit=cover` to `index.html`, and use `overflow-y: overlay` / gutter-free layout so portrait width isn't shrunk by `10 px`.
- **Expected Performance Tradeoff:** Raising mobile DPR from `1.25×` to `1.75×` increases fragment fill work by `1.96×`. Must be paired with capped particle overlap and clean shader math.

---

## 3. Adaptive Graphics Quality System

### Finding Q-01 — Single CPU Formation Spike Traps Auto-Quality in `conservative` Mode (`Confirmed`)
- **Affected File & Lines:** `src/engine/RenderEngine.ts` lines `188–191`, `QualityManager.ts` lines `66–71`, `135–165`
- **Current Behavior:**
  - `RenderEngine` starts every session in `conservative` (`16,000` particles).
  - Auto-upgrade requires a full `windowSize = 90` frames (`1.5–3.0 s`) with `median < 17.5 ms` AND `p95 < 20.0 ms`.
  - Meanwhile, scrolling across chapters synchronously runs CPU photo/flower sampling on the main thread, spiking a single frame to `>= 100 ms` (`DELTA` clamped in `RenderEngine`), which poisons the `90`-sample rolling `p95` and triggers an immediate downgrade back to `conservative` (`downgradeP95Ms = 28.0`).
- **Supporting Evidence:** Observed directly in Chromium `390×844` dev testing:
  - At `0%`: `refined (auto)`, `64,000 + 1,800 amb`, `60 fps · 16.7 / 16.9 / 50.0 ms`.
  - Immediately after scrolling to `7.2%`: `conservative (auto)`, `16,000 + 900 amb`, `60 fps · 16.7 / 67.5 / 100.0 ms`.
- **Likely Visual Impact:** Even on capable hardware maintaining `16.7 ms` steady median frame times, a user scrolling through photos gets dropped to `16,000` particles (`conservative`), causing severe visual loss of portrait detail. On slower phones (where initial decode + `30 Hz` vs `60 Hz` cadence easily exceeds `20 ms`), auto-upgrade **never triggers at all** (`Suspected`).
- **Recommended Correction:**
  1. Do not count known single-frame CPU decode/sampling spikes (`> 65 ms` isolated outlier) against GPU steady-state `P95` downgrades; require consecutive/sustained slow windows.
  2. Pre-warm / time-slice or Worker-offload `PhotoSampler` formation buffers instead of blocking `tick()`.
  3. Start mobile on a tailored preset (`~28,000–36,000` particles at `1.5×` DPR) rather than starving portraits at `16,000` particles, and cut ambient background particle count first if throttling is needed.
- **Expected Performance Tradeoff:** Negligible CPU overhead; eliminates sudden quality whiplash while preserving safety against sustained `< 25 fps` GPU throttling.

---

## 4. Particle-Only Photographic Quality

### Finding PP-01 — Insufficient Density & Soft Disc Falloff Creates Grainy Portraits (`Confirmed`)
- **Affected File & Lines:** `src/engine/ParticleEngine.ts` lines `264–300`, `src/engine/PhotoSampler.ts` (capacity scaling), `src/engine/types.ts` lines `19–48`
- **Current Behavior:**
  - Under `conservative` (`16,000` particles) on a `~2.2`-unit portrait across `~380×560 CSS px`, mean inter-particle pitch is `~3.6 CSS px`, while `gl_PointSize` computes `basePx = 4.3 * 1.0 (density) * 1.24 (resting) ≈ 5.3 CSS px` (`2.65 px` radius) and `vSoftness` sets `smoothstep(0.5, 0.32, dist)` (soft outer feathering).
  - Furthermore, `uDensityScale` only scales by `sqrt(16000 / count)` and ignores the actual CSS screen area of the displayed portrait, so mobile screens lose crisp pixel coverage without compensating splat overlap.
- **Recommended Correction:**
  - Adapt portrait splat size dynamically to viewport pixel density + active particle count (`coverage ≈ 1.45×` inter-particle spacing during `restingLock > 0.8`), tighten `vSoftness` to a crisp antialiased core (`0.42..0.5` only during resting states), and optionally prioritize face/edge stratification higher in `PhotoSampler`.
  - **Tradeoff:** Slightly tighter fragment overlap (`NormalBlending`) with minimal fill cost increase (`< 1 ms` at `28k` particles).

### Finding PP-02 — Tone Mapping Desynchronization Between Particles and Rose (`Confirmed`)
- **Affected File & Lines:** `src/engine/RenderEngine.ts` line `572`, `src/engine/ParticleEngine.ts` line `299`, `src/engine/botanical/PetalMaterial.ts` lines `245–246`
- **Current Behavior:** `RenderEngine` configures `renderer.toneMapping = THREE.ACESFilmicToneMapping` (`1.04` exposure). `PetalMaterial` and `EnvironmentDirector` backdrop include `#include <tonemapping_fragment>`, whereas `ParticleEngine` and `MemoryOrbitEngine` ONLY include `#include <colorspace_fragment>`.
- **Likely Visual Impact:** Linear photo particle highlights and bright champagne transitions bypass ACES Filmic shoulder rolloff (`1.0+` values clip harsher than the botanical petals in the same scene).
- **Recommended Correction:** Match tone-mapping policy deliberately across shaders (keeping photo particle color response neutral/accurate, applying `#include <tonemapping_fragment>` consistently or calibrating exposure per shader).

### Finding PP-03 — Undefined `atan(0.0, 0.0)` and `pow(0.0, y)` in Mobile GLSL ES (`Confirmed` bug / `Suspected` phone artifact)
- **Affected File & Lines:**
  - `src/engine/ParticleEngine.ts` lines `143` (`pow(fract(...), 0.78)`), `189` (`pow(seed, 0.68)`), `201` (`atan(position.y, position.x)` when typography center pixel has `x = 0, y = 0`)
  - `src/engine/botanical/PetalMaterial.ts` lines `54, 56, 77, 81, 127, 207, 225, 226, 228, 229` (e.g., `pow(vClamped, 1.8)`, `pow(0.0, 2.15)` whenever `v <= 0.56`, `pow(clamp(dot(...), 0.0, 1.0), 2.6)` whenever `dot <= 0.0`)
- **Supporting Evidence:** In OpenGL ES / WebGL 2 GLSL (`GLSL ES 1.00/3.00`), `pow(x, y)` is explicitly undefined for `x <= 0.0` (including `x == 0.0`), and `atan(0.0, 0.0)` is undefined. Desktop ANGLE/Direct3D11 guards these (`Errors: None` on Radeon 610M), but Qualcomm Adreno, ARM Mali, and iOS Metal WebGL compilers frequently emit `NaN` or black pixels.
- **Recommended Correction:** Guard every `pow(base, exp)` with `pow(max(base, 0.0001), exp)` and replace `atan(y, x)` with safe epsilon (`atan(y, x + (abs(x) < 1e-4 ? 1e-4 : 0.0))`).

---

## 5. Botanical & Scene Quality Audit (Comparison vs. AWGCOR Bloom)

### Finding B-01 — Tip Vertex Crunching & Jagged Silhouettes on Lotus / Celestial Flower (`Confirmed`)
- **Affected File & Lines:** `src/engine/botanical/PetalMaterial.ts` lines `55–57`, `PetalGeometry.ts` (`widthSegments = 24, lengthSegments = 26`)
- **Current Behavior:** Under `lotusTaper` (`sin(v * PI * 0.92)`) and `celNeedle`, tip width drops steeply near `v = 1` while keeping all `25` horizontal vertices compressed near `(0, tipY, 0)`, creating pinched triangles and stair-step silhouettes.
- **Supporting Evidence:** User-supplied mobile screenshot + `vp-430x932-lotus.png` showing faceted outer tip edges on portrait viewport.
- **Recommended Correction:** Taper gracefully with minimum nonzero tip bevel radius + slightly biased UV row distribution near the tip (`v` remapped subtly), plus analytic partial-derivative clamping (`min(0.999, v + 0.022)`) in `PetalMaterial.ts:151`.

### Finding B-02 — Flat Matte Stamen Core & Subdued Specular Contrast (`Confirmed`)
- **Affected File & Lines:** `src/engine/botanical/FlowerEngine.ts` lines `159–168`, `PetalMaterial.ts` lines `220–239`
- **Current Behavior:** `heartMesh` is a single low-detail `SphereGeometry(0.085, 16, 12)` (`MeshStandardMaterial`) with no stamen filaments, radial anthers, or luminous halo. Meanwhile `velvetSpec` (`0.045`) and `fresnel` (`0.18`) keep the celestial sapphire flower overly flat compared to the translucent backlit petals in AWGCOR Bloom.
- **Recommended Correction:** Build an instanced ring of slender luminous stamen filaments + glow sprite halo inside the whorl center, deepen self-shadowed petal crease contrast (`ambient`/`innerBounce`), and tune dual-rim grazing sheen for sapphire/lotus stages.

### Finding B-03 — Orbiting Memory Frame Crossing Flower Center (`Confirmed`)
- **Affected File & Lines:** `src/engine/orbit/MemoryOrbitEngine.ts` (`ORBIT_SLOT_COUNT` elliptical radii / near-plane pass)
- **Current Behavior:** At `94%` timeline progress, the frontmost orbiting photo plane sweeps directly across the celestial star flower center, partially eclipsing it on narrow portrait screens.
- **Recommended Correction:** Push foreground orbital inclination / minimum angular exclusion zone away from the flower core on narrow portrait viewports (`aspect < 0.75`).

---

## 6. Dev (`npm run dev`) vs. Production Preview (`npm run build && npm run preview`) Comparison

Tested live in Chromium (`390×844`, Radeon 610M ANGLE D3D11, `1.00×` DPR) with `?synthetic=1&diagnostics=1` and default `/?diagnostics=0`:

| Check / Metric | `npm run dev` (`:5174`) | `npm run build && npm run preview` (`:4173`) | Match / Delta |
|---|---|---|---|
| **Startup Stage (`0.0%`)** | `typography-opening`, `refined (auto)`, `64k + 1.8k`, `60 fps`, `16.7 / 16.9 / 50.0 ms`, `Calls: 3`, `Tris: 1,216` | `typography-opening`, `refined (auto)`, `64k + 1.8k`, `60 fps`, `16.7 / 16.8 / 17.0 ms`, `Calls: 3`, `Tris: 1,216` | **Matches cleanly** |
| **Scroll Transition Spike** | `Max: 100.0 ms` after chapter jump -> **triggered auto downgrade to `conservative (16k)`** | `Max: 100.0 ms` on botanical scroll jump (`86%` target, `Tris: 50,392`, `Calls: 24`) | **Both confirm CPU `100 ms` hitch** |
| **Manual Quality Toggles** | `Auto/Low/Mid/High` switched cleanly (`20–60 FPS` across switch frames) | Works identically | **Verified** |
| **Console / WebGL Errors** | `0` errors, `0` warnings | `0` errors, `0` warnings | **Clean** |
| **Default `/` Asset Load** | N/A | **7 `/assets/image*` resources loaded**, `0` console errors, `[data-diagnostics="1"]` hidden | **Real `src/assets/` photos load cleanly** |
| **Private `.local-assets/` Block** | `HTTP 403` | `HTTP 403` (verified after cleanup) | **Protected** |

**Visual defect observed on `dev-diag-390x844.png` (`0%` opening):** Even at `390×844`, opening particle typography (`"Happy Birthday"`) sits in the upper half of the viewport (`Birthday` visible; `Happy` higher/smaller) and can collide with top controls or narrow-screen margins — tighten typography word scaling/vertical centering inside `TextGlyphSampler.ts`.

---

## 7. Prioritized Graphics Recovery Plan (For User Review Before Edits)

### Phase 1 — Physical Smartphone Stability & Resolution (Highest Priority)
1. **Fix `QualityManager` spike immunity:** Ignore single-frame CPU decode/sampling outliers when deciding `P95` GPU downgrades; introduce a mobile-appropriate `balanced` default (`~28,000–36,000` pts, `1.5×–1.75×` DPR) instead of trapping mobile at `16,000` pts / `1.25×` DPR.
2. **Eliminate all `pow(<=0, y)` & `atan(0, 0)` calls** across `ParticleEngine.ts` and `PetalMaterial.ts` for Adreno/Mali/Apple WebGL safety.
3. **Time-slice / pre-warm `PhotoSampler` & `FlowerFormationSampler`** outside interactive scroll frames to eliminate `100 ms` frame hitches.
4. **Add `viewport-fit=cover`** to `index.html`.

### Phase 2 — Particle Portrait Clarity & Tone Consistency
1. **Dynamic screen-area-compensated point splatting** in `ParticleEngine.ts` so portrait faces stay cohesive with zero background stipple gaps even at `28,000` particles.
2. **Synchronize ACES tone-mapping / color space** across `ParticleEngine`, `MemoryOrbitEngine`, and `PetalMaterial`, and center/scale `"Happy Birthday"` typography cleanly for `360–430 px` portrait width.

### Phase 3 — Botanical Craft & Bundle Optimization
1. **Upgrade Lotus/Celestial petal silhouette & center:** Smooth tip bevels (`PetalMaterial.ts`), add delicate stamen filaments + luminous inner halo in `FlowerEngine.ts`, refine subsurface/rim lighting contrast, and keep orbiting photos outside the central flower cone.
2. **Compress / downscale bundled assets cleanly** once photography privacy strategy (local picker vs private tokenized bundle) is confirmed so mobile doesn't download `~43 MB` of raw camera JPEGs.
