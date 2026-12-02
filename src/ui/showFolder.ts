/**
 * The show folder: the folder on your computer that holds your QLC+ show, chosen once, so an
 * export can save its files straight into it (the show file, click files, recordings and a
 * launcher) instead of into Downloads.
 *
 * This is the browser's File System Access API (Chrome and Edge; not Safari or Firefox). The
 * folder's handle is kept in IndexedDB, which can store it; the browser asks again for permission
 * to write the first time in a visit, and that asking needs a click, so `ready` is called from one.
 */

type PermissionMode = { mode: "read" | "readwrite" };
type Handle = FileSystemDirectoryHandle & {
  queryPermission?: (d: PermissionMode) => Promise<PermissionState>;
  requestPermission?: (d: PermissionMode) => Promise<PermissionState>;
};

const DB = "lightsmith-folders";
const STORE = "handles";
const KEY = "show";

/** Whether this browser can save into a folder. */
export const canSaveToFolder = () => typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === "function";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = f(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

/** The show folder chosen before, if any (its name can be shown without asking for permission). */
export async function savedShowFolder(): Promise<FileSystemDirectoryHandle | null> {
  if (!canSaveToFolder()) return null;
  try {
    return (await run<FileSystemDirectoryHandle | undefined>("readonly", (s) => s.get(KEY))) ?? null;
  } catch {
    return null;
  }
}

/** Ask for a folder (from a click) and remember it. Null if you cancel. */
export async function chooseShowFolder(): Promise<FileSystemDirectoryHandle | null> {
  const picker = (window as unknown as { showDirectoryPicker: (o: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  let dir: FileSystemDirectoryHandle;
  try {
    dir = await picker({ id: "lightsmith-show", mode: "readwrite", startIn: "documents" });
  } catch {
    return null;
  }
  await run("readwrite", (s) => s.put(dir, KEY));
  return dir;
}

export async function forgetShowFolder() {
  await run("readwrite", (s) => s.delete(KEY));
}

/** Permission to write in the folder: already given, or asked for now (needs a click). */
export async function ready(dir: FileSystemDirectoryHandle): Promise<boolean> {
  const h = dir as Handle;
  const want = { mode: "readwrite" as const };
  if (!h.queryPermission) return true;
  if ((await h.queryPermission(want)) === "granted") return true;
  return (await h.requestPermission?.(want)) === "granted";
}

/** Whether the folder has a file of this name. */
export async function hasFile(dir: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  try {
    await dir.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

/** Write a file into the folder, replacing one of the same name. */
export async function writeFile(dir: FileSystemDirectoryHandle, name: string, data: Blob | Uint8Array | string) {
  const h = await dir.getFileHandle(name, { create: true });
  const w = await h.createWritable();
  await w.write(data as Blob);
  await w.close();
}
