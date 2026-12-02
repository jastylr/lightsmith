import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { fixtureKey, type FixtureProfile, type FolderFile, type Rig, type Role } from "../core";
import { Icon, type IconName } from "./icons";
import type { Store } from "./store";
import { canPickFolder, droppedFolder, pickFiles, pickFolder } from "./folders";
import { toast } from "./Toast";

// No "accept" filter on the file picker: macOS doesn't know the .lightsmith
// extension (or, on some Macs, .qxw and .qxf), so a filter greys those files out
// in Finder. Any file can be chosen; one of the wrong kind gets a clear message.

/** Says what a folder brought, or the error, as a toast. */
function said(line: string | null | undefined) {
  if (line) toast(line, { undo: false });
}

/** Choose a folder (the show's own, usually) and open what's in it. */
export async function openFolderWith(store: Store, missingOnly = false) {
  let files: FolderFile[] | null;
  try {
    files = await pickFolder();
  } catch (e) {
    // Chrome won't open some folders, such as ~/Library ("contains system files").
    store.setError(`Couldn't open that folder: ${(e as Error).message}. Choose the files themselves instead.`);
    return;
  }
  if (!files) return;
  said(missingOnly ? store.addDefinitionsFrom(files) : store.openFolder(files));
}

/** Anything files can be dropped on (or clicked, to choose them). A dropped folder opens like a chosen one. */
function DropTarget({ store, className, children, label }: { store: Store; className: string; children: (open: () => void) => ReactNode; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const open = () => {
    void pickFiles()
      .then((files) => {
        if (files === null) input.current?.click();
        else if (files.length) void store.addFiles(files).then(said);
      })
      .catch(() => input.current?.click());
  };
  return (
    <div
      className={over ? `${className} over` : className}
      aria-label={label}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        // Read the drop's folders now: its items can't be read once the event is over.
        void droppedFolder(e.dataTransfer).then((folder) => {
          if (folder) said(store.openFolder(folder));
          else void store.addFiles(files).then(said);
        });
      }}
    >
      {children(open)}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void store.addFiles(e.target.files).then(said);
          e.target.value = "";
        }}
      />
    </div>
  );
}

const JOURNEY: { icon: IconName; title: string; text: string }[] = [
  { icon: "stage", title: "Your stage", text: "Lightsmith reads your QLC+ show: every light, where it hangs and what it can do." },
  { icon: "music", title: "Your songs", text: "Lay out each song's sections and give each one a look, or let the Song Builder do it." },
  { icon: "midi", title: "Your cues", text: "Pads, footswitches or a modeler move the show along, section by section." },
  { icon: "download", title: "Back to QLC+", text: "Export a copy of your show with every song built in, ready to run." },
];

/** The first page: what Lightsmith does, and the place to drop a show (or a saved project). */
export function Welcome({ store, onDemo }: { store: Store; onDemo: () => void }) {
  const [opening, setOpening] = useState(false);
  const tryDemo = async () => {
    setOpening(true);
    const ok = await store.openDemo();
    setOpening(false);
    if (ok) onDemo();
  };
  return (
    <section className="page welcome">
      <header className="welcome-hero">
        <h1>Light the songs, not the fixtures.</h1>
        <p className="lead">
          Lightsmith builds a QLC+ light show from your songs: the looks, the changes and the cues. Start with the show file you already have; your
          original is never changed.
        </p>
      </header>

      <DropTarget store={store} className="welcome-drop" label="Drop a QLC+ show file or a Lightsmith project">
        {(open) => (
          <button type="button" className="welcome-drop-inner" onClick={open}>
            <span className="welcome-drop-icon" aria-hidden="true">
              <Icon name="upload" size={28} />
            </span>
            <strong>Drop your QLC+ show here, or its whole folder</strong>
            <span>
              Patch your lights in QLC+, save the workspace and bring the <code>.qxw</code> file, or click to choose it. Bring the folder instead and
              Lightsmith picks up the fixture definitions (<code>.qxf</code>) kept beside it too. A Lightsmith project (<code>.lightsmith</code>) opens
              from here as well.
            </span>
          </button>
        )}
      </DropTarget>
      <p className="welcome-folder">
        <button type="button" className="ghost small" onClick={() => void openFolderWith(store)}>
          <Icon name="folder" size={15} /> Open the show's folder
        </button>
        <span>Your show file and the definitions for any lights you made yourself in QLC+, in one go.</span>
      </p>

      <div className="welcome-demo">
        <span className="welcome-demo-icon" aria-hidden="true">
          <Icon name="play" size={18} />
        </span>
        <p>
          <strong>No show file handy?</strong> Try the demo: a typical small band rig (LED bars, floor washes, front lights and two moving heads) with
          three songs ready to play. Bring your own show whenever you like.
        </p>
        <button type="button" className="welcome-demo-btn" onClick={() => void tryDemo()} disabled={opening}>
          {opening ? "Opening…" : "Try the demo"}
        </button>
      </div>

      {store.workspaceError && (
        <div className="notice error">
          <Icon name="alert" />
          <span>That file couldn't be read: {store.workspaceError}</span>
        </div>
      )}

      <ol className="journey" aria-label="How it works">
        {JOURNEY.map((j, i) => (
          <li key={j.title}>
            <span className="journey-icon" aria-hidden="true">
              <Icon name={j.icon} size={20} />
            </span>
            <span className="journey-step">Step {i + 1}</span>
            <strong>{j.title}</strong>
            <p>{j.text}</p>
          </li>
        ))}
      </ol>
      <p className="welcome-foot">Free and open source. Everything stays in this browser; nothing is uploaded.</p>
    </section>
  );
}

/**
 * The show file, once it's loaded: its name and how many lights are ready,
 * a way to replace it or add definitions, and any problem up front.
 */
export function ShowFileBar({ store }: { store: Store }) {
  const { fixtures, missing, workspace, defs } = store;
  const added = [...defs.entries()].filter(([, d]) => d.source === "added");
  const ready = fixtures.length - missing.length;
  return (
    <DropTarget store={store} className="showfile-bar" label="Your show file. Drop files here to replace it or add definitions.">
      {(open) => (
        <>
          <div className="showfile-main">
            <span className={missing.length ? "showfile-icon warn" : "showfile-icon"} aria-hidden="true">
              <Icon name={missing.length ? "alert" : "file"} size={18} />
            </span>
            <div className="showfile-text">
              <strong>{workspace?.name ?? "Show file"}</strong>
              <span>
                {ready} of {fixtures.length} lights ready
                {store.libraryStatus === "loading" ? ", checking the QLC+ library…" : ""}
                {added.length ? `, ${added.length} ${added.length === 1 ? "definition" : "definitions"} added by you` : ""}
              </span>
            </div>
            <div className="showfile-actions">
              {added.length > 0 && (
                <details className="showfile-defs">
                  <summary>Your definitions</summary>
                  <ul>
                    {added.map(([k, d]) => (
                      <li key={k}>
                        <span>
                          {d.def.manufacturer} {d.def.model}
                        </span>
                        <button type="button" className="link small" onClick={() => store.removeDef(k)}>
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <button type="button" className="ghost small" onClick={open} title="Choose a new .qxw show file, a fixture definition (.qxf) or a Lightsmith project; or drop one on this bar">
                <Icon name="upload" size={14} /> Replace or add files
              </button>
              <button type="button" className="ghost small" onClick={() => void openFolderWith(store)} title="Open a show file and the fixture definitions beside it, from its folder; or drop the folder on this bar">
                <Icon name="folder" size={14} /> Open a folder
              </button>
            </div>
          </div>
          {store.project.demo && (
            <div className="showfile-demo">
              <Icon name="info" size={16} />
              <p>
                <strong>You're trying the demo rig.</strong> Play with anything; nothing here touches a real light. When you're ready for your own band, drop
                your QLC+ show file on this bar: your songs stay, and Lightsmith works out your lights.
              </p>
            </div>
          )}
          {missing.length > 0 && (
            <div className="showfile-warn" role="alert">
              <p>
                <strong>
                  {missing.length} {missing.length === 1 ? "light needs its" : "lights need their"} fixture definition
                </strong>{" "}
                ({missing.map((m) => m.fixture.name).join(", ")}). It isn't in the QLC+ library, usually because the definition was made by hand. If you keep it
                beside your show file, choose that folder. Otherwise QLC+ keeps it in its user fixtures folder; on a Mac that's{" "}
                <code>~/Library/Application Support/QLC+/Fixtures</code>. Your browser won't open that folder whole, so choose the files: in Finder, press
                Shift-Command-G and paste the path.
              </p>
              <div className="showfile-warn-actions">
                <button type="button" className="primary small" onClick={() => void openFolderWith(store, true)} title={canPickFolder() ? "Opens beside your show file when Lightsmith knows where it is" : undefined}>
                  <Icon name="folder" size={14} /> Choose their folder
                </button>
                <button type="button" className="ghost small" onClick={open}>
                  Choose the files
                </button>
              </div>
            </div>
          )}
          {store.workspaceError && (
            <div className="notice error">
              <Icon name="alert" />
              <span>That file couldn't be read: {store.workspaceError}</span>
            </div>
          )}
        </>
      )}
    </DropTarget>
  );
}

const ROLE_ORDER: Role[] = ["backdrop", "mover", "side", "front", "ignore"];

/**
 * Every light in the show, grouped by its job: what the show file says about
 * it (model, mode, DMX address) and whether it's ready. Click one to pick it.
 */
export function LightsList({ store, rig, roleInfo, selected, onSelect }: { store: Store; rig: Rig; roleInfo: Record<Role, { label: string; color: string; icon: IconName }>; selected: number | null; onSelect: (id: number) => void }) {
  const problems = new Map(store.missing.map((m) => [m.fixture.id, m.reason]));
  const byId = new Map(store.fixtures.map((f) => [f.id, f]));
  const profileOf = (id: number): FixtureProfile | undefined => store.profiles.get(id);
  // A big rig: a box to find a light by name or address, and its larger groups start folded
  // (each heading opens and closes its group). Picking a light on the stage opens its group.
  const big = rig.fixtures.length >= BIG_RIG;
  // Each group's open or folded as the user set it; until then, folded if it's a big group in a big rig.
  const [openAs, setOpenAs] = useState<Partial<Record<Role, boolean>>>({});
  const isOpen = (role: Role) => openAs[role] ?? !(big && rig.fixtures.filter((f) => f.role === role).length > FOLD_OVER);
  const [find, setFind] = useState("");
  const selectedRole = rig.fixtures.find((f) => f.fixtureId === selected)?.role;
  useEffect(() => {
    if (selectedRole && !isOpen(selectedRole)) setOpenAs((s) => ({ ...s, [selectedRole]: true }));
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = find.trim().toLowerCase();
  const matches = (id: number) => {
    if (!q) return true;
    const fx = byId.get(id);
    return !!fx && (`${fx.name} ${fx.model} ${fx.manufacturer}`.toLowerCase().includes(q) || `u${fx.universe + 1} ${fx.address + 1}` === q.replace(/^u?(\d+)\s+/, "u$1 ") || String(fx.address + 1) === q);
  };
  return (
    <div className="lights-list">
      <div className="lights-list-head">
        <h2>Your lights</h2>
        <span className="hint">Click one to see and change it, or click it on the stage.</span>
        {big && (
          <input className="lights-find" type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a light: name, model or address" aria-label="Find a light by name, model or DMX address" />
        )}
      </div>
      {ROLE_ORDER.map((role) => {
        const all = rig.fixtures.filter((f) => f.role === role);
        const items = all.filter((f) => matches(f.fixtureId));
        if (!items.length) return null;
        const info = roleInfo[role];
        const open = !!q || isOpen(role);
        return (
          <section key={role} className="lights-group" style={{ "--job": info.color } as CSSProperties}>
            <h3>
              <button
                type="button"
                className="lights-group-toggle"
                aria-expanded={open}
                disabled={!!q}
                onClick={() => setOpenAs((s) => ({ ...s, [role]: !isOpen(role) }))}
                title={open ? "Fold this group" : "Show these lights"}
              >
                <i aria-hidden="true" />
                {role === "ignore" ? "Not in use" : info.label}
                <span>{q ? `${items.length} of ${all.length}` : all.length}</span>
                <Icon name={open ? "chevronUp" : "chevronDown"} size={14} />
              </button>
            </h3>
            {open && (
            <ul>
              {items.map((f) => {
                const fx = byId.get(f.fixtureId);
                const problem = problems.get(f.fixtureId);
                const def = fx ? store.defs.get(fixtureKey(fx.manufacturer, fx.model)) : undefined;
                return (
                  <li key={f.fixtureId}>
                    <button type="button" className={selected === f.fixtureId ? "light-row on" : "light-row"} onClick={() => onSelect(f.fixtureId)} title={problem ?? (def?.source === "library" ? "Definition from the QLC+ library" : "Definition added by you")}>
                      <span className="light-row-text">
                        <strong>{fx?.name ?? `Fixture ${f.fixtureId}`}</strong>
                        <small>{fx ? `${fx.model}, ${fx.mode}` : ""}</small>
                      </span>
                      <span className="light-row-addr">
                        U{(fx?.universe ?? 0) + 1}
                        <b>{(fx?.address ?? 0) + 1}</b>
                      </span>
                      {problem || !profileOf(f.fixtureId) ? <Icon name="alert" size={14} className="light-row-bad" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
            )}
          </section>
        );
      })}
      {q && !rig.fixtures.some((f) => matches(f.fixtureId)) && <p className="hint">No light matches “{find}”.</p>}
    </div>
  );
}

/** From this many lights, the list gets a find box and folds its bigger groups. */
const BIG_RIG = 24;
const FOLD_OVER = 8;

/**
 * A folder held more than one show file: which one? Newest first, with
 * Lightsmith's own exports marked (usually you want the band's original).
 */
export function ShowChooser({ store }: { store: Store }) {
  const pending = store.pendingShows;
  if (!pending) return null;
  const when = (ms?: number) => (ms ? new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");
  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && store.cancelShowChoice()}>
      <div
        className="dialog show-chooser"
        role="dialog"
        aria-modal="true"
        aria-labelledby="show-chooser-title"
        onKeyDown={(e) => {
          if (e.key === "Escape") store.cancelShowChoice();
        }}
      >
        <div className="dialog-body">
          <h2 id="show-chooser-title">What should Lightsmith open?</h2>
          <p className="dialog-message">
            This folder has more than one thing Lightsmith can open. A show file opens with the fixture definitions its lights use; a project brings your
            songs back too.
          </p>
          {pending.projects.length > 0 && (
            <>
              <h3 className="show-choices-head">Your Lightsmith projects</h3>
              <ul className="show-choices">
                {pending.projects.map((f, i) => (
                  <li key={f.name}>
                    <button type="button" autoFocus={i === 0} onClick={() => said(store.chooseProject(f))}>
                      <Icon name="music" size={16} />
                      <span className="show-choice-text">
                        <strong>{f.name}</strong>
                        <span>Songs, looks and settings{f.lastModified ? `, saved ${when(f.lastModified)}` : ""}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {pending.shows.length > 0 && (
            <>
              <h3 className="show-choices-head">QLC+ show files</h3>
              <ul className="show-choices">
                {pending.shows.map((sh) => (
                  <li key={sh.file.name}>
                    <button
                      type="button"
                      autoFocus={!pending.projects.length && sh === pending.shows.find((x) => !x.madeByLightsmith && !x.autosave)}
                      onClick={() => said(store.chooseShow(sh.file))}
                    >
                      <Icon name="file" size={16} />
                      <span className="show-choice-text">
                        <strong>{sh.file.name}</strong>
                        <span>
                          {sh.lights} {sh.lights === 1 ? "light" : "lights"}
                          {sh.file.lastModified ? `, saved ${when(sh.file.lastModified)}` : ""}
                        </span>
                      </span>
                      {sh.madeByLightsmith && (
                        <span className="show-choice-tag" title="A copy exported by Lightsmith. Your original is usually the one to open.">
                          Exported by Lightsmith
                        </span>
                      )}
                      {sh.autosave && (
                        <span className="show-choice-tag" title="QLC+'s own backup copy, saved automatically">
                          QLC+ autosave
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="dialog-actions">
            <button type="button" className="ghost" onClick={() => store.cancelShowChoice()}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
