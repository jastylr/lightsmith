// Opening a show from its folder: which show to open, and which of the
// folder's fixture definitions it uses. Pure, so it's tested without a browser;
// the browser side (reading the folder) is in src/ui/folders.ts.

import { fixtureKey, parseFixtureDef, type FixtureDef } from "./fixture";
import { parseWorkspace } from "./workspace";

/** A file read from a folder (or dropped with others). */
export interface FolderFile {
  /** Its path within the folder, e.g. "Fixtures/My-Bar.qxf", or just its name. */
  name: string;
  text: string;
  /** When it was last changed (ms since 1970), if the browser said. */
  lastModified?: number;
}

/** A show file found in a folder, as offered when there's more than one. */
export interface ShowInFolder {
  file: FolderFile;
  /** How many lights it patches. */
  lights: number;
  /** A copy Lightsmith exported (it has Lightsmith's functions in it), not the band's own file. */
  madeByLightsmith: boolean;
  /** QLC+'s own backup copy (name.autosave.qxw). */
  autosave: boolean;
}

const ext = (name: string) => name.toLowerCase().slice(name.lastIndexOf("."));

/**
 * The show files in a folder, newest first, leaving out any that aren't a
 * QLC+ workspace. Lightsmith's own exports are marked: usually you want the
 * band's original, which Lightsmith never changes.
 */
export function showsInFolder(files: FolderFile[]): ShowInFolder[] {
  const out: ShowInFolder[] = [];
  for (const file of files) {
    if (ext(file.name) !== ".qxw") continue;
    try {
      const ws = parseWorkspace(file.text);
      out.push({ file, lights: ws.fixtures.length, madeByLightsmith: /Path="Lightsmith(\/|")/.test(file.text), autosave: /\.autosave\.qxw$/i.test(file.name) });
    } catch {
      // Not a workspace after all: skip it.
    }
  }
  return out.sort((a, b) => (b.file.lastModified ?? 0) - (a.file.lastModified ?? 0) || a.file.name.localeCompare(b.file.name));
}

/** One fixture definition found in a folder. */
export interface FoundDefinition {
  file: FolderFile;
  def: FixtureDef;
  key: string;
}

/**
 * Which of a folder's fixture definitions the show needs: the ones whose
 * manufacturer and model match a light in `needed`. Matched by what's inside
 * each file, not its name, since QLC+ names files freely. When two files define
 * the same light, the newer wins. Files that aren't definitions are skipped.
 */
export function definitionsFor(needed: { manufacturer: string; model: string }[], files: FolderFile[]): { found: FoundDefinition[]; missing: string[] } {
  const want = new Set(needed.map((n) => fixtureKey(n.manufacturer, n.model)));
  const best = new Map<string, FoundDefinition>();
  for (const file of files) {
    if (ext(file.name) !== ".qxf") continue;
    let def: FixtureDef;
    try {
      def = parseFixtureDef(file.text);
    } catch {
      continue;
    }
    const key = fixtureKey(def.manufacturer, def.model);
    if (!want.has(key)) continue;
    const had = best.get(key);
    if (!had || (file.lastModified ?? 0) > (had.file.lastModified ?? 0)) best.set(key, { file, def, key });
  }
  return { found: [...best.values()], missing: [...want].filter((k) => !best.has(k)) };
}

/** The Lightsmith projects in a folder, newest first. */
export function projectsInFolder(files: FolderFile[]): FolderFile[] {
  return files.filter((f) => /\.lightsmith$/i.test(f.name)).sort((a, b) => (b.lastModified ?? 0) - (a.lastModified ?? 0));
}
