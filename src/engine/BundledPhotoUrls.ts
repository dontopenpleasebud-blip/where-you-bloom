/**
 * Resolves bundled photographs matching `src/assets/image*.*` cleanly in sorted numeric order.
 * Returns an empty array in clean clones or Node test environments where no images are present.
 */
const rawAssetModules = import.meta.glob('../assets/image*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export const BUNDLED_ASSET_PHOTO_URLS: readonly string[] = Object.entries(rawAssetModules)
  .sort(([pathA], [pathB]) => pathA.localeCompare(pathB, undefined, { numeric: true }))
  .map(([, url]) => url);
