/**
 * Optional localhost-only IndexedDB cache storing an explicitly user-authorized
 * FileSystemDirectoryHandle (e.g. `.local-assets/test-photos/`) so the user does not
 * have to re-select local test photographs on every localhost refresh.
 * Never touches HTTP endpoints, remote storage, or non-localhost origins.
 */

const DB_NAME = 'where-you-bloom-local-dev';
const STORE_NAME = 'handles';
const DIR_KEY = 'local-photo-dir';

export interface CachedDirectoryResult {
  files: File[];
  folderName: string;
  needsPermissionPrompt: boolean;
}

export function isLocalhostOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker ===
      'function'
  );
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB unavailable'));
  });
}

export async function saveCachedDirectoryHandle(
  handle: FileSystemDirectoryHandle,
): Promise<void> {
  if (!isLocalhostOrigin() || typeof window.indexedDB === 'undefined') return;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(handle, DIR_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed saving directory handle'));
    });
  } finally {
    db.close();
  }
}

export async function clearCachedDirectoryHandle(): Promise<void> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') return;
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(DIR_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  } catch {
    // Non-fatal in restricted browser profiles
  }
}

export async function loadCachedDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  if (!isLocalhostOrigin() || typeof window.indexedDB === 'undefined') return null;
  try {
    const db = await openDb();
    try {
      return await new Promise<FileSystemDirectoryHandle | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(DIR_KEY);
        req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) ?? null);
        req.onerror = () => resolve(null);
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

interface PermissionAwareDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?(desc: { mode: 'read' }): Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?(desc: { mode: 'read' }): Promise<'granted' | 'denied' | 'prompt'>;
}

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif)$/i;

export async function readImagesFromDirectoryHandle(
  rawHandle: FileSystemDirectoryHandle,
  allowPrompt: boolean,
): Promise<CachedDirectoryResult> {
  const handle = rawHandle as PermissionAwareDirectoryHandle;
  let perm: 'granted' | 'denied' | 'prompt' = 'granted';

  if (typeof handle.queryPermission === 'function') {
    perm = await handle.queryPermission({ mode: 'read' });
    if (perm === 'prompt' && allowPrompt && typeof handle.requestPermission === 'function') {
      perm = await handle.requestPermission({ mode: 'read' });
    }
  }

  if (perm !== 'granted') {
    return {
      files: [],
      folderName: handle.name,
      needsPermissionPrompt: perm === 'prompt',
    };
  }

  const allImages: File[] = [];
  for await (const entry of handle.values()) {
    if (entry.kind === 'file' && IMAGE_EXT_RE.test(entry.name)) {
      const file = await (entry as FileSystemFileHandle).getFile();
      allImages.push(file);
    }
  }

  // If folder contains both image01..07 and test-01..07, prefer image01..07 cleanly without duplicating.
  const imageNamed = allImages.filter((f) => /^image\d+/i.test(f.name));
  const files = imageNamed.length > 0 ? imageNamed : allImages;

  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return {
    files,
    folderName: handle.name,
    needsPermissionPrompt: false,
  };
}
