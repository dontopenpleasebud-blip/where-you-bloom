# Revised Cinematic Storyboard (Gate 4R)

Gate 4R supersedes earlier prototype chapter orders with one continuous, reversible 23-beat real-time journey unified under [`GATE4R_CHAPTERS`](../src/engine/types.ts) and [`UniverseChoreography.ts`](../src/engine/UniverseChoreography.ts):

1. **`typography-opening` (`0.000–0.032`)** — GPU particle typography *"Happy Birthday"* (+ optional recipient name via [`TextGlyphSampler.ts`](../src/engine/formations/TextGlyphSampler.ts)). Interaction: `'typography'`.
2. **`typography-whirlpool` (`0.032–0.056`)** — Typography dissolves along curved 3D trajectories into a golden whirlpool -> converges into Image01. Interaction: `'transit'`.
3. **`photo-01-rest` (`0.056–0.120`)** — Image01 particle-only portrait plateau + emerald/soft-blue/champagne atmosphere + upward-scrolling Note 1 (`0.064–0.114`). Interaction: `'photo-heart'`.
4. **`heart-3d-first` (`0.120–0.162`)** — Image01 dissolves into genuine 3D volumetric [`HeartFormationSampler.ts`](../src/engine/formations/HeartFormationSampler.ts) -> morphs into Image02. Interaction: `'transit'`.
5. **`photo-02-rest` (`0.162–0.226`)** — Image02 particle-only plateau + woodland botanical green/muted ruby env + upward Note 2 (`0.170–0.220`).
6. **`stardust-flow` (`0.226–0.256`)** — Flowing stardust current -> Image03.
7. **`photo-03-rest` (`0.256–0.320`)** — Image03 particle-only plateau + monochrome silver/moonlight env + upward Note 3 (`0.264–0.314`).
8. **`celestial-spiral` (`0.320–0.350`)** — Silver celestial spiral -> Image04.
9. **`photo-04-rest` (`0.350–0.414`)** — Image04 particle-only plateau + sapphire/warm amber env + upward Note 4 (`0.358–0.408`).
10. **`heart-luminous` (`0.414–0.456`)** — Second luminous gold-rimmed 3D Heart (`heart-luminous`) -> Image05.
11. **`photo-05-rest` (`0.456–0.520`)** — Image05 particle-only plateau + burgundy/emerald flora env + upward Note 5 (`0.464–0.514`).
12. **`botanical-flow` (`0.520–0.550`)** — Flowing botanical wind current -> Image06.
13. **`photo-06-rest` (`0.550–0.614`)** — Image06 particle-only plateau + pink blossom/garden green env + upward Note 6 (`0.558–0.608`).
14. **`golden-wave` (`0.614–0.644`)** — Sweeping amber-gold wave -> Image07.
15. **`photo-07-rest` (`0.644–0.708`)** — Image07 particle-only plateau + golden sunlight env + upward Note 7 (`0.652–0.702`). *(Note completes strictly at `0.702`, before Image07 starts dissolving at `0.708`.)*
16. **`rosebud-arrival` (`0.708–0.742`)** — Image07 dissolves into botanical particles folded onto real rosebud whorls -> smooth handoff into solid [`FlowerEngine.ts`](../src/engine/botanical/FlowerEngine.ts). Interaction: `'botanical'`.
17. **`rose-bloom` (`0.742–0.790`)** — Velvet crimson procedural rose unfurls (`bloom 0 -> 1`).
18. **`rose-macro` (`0.790–0.818`)** — Elevated macro exploration across luminous inner petals.
19. **`petal-vortex` (`0.818–0.858`)** — Individual petals detach onto spiraled 3D magenta-violet wind paths (`sep -> 0.88`).
20. **`secondary-botanical` (`0.858–0.902`)** — Detached petals gather anew into a Luminous Sacred Blush Lotus (`flowerFormMorph 0 -> 1`).
21. **`celestial-flower` (`0.902–0.946`)** — Camera approaches the glowing heart while world transforms into sapphire-silver twilight starlight & orbital Star Flower (`flowerFormMorph 1 -> 2`).
22. **`photographic-orbit` (`0.946–0.978`)** — All 7 particle-only photographs emerge in [`MemoryOrbitEngine.ts`](../src/engine/orbit/MemoryOrbitEngine.ts) and orbit calmly around the celestial blossom. Interaction: `'orbit'`.
23. **`final-birthday-note` (`0.978–1.000`)** — Visual energy quiets cleanly around the living star flower and orbiting memories; configurable final Happy Birthday blessing enters with optional replay.

*(Preserved Gate 4 Mosaic, Crystal Gallery, and Silk Ribbon subsystems remain accessible via isolated `?inspect=` dev tooling without cluttering the primary journey.)*
