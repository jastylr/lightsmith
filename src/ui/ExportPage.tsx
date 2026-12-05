import { useEffect, useMemo, useRef, useState } from "react";
import { checkWorkspace, clickFileName, clickSettings, formatClock, launcherNames, macLauncher, windowsLauncher, generateSet, generateSong, moodById, newId, parseWorkspace, PATH_ROOT, sectionMs, serializeWorkspace, setlistsOf, setMs, setOrder, songMs, songPathFor, type Setlist, type GenerateSummary, type Issue, type SetSummary, type Song } from "../core";
import { ClickTrackCard, saveClickFiles } from "./ClickTrack";
import { sendShowToQlc, type SendResult } from "./qlcLive";
import { canSaveToFolder, chooseShowFolder, hasFile, ready, savedShowFolder, writeFile } from "./showFolder";
import { getAudio } from "./songAudio";
import { songClickFile } from "./voice";
import { cssColor } from "./ColorPicker";
import { Dropdown, PageSection, Panel, Row, Segmented, SwitchRow } from "./controls";
import { startNewProject } from "./newProject";
import { MoreInFull, useReveal } from "./level";
import { Icon } from "./icons";
import { download, type Store } from "./store";

type Mode = "set" | "song";
type Built =
  | { mode: "song"; xml: string; summary: GenerateSummary; issues: Issue[]; title: string }
  | { mode: "set"; xml: string; summary: SetSummary; issues: Issue[]; title: string };

export function ExportPage({ store, songId, setSongId }: { store: Store; songId: string; setSongId: (id: string) => void }) {
  const songs = store.project.songs;
  const song = songs.find((s) => s.id === songId) ?? songs[0];
  const [mode, setMode] = useState<Mode>(songs.length > 1 ? "set" : "song");
  const [result, setResult] = useState<Built | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // Songs with a recording can also get a timeline that plays along with it.
  const [withRecording, setWithRecording] = useState(true);
  const unusable = useMemo(() => store.project.rig.fixtures.filter((f) => f.role !== "ignore" && !store.profiles.has(f.fixtureId)).length, [store.project.rig, store.profiles]);

  const { sets, current: set } = setlistsOf(store.project);
  const order = setOrder(store.project, set);
  const inSet = order.filter((o) => o.included && o.song.sections.length > 0).map((o) => o.song);
  const saveSet = (changes: Partial<Setlist>) => {
    store.saveSet({ ...set, ...changes });
    setResult(null);
  };
  const saveOrder = (next: { song: Song; included: boolean }[]) => saveSet({ order: next.map((o) => o.song.id), skip: next.filter((o) => !o.included).map((o) => o.song.id) });
  const newSet = () => {
    let n = sets.length + 1;
    while (sets.some((x) => x.name === `Set ${n}`)) n++;
    // A copy of this set, to trim or reorder: most short sets are a full set with songs taken out.
    store.saveSet({ ...set, id: newId("set"), name: `Set ${n}` });
    setResult(null);
  };
  const moveSong = (i: number, by: number) => {
    const next = [...order];
    const [o] = next.splice(i, 1);
    next.splice(i + by, 0, o!);
    saveOrder(next);
  };

  // A new result is shown where you can see it (the build bar stays at the bottom of the window).
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);
  const build = () => {
    if (!store.workspace) return;
    setFailure(null);
    try {
      const ws = parseWorkspace(store.workspace.xml);
      if (mode === "set") {
        const summary = generateSet({ ws, profiles: store.profiles, rig: store.project.rig, songs: inSet, sequences: store.project.sequences, control: store.project.control, withRecording, click: store.project.click });
        const xml = serializeWorkspace(ws);
        const issues = checkWorkspace(parseWorkspace(xml), store.profiles, PATH_ROOT);
        setResult({ mode, xml, summary, issues, title: set.name || "Set" });
      } else if (song) {
        const summary = generateSong({ ws, profiles: store.profiles, rig: store.project.rig, song, sequences: store.project.sequences, control: store.project.control, neighbours: store.project.songs, withRecording, click: store.project.click });
        const xml = serializeWorkspace(ws);
        const issues = checkWorkspace(parseWorkspace(xml), store.profiles, songPathFor(song.title));
        setResult({ mode, xml, summary, issues, title: song.title });
      }
    } catch (e) {
      setFailure((e as Error).message);
      setResult(null);
    }
  };

  const baseName = (store.workspace?.name ?? "show.qxw").replace(/\.qxw$/i, "");
  const errors = result?.issues.filter((i) => i.level === "error") ?? [];
  const warnings = [...(result?.issues.filter((i) => i.level === "warning") ?? []), ...(result?.summary.controlNotes ?? []).map((message): Issue => ({ level: "warning", message })), ...(result?.summary.gearNotes ?? []).map((message): Issue => ({ level: "warning", message }))];
  const fileName = result ? `${baseName} - ${result.title}.qxw` : "";
  const canBuild = mode === "set" ? inSet.length > 0 : !!song?.sections.length;
  const recorded = (mode === "set" ? inSet : song ? [song] : []).filter((x) => x.audio).length;
  const recordings = result ? (result.mode === "set" ? result.summary.recordings : result.summary.recording ? [result.summary.recording] : []) : [];
  const clickFiles = result ? (result.mode === "set" ? result.summary.clickFiles : result.summary.clickFile ? [result.summary.clickFile] : []) : [];
  const exported = mode === "set" ? inSet : song ? [song] : [];

  // The show folder: chosen once, then each export can save straight into it.
  const [folder, setFolder] = useState<FileSystemDirectoryHandle | null>(null);
  useEffect(() => {
    void savedShowFolder().then(setFolder);
  }, []);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ ok: string[]; failed: string[]; launcher?: string; clicks: boolean; missing: string[] } | null>(null);
  useEffect(() => setSaved(null), [result]);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const launcher = result ? (mac ? launcherNames(fileName.replace(/\.qxw$/i, "")).mac : launcherNames(fileName.replace(/\.qxw$/i, "")).windows) : "";
  const saveToFolder = async () => {
    if (!result) return;
    let dir = folder;
    if (!dir) {
      dir = await chooseShowFolder();
      if (!dir) return;
      setFolder(dir);
    }
    if (!(await ready(dir))) return;
    setSaving(true);
    const ok: string[] = [];
    const failed: string[] = [];
    const missing: string[] = [];
    const put = async (name: string, data: Blob | Uint8Array | string) => {
      try {
        await writeFile(dir!, name, data);
        ok.push(name);
      } catch {
        failed.push(name);
      }
    };
    try {
      await put(fileName, result.xml);
      if (clickSettings(store.project.click ?? {}).on) for (const s of exported) await put(clickFileName(s.title), (await songClickFile(s, store.project.click ?? {})).wav);
      // Recordings this browser has, that aren't in the folder yet (they don't change; no need to copy them again).
      if (withRecording)
        for (const s of exported) {
          if (!s.audio || (await hasFile(dir, s.audio.name))) continue;
          const a = await getAudio(s.audio.key).catch(() => undefined);
          if (a) await put(s.audio.name, a.blob);
          else missing.push(s.audio.name);
        }
      // The launcher is only written when it changes: macOS asks once before opening a file from the
      // web ("Open Anyway"), and a rewritten file would have to be allowed again.
      const web = { web: store.project.qlcRemote !== false };
      const launchText = mac ? macLauncher(fileName, web) : windowsLauncher(fileName, web);
      const same = await dir
        .getFileHandle(launcher)
        .then((h) => h.getFile())
        .then((f) => f.text())
        .then((t) => t === launchText)
        .catch(() => false);
      if (same) ok.push(launcher);
      else await put(launcher, launchText);
      const clicks = clickSettings(store.project.click ?? {}).on && exported.every((s) => ok.includes(clickFileName(s.title)));
      setSaved({ ok, failed, launcher: ok.includes(launcher) ? launcher : undefined, clicks, missing });
      return true;
    } finally {
      setSaving(false);
    }
  };

  // Sending the show straight to the QLC+ running on this computer (its web access on): saved in
  // the show folder first, so QLC+ finds the click files and recordings beside it.
  const remote = store.project.qlcRemote !== false;
  // "Let Lightsmith control QLC+" is a Full setting (on to start with); shown in Simple once it's off.
  const remoteMore = useReveal();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<SendResult | null>(null);
  useEffect(() => setSent(null), [result]);
  const send = async () => {
    if (!result) return;
    setSending(true);
    setSent(null);
    try {
      if (canSaveToFolder() && folder) await saveToFolder();
      setSent(await sendShowToQlc(result.xml, fileName));
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="page">
      <header className="page-head">
        <h1>Export to QLC+</h1>
        <p className="lead">The moment of truth. Lightsmith adds your songs to a copy of your QLC+ show: everything else in it stays exactly as it was, and exporting again simply replaces what Lightsmith made last time.</p>
      </header>

      <PageSection title="What to export">
      <Panel>
        <Row label="Export" hint={mode === "set" ? "Every song in the set, a page of section buttons each, in one show file." : "A single song's sections and buttons, added to the show file."}>
          <Segmented
            label="What to export"
            value={mode}
            options={[
              { value: "set", label: "The whole set" },
              { value: "song", label: "One song" },
            ]}
            onChange={(m: Mode) => {
              setMode(m);
              setResult(null);
            }}
          />
        </Row>
        {mode === "set" ? (
          <SetPicker store={store} sets={sets} set={set} onSave={saveSet} onPicked={() => setResult(null)} />
        ) : (
          <>
            <Row label="Song">
              <Dropdown
                label="Song to export"
                value={song?.id ?? ""}
                options={songs.map((s) => ({ value: s.id, label: s.title || "Untitled song" }))}
                onChange={(id) => {
                  setSongId(id);
                  setResult(null);
                }}
                className="wide"
              />
            </Row>
            {song && (
              <Row stack hint={song.sections.length ? `${song.sections.length} sections, ${formatClock(songMs(song))}` : "No sections yet"}>
                <SongStrip song={song} />
              </Row>
            )}
          </>
        )}
        {recorded > 0 && (
          <SwitchRow
            checked={withRecording}
            onChange={(v) => {
              setWithRecording(v);
              setResult(null);
            }}
            label="Play along with the recording"
            hint={`For ${recorded === 1 && mode === "song" ? "this song" : recorded === 1 ? "the 1 song with a recording" : `the ${recorded} songs with a recording`}: a timeline in QLC+ that plays the recording with every section in time, started by a “▶ With recording” button.`}
          />
        )}
      </Panel>

      {mode === "set" && (
        <Panel
          title="Songs in the set"
          description="In the order you play them; each gets a page of section buttons in QLC+, in this order. Untick a song to leave it out."
          actions={
            <>
              <button type="button" className="ghost small" onClick={newSet} title="A copy of this set, to trim or reorder for another gig">
                <Icon name="plus" size={14} /> New set
              </button>
              {sets.length > 1 && (
                <button type="button" className="ghost small danger" onClick={() => store.deleteSet(set.id)} title="Delete this set (the songs stay)">
                  <Icon name="trash" size={14} /> Delete set
                </button>
              )}
            </>
          }
          footer={<SetTime store={store} set={set} />}
        >
          <ol className="set-list" aria-label="Songs in the set">
            {order.map((o, i) => (
              <li key={o.song.id} className={o.included ? "set-song" : "set-song out"}>
                <span className="set-num">{o.included ? inSet.indexOf(o.song) + 1 || "–" : "–"}</span>
                <label className="set-check">
                  <input type="checkbox" checked={o.included} onChange={(e) => saveOrder(order.map((x, k) => (k === i ? { ...x, included: e.target.checked } : x)))} aria-label={`Include ${o.song.title || "Untitled song"} in the set`} />
                  <span className="set-title">{o.song.title || "Untitled song"}</span>
                </label>
                <span className="set-meta">{o.song.sections.length ? `${o.song.sections.length} sections, ${formatClock(songMs(o.song))}` : "No sections yet"}</span>
                <SongStrip song={o.song} />
                <span className="set-move">
                  <button type="button" className="icon-btn" onClick={() => moveSong(i, -1)} disabled={i === 0} aria-label={`Move ${o.song.title} earlier`} title="Earlier in the set">
                    <Icon name="chevronUp" size={16} />
                  </button>
                  <button type="button" className="icon-btn" onClick={() => moveSong(i, 1)} disabled={i === order.length - 1} aria-label={`Move ${o.song.title} later`} title="Later in the set">
                    <Icon name="chevronDown" size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </Panel>
      )}
      {/* Set once, not each time: where exports go, and whether Lightsmith can reach QLC+. */}
      <Panel title="Setup" description="Set once: where your exports go, and whether Lightsmith can reach QLC+ for rehearsal.">
        <Row
          label="Show folder"
          hint={
            !canSaveToFolder()
              ? "Your browser can't save into a folder, so exports download; move them next to your QLC+ show. Chrome and Edge can save there directly."
              : folder
                ? "Exports save here: the show file, click files, recordings and a file that opens it all in QLC+. Your own show file is never changed."
                : "The folder your QLC+ show is in. Choose it once, and exports save straight into it instead of into Downloads."
          }
        >
          {canSaveToFolder() && (
            <>
              {folder && (
                <span className="folder-chip">
                  <Icon name="folder" size={15} /> {folder.name}
                </span>
              )}
              <button
                type="button"
                className="ghost"
                onClick={() =>
                  void chooseShowFolder().then((d) => {
                    if (d) setFolder(d);
                  })
                }
              >
                {folder ? "Change…" : "Choose…"}
              </button>
            </>
          )}
        </Row>
        {(remoteMore.on || store.project.qlcRemote === false) ? (
        <SwitchRow
          checked={store.project.qlcRemote !== false}
          onChange={(v) => store.setQlcRemote(v)}
          label="Let Lightsmith control QLC+"
          hint={
            store.project.qlcRemote !== false
              ? "For rehearsal: the launcher starts QLC+ with its web access on, so Lightsmith can send it shows and aim the heads. Anyone on the same network could reach it too, so switch this off for a gig's launcher on a shared network."
              : "For a gig: the launcher starts QLC+ with its web access off, so nobody on the network can reach it. Send to QLC+ and Aim on the rig need it on."
          }
        />
        ) : (
          <MoreInFull hidden={1} what="settings" onShow={remoteMore.show} />
        )}
      </Panel>
      </PageSection>

      <ClickTrackCard store={store} songs={exported} onChange={() => setResult(null)} />

      {unusable > 0 && (
        <div className="notice warn">
          <Icon name="info" />
          <span>
            {unusable} {unusable === 1 ? "light has" : "lights have"} no definition yet and will be left out. Add the definitions in the show file bar on the Stage page.
          </span>
        </div>
      )}
      <div className="export-build">
        <span className="export-build-what">
          {mode === "set" ? (
            <>
              <strong>{set.name || "Untitled set"}</strong> · {inSet.length} {inSet.length === 1 ? "song" : "songs"}
              {store.project.click?.on ? ", with click tracks" : ""}
            </>
          ) : (
            <>
              <strong>{song?.title || "Untitled song"}</strong>
              {store.project.click?.on ? ", with its click track" : ""}
            </>
          )}
        </span>
        <button className="primary large" onClick={build} disabled={!canBuild}>
          <Icon name="play" /> Build show file
        </button>
      </div>

      {failure && (
        <div className="notice error">
          <Icon name="alert" />
          <span>The show couldn't be built: {failure}</span>
        </div>
      )}

      {result && (
        <div className="result" ref={resultRef}>
          <div className={errors.length ? "result-head bad" : "result-head good"}>
            <Icon name={errors.length ? "alert" : "check"} size={26} />
            <div>
              <h2>{errors.length ? "A few things need fixing" : result.mode === "set" ? "Your set is ready" : `${result.title} is ready`}</h2>
              {result.mode === "set" ? (
                <p>
                  {result.summary.songs.length} {result.summary.songs.length === 1 ? "song" : "songs"} and {result.summary.functions} QLC+ functions, in one frame named “{result.summary.buttonsFrame}”, {result.summary.buttonsWhere}. Inside it, the Songs frame has a page for each song.
                  {result.summary.removedPrevious > 0 && " What Lightsmith made before was replaced."}
                </p>
              ) : (
                <p>
                  {result.summary.functions} QLC+ functions for {result.summary.sections} sections, a song cue list, and a frame of section buttons named “{result.summary.buttonsFrame}”, {result.summary.buttonsWhere}.
                  {result.summary.removedPrevious > 0 && " The earlier export of this song was replaced."}
                </p>
              )}
            </div>
            <div className="result-actions">
              {canSaveToFolder() && (
                <button className="primary" disabled={errors.length > 0 || saving} onClick={() => void saveToFolder()} title={folder ? `Save the show file and everything with it in “${folder.name}”` : "Choose the folder your QLC+ show is in, and save there"}>
                  <Icon name="folder" /> {saving ? "Saving…" : folder ? `Save to “${folder.name}”` : "Save to your show folder…"}
                </button>
              )}
              <button
                className="ghost"
                disabled={errors.length > 0 || sending || saving || !remote}
                onClick={() => void send()}
                title={remote ? "Load this show into the QLC+ running on this computer, replacing what it has open" : "Switch on “Let Lightsmith control QLC+” (beside Show folder, above) to send shows to QLC+"}
              >
                <Icon name="play" /> {sending ? "Sending…" : "Send to QLC+"}
              </button>
              <button className={canSaveToFolder() ? "ghost" : "primary"} disabled={errors.length > 0} onClick={() => download(fileName, result.xml)} title={`Download “${fileName}”, the QLC+ show file, to open in QLC+ (just the show file: the click tracks and other files the show uses come with “Save to your show folder”). Your Lightsmith project is saved separately, with Save project in the sidebar.`}>
                <Icon name="download" /> Download QLC+ show file (.qxw)
              </button>
            </div>
          </div>
          {sent && (
            <div className={`notice ${sent === "unreachable" ? "warn" : "ok"} stacked`}>
              {sent === "loaded" ? (
                <>
                  <strong>Sent: QLC+ has loaded “{fileName}”</strong>
                  <span>{folder && canSaveToFolder() ? `It's saved in “${folder.name}” too. ` : ""}Make a change here, build and send again to see it on the rig in seconds.</span>
                  <span>QLC+'s Inputs/Outputs (which port feeds which universe) come from the show file Lightsmith has, so a change you made in QLC+ and didn't bring back is undone by sending. Save it in QLC+, then on the Stage page use <strong>Replace or add files</strong> with that show file.</span>
                </>
              ) : sent === "sent" ? (
                <>
                  <strong>Sent to QLC+</strong>
                  <span>QLC+ took the show but didn't say it had loaded. Check QLC+'s window: if it still shows the old show, load it from your show folder instead.</span>
                </>
              ) : (
                <>
                  <strong>Couldn't reach QLC+</strong>
                  <span>
                    QLC+ has to be running on this computer with web access on: open your show with {launcher ? `“${launcher}”` : "the launcher"} from your show folder (made with “Let Lightsmith control QLC+” on), or start QLC+ with -w. Your browser may also ask to let Lightsmith reach devices on your network: allow it.
                  </span>
                </>
              )}
            </div>
          )}
          {saved && (
            <div className={`notice ${saved.failed.length ? "warn" : "ok"} stacked saved-to-folder`}>
              <strong>{saved.failed.length ? "Saved, with a problem" : `Saved in “${folder?.name}”`}</strong>
              <span>{saved.ok.map((f) => `“${f}”`).join(", ")}.</span>
              {saved.failed.length > 0 && (
                <span>
                  Couldn't save {saved.failed.map((f) => `“${f}”`).join(", ")}
                  {saved.failed.includes(launcher) ? ` (browsers can block files that run things; ${mac ? "the show still opens from QLC+'s File menu" : "open the show from QLC+'s File menu"})` : ""}.
                </span>
              )}
              {saved.launcher && (
                <span>
                  To start a gig, double-click <strong>{saved.launcher}</strong> in the folder: it opens QLC+ with this show, ready to play (Operate mode, full screen).{mac ? " The first time, macOS blocks it (“Apple could not verify…”): choose Done, then open System Settings → Privacy & Security, scroll down to the message about it and click Open Anyway. Lightsmith leaves the file alone after that, so you only do this once." : ""}
                </span>
              )}
            </div>
          )}
          {errors.length > 0 && <IssueList title="Fix before downloading" items={errors} kind="error" />}
          {warnings.length > 0 && <IssueList title="Worth checking" items={warnings} kind="warn" />}

          <h3>In QLC+</h3>
          {result.mode === "set" ? (
            <ol className="next-steps">
              <li>{saved ? `Close the show in QLC+ if it's open, then open “${fileName}” from your show folder${saved.launcher ? `, or double-click “${saved.launcher}”` : ""}.` : "Close the show in QLC+ if it's open, then open the downloaded file."}</li>
              <li>
                In the Virtual Console, the frame “{result.summary.buttonsFrame}” is {result.summary.buttonsWhere}. Inside it, the Songs frame has one page per song, headed by the song's title and named with its place in the set ({result.summary.songs.map((x, i) => `${i + 1}. ${x.title}`).slice(0, 3).join(", ")}{result.summary.songs.length > 3 ? " …" : ""}). Use the arrows in the Songs frame's header to change song.
              </li>
              <li>Each button starts its section and stops whatever was running, even from the song before. Section 1 sits in the same spot on every page, as do section 2 and the rest, so a pad or footswitch can be set up once per spot.</li>
              <li>Beside the songs, one Safe look (stops everything and brings up the steady wash you chose on the Show control page) and one Blackout work whichever song is showing.</li>
              <li>{store.project.control?.devices.length ? "Your pads, switches and presets from Show control are already mapped to the buttons, the song arrows and the song pages. Keep the devices patched to the same universes in QLC+'s Inputs/Outputs." : "To start sections from pads and footswitches, set them up on the Show control step and export again."}</li>
              {recordings.length > 0 && <RecordingSteps files={recordings} saved={saved ? { folder: folder?.name ?? "", missing: saved.missing } : null} />}
              {clickFiles.length > 0 && <ClickSteps files={clickFiles} songs={exported} store={store} inFolder={saved?.clicks ? folder?.name : undefined} />}
              <li>If you exported single songs before, their own frames are replaced by the set. Songs you left out keep what they had.</li>
              <li>Check moving-head positions on the real rig, adjust them on the Stage step, and export again. The frame stays where you put it.</li>
            </ol>
          ) : (
            <ol className="next-steps">
              <li>{saved ? `Close the show in QLC+ if it's open, then open “${fileName}” from your show folder${saved.launcher ? `, or double-click “${saved.launcher}”` : ""}.` : "Close the show in QLC+ if it's open, then open the downloaded file."}</li>
              <li>
                In the Virtual Console, the buttons are in the frame “{result.summary.buttonsFrame}”, {result.summary.buttonsWhere}. Each button starts a section and stops the one before it. You can move the frame anywhere; exporting again keeps it where you put it.
              </li>
              <li>
                To step through the song with one footswitch, add a Cue List widget and pick the chaser “{result.title} — song cues”. Then map your MIDI controller to it in QLC+.
              </li>
              {recordings.length > 0 && <RecordingSteps files={recordings} saved={saved ? { folder: folder?.name ?? "", missing: saved.missing } : null} />}
              {clickFiles.length > 0 && <ClickSteps files={clickFiles} songs={exported} store={store} inFolder={saved?.clicks ? folder?.name : undefined} />}
              <li>Check moving-head positions on the real rig, adjust their home positions on the Stage step, and export again.</li>
            </ol>
          )}
        </div>
      )}

      <PageSection title="Project file" description="Your work is kept in this browser as you go. A project file (.lightsmith) holds your stage, songs, sets and show control, with the QLC+ show file and the fixture definitions you added.">
      <Panel>
        <Row label="Save a copy" hint="To back up your work, or move it to another computer. Open it by dropping it on the show file bar on the Stage page.">
          <button
            className="ghost"
            onClick={() => {
              const f = store.projectFile();
              download(f.name, f.text, "application/json");
            }}
          >
            <Icon name="download" size={16} /> Save project file
          </button>
        </Row>
        <Row label="Start again" hint="A new, empty project. Save a copy of this one first if you want to keep it.">
          <button className="ghost" onClick={() => void startNewProject(store)}>
            <Icon name="plus" size={16} /> New project
          </button>
        </Row>
      </Panel>
      </PageSection>
    </section>
  );
}

/** Where the recordings go, and how to play a song along with one. */
function RecordingSteps({ files, saved }: { files: string[]; saved: { folder: string; missing: string[] } | null }) {
  return (
    <>
      {saved ? (
        <li>
          {saved.missing.length === 0
            ? `The ${files.length === 1 ? "recording is" : "recordings are"} in “${saved.folder}”, where QLC+ looks for ${files.length === 1 ? "it" : "them"}.`
            : `This browser doesn't have ${saved.missing.map((f) => `“${f}”`).join(", ")} (${saved.missing.length === 1 ? "it was" : "they were"} loaded on another computer, or cleared), so ${saved.missing.length === 1 ? "it isn't" : "they aren't"} in the folder yet: put ${saved.missing.length === 1 ? "it" : "them"} in “${saved.folder}” with the name unchanged.${saved.missing.length < files.length ? " The others are there." : ""}`}
        </li>
      ) : (
      <li>
        Put {files.length === 1 ? "the recording" : "the recordings"} in the same folder as the downloaded show file, with {files.length === 1 ? "its" : "their"} name{files.length === 1 ? "" : "s"} unchanged: {files.map((f, i) => (
          <span key={f}>
            {i ? ", " : ""}
            <code>{f}</code>
          </span>
        ))}
        . QLC+ looks for {files.length === 1 ? "it" : "them"} there (your browser can't tell QLC+ where the file{files.length === 1 ? " is" : "s are"} on your computer).
      </li>
      )}
      <li>
        <strong>▶ With recording</strong> plays the song from the top: the recording, and every section at its place on the timeline. Press it again to stop. The same timeline is in QLC+'s Show Manager, named “… — with the recording”, if you'd like to see it or nudge it there (exporting again replaces it).
      </li>
    </>
  );
}

/** Where the click files go, and how to play a song with its click. */
function ClickSteps({ files, songs, store, inFolder }: { files: string[]; songs: Song[]; store: Store; inFolder?: string }) {
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      {inFolder ? (
        <li>The click {files.length === 1 ? "file is" : "files are"} in “{inFolder}”, beside the show.</li>
      ) : (
      <li>
        Save the click {files.length === 1 ? "file" : "files"} in the same folder as the downloaded show file: {files.map((f, i) => (
          <span key={f}>
            {i ? ", " : ""}
            <code>{f}</code>
          </span>
        ))}
        .{" "}
        <button
          type="button"
          className="ghost small"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void saveClickFiles(songs, store.project.click ?? {})
              .then((m) => setSaid(m || null))
              .finally(() => setBusy(false));
          }}
        >
          <Icon name="download" size={14} /> {busy ? "Making them…" : `Save the click ${files.length === 1 ? "file" : "files"}`}
        </button>
        {said && <span className="saved-note"> {said}</span>}
      </li>
      )}
      <li>
        <strong>▶ With click</strong> plays the song from the top: the count-in, then every section at its place, with the click and spoken cues in the players' ears. Send QLC+'s audio output to the in-ear mix only, not the front of house. The timeline is in QLC+'s Show Manager too, named “… — with the click”.
      </li>
    </>
  );
}

function IssueList({ title, items, kind }: { title: string; items: Issue[]; kind: "error" | "warn" }) {
  return (
    <div className={`notice ${kind} stacked`}>
      <strong>{title}</strong>
      <ul>
        {items.map((i, k) => (
          <li key={k}>{i.message}</li>
        ))}
      </ul>
    </div>
  );
}

/** A song's sections as a strip of their colors, sized by length. */
function SongStrip({ song }: { song: Song }) {
  return (
    <div className="export-strip" aria-hidden="true">
      {song.sections.map((s) => (
        <span key={s.id} style={{ flexGrow: sectionMs(s), background: `linear-gradient(90deg, ${(s.colors.length ? s.colors : moodById(s.mood).colors).map(cssColor).join(",")})` }} title={s.name} />
      ))}
    </div>
  );
}

/** Which set, its name and slot: a gig with a 30-minute slot gets its own set with fewer songs. */
function SetPicker({ store, sets, set, onSave, onPicked }: { store: Store; sets: Setlist[]; set: Setlist; onSave: (c: Partial<Setlist>) => void; onPicked: () => void }) {
  return (
    <>
      {sets.length > 1 && (
        <Row label="Set">
          <Dropdown
            label="Which set"
            value={set.id}
            options={sets.map((x) => ({ value: x.id, label: x.name, description: formatClock(setMs(store.project, x)) }))}
            onChange={(id) => {
              store.chooseSet(id);
              onPicked();
            }}
          />
        </Row>
      )}
      <Row label="Name">
        <input value={set.name} onChange={(e) => onSave({ name: e.target.value })} onBlur={(e) => !e.target.value.trim() && onSave({ name: "Untitled set" })} aria-label="Name of this set" />
      </Row>
      <Row label="Slot length" hint="How long you're on stage, to see whether the set fits.">
        <span className="set-slot-input">
          <input
            type="number"
            min={1}
            max={600}
            inputMode="numeric"
            placeholder="None"
            value={set.minutes ?? ""}
            onChange={(e) => {
              const v = Math.round(Number(e.target.value));
              onSave({ minutes: e.target.value && v > 0 ? v : undefined });
            }}
            aria-label="Slot length in minutes"
          />
          <span>min</span>
        </span>
      </Row>
    </>
  );
}

/** The set's running time, and whether it fits its slot. */
function SetTime({ store, set }: { store: Store; set: Setlist }) {
  const ms = setMs(store.project, set);
  const songs = setOrder(store.project, set).filter((o) => o.included).length;
  const slotMs = set.minutes ? set.minutes * 60_000 : 0;
  const spare = slotMs - ms;
  return (
    <p className={slotMs && spare < 0 ? "set-time over" : "set-time"}>
      <strong>
        {songs} {songs === 1 ? "song" : "songs"}, {formatClock(ms)}
      </strong>{" "}
      of music
      {slotMs > 0 && (spare >= 0 ? <>: {formatClock(spare)} to spare in a {set.minutes}-minute slot, for talking, tuning and applause.</> : <>: {formatClock(-spare)} over a {set.minutes}-minute slot. Untick a song or two.</>)}
      {!slotMs && "."}
    </p>
  );
}
