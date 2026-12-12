# Photo Collection Architecture (`1–15` Dynamic Photographs)

## Overview
Gate 4 replaces the fixed 3-photo (`A/B/C`) architecture with a data-driven dynamic collection supporting `1..15` photographs (`CollectionState.ts` + `AssetManager.ts`), safe local decoding, deterministic formation buffering, and automatic fallback repetition when fewer than 7 photographs are loaded.

## Modules & Responsibilities
- **`src/engine/CollectionState.ts`**:
  - Pure, DOM-free collection planner tested under Node (`CollectionState.test.ts`).
  - `reorderCollectionItems(items, fromIndex, toIndex)`: immutable move helper preserving stable photograph IDs, captions, and assignments while clamping invalid indices.
  - `resolveCollectionSequencePlan(items, explicitHeroId, explicitMosaicTargetId)`: resolves:
    1. `slotIndices` (`[0..6]` cinematic sequence beats mapped modularly across `1..15` loaded items).
    2. `heroIndex` (defaults to slot `6` when present, or the final item, unless the user explicitly marks `Hero` or falls back cleanly when removed).
    3. `mosaicTargetIndex` (defaults to the Hero photograph unless overridden with `Mosaic`).
- **`src/engine/AssetManager.ts`**:
  - Enforces `MAX_COLLECTION_PHOTOS = 15`, `MAX_DISPLAY_DIM = 1440`, `MAX_SAMPLING_DIM = 320`, `MAX_FILE_SIZE_BYTES = 24 MiB`, and EXIF orientation via `createImageBitmap({ imageOrientation: 'from-image' })`.
  - Releases orphaned `ImageBitmap` instances, object URLs, display canvases, and Three.js `CanvasTexture`s immediately when replacing or removing items (`dispose()`, `releaseUnusedFullTextures(keep)`).
  - Builds a bounded `1024×1024` packed `4×4` GPU `CanvasTexture` tile atlas (`getOrCreateTileAtlas()`, `15` centered center-cropped cells + slot `15` reserved backdrop) so the Mosaic renders all collection images in **1 texture binding**.
- **`src/engine/ParticleEngine.ts`**:
  - Refactored from per-photo static attribute expansion into a fixed **6-attribute dual-buffer engine** (`position`, `aTargetPos`, `aColorSrc`, `aColorDst`, `aMeta`, `aFeature`) allocated once at `PARTICLE_BUFFER_CAPACITY = 64000`.
  - `ensureFormationPair(src, dst)` uploads only when `(src.key, dst.key)` transitions across beat boundaries; zero per-frame CPU uploads during resting plateaus or scrolling.
  - `setActiveParticleCount(count)` calls `geometry.setDrawRange(0, count)` in O(1), paired with Fisher-Yates uniform prefix ordering inside `PhotoSampler.ts` and round-robin petal interleaving in `FlowerFormationSampler.ts` so `16k` (`conservative`), `34k` (`balanced`), and `64k` (`refined`) render complete images without top-band slicing or preset-switch spikes.

## Privacy & Asset Isolation
- Local user photographs (`.local-assets/test-photos/test-01..07.jpg`) are opened solely via browser File APIs in `DevDiagnosticsPanel.tsx` and never written to disk, uploaded, persisted, bundled into `dist/`, or exposed over Vite HTTP (`403` blocked in `vite.config.ts`).
- Automated browser tests and screenshots use `SyntheticPhotos.ts` (`7` procedural studies with distinct aspect ratios and color palettes) and in-memory generated synthetic PNG buffers (`1`, `3`, `7`, `15` photo tests + corrupted file rejection check).
