# Gate 4 — The Photographic Universe

## Purpose
Expand *Where You Bloom* into an interconnected 3D photographic universe on the single persistent WebGL 2 renderer (`RenderEngine`) and master scroll timeline, implemented in three sequential internal milestones:
- **Gate 4A — Dynamic Photo Collection & Spatial Memories:** Support 1–15 photographs (`PhotoCollectionManager` / `AssetManager`), stable IDs, reordering, hero & mosaic target selection, optional local captions/env overrides, dynamic dual-target `ParticleEngine` buffering without adding per-photo vertex attributes, and an interactive 3D spatial memory gallery with focused viewing & return controls.
- **Gate 4B — Living Photographic Mosaic:** Deterministic regional tile assignment (`MosaicAssigner`), shared instanced/texture-atlas rendering (`MosaicEngine`), curved 3D flight assembly (`floating tiles → organized streams → assembled mosaic → cinematic pullback → hero portrait`), and deliberate individual tile focus & return.
- **Gate 4C — Artistic Photographic Reveals:** Lightweight crystal memory refraction/fresnel shell sculpture (`CrystalMemoryEngine`) + deformable flowing silk-ribbon reveal (`LivingRibbonEngine`) unified across the 7-photograph master timeline alongside the preserved Gate 3 living rose, multi-world `EnvironmentDirector`, smooth `CameraDirector`, clean recipient preview (no dev toolbar or floating Vite overlay), expanded inspection modes/controls, automated unit & Playwright validation, and complete documentation.

## Non-negotiables & privacy
- Single persistent WebGL 2 canvas and one authoritative `requestAnimationFrame` loop.
- Native browser scrolling (`touch-action: pan-y pinch-zoom`), deterministic reversible progression, and strict tap-vs-scroll isolation (scrolling/swipe/momentum NEVER triggers particle scatter or unintended selection).
- Private test photographs (`.local-assets/test-photos/test-01..07.jpg`) are selected manually via browser File API on localhost only; keep `403` HTTP protection intact, never commit or bundle private images, and use only synthetic procedural studies in automated checks and visual captures.
- Maintain hardware compatibility target on AMD Ryzen 5 7520U / Radeon 610M / ~5.83 GiB usable RAM with bounded GPU memory, texture atlases, and zero quality-change spikes during sensitive hero reveals.
