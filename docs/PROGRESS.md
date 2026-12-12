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
