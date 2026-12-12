import type { PaletteOverrideMode } from './types.ts';

export const MAX_COLLECTION_PHOTOS = 15;
export const SEQUENCE_BEAT_COUNT = 7;

export interface CollectionPhotoItem {
  id: string;
  label: string;
  caption: string;
  envOverride: PaletteOverrideMode | null;
  sourceType: 'synthetic' | 'local-file';
  width: number;
  height: number;
  aspect: number;
}

export interface CollectionSequencePlan {
  slotIds: readonly string[];
  slotIndices: readonly number[];
  heroId: string;
  heroIndex: number;
  mosaicTargetId: string;
  mosaicTargetIndex: number;
}

/**
 * Reorders an immutable array of collection items cleanly while clamping bounds.
 */
export function reorderCollectionItems<T>(
  items: readonly T[],
  fromIndex: number,
  toIndex: number,
): T[] {
  const n = items.length;
  if (n <= 1) return [...items];
  const from = Math.max(0, Math.min(n - 1, Math.floor(fromIndex)));
  const to = Math.max(0, Math.min(n - 1, Math.floor(toIndex)));
  if (from === to) return [...items];

  const copy = [...items];
  const [moved] = copy.splice(from, 1);
  if (moved !== undefined) {
    copy.splice(to, 0, moved);
  }
  return copy;
}

/**
 * Resolves the 7 cinematic photo beats (Photo 01..07), Hero target, and Mosaic target
 * gracefully for any loaded collection size from 1 to 15 photographs.
 */
export function resolveCollectionSequencePlan(
  items: readonly Pick<CollectionPhotoItem, 'id'>[],
  preferredHeroId: string | null,
  preferredMosaicTargetId: string | null,
): CollectionSequencePlan {
  const count = items.length;
  if (count === 0) {
    return {
      slotIds: [],
      slotIndices: [],
      heroId: '',
      heroIndex: 0,
      mosaicTargetId: '',
      mosaicTargetIndex: 0,
    };
  }

  let heroIndex = preferredHeroId
    ? items.findIndex((item) => item.id === preferredHeroId)
    : -1;
  if (heroIndex < 0) {
    // Default hero is the final featured photo (index 6 in a 7-photo set, or last photo)
    heroIndex = Math.min(count - 1, 6);
  }

  let mosaicTargetIndex = preferredMosaicTargetId
    ? items.findIndex((item) => item.id === preferredMosaicTargetId)
    : -1;
  if (mosaicTargetIndex < 0) {
    mosaicTargetIndex = heroIndex;
  }

  const slotIndices: number[] = [];
  const slotIds: string[] = [];

  for (let beat = 0; beat < SEQUENCE_BEAT_COUNT; beat++) {
    let idx: number;
    if (beat === SEQUENCE_BEAT_COUNT - 1) {
      idx = heroIndex;
    } else if (count >= SEQUENCE_BEAT_COUNT) {
      // Spread non-hero beats across collection, skipping duplicate hero if another exists
      const candidate = beat % count;
      idx = candidate === heroIndex && count > SEQUENCE_BEAT_COUNT ? (candidate + 1) % count : candidate;
    } else {
      idx = beat % count;
    }
    slotIndices.push(idx);
    slotIds.push(items[idx].id);
  }

  return {
    slotIds,
    slotIndices,
    heroId: items[heroIndex].id,
    heroIndex,
    mosaicTargetId: items[mosaicTargetIndex].id,
    mosaicTargetIndex,
  };
}
