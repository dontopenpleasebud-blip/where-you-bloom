# Particle-Only Photograph Rendering Standards (Gate 4R)

## Policy Decision
All seven photographs in the primary cinematic birthday journey (`image01..07`) render **100% as GPU particles** via [`ParticleEngine.ts`](../src/engine/ParticleEngine.ts) and [`PhotoSampler.ts`](../src/engine/PhotoSampler.ts):
- `sharpPhotoOpacity` remains `0` throughout the primary journey (`particleOnlyPhotos: true`). No solid textured `PlaneGeometry` (`PhotoSurface`) is placed under or above the reconstructed particle portraits, and tapping a photo **never** falls back to revealing a textured plane.
- `PhotoSurface` remains wired strictly for isolated Gate 4 inspection previews (`?inspect=mosaic|crystal|ribbon`) or manual developer toggle comparison inside `Controls`.

## Visual Fidelity Techniques
- **Stratified + Gradient-Nudged Fisher-Yates Sampling (`PhotoSampler.ts`):** Distributes `16,000` (`conservative`), `34,000` (`balanced`), or `64,000` (`refined`) particles uniformly across aspect-accurate world coordinates, nudging samples slightly toward high-luminance facial contours and shuffling buffer order deterministically so O(1) `geometry.setDrawRange(0, activeCount)` never crops images or drops quadrants.
- **Resting Lock (`uRestingLock`):** During `[start, end]` photo plateaus (`particleRestingLock = 1.0`), shader ambient jitter tightens near zero, micro-depth compresses cleanly (`pos.z * 0.15`), splat sizing expands mildly (`1.24×`) with density compensation (`sqrt(16000 / activeCount)`), and fragment radial discs sharpen slightly (`smoothstep(0.5, 0.32, dist)` under `NormalBlending`) so linear-sRGB image tones read vividly as a luminous point sculpture without additive washout.
- **True Background Visibility:** When displaced by a tap heart or during morph transitions, particles genuinely part through 3D depth revealing the actual atmospheric backdrop stars behind them.
- **Final Orbit LOD Pooling (`MemoryOrbitEngine.ts`):** Renders all 7 simultaneous orbital particle memories in **1 pooled `THREE.Points` draw call** (`1,600 / 3,200 / 4,600` shuffled particles per slot = `11,200 / 22,400 / 32,200` total) with front-hemisphere foreground clarity so mobile viewports never clutter.
