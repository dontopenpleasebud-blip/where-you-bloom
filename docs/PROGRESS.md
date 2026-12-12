# Progress log

## Gate 0 — Machine & workspace preflight (completed, awaiting user approval)
- **Date & rollback reference:** 2026-12-12; initialized local Git repository in `where-you-bloom/` (`master`, no commits yet — recommend creating an initial `gate-0-preflight` baseline commit upon approval before starting Gate 1).
- **Environment & toolchain versions verified:**
  - Node.js: `v24.21.0`
  - npm: `11.19.0`
  - Git: `git version 2.55.0.windows.2`
  - `package.json` / `package-lock.json`: `react` `19.3.1`, `react-dom` `19.3.1`, `vite` `8.4.2`, `typescript` `6.0.3` (`~6.0.3`), `eslint` `10.17.0` (`^10.15.0`). No Three.js, GSAP, or Lenis installed yet.
- **Hardware observed (differs from initial kit note):**
  - CPU: `AMD Ryzen 5 7520U with Radeon Graphics` (4 cores / 8 logical processors)
  - GPU: `AMD Radeon(TM) 610M` (Driver `32.0.21045.29003`, `AdapterRAM` `2147483648` bytes / ~2 GB)
  - Usable system memory: `6255276032` bytes (~5.83 GiB usable)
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
- **User approval:** pending
- **Next gate (do not start without approval):** Gate 1 — Production Foundation (`prompts/01_FOUNDATION.md`)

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
