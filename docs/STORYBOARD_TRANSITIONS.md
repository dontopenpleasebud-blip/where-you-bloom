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

### Implemented Gate 4 13-beat unified progression (`GATE4_CHAPTERS`)
1. `prologue-bloom` (`0.00–0.055`): Midnight Awakening constellation spark gathering toward Photograph 01
2. `photo-01-stillness` (`0.055–0.135`): Sharp Photograph 01 resting plateau with localized tap reveal
3. `living-rose-awakening` (`0.135–0.215`): Photograph 01 particle dissolve -> rosebud surface formation -> solid bud handoff
4. `rose-full-bloom` (`0.215–0.295`): Organic staggered blooming -> macro core close-up -> individual petal detachment
5. `photo-02-petal-arrival` (`0.295–0.365`): Detached petals converging seamlessly onto Photograph 02 resting state
6. `silk-ribbon-reveal` (`0.365–0.460`): Five procedural deformable silk ribbons sweep aside to reveal Photograph 03
7. `spatial-memory-gallery` (`0.460–0.570`): Curved 3D parabolic spatial gallery (tappable individual memory focus)
8. `crystal-memory-reveal` (`0.570–0.665`): Six-blade Fresnel crystal sculpture opens smoothly around Photograph 04
9. `floating-petals-photo-05` (`0.665–0.745`): Blush botanical drift arriving gently onto Photograph 05
10. `celestial-photo-06` (`0.745–0.835`): Sapphire-violet celestial particle vortex reconstructing Photograph 06
11. `mosaic-flight-gather` (`0.835–0.895`): Collection photographs launch as curved 3D miniature streams
12. `mosaic-assembly` (`0.895–0.955`): Deterministic regional mosaic (`216–816` tiles, individual tile zoom/focus on tap)
13. `hero-photo-07-finale` (`0.955–1.00`): Pullback from mosaic into the crisp Hero Photograph 07 centerpiece

*(See `docs/PHOTO_COLLECTION_ARCHITECTURE.md`, `docs/MOSAIC_ENGINE.md`, `docs/MEMORY_GALLERY.md`, and `docs/ARTISTIC_REVEALS.md`.)*
