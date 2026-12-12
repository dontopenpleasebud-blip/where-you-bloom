# Artistic Photographic Reveals (`CrystalMemoryEngine.ts` & `LivingRibbonEngine.ts`)

## 1. Living Silk Ribbon Engine (`src/engine/reveals/LivingRibbonEngine.ts`)
Unveils Photograph 03 across `[0.360, 0.462]` using genuine deformable procedural three-dimensional geometry rather than tubes, sprites, or flat overlays:
- **Merged Multi-Strand Buffer Geometry**: Combines `5` curved procedural silk strands (`72 × 7` UV segments each) into **1 draw call** with vertex attributes `position`, `uv`, and `aStrand` `(strandNorm, u, vSigned, seed)`.
- **Smooth Parametric Deformation & GPU Normals**: `evaluateRibbonWorldPoint` (verified by `RibbonDeformation.test.ts` bounds checks and duplicated in GLSL vertex evaluation) drives undulating S-curves, gentle twist roll, tapered ribbon ends (`edgeFade`), and reveal separation parting (`uReveal`). Finite-difference vertex normals preserve crisp silk crease reflections against key directional light while keeping interior transparency delicate around the revealed portrait.

## 2. Crystal Memory Enclosure (`src/engine/reveals/CrystalMemoryEngine.ts`)
Frames and unveils Photograph 04 across `[0.560, 0.672]` inside a `6`-blade faceted optical enclosure:
- **Lightweight Single-Pass Shader Architecture**: Avoids expensive multipass render-target refraction (preserving `~60 fps` budgets on integrated Radeon 610M graphics). Each beveled crystal lens blade computes procedural Fresnel rim highlights (`uIorRim`), soft specular glints aligned with `EnvironmentDirector`'s `lighting.keyDir`, and translucent silvery-champagne tinting without obscuring the sharp central portrait underneath.
- **Synchronized Optical Parting**: Across `[0.575, 0.642]`, blades iris outward radially and rotate smoothly clear of the portrait interior as `PhotoSurface` fades in crisp at center, before dissolving cleanly back toward particle flight.
- **Backdrop Clarity**: `UniverseChoreography.ts` attenuates dense photo-morph surface particles during the before-reveal window (`ribbonVisibility * (1 - sharpPhotoOpacity) * 0.68`, `crystalVisibility * (1 - sharpPhotoOpacity) * 0.74`) so ribbons and crystal blades shine cleanly over refined atmospheric dust instead of noisy dark particle rectangles.
