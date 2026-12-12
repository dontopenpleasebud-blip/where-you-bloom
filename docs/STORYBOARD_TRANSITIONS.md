# Storyboard and continuity contract
| Chapter | Primary interaction | Transition into next chapter | Atmosphere |
|---|---|---|---|
| 1. A Little Spark | optional tap to awaken | spark gathers into rosebud | deep space, warm dust |
| 2. Awakening | scroll opens real petals | petals detach into stardust | botanical rim light |
| 3. And Then There Was You | scroll reconstructs hero portrait; pause to view | portrait dissolves into reusable particles | quiet photo-matched palette |
| 4. Living Memories | photo A → particles → photo B → flower → photo C; tap disturbs locally | particles become photo tiles | morphing depth layers |
| 5. A Thousand Little Pieces | optional zoom/tap to explore mosaic | tiles disperse into seeds | spacious illuminated memory field |
| 6. A Garden for You | optional tap grows flowers | flowers frame birthday cake | living water, fireflies, butterflies |
| 7. Make a Wish | tap candles; optional microphone only with consent | flame particles become fireworks then letter | warm candlelight |
| 8. From My Heart | open/read message, optional voice | letter yields a luminous seed | peaceful minimal atmosphere |
| 9. Keep Blooming | optional plant seed | tree blooms, photos and name among stars | expansive garden finale |

Use a normalized master timeline with chapter ranges and overlap windows. Scroll-controlled geometry is deterministic and reversible; idle motion and deliberate taps are separate time-dependent layers. Camera, lighting, atmosphere and content use the same progress. No blank frames, jumps in camera, remounting canvas or sudden palette cuts. User-triggered actions need a clear reset/replay rule; they are not required for scrolling onward. Text must remain readable and the recipient can dwell on photos without auto-advance. Real petals must be 3D geometry, not a point-cloud substitute in the final flower scene. Photo transitions use a GPU particle field that samples targets on the petal surface (`FlowerFormationSampler.ts`), hands off smoothly to the solid instanced petal mesh (`FlowerEngine.ts`), detaches into flying wind-swept petals, transitions through celestial particles (`aTargetCelestial`), and reconstructs subsequent portraits (`Photo B`). See `docs/CINEMATIC_REFERENCE.md` for permanent visual benchmark standards across Gate 3+.

### Implemented Gate 4R 23-beat Revised Cinematic Birthday Journey (`GATE4R_CHAPTERS`)
Supersedes previous chapter order; see [`docs/REVISED_CINEMATIC_STORYBOARD.md`](./REVISED_CINEMATIC_STORYBOARD.md) for full interval timings:
1. `typography-opening` (`0.000–0.032`): GPU particle *"Happy Birthday"* typography
2. `typography-whirlpool` (`0.032–0.056`): Whirlpool dissolve into Image01
3. `photo-01-rest` (`0.056–0.120`): Image01 particles + Emerald Mist/Champagne + Upward Note 1 (`0.064–0.114`)
4. `heart-3d-first` (`0.120–0.162`): 3D volumetric Heart -> Image02
5. `photo-02-rest` (`0.162–0.226`): Image02 particles + Botanical Green/Ruby + Upward Note 2 (`0.170–0.220`)
6. `stardust-flow` (`0.226–0.256`) -> `photo-03-rest` (`0.256–0.320`, Silver Moonlight + Note 3)
7. `celestial-spiral` (`0.320–0.350`) -> `photo-04-rest` (`0.350–0.414`, Sapphire/Amber + Note 4)
8. `heart-luminous` (`0.414–0.456`) -> `photo-05-rest` (`0.456–0.520`, Burgundy/Emerald + Note 5)
9. `botanical-flow` (`0.520–0.550`) -> `photo-06-rest` (`0.550–0.614`, Pink Blossoms/Green + Note 6)
10. `golden-wave` (`0.614–0.644`) -> `photo-07-rest` (`0.644–0.708`, Golden Sunlight + Note 7)
11. `rosebud-arrival` (`0.708–0.742`) -> `rose-bloom` (`0.742–0.790`) -> `rose-macro` (`0.790–0.818`)
12. `petal-vortex` (`0.818–0.858`) -> `secondary-botanical` Luminous Blush Lotus (`0.858–0.902`)
13. `celestial-flower` Sapphire Star Flower (`0.902–0.946`) -> `photographic-orbit` 7 Particle Memories (`0.946–0.978`) -> `final-birthday-note` (`0.978–1.000`)

*(Previous Gate 4 mosaic, crystal, and silk gallery subsystems remain preserved behind isolated `?inspect=` dev tooling.)*
