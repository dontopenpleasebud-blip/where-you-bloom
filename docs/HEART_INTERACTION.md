# Heart-Shaped Localized Particle Disturbance & Interaction Routing (Gate 4R)

## Mathematical Heart SDF (`ParticleEngine.ts`)
During resting photograph beats (`interactionMode === 'photo-heart'`), confirmed stationary taps project fresh pointer NDC coordinates onto `z = 0` (`CameraDirector.projectNdcToPlaneZ0`) and activate an exact 2D Heart Signed Distance Field in `PARTICLE_VERTEX_SHADER` (mirrored mathematically in pure CPU [`evaluateHeartMask`](../src/engine/ParticleEngine.ts) for unit testing):

- **Size:** `uHeartHalfExtent = planeWidth * 0.145 * (disturbanceRadius / 0.78)` (~`13–15%` full photo width on both desktop and mobile aspect ratios).
- **Mask Formula:** `sdHeart(tapDelta / halfExt + vec2(0.0, 0.48))`, evaluated with monotonic falloff `tapFalloff = 1.0 - smoothStepVal(-0.24, 0.14, hd)` (`1.0` inside the contoured cleft & pointed tip, cleanly `0.0` outside).
- **Motion & Reveal:** Displaced heart particles glide radially/tangentially outward into depth `pos.z` while reducing alpha softly inside the cleft (`heartVoid`), revealing the living 3D starlight environment behind the parted portrait particles without disturbing untouched pixels outside the heart.
- **Recovery:** Driven cleanly by `TapClassifier` (`1.45s` default recovery envelope, accelerating cleanly under `scrollDisturbanceSuppressRate = 8.5` if scrolling resumes) with zero accumulated simulation drift across repeated taps.

## Scene-Aware Routing (`RenderEngine.ts`)
Only **one** interaction system can fire per confirmed tap:
1. **`typography` (`0.000–0.032`):** Gentle champagne shimmer pulse around opening particle letters.
2. **`transit` (`whirlpool`, `hearts`, `waves`, `stardust`):** Intrusive scatter suppressed (`0.15×` soft ambient shimmer only).
3. **`photo-heart` (Images `01..07`):** Activates localized Heart SDF particle reveal cleanly at exact projected tap coordinate; `FlowerEngine` tap uniform stays `0`.
4. **`botanical` (`0.708–0.946`):** Photo Heart SDF strictly disabled (`uHeartActive = 0`); tap drives `FlowerEngine` localized petal wave bend + stem response (or wind ripple when petals are detached in flight).
5. **`orbit` (`0.946–0.978`):** `MemoryOrbitEngine.pickOrbitSlotAtNdc` promotes tapped orbital particle memory smoothly forward without texture quads (`Escape` / background tap returns).
6. **`final-note` (`0.978–1.000`):** Calm celestial pulse + optional Replay.
