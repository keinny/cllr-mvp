// Demo-mode file storage in the browser's IndexedDB, so files uploaded in the
// stand-alone demo can still be opened after a page refresh on the same device.
// Nothing leaves the browser.

const DB_NAME = "councilconnect-demo";
const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

// Fallback for browsers/tests without IndexedDB: this session only.
const memory = new Map<string, Blob>();

export async function putFile(id: string, blob: Blob): Promise<void> {
  memory.set(id, blob);
  try {
    await run("readwrite", (s) => s.put(blob, id));
  } catch {
    /* memory copy is enough for this session */
  }
}

export async function getFile(id: string): Promise<Blob | null> {
  try {
    const blob = await run<Blob | undefined>("readonly", (s) => s.get(id) as IDBRequest<Blob | undefined>);
    if (blob) return blob;
  } catch {
    /* fall through */
  }
  return memory.get(id) ?? null;
}

export async function clearFiles(): Promise<void> {
  memory.clear();
  try {
    await run("readwrite", (s) => s.clear());
  } catch {
    /* nothing stored */
  }
}
