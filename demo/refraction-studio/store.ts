import { STORAGE_PREFIX } from './timeline';

/** Picked files are kept in IndexedDB, as video is far past what localStorage holds. */
const STORE = 'files';

export async function store<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(STORAGE_PREFIX, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = act(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Drop a kept file, so it can't come back in place of a newer one. */
export const forget = (key: string) => store('readwrite', (s) => s.delete(key)).catch(() => {});
