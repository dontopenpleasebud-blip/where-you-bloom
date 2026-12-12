# Living Photographic Mosaic Engine

## Overview
`src/engine/mosaic/MosaicAssigner.ts` and `src/engine/mosaic/MosaicEngine.ts` generate and animate an upright, dual-scale computational photographic mosaic out of repeated miniature versions of the user's selected photographs (`7` default studies, supporting up to `15`).

## Deterministic Tile Assignment (`MosaicAssigner.ts`)
1. **Per-Photo Tile Signature Analysis (`computeTileSignature`)**: Computes mean linear-sRGB values across the central `80%` crop of each loaded collection photo and stores `flipY`-safe atlas sub-UV offsets (`TILE_ATLAS_GRID = 4`, `2%` edge inset padding to prevent atlas bleeding across neighbors).
2. **Quality-Scaled Tile Density**:
   - `conservative`: `~216` tiles (`18×12` nominal grid, aspect-adapted)
   - `balanced`: `~450` tiles (`25×18` nominal grid)
   - `refined`: `~816` tiles (`34×24` nominal grid)
   *(Exact columns/rows adapt cleanly to the selected Mosaic target photograph's aspect ratio so neither square, portrait, nor landscape heroes stretch.)*
3. **Regional Match + Diversity Constraint**:
   - Samples the target photograph's regional average linear color at `(col, row)`.
   - Scores each candidate source photo by perceptual linear RGB & luminance distance PLUS a `3×3` local neighborhood repetition penalty PLUS a global frequency-balance term so adjacent tiles never clump into uniform repeating wallpaper.
   - Computes bounded gentle color-balance tints (`tintStrength <= 0.45`, luminance factor `[0.65, 1.32]`) preserving recognizable individual miniature photographs when zoomed in while uniting the overall Hero portrait on pullback.

## GPU Rendering & Interactive Inspection (`MosaicEngine.ts`)
- **Single-Draw-Call Instancing**: Renders all `216–816` tiles inside **1 `THREE.InstancedMesh`** with per-instance attributes `aTileTarget` `(x, y, w, h)`, `aTileFlight` `(orbitX, orbitY, orbitZ, stagger)`, `aTileAtlas` `(u0, v0, du, dv)`, and `aTileTint` `(r, g, b)`.
- **3D Assembly Choreography**: Tiles enter across `[0.822, 0.922]` along staggered parabolic radial arcs through depth `z`, settle into crisp grid alignment, hold for close inspection, and smoothly fade into the full-resolution untinted Hero portrait (`mosaicHeroFade`) across `[0.930, 0.955]`.
- **Analytic Tile Picking & Overlap-Free Focus View**: `pickTileAtNdc` maps confirmed tap rays onto the assembled plane and resolves exact tile `(col, row, photoIndex)`. When focused, `RenderEngine.ts` hides the background mosaic grid (`opacity = 0`) and displays the crisp full-resolution source photograph on `PhotoSurface` (`ESC` or UI button returns cleanly without losing scroll position).
