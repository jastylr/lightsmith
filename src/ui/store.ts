/**
 * App state: the loaded workspace, fixture definitions and the saved project.
 * Everything is kept in the browser (localStorage); nothing is uploaded.
 */
import { setLiveRig } from "./qlcLive";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fixtureKey,
  guessRig,
  matchProfiles,
  newSong,
  duplicateSong,
  normalizeProject,
  setlistsOf,
  bundleProject,
  projectFileName,
  readProjectFile,
  PROJECT_EXT,
  parseFixtureDef,
  parseWorkspace,
  UndoHistory,
  definitionsFor,
  showsInFolder,
  projectsInFolder,
  type FixtureDef,
  type FolderFile,
  type ShowInFolder,
  type Project,
  type Rig,
  type Sequence,
  type LookPreset,
  type Setlist,
  type ShowControl,
  type Song,
  type ClickSettings,
  type WsFixture,
} from "../core";

const KEY_PROJECT = "lightsmith.project.v1";
const KEY_DEFS = "lightsmith.customDefs.v1";
const KEY_WS = "lightsmith.workspace.v1";

export interface LoadedDef {
  def: FixtureDef;
  source: "library" | "added";
  xml: string;
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: the app still works for this visit */
  }
}

export const emptyProject = (): Project => ({ version: 1, rig: { fixtures: [] }, songs: [newSong("My first song", 120)] });

// ---------------------------------------------------------------- fixture library

interface LibraryIndex {
  source: string;
  fixtures: Record<string, string>; // fixtureKey -> path under fixtures/
}
let libraryIndex: Promise<LibraryIndex | null> | null = null;
function getLibraryIndex(): Promise<LibraryIndex | null> {
  libraryIndex ??= fetch("fixtures/index.json")
    .then((r) => (r.ok ? (r.json() as Promise<LibraryIndex>) : null))
    .catch(() => null);
  return libraryIndex;
}

async function fetchLibraryDef(f: WsFixture): Promise<LoadedDef | null> {
  const idx = await getLibraryIndex();
  const path = idx?.fixtures[fixtureKey(f.manufacturer, f.model)];
  if (!path) return null;
  try {
    const r = await fetch(`fixtures/${path}`);
    if (!r.ok) return null;
    const xml = await r.text();
    return { def: parseFixtureDef(xml), source: "library", xml };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- hook

export function useLightsmith() {
  const [project, setProjectState] = useState<Project>(() => normalizeProject(load(KEY_PROJECT, emptyProject())));
  // Every project change goes through change(), which keeps the undo history.
  const current = useRef(project);
  const history = useRef(new UndoHistory<Project>(50));
  const [, setHistoryTick] = useState(0);
  const change = useCallback((fn: (p: Project) => Project, record = true) => {
    const before = current.current;
    const next = fn(before);
    if (next === before) return;
    if (record) history.current.record(before);
    current.current = next;
    setProjectState(next);
    if (record) setHistoryTick((t) => t + 1);
  }, []);
  const setProject = useCallback((p: Project) => change(() => p), [change]);
  const step = useCallback((dir: "undo" | "redo") => {
    const h = history.current;
    const target = dir === "undo" ? h.undo(current.current) : h.redo(current.current);
    if (!target) return;
    current.current = target;
    setProjectState(target);
    setHistoryTick((t) => t + 1);
  }, []);
  const undo = useCallback(() => step("undo"), [step]);
  /** Wrap a drag in these so the whole drag is one undo step. */
  const beginGesture = useCallback(() => history.current.begin(), []);
  const endGesture = useCallback(() => history.current.end(), []);
  const redo = useCallback(() => step("redo"), [step]);
  const [workspace, setWorkspace] = useState<{ name: string; xml: string } | null>(() => load(KEY_WS, null));
  const [defs, setDefs] = useState<Map<string, LoadedDef>>(() => {
    const m = new Map<string, LoadedDef>();
    for (const xml of load<string[]>(KEY_DEFS, [])) {
      try {
        const def = parseFixtureDef(xml);
        m.set(fixtureKey(def.manufacturer, def.model), { def, source: "added", xml });
      } catch {
        /* skip a broken saved file */
      }
    }
    return m;
  });
  const [libraryStatus, setLibraryStatus] = useState<"idle" | "loading" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  /** A folder held more than one show file: which to open (with the folder's definitions). */
  const [pendingShows, setPendingShows] = useState<{ shows: ShowInFolder[]; projects: FolderFile[]; files: FolderFile[] } | null>(null);

  useEffect(() => save(KEY_PROJECT, project), [project]);
  useEffect(() => save(KEY_WS, workspace), [workspace]);
  useEffect(
    () => save(KEY_DEFS, [...defs.values()].filter((d) => d.source === "added").map((d) => d.xml)),
    [defs],
  );

  const parsed = useMemo(() => {
    if (!workspace) return null;
    try {
      return parseWorkspace(workspace.xml);
    } catch (e) {
      return { error: (e as Error).message } as const;
    }
  }, [workspace]);
  const fixtures: WsFixture[] = parsed && !("error" in parsed) ? parsed.fixtures : [];
  const stage = parsed && !("error" in parsed) ? parsed.stage : undefined;

  const defMap = useMemo(() => new Map([...defs].map(([k, v]) => [k, v.def])), [defs]);
  const { profiles, missing } = useMemo(() => matchProfiles(fixtures, defMap), [fixtures, defMap]);
  useEffect(() => setLiveRig(fixtures, profiles), [fixtures, profiles]);

  // Look up missing definitions in the bundled QLC+ library.
  useEffect(() => {
    const need = fixtures.filter((f) => !defs.has(fixtureKey(f.manufacturer, f.model)));
    if (!need.length) return;
    let cancelled = false;
    setLibraryStatus("loading");
    Promise.all(need.map(fetchLibraryDef)).then((found) => {
      if (cancelled) return;
      setLibraryStatus("done");
      const add = found.filter((x): x is LoadedDef => !!x);
      if (!add.length) return;
      setDefs((prev) => {
        const m = new Map(prev);
        for (const d of add) {
          const k = fixtureKey(d.def.manufacturer, d.def.model);
          if (!m.has(k)) m.set(k, d);
        }
        return m;
      });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixtures]);

  // Keep the rig in step with the workspace's fixtures.
  useEffect(() => {
    if (!fixtures.length) return;
    // Automatic, so it isn't an undo step of its own.
    change((p) => {
      const next = guessRig(fixtures, profiles, p.rig, stage);
      const same = JSON.stringify(next) === JSON.stringify(p.rig);
      return same ? p : { ...p, rig: next };
    }, false);
    // Re-run when the rig changes too, so a loaded project gets stage positions.
  }, [fixtures, profiles, project.rig, stage]);

  /** Open a .lightsmith file's contents: it brings its show file and added fixture definitions with it. */
  const openProject = useCallback(
    (text: string) => {
      const read = readProjectFile(text);
      setProject(read.project);
      if (read.showFile) {
        parseWorkspace(read.showFile.xml); // validate
        setWorkspace(read.showFile);
      }
      for (const d of read.fixtureDefinitions) {
        const def = parseFixtureDef(d.xml);
        setDefs((prev) => new Map(prev).set(fixtureKey(def.manufacturer, def.model), { def, source: "added", xml: d.xml }));
      }
    },
    [setProject],
  );
  /** Open the demo: a typical small band rig from QLC+'s own library, with three songs ready to play. */
  const openDemo = useCallback(async () => {
    setError(null);
    try {
      const r = await fetch("demo.lightsmith");
      if (!r.ok) throw new Error(`the server said ${r.status}`);
      openProject(await r.text());
      return true;
    } catch (e) {
      setError(`Couldn't open the demo: ${(e as Error).message}`);
      return false;
    }
  }, [openProject]);

  /** Make a show file the one being worked on. */
  const loadShow = useCallback(
    (name: string, xml: string) => {
      parseWorkspace(xml); // validate
      setWorkspace({ name, xml });
      // A newly loaded show file is the truth about where lights are:
      // forget positions changed here, so QLC+'s 3D view wins.
      change((p) => (p.rig.fixtures.some((f) => f.moved) ? { ...p, rig: { ...p.rig, fixtures: p.rig.fixtures.map(({ moved: _moved, ...f }) => f) } } : p), false);
      // Your own show file: the project isn't the demo any more.
      change((p) => {
        if (!p.demo) return p;
        const { demo: _demo, ...rest } = p;
        return rest;
      }, false);
    },
    [change],
  );

  /** Add definitions found in a folder, as the user's own. */
  const addFound = useCallback((found: ReturnType<typeof definitionsFor>["found"]) => {
    if (!found.length) return;
    setDefs((prev) => {
      const m = new Map(prev);
      for (const d of found) m.set(d.key, { def: d.def, source: "added", xml: d.file.text });
      return m;
    });
  }, []);

  /**
   * Open a show with the definitions beside it in its folder: only the ones
   * its lights use, and only for lights the QLC+ library doesn't have (the
   * band's own definitions, made in QLC+'s fixture editor, are the usual case;
   * a folder's copy of a library light is used too, as it may be newer).
   */
  const openShowFromFolder = useCallback(
    (show: FolderFile, files: FolderFile[]): string => {
      setPendingShows(null);
      loadShow(show.name.split("/").pop()!, show.text);
      const fixtures = parseWorkspace(show.text).fixtures;
      const { found } = definitionsFor(fixtures, files);
      addFound(found);
      const name = show.name.split("/").pop();
      return found.length
        ? `Opened ${name}, with ${found.length} fixture ${found.length === 1 ? "definition" : "definitions"} from its folder.`
        : `Opened ${name}.`;
    },
    [loadShow, addFound],
  );

  /**
   * A folder, chosen or dropped: its show file (asking which, when there are
   * several) and the definitions its lights use. A folder with no show file
   * but definitions adds the ones the current show is missing; a project
   * opens as usual. Returns a line saying what happened, for a toast.
   */
  const openFolder = useCallback(
    (files: FolderFile[]): string | null => {
      setError(null);
      const shows = showsInFolder(files);
      const projects = projectsInFolder(files);
      // More than one thing to open: ask which.
      if (shows.length + projects.length > 1) {
        setPendingShows({ shows, projects, files });
        return null;
      }
      if (shows.length === 1) return openShowFromFolder(shows[0]!.file, files);
      if (projects.length === 1) return openProjectFile(projects[0]!);
      if (!fixtures.length) {
        setError("That folder has no QLC+ show file (.qxw) in it.");
        return null;
      }
      return addDefinitionsFrom(files);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [openShowFromFolder, openProject, fixtures, missing],
  );

  /** Open a saved project found in a folder. Returns a line for a toast. */
  const openProjectFile = (file: FolderFile): string | null => {
    setPendingShows(null);
    try {
      openProject(file.text);
      return `Opened ${file.name.split("/").pop()}.`;
    } catch (e) {
      setError(`Couldn't read "${file.name}": ${(e as Error).message}`);
      return null;
    }
  };

  /** The definitions in a folder that the current show is missing. Returns a line saying what was found. */
  const addDefinitionsFrom = (files: FolderFile[]): string => {
    const needed = missing.map((m) => m.fixture);
    const { found } = definitionsFor(needed, files);
    addFound(found);
    const left = needed.filter((f) => !found.some((d) => d.key === fixtureKey(f.manufacturer, f.model)));
    if (!needed.length) return "Every light already has its definition.";
    if (!found.length) return `None of the missing definitions are in that folder (${left.map((f) => f.name).join(", ")}).`;
    return left.length
      ? `Found ${found.length} of ${needed.length} missing definitions. Still missing: ${left.map((f) => f.name).join(", ")}.`
      : `Found ${found.length === 1 ? "the missing definition" : `all ${found.length} missing definitions`}.`;
  };

  const addFiles = useCallback(async (files: FileList | File[]): Promise<string | null> => {
    setError(null);
    const list = Array.from(files);
    // Several show files at once: ask which, as for a folder.
    if (list.filter((f) => f.name.toLowerCase().endsWith(".qxw")).length > 1) {
      return openFolder(await Promise.all(list.map(async (f) => ({ name: f.name, text: await f.text(), lastModified: f.lastModified }))));
    }
    for (const file of list) {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      try {
        if (lower.endsWith(".qxw")) {
          loadShow(file.name, text);
        } else if (lower.endsWith(".qxf")) {
          const def = parseFixtureDef(text);
          setDefs((prev) => new Map(prev).set(fixtureKey(def.manufacturer, def.model), { def, source: "added", xml: text }));
        } else if (lower.endsWith(PROJECT_EXT) || lower.endsWith(".json")) {
          openProject(text);
        } else {
          setError(`"${file.name}" isn't a .qxw, .qxf or ${PROJECT_EXT} file.`);
        }
      } catch (e) {
        setError(`Couldn't read "${file.name}": ${(e as Error).message}`);
      }
    }
    return null;
  }, [openProject, loadShow, openFolder]);

  const removeDef = useCallback((key: string) => {
    setDefs((prev) => {
      const m = new Map(prev);
      m.delete(key);
      return m;
    });
  }, []);

  const setRig = useCallback((rig: Rig) => change((p) => ({ ...p, rig })), [change]);
  const setSequences = useCallback((sequences: Sequence[]) => change((p) => ({ ...p, sequences })), [change]);
  const setPresets = useCallback((presets: LookPreset[]) => change((p) => ({ ...p, presets })), [change]);
  /** Save a set (a new one is added), and make it the one being worked on. */
  const saveSet = useCallback(
    (set: Setlist) =>
      change((p) => {
        const { sets } = setlistsOf(p);
        const next = sets.some((x) => x.id === set.id) ? sets.map((x) => (x.id === set.id ? set : x)) : [...sets, set];
        const { setlist: _old, ...rest } = p;
        return { ...rest, setlists: next, currentSet: set.id };
      }),
    [change],
  );
  const chooseSet = useCallback((id: string) => change((p) => ({ ...p, currentSet: id }), false), [change]);
  /** Remove a set; the project always keeps one. */
  const deleteSet = useCallback(
    (id: string) =>
      change((p) => {
        const { sets } = setlistsOf(p);
        if (sets.length < 2) return p;
        const next = sets.filter((x) => x.id !== id);
        return { ...p, setlists: next, currentSet: p.currentSet === id ? next[0]!.id : p.currentSet };
      }),
    [change],
  );
  const setControl = useCallback((control: ShowControl) => change((p) => ({ ...p, control })), [change]);
  /** The band's colors, offered in the Song Builder for every song (empty clears them). */
  const setBandColors = useCallback(
    (colors: string[]) =>
      change((p) => {
        const { bandColors: _old, ...rest } = p;
        return colors.length ? { ...rest, bandColors: [...colors] } : rest;
      }, false),
    [change],
  );
  /** The click track's settings (count-in, voice, whether Export makes it). */
  const setClick = useCallback((click: Partial<ClickSettings>) => change((p) => ({ ...p, click: { ...p.click, ...click } })), [change]);
  const setQlcRemote = useCallback((on: boolean) => change((p) => ({ ...p, qlcRemote: on ? undefined : false })), [change]);
  const updateSong = useCallback((song: Song) => change((p) => ({ ...p, songs: p.songs.map((s) => (s.id === song.id ? song : s)) })), [change]);
  const addSong = useCallback(() => {
    const s = newSong("Untitled song", 120);
    change((p) => ({ ...p, songs: [...p.songs, s] }));
    return s.id;
  }, [change]);
  /**
   * A copy of a song, right after it in the song list and in every set. It starts left out
   * of the sets (unticked on Export), so exporting doesn't play both versions.
   */
  const duplicateSongById = useCallback(
    (id: string) => {
      let made = "";
      change((p) => {
        const i = p.songs.findIndex((s) => s.id === id);
        if (i < 0) return p;
        const copy = duplicateSong(p.songs[i]!, p.songs.map((s) => s.title));
        made = copy.id;
        const songs = [...p.songs.slice(0, i + 1), copy, ...p.songs.slice(i + 1)];
        const { sets } = setlistsOf(p);
        const setlists = sets.map((x) => {
          const at = x.order.indexOf(id);
          return { ...x, order: at < 0 ? x.order : [...x.order.slice(0, at + 1), copy.id, ...x.order.slice(at + 1)], skip: [...(x.skip ?? []), copy.id] };
        });
        return { ...p, songs, setlists };
      });
      return made;
    },
    [change],
  );
  const deleteSong = useCallback((id: string) => change((p) => ({ ...p, songs: p.songs.filter((s) => s.id !== id) })), [change]);
  /** The whole project as a .lightsmith file: its name and contents. */
  const projectFile = useCallback(() => {
    const added = [...defs.values()].filter((d) => d.source === "added").map((d) => ({ name: `${d.def.manufacturer}-${d.def.model}.qxf`.replace(/[\\/:*?"<>|]/g, "-"), xml: d.xml }));
    return { name: projectFileName(workspace?.name), text: bundleProject(project, workspace, added) };
  }, [defs, project, workspace]);
  /** A new, empty project. Undo history goes too: undoing back into the old project without its show file would only confuse. */
  const resetAll = useCallback(() => {
    const fresh = emptyProject();
    history.current = new UndoHistory<Project>(50);
    current.current = fresh;
    setProjectState(fresh);
    setHistoryTick((t) => t + 1);
    setWorkspace(null);
    setDefs(new Map());
  }, []);

  return {
    project,
    workspace,
    workspaceError: parsed && "error" in parsed ? parsed.error : null,
    fixtures,
    defs,
    profiles,
    missing,
    libraryStatus,
    error,
    setError,
    addFiles,
    openFolder,
    /** A folder held several show files: they're offered here until one is chosen. */
    pendingShows,
    chooseShow: (show: FolderFile) => (pendingShows ? openShowFromFolder(show, pendingShows.files) : ""),
    chooseProject: openProjectFile,
    cancelShowChoice: () => setPendingShows(null),
    addDefinitionsFrom,
    openDemo,
    removeDef,
    setRig,
    setSequences,
    setPresets,
    saveSet,
    chooseSet,
    deleteSet,
    setControl,
    setQlcRemote,
    setBandColors,
    setClick,
    projectFile,
    /** The loaded show file, read-only (for importing chasers). */
    showFile: parsed && !("error" in parsed) ? parsed : null,
    updateSong,
    addSong,
    deleteSong,
    duplicateSong: duplicateSongById,
    resetAll,
    undo,
    redo,
    beginGesture,
    endGesture,
    canUndo: history.current.canUndo,
    canRedo: history.current.canRedo,
  };
}

export type Store = ReturnType<typeof useLightsmith>;

export function download(name: string, content: string | Blob | Uint8Array, type = "application/xml") {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content as BlobPart], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
