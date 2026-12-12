# Spatial 3D Memory Gallery (`MemoryGalleryEngine.ts`)

## Purpose
Renders up to `15` collection memories in a curved parabolic three-dimensional spatial arc (`0.460..0.575`) rather than a flat carousel or wall grid, allowing users to glide past memories while scrolling and tap any card for an unobstructed full-resolution focus inspection.

## Spatial Composition & Mobile Hierarchy
- **Curved Depth Arc**: Cards follow parametric angular arc (`arcAngle = rel * 0.42`, `arcX = sin(arcAngle) * 2.55 * spacing`, `depthZ = -|rel| * 0.85 * spacing`), gentle counter-rotation, subtle idle buoyancy (`reducedMotion`-aware), and optical champagne rim shader framing (`cardMat`) that leaves image interiors completely untinted and color-accurate.
- **Narrow-Screen Attenuation**: When `aspect < 0.78` (`360×800`, `390×844`, `430×932`), distant peripheral wings attenuate in both scale and opacity so primary foreground portraits remain legible without overlapping controls or clutter.
- **Focus Mode & Interaction Priority**:
  - `pickMemoryAtNdc` raycasts against visible gallery card meshes only upon a confirmed stationary tap (`TapClassifier` quiet scroll guard).
  - Selecting a card brings it forward (`scale = 0.90`, `z = 0.12`, camera `max(4.4, photoBaseDist * 1.02)`) with dimmed flanking depth cards (`0.24`), aria-dialog caption + `Return to story` pill, and `Escape` dismissal without disturbing scroll progress.
- **Texture Decode Pre-Warming**: `RenderEngine.ts` pre-warms the first 4 gallery textures smoothly during the preceding Silk Ribbon reveal (`ribbonVisibility > 0.25`) and releases excess off-screen textures outside gallery/mosaic ranges when `records.length > 5`.
