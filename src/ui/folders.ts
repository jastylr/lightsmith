// Reading a show's folder in the browser. Chrome and Edge can open a folder
// through the File System Access API, and remember where the show file was so
// the picker starts there; other browsers fall back to a folder <input>, or to
// a folder dropped on the page. Only show files, fixture definitions and
// projects are read; anything else in the folder is ignored.

import type { FolderFile } from "../core";

/** How deep into a folder's subfolders to look (the folder itself is 0). */
const DEPTH = 2;
/** Enough for any real show folder, while a dropped home folder can't stall the page. */
const MAX_FILES = 3000;
const WANTED = /\.(qxw|qxf|lightsmith|json)$/i;

// The parts of the File System Access API used here (not all in TypeScript's DOM types).
interface FsHandle {
  kind: "file" | "directory";
  name: string;
}
interface FsFileHandle extends FsHandle {
  kind: "file";
  getFile(): Promise<File>;
}
interface FsDirHandle extends FsHandle {
  kind: "directory";
  values(): AsyncIterable<FsFileHandle | FsDirHandle>;
}
interface PickerWindow {
  showDirectoryPicker?: (o?: { id?: string; startIn?: FsHandle | "documents"; mode?: "read" }) => Promise<FsDirHandle>;
  showOpenFilePicker?: (o?: { id?: string; multiple?: boolean; startIn?: FsHandle | "documents" }) => Promise<FsFileHandle[]>;
}
const picker = () => window as unknown as PickerWindow;

/** The show file last opened through a picker or a drop, so the folder picker can start beside it. */
let lastShow: FsHandle | undefined;
export const canPickFolder = () => typeof picker().showDirectoryPicker === "function";

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

async function read(file: File, path: string): Promise<FolderFile> {
  return { name: path, text: await file.text(), lastModified: file.lastModified };
}

/** A folder chosen with the File System Access API, read down to DEPTH. */
async function readDir(dir: FsDirHandle, prefix = "", depth = 0, out: FolderFile[] = []): Promise<FolderFile[]> {
  for await (const h of dir.values()) {
    if (out.length >= MAX_FILES || h.name.startsWith(".")) continue;
    if (h.kind === "file") {
      if (WANTED.test(h.name)) out.push(await read(await h.getFile(), prefix + h.name));
    } else if (depth < DEPTH) await readDir(h, `${prefix}${h.name}/`, depth + 1, out);
  }
  return out;
}

/**
 * Asks for a folder and reads the show files, definitions and projects in it.
 * Null when the person cancels.
 */
export async function pickFolder(): Promise<FolderFile[] | null> {
  const p = picker();
  if (p.showDirectoryPicker) {
    try {
      const dir = await p.showDirectoryPicker({ id: "lightsmith-show", startIn: lastShow ?? "documents", mode: "read" });
      return await readDir(dir);
    } catch (e) {
      if (isAbort(e)) return null;
      throw e;
    }
  }
  // Safari and Firefox: a folder <input>.
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.setAttribute("webkitdirectory", "");
    input.addEventListener("change", async () => {
      const files = Array.from(input.files ?? []).filter((f) => WANTED.test(f.name));
      // webkitRelativePath starts with the folder's own name: drop it.
      resolve(await Promise.all(files.slice(0, MAX_FILES).map((f) => read(f, f.webkitRelativePath.split("/").slice(1).join("/") || f.name))));
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/**
 * Asks for files with the browser's own picker when it can (so the folder
 * picker can later start beside the show file), or null to fall back to a
 * file <input>. An empty list when the person cancels.
 */
export async function pickFiles(): Promise<File[] | null> {
  const p = picker();
  if (!p.showOpenFilePicker) return null;
  try {
    const handles = await p.showOpenFilePicker({ id: "lightsmith-show", multiple: true, startIn: lastShow ?? "documents" });
    const show = handles.find((h) => /\.qxw$/i.test(h.name));
    if (show) lastShow = show;
    return await Promise.all(handles.map((h) => h.getFile()));
  } catch (e) {
    if (isAbort(e)) return [];
    throw e;
  }
}

interface EntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (ok: (f: File) => void, err: (e: unknown) => void) => void;
  createReader?: () => { readEntries: (ok: (e: EntryLike[]) => void, err: (e: unknown) => void) => void };
}

async function readEntry(entry: EntryLike, prefix: string, depth: number, out: FolderFile[]): Promise<void> {
  if (out.length >= MAX_FILES || entry.name.startsWith(".")) return;
  if (entry.isFile && WANTED.test(entry.name) && entry.file) {
    const f = await new Promise<File>((ok, err) => entry.file!(ok, err));
    out.push(await read(f, prefix + entry.name));
  } else if (entry.isDirectory && depth <= DEPTH && entry.createReader) {
    const reader = entry.createReader();
    // readEntries hands back a batch at a time: keep asking until it's empty.
    for (;;) {
      const batch = await new Promise<EntryLike[]>((ok, err) => reader.readEntries(ok, err));
      if (!batch.length) break;
      for (const e of batch) await readEntry(e, depth === 0 ? "" : `${prefix}${entry.name}/`, depth + 1, out);
    }
  }
}

/**
 * What was dropped: a folder's contents (read like a chosen folder), or null
 * when only files were dropped, which the usual path handles. Also remembers a
 * dropped show file, so the folder picker can start beside it.
 */
export async function droppedFolder(dt: DataTransfer): Promise<FolderFile[] | null> {
  const items = Array.from(dt.items).filter((i) => i.kind === "file");
  // Ask for handles first: the drop's items are only readable during the drop event.
  const handles = items.map((i) => (i as unknown as { getAsFileSystemHandle?: () => Promise<FsHandle | null> }).getAsFileSystemHandle?.());
  const entries = items.map((i) => i.webkitGetAsEntry() as EntryLike | null);
  void Promise.all(handles).then((hs) => {
    const show = hs.find((h) => h && h.kind === "file" && /\.qxw$/i.test(h.name));
    if (show) lastShow = show;
  });
  if (!entries.some((e) => e?.isDirectory)) return null;
  const out: FolderFile[] = [];
  for (const e of entries) if (e) await readEntry(e, "", 0, out);
  return out;
}
