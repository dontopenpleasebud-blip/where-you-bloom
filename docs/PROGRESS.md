# Progress log

## Gate 0 — Machine & workspace preflight (accepted)
- **Date & rollback reference:** 2026-12-12; local Git baseline commit `3064c67` (`3064c67e4257c820c52bc7eb817c752a0cf17452`, message: `gate-0-preflight: verified production workspace`).
- **Environment & toolchain versions verified:**
  - Node.js: `v24.21.0`
  - npm: `11.19.0`
  - Git: `git version 2.55.0.windows.2`
  - `package.json` / `package-lock.json`: `react` `19.3.1`, `react-dom` `19.3.1`, `vite` `8.4.2`, `typescript` `6.0.3` (`~6.0.3`), `eslint` `10.17.0` (`^10.15.0`). No Three.js, GSAP, or Lenis installed in baseline.
- **Hardware observed (differs from initial kit note):**
  - CPU: `AMD Ryzen 5 7520U` (integrated Radeon graphics; 4 cores / 8 logical processors)
  - GPU: `AMD Radeon 610M` integrated graphics (Driver `32.0.21045.29003`; OS-reported adapter memory is shared/unverified and not confirmed as dedicated VRAM)
  - System memory: approximately `5.83 GiB` usable (`6255276032` bytes)
  - WebGL 2: hardware-accelerated WebGL 2 confirmed
- **Scope & files changed:**
  - Inspected `AGENTS.md`, `START_HERE.md`, all `docs/*.md`, all `prompts/*.md`, `package.json`, `package-lock.json`, `tsconfig*.json`, `eslint.config.js`, `vite.config.ts`, `index.html`, and `src/*`.
  - Updated `where-you-bloom/.gitignore` to append `.local-assets/`, `.env*`, `!.env.example`, and `artifacts/private/` without overwriting existing rules.
  - Initialized local Git repo (`git init`) in `where-you-bloom/`.
  - Updated `docs/PROGRESS.md` with Gate 0 findings and Gate 1 plan.
- **Commands & actual results:**
  - `git check-ignore -v .local-assets/test-photos/test-01.jpg .env .env.local artifacts/private/secret.png .env.example` → passed (`.local-assets/`, `.env*`, `artifacts/private/` matched ignore rules; `.env.example` unignored).
  - `git status -u` → passed (only project files listed; `.local-assets/` completely excluded).
  - `npm run lint` (`eslint .`) → passed (exit code 0, 0 errors/warnings).
  - `npm run build` (`tsc -b && vite build`) → passed (exit code 0; 20 modules, `dist/assets/index-CTmEw-AJ.js` 221.91 kB / gzip 69.15 kB, built in 246 ms).
  - `npm run dev -- --port 5173 --strictPort` → started cleanly (`VITE v8.4.2 ready in 1486 ms` at `http://localhost:5173/`).
- **Browser & WebGL 2 capability (via Playwright Chromium `Chrome/157.0.0.0`):**
  - Starter page `http://localhost:5173/` (`where-you-bloom`) rendered `"Get started"`, button counter incremented `"Count is 0"` → `"Count is 1"`, console had 0 errors and 0 warnings (only React DevTools info prompt).
  - WebGL 2 available: `true` (`WebGL 2.0 (OpenGL ES 3.0 Chromium)`, `WebGL GLSL ES 3.00`).
  - Unmasked vendor / renderer (`WEBGL_debug_renderer_info`): `Google Inc. (AMD)` / `ANGLE (AMD, AMD Radeon(TM) 610M (0x00001506) Direct3D11 vs_5_0 ps_5_0, D3D11)`.
  - Capabilities: `MAX_TEXTURE_SIZE: 16384`, `MAX_RENDERBUFFER_SIZE: 16384`, `MAX_VERTEX_ATTRIBS: 16`, `MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16`, `MAX_TEXTURE_IMAGE_UNITS: 16`, `MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32`, `MAX_VARYING_VECTORS: 30`, `MAX_VIEWPORT_DIMS: [32767, 32767]`, `ALIASED_POINT_SIZE_RANGE: [1, 1024]`, `devicePixelRatio: 1.25`, `hardwareConcurrency: 8`.
  - Extensions present: `EXT_color_buffer_float`, `OES_texture_float_linear`, `EXT_color_buffer_half_float`, `WEBGL_lose_context`.
- **Unverified items & limitations:**
  - `chrome_devtools` MCP could not connect to an already-running desktop Chrome instance (`DevToolsActivePort` ENOENT), so `chrome://gpu` UI page and Task Manager > GPU readings were not inspected directly; hardware WebGL 2 acceleration was verified via Playwright Chromium instead.
  - Real mobile hardware GPU/touch behavior is unverified in Gate 0 (deferred to Gate 1+).
  - Parent workspace folder holds `.playwright-mcp/` created by Playwright MCP logs outside `where-you-bloom/`.
- **Key compatibility & performance risks identified:**
  1. Integrated 2-CU iGPU (`Radeon 610M`) + ~5.83 GiB usable RAM requires conservative DPR caps (`<= 1.5` mobile, `<= 2.0` desktop), low draw calls, and bounded GPU texture/particle budgets.
  2. TypeScript 6.0.3 with `erasableSyntaxOnly: true` and `verbatimModuleSyntax: true` forbids `enum` and constructor parameter properties and enforces `import type`.
  3. React 19 `<StrictMode>` double-mounts in dev, requiring deterministic Three.js / WebGL context and listener cleanup.
  4. Mobile WebGL context loss, background tab `dt` spikes, iOS/Android `100svh`/`100dvh` viewport shifts, and mobile `gl_PointSize` / `highp` limits must be handled in Gate 1.
- **Gate 1 implementation plan (awaiting approval before starting):**
  1. Create a local Git baseline commit for Gate 0 (`gate-0-preflight`), then install `three` and `@types/three` (pinning `package-lock.json`); use Node 24's native `node --test` for pure TypeScript unit tests (avoiding unnecessary dependencies).
  2. Implement `src/engine/` core modules: `types.ts`, `RenderEngine.ts` (persistent WebGL 2 canvas, single `requestAnimationFrame` loop, `dt` clamp, `visibilitychange`, `webglcontextlost`/`webglcontextrestored`, resize + DPR caps, full disposal), `TimelineDirector.ts` (native scroll → normalized progress + damped visual progress + chapter ranges + reduced motion), `InteractionManager.ts` (pure testable tap-vs-scroll classifier: `>10 CSS px` cancel, `>250 ms` cancel, `150 ms` momentum quiet window, scroll delta / multi-touch / `pointercancel` / UI-control cancel, fresh normalized coords on eligible `pointerup`, keyboard equivalent), `CameraDirector.ts`, `QualityManager.ts` (hysteretic frame-time & DPR budget), and `EnvironmentDirector.ts` (linear-space evolving plum/champagne background + subtle depth dust, no fake final flower).
  3. Implement `src/components/` shell: `ExperienceCanvas.tsx` (coarse UI snapshots only, never per-frame React state), `NarrativeOverlay.tsx` (accessible semantic chapters, native scroll height, reduced-motion / skip / replay controls, static non-WebGL accessible fallback), and `DevDiagnosticsPanel.tsx` (dev-only HUD for timeline, DPR, draw calls, median/p95 frame time, tap classifier telemetry).
  4. Verify with `npm run lint`, `tsc -b`, `npm run build`, unit tests (`InteractionManager`, `TimelineDirector`, `QualityManager`), Playwright smoke & screenshot checks (`360×800`, `390×844`, `768×1024`, `1440×900`, landscape), `WEBGL_lose_context` recovery check, StrictMode remount check, and console/shader error inspection. Record real phone testing status separately.
- **User approval:** accepted (Gate 1 authorized)
- **Next gate (do not start without approval):** Gate 1 — Production Foundation (`prompts/01_FOUNDATION.md`)

## Gate 1 — Production foundation (accepted)
- **Date & rollback reference:** 2026-12-12; local Git baseline commit `3443818` (`344381827510f2cde3150b86057c3938d1a6b266`, message: `gate-1-foundation: accepted persistent graphics engine`). Built on Gate 0 commit `3064c67`.
- **Dependencies installed:**
  - `three` (`^0.187.0` pinned in `package-lock.json`)
  - `@types/three` (`^0.187.0` devDependency pinned in `package-lock.json`)
  - No GSAP, Lenis, physics, or postprocessing packages added.
- **Scope & files changed:**
  - Engine (`src/engine/`): `types.ts`, `TimelineDirector.ts`, `TapClassifier.ts`, `InteractionManager.ts`, `QualityManager.ts`, `CameraDirector.ts`, `EnvironmentDirector.ts`, `RenderEngine.ts`.
  - Unit tests (`src/engine/__tests__/`): `InteractionManager.test.ts`, `TimelineDirector.test.ts`, `QualityManager.test.ts`.
  - Experience shell (`src/components/` & root): `ExperienceCanvas.tsx`, `NarrativeOverlay.tsx`, `DevDiagnosticsPanel.tsx`, `src/App.tsx`, `src/index.css`, `index.html`; removed unused `src/App.css`.
  - Config: `package.json` (`"test"` script using Node native test runner), `tsconfig.app.json`, `tsconfig.node.json` (cleanly separated Node test type-checking from browser DOM sources).
- **Decisions and alternatives:**
  - Extracted pure DOM-free `TapClassifier` into `src/engine/TapClassifier.ts` so gesture classification unit tests run directly in Node 24 (`node --test`) with zero DOM mocking dependencies.
  - Tuned `QualityManager` auto-upgrade thresholds (`median < 17.5 ms`, `p95 < 20.0 ms`, `4000 ms` cooldown) so 60 Hz VSync devices (~16.7 ms/frame) can graduate cleanly from `conservative` to `balanced`/`refined` without oscillation.
  - Used a temporary sculptural orbital core + three-layer world-space dust field (`ShaderMaterial`) + linear-space midnight-plum-to-champagne atmospheric dome to verify framing, reversible timeline motion, and tap-only disturbance without building any premature birthday/flower chapters.
- **Commands & actual results (lint/types/build/tests):**
  - `npm test` (`node --test src/engine/__tests__/*.test.ts`) → passed (`16/16` tests across `3` suites, 0 failures, ~294 ms).
  - `npm run lint` (`eslint .`) → passed (exit code 0, 0 errors, 0 warnings).
  - `npm run build` (`tsc -b && vite build`) → passed (29 modules, `dist/assets/index-XN62BWxC.css` 9.33 kB, `dist/assets/index-CMXTD6mt.js` 805.73 kB, built in 427 ms).
- **Browser console/shader status:**
  - Verified in Playwright Chromium (`Chrome/157.0.0.0`, `http://localhost:5173/`): **0 console errors, 0 console warnings, 0 shader compilation errors** on clean load and across scroll, tap, resize, visibility, and viewport tests.
- **Screenshots/recording (synthetic/temporary Gate 1 geometry only):**
  - Captured in local session scratch directory (`C:\Users\BHARGAV\.gemini\antigravity\brain\c4ecc31e-15d9-484c-b5d8-6c5a459b494c\scratch\`):
    - Timeline progression (`1440×900`): `v2-desktop-1440-0pct.png`, `v2-desktop-1440-25pct.png`, `v2-desktop-1440-50pct.png`, `v2-desktop-1440-75pct.png`, `v2-desktop-1440-100pct.png`, plus `desktop-1440-after-tap.png`.
    - Responsive viewports: `v2-tablet-768x1024.png`, `v3-mobile-390x844.png`, `v3-mobile-360x800.png`, `v3-mobile-landscape-844x390.png`.
  - Continuous screen recording: not captured in this automated Playwright MCP pass (verified via 0/25/50/75/100% visual captures + stationary frame pixel diff).
- **Device/browser/DPR/particle count and frame-time observations:**
  - Device & browser: AMD Ryzen 5 7520U, AMD Radeon 610M (`ANGLE (AMD, AMD Radeon(TM) 610M (0x00001506) Direct3D11 vs_5_0 ps_5_0, D3D11)`), ~5.83 GiB usable RAM, Playwright Chromium `Chrome/157.0.0.0`.
  - Desktop `1430×900`, `DPR 1.00`: started at `conservative` (`1600` particles), graduated to `refined` (`4200` particles) over ~4.5 s stationary hold; `6` draw calls, `10912` triangles, `16.7 ms` median / `16.9–17.0 ms` p95 (~`60` fps, VSync-paced).
- **Gesture, lifecycle, and visual acceptance checks:**
  - StrictMode double-mount check: exactly `1` `<canvas>` present and `Active loops: 1`.
  - Forward (`0% -> 100%`), reverse (`100% -> 25%`), and `Replay from start` (`100% -> 0%`) all tracked smoothly with `Active loops: 1`.
  - Stationary ambient motion confirmed at 50% (`bytesDifferent: true` across 700 ms stationary pause).
  - Drag/scroll (>10 px) rejected (`moved_too_far`), disturbance remained `0.00`; deliberate stationary tap confirmed (`confirmed (pointer)`), disturbance `0.92` decaying cleanly; synthetic multi-touch rejected (`multi_touch`); UI controls rejected (`ui_control`).
  - `visibilitychange` hidden paused loop (`Active loops: 0`) and resumed (`Active loops: 1`).
  - `prefers-reduced-motion: reduce` emulation snapped visual progress immediately (`reducedMotion: true`).
  - `WEBGL_lose_context` transitioned cleanly to `data-webgl-status="context-lost"` with visible accessible fallback, and `restoreContext()` restored `ready`.
  - Isolated non-WebGL 2 fallback check rendered `data-webgl-status="unavailable"`, accessible fallback notice, and full HTML narrative.
  - Zero horizontal overflow (`scrollWidth <= innerWidth`) and zero header-card overlap verified at `1440×900`, `768×1024`, `390×844`, `360×800`, and `844×390`.
- **Known defects, blockers, untested items:**
  - Real physical mobile hardware (touch scrolling momentum, iOS Safari / Android Chrome GPU throughput & DPR behavior) is **unverified** in Gate 1 (only desktop Chromium + viewport emulation tested).
  - Video screen recording was not generated by Playwright MCP; manual recording or user walkthrough recommended during review.
  - Note: after forcing `WEBGL_lose_context` + `restoreContext()`, a later Vite HMR module disposal logged stale WebGL context deletion warnings in that test session; clean page loads had 0 errors/warnings.
- **User approval:** accepted (Gate 2 authorized)
- **Next gate (do not start without approval):** Gate 2 — Living Portraits (`prompts/02_LIVING_PORTRAITS.md`)

## Gate 2 — Living portraits (technical foundation accepted; final visual & mobile validation pending)
- **Date & rollback reference:** 2026-12-12; built on accepted Gate 1 baseline commit `3443818` (`344381827510f2cde3150b86057c3938d1a6b266`). Committed as `gate-2-particles: working living portrait foundation` before starting Gate 3. Final visual acceptance and physical mobile hardware validation remain pending.
- **Unauthorized badge & Vite server security findings:**
  - Investigated the `Unauthorized` badge seen in Gate 1 user screenshots: it originates from `@vitejs/devtools` (`devtools: { apply: 'serve' }`), which enables `clientAuth: true` (`host: "localhost"`, OTP capability handshake) by default and denies unauthenticated/non-localhost browsers (including Serveo tunnel sessions). Application code contains no authorization badge and we did not bypass `clientAuth`.
  - Updated `vite.config.ts` to disable external tunnel hosts by default (`allowedHosts` and `host: true` require explicit `VITE_ALLOW_TUNNEL=true` opt-in for non-private synthetic mobile testing only; default is `localhost`-only).
  - Added strict `server.fs.strict: true`, `server.fs.deny` for `.local-assets/`, `artifacts/private/`, `.env*`, and `.git/`, plus a pre-middleware blocking direct/encoded HTTP access with `403 Forbidden` (verified via HTTP checks against `/.local-assets/test-photos/test-01.jpg` and `/@fs/.../.local-assets/test-photos/test-01.jpg` returning `403`).
- **Scope & files changed:**
  - Engine (`src/engine/`): `types.ts`, `PaletteExtractor.ts`, `PhotoSampler.ts`, `SyntheticPhotos.ts`, `AssetManager.ts`, `TimelineChoreography.ts`, `ParticleEngine.ts`, `PhotoSurface.ts`, `CameraDirector.ts`, `EnvironmentDirector.ts`, `TimelineDirector.ts`, `TapClassifier.ts`, `InteractionManager.ts`, `RenderEngine.ts`, `QualityManager.ts`.
  - Unit tests (`src/engine/__tests__/`): `PhotoSampler.test.ts`, `PaletteExtractor.test.ts`, `TimelineChoreography.test.ts`, plus updated `InteractionManager.test.ts`, `TimelineDirector.test.ts`, `QualityManager.test.ts`.
  - Shell & config: `src/components/NarrativeOverlay.tsx`, `src/components/DevDiagnosticsPanel.tsx`, `src/App.tsx`, `src/index.css`, `index.html`, `vite.config.ts`.
- **Decisions, shader techniques & visual tradeoffs:**
  - **GPU ParticleEngine (`THREE.Points` + GLSL):** Stores all three target formations (`position` A, `aTargetB`, `aTargetC`), linear-sRGB colors (`aColorA/B/C`), deterministic metadata (`aMeta`, `aFeature`) in static VRAM attributes; scroll updates shader uniforms only (zero per-frame CPU particle updates or buffer uploads). Uses Bezier/spiral curved arrival arcs, radial/luminance disintegration waves, a 3-arm 3D helical vortex, and a buoyant blossom stream before Portrait C.
  - **Sharp resting surface + localized tap reveal (`PhotoSurface.ts`):** Aligns a `PlaneGeometry` scaled to exact `planeWidth × planeHeight` (`CanvasTexture`, `SRGBColorSpace`, untinted photo colors) with `ParticleEngine`, cross-dissolving across `[0.21–0.245]`, `[0.70–0.73]`, and `[0.93–0.96]`. On confirmed tap, raycast projects pointer NDC onto the `z=0` plane and locally opens a soft circular particle reveal window inside the tapped neighborhood while keeping untouched portrait regions crisp.
  - **Deterministic stratified sampler (`PhotoSampler.ts`):** Aspect-matched grid with gradient-guided nudging (`max 320px` sampling canvas, `max 1440px` display canvas, `createImageBitmap({ imageOrientation: 'from-image' })`), exact IEC sRGB-to-linear conversion, upright non-mirrored coordinates.
  - **Photo-responsive `EnvironmentDirector`:** Extracts saturation/luminance-constrained dominant & accent hues per photo, interpolates linearly across chapters with calm center clearance during sharp portraits, and supports manual overrides (`Photo Adaptive`, `Midnight Plum`, `Warm Champagne`, `Custom`). Temporary Gate 1 orbital sculpture removed from default view (optional dev rig toggle off by default).
  - **Context-loss fix:** `RenderEngine.handleContextLost` disposes GPU-bound scene objects and invalidates `CanvasTexture`s while lost, then `handleContextRestored` cleanly rebuilds geometries, shaders, and textures from retained display canvases—eliminating the Gate 1 stale-context deletion warnings.
- **Commands & actual results (lint/types/build/tests):**
  - `npm test` (`node --test src/engine/__tests__/*.test.ts`) → passed (`24/24` tests across `6` suites, 0 failures, ~433 ms).
  - `npm run lint` (`eslint .`) → passed (exit code 0, 0 errors, 0 warnings).
  - `npm run build` (`tsc -b && vite build`) → passed (36 modules, `dist/assets/index-CHX0tizl.js` 850.20 kB / gzip 226.92 kB, built in 387 ms).
  - Direct HTTP private-asset guard check → `403` on both `/.local-assets/test-photos/test-01.jpg` and `/@fs/.../.local-assets/test-photos/test-01.jpg`.
- **Browser console/shader status:**
  - Playwright Chromium (`Chrome/157.0.0.0`, `http://localhost:5173/`): **0 console errors, 0 console warnings, 0 shader errors** across initial load, scroll stages, tap disturbance, synthetic file upload, WebGL context loss/restore, and full `about:blank` unmount.
- **Screenshots/recording (synthetic non-private data only):**
  - Stored locally in session scratch (`C:\Users\BHARGAV\.gemini\antigravity\brain\c4ecc31e-15d9-484c-b5d8-6c5a459b494c\scratch\gate2\`):
    - Desktop `1440×900` stages: `v2-01-ambient-opening.png`, `v2-02-partial-photo-a-reconstruction.png`, `03-full-particle-photo-a.png`, `04-sharp-photo-a-rest.png`, `05-mid-disintegration.png`, `v2-06-three-dimensional-vortex.png`, `v2-07-photo-b-reconstruction.png`, `08-sharp-photo-b-rest.png`, `09-tap-disturbance.png`, `10-recovered-photo-a.png`, `11-sharp-photo-c-rest.png`.
    - Responsive checks (`overflowX: false` at rest & vortex): `vp-tablet-768x1024-*`, `vp-mobile-390x844-*`, `vp-mobile-360x800-rest.png`, `v2-vp-mobile-360x800-vortex.png`, `vp-mobile-landscape-844x390-*`.
  - Continuous video recording: not generated by Playwright MCP; step captures + reverse-scroll state check performed instead.
- **Device/browser/DPR/particle count and frame-time observations:**
  - Device & browser: AMD Ryzen 5 7520U, AMD Radeon 610M (`ANGLE (AMD, AMD Radeon(TM) 610M (0x00001506) Direct3D11 vs_5_0 ps_5_0, D3D11)`), ~5.83 GiB usable RAM, Playwright Chromium `Chrome/157.0.0.0`.
  - Desktop `1430×900`, `DPR 1.00`, graduated to `refined` (`64,000` portrait particles + `1,800` ambient dust), `3–4` draw calls, `1216–1218` tris:
    - Stationary resting (`p=0.275`): `16.7 ms` median / `17.0 ms` P95 (~`60` fps, 90 frames).
    - Photographic handoff (`p=0.225`): `16.7 ms` median / `16.9 ms` P95 (~`60` fps, 90 frames).
    - 3D Vortex (`p=0.51`): `16.7 ms` median / `17.1 ms` P95 (~`60` fps, 90 frames).
    - Active tap disturbance (`p=0.275`): `16.7 ms` median / `17.1 ms` P95 (~`60` fps, 60 frames).
- **Gesture, local loader & lifecycle acceptance checks:**
  - Drag-scroll rejected (`disturbance` stayed `0`); deliberate tap on Portrait A triggered localized particle scatter (`confirmed (pointer)`) and recovered cleanly to crisp Portrait A after ~1.6 s.
  - Synthetic File API upload (`240×320` + `320×240` PNGs + invalid `.txt`) decoded 2 local entries (`Local Photo #1`, `Local Photo #2`), showed readable unsupported-file warning, and tested `Remove` + `Use synthetic studies` cleanup.
  - `WEBGL_lose_context` (`loseContext` → `context-lost` fallback → `restoreContext` → `ready`) and `about:blank` unmount completed with 0 warnings.
- **Known defects, blockers, untested items:**
  - Physical mobile hardware (real phone touch momentum, mobile GPU throughput at `64k` vs `16k/34k` particles, physical DPR `2–3×`, and manual test with `.local-assets/test-photos/test-01..07.jpg` on localhost) remains **unverified** until user testing.
  - Video screen recording was not produced by Playwright MCP.
- **User approval:** technical foundation accepted (final visual refinement & physical mobile validation deferred to Gate 3)
- **Next gate (do not start without approval):** Gate 3 — Living Botanical Universe (`prompts/03_LIVING_FLOWER.md`) — authorized

## Gate 3A — Isolated procedural living rose (internal visual milestone passed)
- **Date & baseline reference:** 2026-12-12; built on Gate 2 technical baseline `f81af0c`.
- **Scope & files added/updated:**
  - `docs/CINEMATIC_REFERENCE.md`: documented AWGCOR Bloom quality benchmark principles and 5 original atmospheric worlds (`Midnight Awakening`, `Botanical Bloom`, `Floating Petals`, `Celestial Transformation`, `Photographic Stillness`).
  - `src/engine/botanical/PetalGeometry.ts`, `src/engine/botanical/PetalMaterial.ts`, `src/engine/botanical/FlowerEngine.ts`: parametric `24×26` instanced rose petal surface (`38` default golden-angle spiraled petals, 1 instanced draw call), GPU vertex deformation with finite-difference surface normals (`evalPetalWorld`), obovate dome silhouette with concentric closed-bud cupping, ruby-velvet interior bounce + backlit subsurface scattering + irregular soft veining, curved stem (`TubeGeometry`), calyx cup (`LatheGeometry`), 5 articulated `YXZ` sepals clasping closed bud and parting on open, 3 curved leaves, and staggered petal detachment trajectory.
  - `src/engine/types.ts`, `src/engine/CameraDirector.ts`, `src/engine/RenderEngine.ts`, `src/components/DevDiagnosticsPanel.tsx`, `src/components/NarrativeOverlay.tsx`, `src/App.tsx`: added isolated inspection mode (`?inspect=flower` and drawer toggle) with camera presets (`Front`, `Side`, `Top`, `3/4`, `Macro`) and botanical sliders (bloom, separation, petal count, width, curvature, cupping, edge curl, wind, camera distance/angle, base/mid/tip colors).
- **Internal visual & performance checks (`http://localhost:5173/?inspect=flower`, Playwright Chromium):**
  - Inspected `v6-3a-01-closed-bud.png`, `v5-3a-02-partial-bloom.png`, `v5-3a-03-full-bloom.png`, `v5-3a-04-macro-petal.png`, `v6-3a-05-detached-petals.png`, `v5-3a-06-side-profile.png`, `v5-3a-07-top-view.png`, and `v5-3a-08-mobile-bloom.png` (`390×844`): verified smooth teardrop closed rosebud embraced by green sepals, organic rounded chalice unfolding, rich deep-crimson interior depth, clean spiral top view, macro edge translucency, bounded floating petal arc, and zero lens-blocking artifacts.
  - Telemetry (`380×844` mobile / `DPR 1.00`, 38 petals): `14` draw calls, `49,868` tris, `16.6 ms` median / `17.2 ms` P95 (~`60 fps`), `1` active rAF loop, `0` console errors, `0` shader/page errors.
- **Status:** Internal visual review passed; cleared to integrate into Gate 3B continuous sequence.

## Gate 3B — Living Botanical Universe (awaiting user review)
- **Date & rollback reference:** 2026-12-12; built cleanly on Gate 2 technical baseline `f81af0c` (`gate-2-particles: working living portrait foundation`). Repository remains unpublished locally.
- **Scope & files added/updated:**
  - Botanical modules (`src/engine/botanical/`): added `FlowerFormationSampler.ts` (deterministic low-discrepancy closed-bud & detached-petal surface targets) and `BotanicalChoreography.ts` (synchronized piecewise `smoothstep` curves across all 13 beats & 5 atmospheric worlds); updated `FlowerEngine.ts` with `lighting` & `scale` sync from `EnvironmentDirector`.
  - Core graphics & interaction (`src/engine/`): updated `types.ts` (`GATE3_CHAPTERS` 13 beats + `GATE2_CHAPTERS` compat alias), `ParticleEngine.ts` (`aTargetFlower`, `aTargetCelestial`, `aColorFlower`, narrow-viewport vortex scaling `uNarrowScale`, sparse constellation/pollen alpha gating, spiral convergence without straight rays), `EnvironmentDirector.ts` (continuous 5-world blending across `Midnight Awakening`, `Botanical Bloom`, `Floating Petals`, `Celestial Transformation`, and `Photographic Stillness` + exposed `getLightingSnapshot()`), `CameraDirector.ts` (spherical 3/4 rose, elevated core macro, vortex travel, distortion-free photo plateaus), and `RenderEngine.ts` (single rAF integration + clean Gate 3A `?inspect=flower` isolation).
  - Editorial shell (`src/components/`, root): upgraded `NarrativeOverlay.tsx` & `src/index.css` with large fluid serif display headings (`clamp(1.65rem, 4.3vw, 3.1rem)`), italic accents, scroll-synchronized `clip-path`/translate reveals (static under `prefers-reduced-motion`), unobstructed corners, mobile `.dev-drawer` top-clearance fix, updated `DevDiagnosticsPanel.tsx` (`Rose petals / verts` readout), and `index.html`.
  - Unit tests (`src/engine/__tests__/`): added `FlowerGeometry.test.ts`, `FlowerFormationSampler.test.ts`, `BotanicalChoreography.test.ts`; updated `TimelineDirector.test.ts`.
  - Documentation (`docs/`): created `BOTANICAL_ENGINE.md` & `CINEMATIC_REFERENCE.md`; updated `MASTER_CHECKLIST.md`, `TECHNICAL_ARCHITECTURE.md`, `STORYBOARD_TRANSITIONS.md`, `PHOTO_EXPERIENCE.md`, `ATMOSPHERE_VISUAL_STANDARDS.md`, and `PROGRESS.md`.
- **Commands & actual results (final verification after last edit):**
  - `npm test` (`node --test src/engine/__tests__/*.test.ts`) → **passed (`31/31` tests across `9` suites, `0` failures, `~1284 ms`)**.
  - `npm run lint` (`eslint .`) → **passed (exit code `0`, `0` errors/warnings)**.
  - `npm run build` (`tsc -b && vite build`) → **passed (`41` modules, `dist/assets/index-KWvXfB0w.js` `920.46 kB` / gzip `246.54 kB`, built in `895 ms`)**.
- **Browser console / shader status (`http://localhost:5174/`, Playwright Chromium `chromium-1248`, WebGL 2 D3D11 ANGLE):**
  - **0 console errors, 0 console warnings, 0 page errors** across full scroll, reverse scroll, tap disturbances, responsive resize sweeps, and `WEBGL_lose_context` (`lostFallbackVisible: true`, `restoredCanvasPresent: true`).
  - Reverse scroll verification (`0.982 → 0.55`) restored `"Petals Part for Light"` identically with zero duplicated loops (`activeLoopCount: 1`).
- **Screenshots & continuous recording (synthetic non-private data only):**
  - Directory: `C:\Users\BHARGAV\.gemini\antigravity\brain\c4ecc31e-15d9-484c-b5d8-6c5a459b494c\scratch\gate3b\`
  - Stage captures (`1440×900`): `00-midnight-opening.png`, `01-sharp-photo-a.png`, `02-photo-a-disintegration.png`, `03-botanical-particle-formation.png`, `04-closed-rosebud.png`, `05-partial-rose-bloom.png`, `06-full-rose-bloom.png`, `07-macro-petal.png`, `08-petal-separation.png`, `09-botanical-vortex.png`, `10-celestial-transformation.png`, `11-photo-b-reconstruction.png`, `12-sharp-photo-b.png`, `13-tap-photo-a.png`, `14-tap-rose.png`.
  - Responsive checks (`overflowX: false` on all 5): `vp-360x800-bloom.png`, `vp-390x844-vortex.png`, `vp-430x932-celestial.png`, `vp-768x1024-bud.png`, `vp-844x390-landscape-bloom.png`.
  - Continuous screen recording: `gate3b-forward-reverse.webm` (`9,150,354` bytes, continuous forward & reverse progression).
- **Device / DPR / draw calls / frame-time measurements (`1440×900 @ DPR 1.00`, `38` petals / `26,074` vertices):**
  - During `recordVideo` VP8 software encoding contention (`task-770`): settled mostly at `conservative` (`16,000 + 900`) at **`16.7 ms` median / `17.0–17.9 ms` P95 (~`60 fps`)** on `Opening Rose Bloom`, `Full Rose Bloom`, `Macro Petal` (`15` draw calls, `49,868` tris), and `Sharp Photo B Rest` (`4` draw calls, `1,218` tris); one transient `100.0 ms` frame spike occurred during preset switch in `Petal Vortex` / `Celestial Transformation` before `QualityManager` cleanly compensated.
  - Prior steady-state measurement (`task-743` & `task-683` with `refined` `64,000 + 1,800` graduated): **`16.6–16.7 ms` median / `16.8–17.2 ms` P95 (~`60 fps`)** across `Full Rose Bloom` (`15` draw calls), `Macro Petal` (`15` draw calls), `Petal Vortex` (`4–24` draw calls), `Celestial` (`3` draw calls), and `Sharp Photo B` (`4` draw calls).
- **Untested items, known tradeoffs & Gate 4 recommendations:**
  - **Physical smartphone testing** (real mobile GPU throughput, touch inertia feel on iOS/Android, physical `2–3×` DPR, and manual localhost testing with private `.local-assets/test-photos/test-01..07.jpg`) remains **unverified** and pending user manual test.
  - Petal-to-celestial emission uses static VRAM detached-petal surface targets (`sep=0.62, bloom=0.96`) rather than per-frame GPU petal instance transforms into particles (saves CPU/GPU bandwidth for 60 FPS on Radeon 610M while yielding smooth visual overlap).
  - Recommended Gate 4 work: wire multi-photo 3D gallery & photographic mosaic tiles onto the proven particle/botanical pipeline using this unified master choreography.
- **User approval:** accepted as technical foundation for further development (independent user visual approval & physical smartphone validation remain pending)
- **Next gate (do not start without approval):** Gate 4 — The Photographic Universe (`prompts/04_MOSAIC.md`) — authorized

## Gate 4 — The Photographic Universe (`4A / 4B / 4C`) (implemented, awaiting user visual & mobile approval)
- **Date & baseline rollback reference:** 2026-12-12; built on Gate 3 local baseline commit `a1dafd7` (`a1dafd70e7f4f9028510dffd58525d6660aa04a0`, message: `gate-3-botanical: working living flower and continuous transformations`). Gate 4 prompt formalized in `prompts/04_MOSAIC.md`.
- **Investigations & security/UX fixes resolved:**
  - Verified the `"Unauthorized"` floating pill in earlier captures came from `vite-plugin-devtools` in serve mode; set `devtools: showViteDevtools ? { apply: 'serve' } : false` in `vite.config.ts` (`VITE_SHOW_DEVTOOLS=true` opts in explicitly) without bypassing auth checks or exposing `.local-assets/`, verified `403` for both `/.local-assets/test-photos/test-01.jpg` and `/@fs/.../test-01.jpg`.
  - Eliminated the transient `100 ms` Gate 3 preset-switch frame spike by replacing static per-target attributes with fixed `64000`-capacity GPU dual buffers (`ParticleEngine.ts`: `ensureFormationPair(src, dst)` cache-keyed uploads + O(1) `geometry.setDrawRange(0, count)`) paired with deterministic Fisher-Yates prefixed sampling (`PhotoSampler.ts`) and interleaved round-robin petal sampling (`FlowerFormationSampler.ts`) so `16k / 34k / 64k` tiers stay spatially uniform across all viewports without top-band clipping.
- **Scope & files changed (Gate 4A + 4B + 4C):**
  - Dynamic 1–15 collection & choreography (`src/engine/`): added `CollectionState.ts`, `UniverseChoreography.ts` (`13`-beat `GATE4_CHAPTERS`, 7 featured resting states, 7 synchronized environments); expanded `SyntheticPhotos.ts` (`7` procedural studies: `4:5`, `4:3`, `3:4`, `1:1`, `3:4`, `16:10`, `4:5`), `AssetManager.ts` (`MAX_COLLECTION_PHOTOS = 15`, multi-file local progress callbacks, Hero/Mosaic selection, caption & env overrides, `1024×1024` `4×4` packed tile atlas, bounded texture release), `QualityManager.ts` (`maxFrameTimeMs` + `mosaicCols`/`mosaicRows`), `EnvironmentDirector.ts` (`7` environments incl. `Silk Reveal` & `Crystal Stillness`), `CameraDirector.ts`, `RenderEngine.ts`, and `types.ts`.
  - Spatial Gallery, Mosaic & Artistic Reveals (`src/engine/`): `gallery/MemoryGalleryEngine.ts` (`<= 15`-card parabolic 3D arc with raycast focus inspection), `mosaic/MosaicAssigner.ts` + `mosaic/MosaicEngine.ts` (regional linear RGB/luminance matcher, `3×3` repetition penalty, bounded tinting `<= 0.45`, single-draw-call `216–816` `InstancedMesh`, overlap-free tile focus view), `reveals/CrystalMemoryEngine.ts` (`6`-blade Fresnel enclosure), `reveals/LivingRibbonEngine.ts` (`5`-strand procedural silk ribbons with finite-difference GPU normals + CPU twin).
  - Shell & Controls (`src/components/`, `src/App.tsx`, `src/index.css`): added `Escape`/button focus dialog in `NarrativeOverlay.tsx`, non-clipping bottom reveal CSS fix, full collection ordering/caption/Hero/Mosaic/env-override UI, tuning sliders, `6` isolated subsystem inspection modes (`?inspect=flower|gallery|mosaic|crystal|ribbon`), and live VRAM/draw-call/max-frame telemetry in `DevDiagnosticsPanel.tsx`.
  - Unit tests (`src/engine/__tests__/`): added `CollectionState.test.ts`, `MosaicAssigner.test.ts`, `RibbonDeformation.test.ts`, `UniverseChoreography.test.ts`; extended `PhotoSampler.test.ts` & `TimelineDirector.test.ts`.
  - Documentation (`docs/`): created `PHOTO_COLLECTION_ARCHITECTURE.md`, `MOSAIC_ENGINE.md`, `MEMORY_GALLERY.md`, `ARTISTIC_REVEALS.md`, `prompts/04_MOSAIC.md`; updated `MASTER_CHECKLIST.md`, `TECHNICAL_ARCHITECTURE.md`, `STORYBOARD_TRANSITIONS.md`, `PHOTO_EXPERIENCE.md`, `ATMOSPHERE_VISUAL_STANDARDS.md`, and `PROGRESS.md`.
- **Commands & actual results:**
  - `npm test` (`node --test src/engine/__tests__/*.test.ts`) → **passed (`40/40` tests across `13` suites, `0` failures, `~1550 ms`)**.
  - `npm run lint` (`eslint .`) → **passed (exit code `0`, `0` errors/warnings)**.
  - `npm run build` (`tsc -b && vite build`) → **passed (`48` modules, `dist/assets/index-BLD2sNTm.js` `972.18 kB` / gzip `261.81 kB`, built in `510 ms`)**.
- **Post-review mobile rose & local folder refinements (verified `390×844` captures in `scratch/mobile-rose/`):**
  - Fixed semi-transparent petal detachment depth punch-out (`PetalMaterial.ts`: smooth `detachFade` to `0.0`; `FlowerEngine.ts`: `depthWrite = false` & `renderOrder = 3` once fading/detaching), suppressed ghost `rosebud`/`detached-petals` dot-cloud overlap (`UniverseChoreography.ts`: `solidRoseMask * 0.97` across `0.178..0.308`), softened `petals-to-photo` blush/champagne swirl (`ParticleEngine.ts`), widened `390×844` portrait rose distance (`CameraDirector.ts`), and scoped photo captions strictly to sharp photo plateaus (`App.tsx`).
  - Added localhost-only Browser File System Access folder loader (`Load test-photos folder`, drag-and-drop support, and opt-in IndexedDB handle persistence in `LocalPhotoCache.ts` for `localhost` reloads) without relaxing Vite `403` HTTP restrictions on `.local-assets/`.
- **Browser validation, security & gesture checks (`http://localhost:5174/`, Playwright `chromium-1248`, WebGL 2 D3D11 ANGLE):**
  - **0 console errors, 0 console warnings, 0 page errors** across full progression, reverse progression (`0.985 → 0.515`), `1/3/15/7` file uploads (`loaded1Header: "(1/15)"`, `loaded3Header: "(3/15)"`, `loaded15Header: "(15/15)"`, `restored7Header: "(7/15)"`, 15-cap guard `"Maximum of 15 photographs reached."`), gallery focus (`galleryFocusVisible: true`), mosaic tile focus (`mosaicFocusVisible: true`), scroll-then-tap rejection (`focusAfterScrollTap: false`), and `WEBGL_lose_context` recovery (`lostFallbackVisible: true`, `restoredCanvasPresent: true`).
  - HTTP private-directory isolation: `GET /.local-assets/test-photos/test-01.jpg` → **`403`**; `GET /@fs/.../test-01.jpg` → **`403`**.
  - Responsive horizontal overflow (`overflowX > innerWidth`): `false` across all 5 tested viewports (`360×800`, `390×844`, `430×932`, `768×1024`, `844×390` landscape).
- **Screenshots & continuous recording (synthetic non-private data only):**
  - Directory: `C:\Users\BHARGAV\.gemini\antigravity\brain\c4ecc31e-15d9-484c-b5d8-6c5a459b494c\scratch\gate4\`
  - Sequence captures (`1440×900`): `01-clean-opening-no-badge.png`, `02-photo-01-rest.png`, `03-rose-bloom.png`, `04-rose-to-photo-02.png`, `05-ribbon-reveal.png`, `06-ribbon-to-photo-03.png`, `07-spatial-gallery.png`, `08-gallery-focused-photo.png`, `09-crystal-before-reveal.png`, `10-crystal-revealed-photo-04.png`, `11-photo-06-celestial.png`, `12-floating-mosaic-tiles.png`, `13-partial-mosaic-assembly.png`, `14-completed-mosaic.png`, `15-mosaic-tile-focused.png`, `16-macro-mosaic-zoom.png`, `17-hero-photo-07-rest.png`.
  - Responsive captures: `vp-360x800-gallery.png`, `vp-390x844-crystal.png`, `vp-430x932-mosaic.png`, `vp-768x1024-ribbon.png`, `vp-844x390-landscape-mosaic.png`.
  - Continuous screen recording: `gate4-forward-reverse.webm` (`1,634,944` bytes, continuous forward & reverse progression).
- **Measured WebGL 2 performance (`1440×900 @ DPR 1.00`, `refined: 64,000 + 1,800`, `816` (`34×24`) mosaic tiles, `38` petals / `26,074` verts, `activeLoopCount: 1`):**
  - `Silk Ribbons + Photo 03` (`p=0.402`): `4` draw calls, `3,456` tris, `~17.2 MB` (`4 tex`), **`16.7 / 17.3 / 17.9 ms` (`med / p95 / max`, `~60 fps`)**
  - `Spatial 3D Gallery` (`p=0.515`): `10` draw calls, `1,230` tris, `~28.2 MB` (`9 tex`), **`16.6 / 17.8 / 83.3 ms` (`~60 fps`; `83.3 ms` single transient frame during initial gallery GPU texture uploads)**
  - `Crystal Reveal + Photo 04` (`p=0.605`): `9` draw calls, `3,064` tris, `~17.2 MB` (`4 tex`), **`16.7 / 17.1 / 17.2 ms` (`~60 fps`)**
  - `Mosaic Assembly` (`p=0.905`): `4` draw calls, `2,848` tris, `~15.0 MB` (`3 tex`), **`16.7 / 17.6 / 34.0 ms` (`~60 fps`)**
  - `Hero Photo 07 Rest` (`p=0.985`): `4` draw calls, `1,218` tris, `~15.0 MB` (`3 tex`), **`16.7 / 16.9 / 17.2 ms` (`~60 fps`)**
- **Untested items, known tradeoffs & Gate 5 recommendations:**
  - **User's 7 private photographs** (`.local-assets/test-photos/test-01..07.jpg`) have **not** been opened or visually evaluated by the automated agent (by privacy rule) and await user manual selection in the local browser drawer.
  - **Physical smartphone hardware performance & touch inertia** (real mobile GPU fill-rate, physical `2–3×` DPR, iOS/Android Safari scroll momentum) remains **unverified** (emulated viewports only test layout & synthetic input).
  - Recommended Gate 5 work: enchanted garden biome, birthday cake & interactive candles, personal letter presentation, memory tree finale, and opt-in audio architecture built on the unified `GATE4_CHAPTERS` timeline.
- **User approval:** superseded / revised into Gate 4R (`3b5f55f` local rollback baseline)

## Gate 4R — The Complete Cinematic Birthday Journey (`4R-A / 4R-B / 4R-C`) (implemented, awaiting user & physical-mobile review)
- **Date & rollback reference:** 2026-12-12; built cleanly on Gate 4 local rollback commit `3b5f55f` (`gate-4-universe: Gate 4 baseline before Gate 4R revision`).
- **Privacy finding & remediation (`src/assets/image*.jpg`):**
  - Observed `image01.jpg`–`image07.jpg` placed inside `src/assets/` alongside `.local-assets/test-photos/image01.jpg`–`image07.jpg` (and `test-01..07.jpg`).
  - Left all original files intact on disk, added `src/assets/image*` & `src/assets/test-*` to `.gitignore`, extended `vite.config.ts` HTTP `403` middleware and `fs.deny` to block direct `/src/assets/image*` HTTP requests (`verified: 403`), and updated [`LocalPhotoCache.ts`](../src/engine/LocalPhotoCache.ts) + folder loader so selecting `.local-assets/test-photos/` cleanly prefers `image01..07` in numeric order without duplicate loading.
- **Architectural & shader deliverables:**
  - **Particle-only photography (`ParticleEngine.ts`, `UniverseChoreography.ts`):** Disabled `PhotoSurface` (`sharpPhotoOpacity = 0`) across the entire primary 23-beat `GATE4R_CHAPTERS` timeline; added `uRestingLock`, stratified `16k–64k` anti-aliased disc splats, `'typography-whirlpool'`, `'heart-morph'`, and `'golden-wave'` GPU transitions.
  - **Particle Typography & 3D Hearts:** [`TextGlyphSampler.ts`](../src/engine/formations/TextGlyphSampler.ts) rasterizes crisp *"Happy Birthday"* (+ optional recipient line) serif particles; [`HeartFormationSampler.ts`](../src/engine/formations/HeartFormationSampler.ts) generates volumetric 3D hearts (`heart-3d`, `heart-luminous`).
  - **Heart SDF Disturbance & Scene-Aware Routing (`ParticleEngine.ts`, `RenderEngine.ts`):** Replaced circular scatter on portraits with exact GLSL 2D Heart SDF (`1.0 - smoothStepVal(-0.24, 0.14, hd)` mirrored in `evaluateHeartMask`), scoped to `interactionMode === 'photo-heart'` (~`14.5%` photo width), disabling photo scatter once the rose chapter begins (`botanical` shimmer wave only) and routing `orbit` taps to orbital frame highlight.
  - **Upward Notes & Finale Copy (`NarrativeOverlay.tsx`, `src/index.css`):** Each of the 7 photos holds its particle formation strictly past its upward-scrolling placeholder note (`noteEnd < dissolveStart`), ending with configurable multi-line birthday wishes and replay controls.
  - **Botanical Evolution & Pooled 7-Memory Orbit:** Extended [`PetalMaterial.ts`](../src/engine/botanical/PetalMaterial.ts) & [`FlowerEngine.ts`](../src/engine/botanical/FlowerEngine.ts) (`uFormMorph`: `0` Rose -> `1` Luminous Sacred Blush Lotus -> `2` Celestial Sapphire-Silver Star Flower with coherent finite-difference normals); added [`MemoryOrbitEngine.ts`](../src/engine/orbit/MemoryOrbitEngine.ts) rendering all 7 orbiting particle photographs in **1 pooled GPU draw call** (`11,200 / 22,400 / 32,200` total orbiting particles across quality tiers) and synchronized bespoke 7-photo artistic palettes in [`EnvironmentDirector.ts`](../src/engine/EnvironmentDirector.ts).
- **Commands & actual results:**
  - `npm test` (`node --test src/engine/__tests__/*.test.ts`) → **passed (`45/45` tests across `14` suites, `0` failures, `~1110 ms`)**.
  - `npm run lint` (`eslint .`) → **passed (`0` errors/warnings)**.
  - `npm run build` (`tsc -b && vite build`) → **passed (`51` modules, `dist/assets/index-50nIIHRT.js` `999.77 kB` / gzip `270.23 kB`, `473 ms`)**.
- **Playwright Chromium WebGL 2 checks (`http://localhost:5174/`, synthetic non-private images only):**
  - `GET /.local-assets/test-photos/image01.jpg` → **`403`**; `GET /src/assets/image01.jpg` → **`403`**.
  - `0` console errors, `0` console warnings, `0` page errors; reverse scroll (`0.992 -> 0.382`) restored `"Sapphire & Warm Amber"` cleanly; `WEBGL_lose_context` recovery passed (`lostFallbackVisible: true`, `restoredCanvasPresent: true`); `overflowX` false across `360×800`, `390×844`, `430×932`, `768×1024`, `844×390` landscape.
  - Captures & WebM video: `C:\Users\BHARGAV\.gemini\antigravity\brain\c4ecc31e-15d9-484c-b5d8-6c5a459b494c\scratch\gate4r\` (`01`..`16`, `vp-*`, `gate4r-forward-reverse.webm`).
  - **Measured frame telemetry (`1440×900 @ DPR 1.00`, `activeLoopCount: 1`):**
    - Under steady 60 Hz scheduling (`task-1265`, `refined 64,000 + 1,800`, `32,200` orbiting particles, `38` petals / `48,992` tris): `Luminous Blush Lotus` **`16.7 / 16.8 / 16.9 ms`** (`15` draw calls), `Celestial Star Flower` **`16.7 / 16.9 / 17.0 ms`** (`5` draw calls), `Seven Orbiting Memories` **`16.7 / 17.0 / 17.3 ms`** (`~60 fps`, `6` draw calls, `~10.6 MB` VRAM).
    - Under post-fix Chromium 30 Hz background pacing (`task-1305`, `conservative 16,000 + 900`, `11,200` orbit): `33.3–33.4 / 33.7–33.8 ms` (`~30 fps`, `3–15` draw calls across Hearts, Rose, Lotus, Celestial Flower, and Orbiting Memories).
- **Untested items:** User's actual 7 private photographs (`image01..07.jpg` / `test-01..07.jpg`) and physical mobile smartphone GPU/touch validation remain **unverified** (awaiting user local testing).
- **User approval:** pending
- **Next gate (do not start without approval):** Gate 5 (Enchanted Garden, Cake & Personal Finale)

## Critical Mobile Graphics Quality Audit (paused features; awaiting user phone `?diagnostics=1` verification)
- **Date & audited commit (`HEAD`):** 2026-12-12; audited commit `83cd5b7` (no new commit created; local uncommitted audit diagnostics + direct `src/assets/` loader changes only).
- **Scope and files changed:**
  - Created [`MOBILE_GRAPHICS_AUDIT.md`](MOBILE_GRAPHICS_AUDIT.md) documenting confirmed root causes, dev-vs-preview comparison, privacy findings, and a 3-phase recovery plan.
  - Created [`BundledPhotoUrls.ts`](../src/engine/BundledPhotoUrls.ts) (`import.meta.glob` over `../assets/image*.{jpg,jpeg,png,webp,avif}` sorted numerically) and wired [`AssetManager.ts`](../src/engine/AssetManager.ts) (`loadBundledAssetUrls`), [`RenderEngine.ts`](../src/engine/RenderEngine.ts), and [`App.tsx`](../src/App.tsx) so default startup loads real `src/assets/image01..07.jpg` locally unless `?synthetic=1` is passed for non-private testing/screenshots.
  - Updated [`vite.config.ts`](../vite.config.ts) to allow Vite asset bundling/serving of `src/assets/image*` while preserving HTTP `403` & `fs.deny` protection on `.local-assets/`, `artifacts/private/`, `.env*`, and `.git/`.
  - Implemented temporary `?diagnostics=1` production-safe mobile HUD via [`MobileDiagnosticsOverlay.tsx`](../src/components/MobileDiagnosticsOverlay.tsx), [`types.ts`](../src/engine/types.ts) (`WebGLHardwareDiagnostics`), [`RenderEngine.ts`](../src/engine/RenderEngine.ts) (`MAX_TEXTURE_SIZE`, `ALIASED_POINT_SIZE_RANGE`, fragment `highp` check, live `getDrawingBufferSize`, `gl.getError()` tracking, context loss counter), and [`index.css`](../src/index.css).
- **Key audit findings (see `MOBILE_GRAPHICS_AUDIT.md` for line-level evidence):**
  1. **Missing photos on Vercel (`83cd5b7`):** Zero images were tracked in Git (`git ls-files src/assets .local-assets` empty), causing deployed Vercel builds to render `SyntheticPhotos.ts` shapes. Now wired to `src/assets/image01..07.jpg` (privacy warning: `vite build` bundles `~43 MB` of `image*.jpg` into `dist/assets/`).
  2. **Adaptive Quality Collapse (`Confirmed`):** Single `100.0 ms` CPU formation-sampling jump while maintaining `16.7 ms` (`60 FPS`) median frame time pushed rolling `P95` to `67.5–100.0 ms` and downgraded `QualityManager` from `refined (64,000 pts)` down to `conservative (16,000 pts)` (`maxDprMobile = 1.25×`).
  3. **GLSL ES Portability & Shading (`Confirmed` / `Suspected` on phone):** Unclamped `pow(0.0, y)` and `atan(0.0, 0.0)` in `PetalMaterial.ts` & `ParticleEngine.ts`, tone-mapping mismatch (`ParticleEngine` omits `#include <tonemapping_fragment>`), lotus tip crunching, and coarse `16k` point coverage (`vSoftness = 0.32`).
- **Commands & actual results:**
  - `npm test` → **passed (`45/45` tests across `14` suites, `0` failures)**.
  - `npm run lint` → **passed (`0` errors)**.
  - `npm run build` → **passed (`60` modules, `dist/assets/index-DE0ZHABZ.js` `1,007.32 kB` / gzip `272.43 kB`, plus 7 bundled `dist/assets/image*.jpg` assets totaling `~43 MB`)**.
  - **Chromium `390×844` Dev (`:5174`) vs Preview (`:4173`) check (`?synthetic=1&diagnostics=1`):** Both rendered WebGL 2 on `ANGLE (AMD, AMD Radeon(TM) 610M, D3D11)` with `0` console/WebGL errors, `Draw Buffer: 380 × 844 px`, `MAX_TEXTURE_SIZE: 16384px`, `Pt [1–1024]`, `highp (23b)`, `HTTP 403` on `.local-assets/`, and `7` bundled `/assets/image*` fetches on clean preview `/`.
- **Untested / Pending:** Physical smartphone hardware verification using `?diagnostics=1` and user visual approval of the recovery plan before implementing Phase 1–3 fixes.
- **User approval:** pending (recovery plan ready for review)

## Critical Mobile Graphics Recovery & Cinematic Rendering Laboratory (`Q1`–`Q6`) (implemented & desktop/Chromium-verified; physical phone verification pending)
- **Date & rollback reference:** 2026-12-12; local pre-recovery baseline commit `974bb3f` / `85a4eaf` (`git` intact, nothing auto-pushed or deployed to Vercel).
- **Vercel / Production Inspection (`Q1`):** Checked `https://where-you-bloom.vercel.app/` (`HTTP 200`, served `/assets/index-Dyg05lno.js` vs current local build `index-DeHIqa_Q.js`). Verified `git ls-files src/assets .local-assets` is empty (`0` photos committed cleanly while Vite `import.meta.glob` bundles `image01..07.jpg` locally when explicitly configured).
- **Summary of Q1–Q6 Code & Visual Recovery:**
  - **Q1 & Q2 (`QualityManager.ts`, `types.ts`, `index.html`, `vite.config.ts`, `MobileDiagnosticsOverlay.tsx`):**
    - Injected `__BUILD_COMMIT__` (`vite.config.ts`), added `viewport-fit=cover` (`index.html`), full-width native scroll without `10px` gutter (`index.css`), `window.visualViewport` metrics, per-subsystem budgets (`SubsystemBudgets`), `maxCanvasPixels` backing pixel caps (`1.20M` / `1.65M` / `2.40M`), `maxDprMobile` (`1.5×` / `1.75×` / `2.0×`), raised starting photo density (`balanced` default `38,000` pts + trimmed `680` ambient dust), CPU setup spike exclusion (`markCpuSetupFrame`), idle progressive photo pre-warming (`scheduleIdleWarmup`), sensitive-transition hold, downgrade/upgrade reason logging (`qualityReasons`), and manual DPR / particle count / point size / render-mode overrides in `?diagnostics=1`.
  - **Q3 (`ParticleEngine.ts`, `PhotoSampler.ts`, `TextGlyphSampler.ts`, `GraphicsLabOverlay.tsx`):**
    - Built 8-scene `?lab=graphics` Laboratory (`typography`, `photo`, `heart-tap`, `rose`, `petals`, `atmosphere`, `celestial`, `combined`) inside the single persistent renderer.
    - Upgraded `ParticleEngine` with screen-area-calibrated `'adaptive-splat'` (zero pinhole grain on mobile portraits), `'gaussian-splat'`, `'instanced-quad'` (`THREE.InstancedMesh` sharing underlying `Float32Array`s), and preserved `'legacy-soft'` for direct A/B comparisons; eliminated all `pow(<=0, y)` and `atan(0, 0)` GLSL ES hazards; centered narrow mobile `"Happy Birthday"` glyph layout cleanly.
  - **Q4 & Q5 (`PetalMaterial.ts`, `FlowerEngine.ts`, `UniverseChoreography.ts`, `EnvironmentDirector.ts`, `MemoryOrbitEngine.ts`, `CameraDirector.ts`):**
    - Cured flat-magenta detached petal blobs (`10c649ba.jpg`) and background stipple grid bleed (`095417f0.jpg`) by adding oblique rim/fill/AO recovery on detaching petals and fading background rose grids cleanly once solid petals take center.
    - Added micro-fluted petal folds, rounded lotus/celestial teardrop tips (fixing jagged apex triangles), `24` instanced radial stamens + radial optical core halo sprite, warm green moss foliage shading, fixed negative `pow()` in `EnvironmentDirector` backdrop horizon, implemented the three Lab 04 environments (`Botanical Crimson`, `Celestial Midnight`, `Photographic Stillness`), and lifted foreground orbital photo frames cleanly around the celestial core.
- **Documentation & Artifacts Prepared:**
  - Created [`CINEMATIC_RENDERING_LAB.md`](CINEMATIC_RENDERING_LAB.md), updated [`MOBILE_GRAPHICS_AUDIT.md`](MOBILE_GRAPHICS_AUDIT.md), [`PROGRESS.md`](PROGRESS.md), and [`MASTER_CHECKLIST.md`](MASTER_CHECKLIST.md).
- **Before / After Measured Verification (`npm run preview` @ `:4173`, `ANGLE Radeon 610M D3D11`, synthetic test data):**
  - `390×844` (`?synthetic=1&diagnostics=1`): `CSS/Visual VP 390×844 px`, `Draw Buffer 390×844 px` (full width, `overflowX: false`), `highp (23b)`, `16384px`, `Up balanced->refined (med 16.7 / p95 16.9 ms)`, held **`60 FPS · 16.7 / 16.8 / 17.1 ms`** cleanly across `0%` -> `8% Photo 01` -> `71% Rosebud` jumps with **zero** `conservative` fallback drops and **`0` console/WebGL errors**.
  - `1440×900` initial 1s snapshot (`?synthetic=1&diagnostics=1`): `BALANCED` (`38,000 + 680 amb`, `3` draw calls, `1,216` tris, `~8.4 MB`) held steady without downgrading during `scheduleIdleWarmup()` (`Sampled photo:5..6`).
  - `?lab=graphics&synthetic=1` screenshots inspected (`C:\Users\BHARGAV\.gemini\antigravity\brain\c4ecc31e-15d9-484c-b5d8-6c5a459b494c\scratch\lab-q6\`): verified `lab-01-type.png`, `lab-01-photo-adaptive.png` vs `lab-01-photo-legacy.png`, `lab-01-photo-quad.png`, `lab-01-heart-tap.png`, `lab-02-rose-improved.png`, `lab-02-petals.png`, `lab-04-celestial-fixed.png`, and `lab-04-combined-fixed.png` with `0` console/WebGL warnings or errors.
- **Untested / Pending:** Physical smartphone visual & frame-time confirmation via `?diagnostics=1` and `?lab=graphics` (do not claim physical phone acceptance until user verifies).
- **User approval:** pending

## Required checkpoint entry template
- Gate, date and commit / rollback reference:
- Scope and files changed:
- Decisions and alternatives:
- Commands and actual results (lint/types/build/tests):
- Browser console/shader status:
- Screenshots/recording (test images only):
- Device/browser/DPR/particle count and frame-time observations:
- Gesture and visual acceptance checks:
- Known defects, blockers, untested items:
- User approval: pending / accepted / changes requested
- Next gate (do not start without approval):
