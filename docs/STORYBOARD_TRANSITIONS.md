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

### Implemented Gate 3B 13-beat vertical slice (`GATE3_CHAPTERS`)
1. `ambient-opening` (`0.00–0.05`): Midnight Awakening sparse constellation nucleus
2. `photo-a-reconstruct` (`0.05–0.11`): Threads of Gold curved particle reconstruction into Portrait A
3. `photo-a-rest` (`0.11–0.22`): Sharp Portrait A resting plateau with localized tap ripple reveal
4. `photo-a-disintegrate` (`0.22–0.32`): Radial/luminance disintegration into 3D botanical flow
5. `botanical-formation` (`0.32–0.43`): Stratified surface convergence onto closed rosebud silhouette
6. `closed-rosebud` (`0.43–0.50`): Cross-fade handoff into solid crimson rosebud cradled by green sepals
7. `opening-rose` (`0.50–0.60`): Organic whorl-staggered petal unfolding
8. `full-bloom` (`0.60–0.67`): Velvet crimson/blush rose in Botanical Bloom lighting
9. `macro-petal` (`0.67–0.74`): Elevated macro exploration into translucent inner core
10. `petal-vortex` (`0.74–0.83`): Individual petal detachment along spiraled wind currents
11. `celestial-shift` (`0.83–0.90`): Sapphire-silver celestial particle vortex handoff
12. `photo-b-reconstruct` (`0.90–0.955`): Organic spiral ribbons converging onto Portrait B
13. `photo-b-rest` (`0.955–1.00`): Sharp Portrait B resting plateau in Photographic Stillness
