/**
 * The click track, on the Export page: whether to make it, how it counts in,
 * the voice (a recording of each phrase), listening to a song's click, and
 * saving the click files next to the show file.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { CLICK_SOUNDS, COUNT_STYLES, clickFileName, offGrid, sayKey, clickSample, clickSettings, macVoiceCommand, phrasesFor, type ClickSettings, type ClickSound, type CountStyle, type Song } from "../core";
import { Dropdown, Segmented, Toggle } from "./controls";
import { Icon } from "./icons";
import { download, type Store } from "./store";
import { addVoiceFiles, clipMs, deleteClip, playSamples, saveClip, songClickFile, startTake, useVoiceClips } from "./voice";

/** The words that count into a change (numbers, "in", "ready", "go"), listed apart from the cues. */
const COUNT_WORDS = /^(\d+|in|ready|go)$/;

const MAC_VOICES = [
  { value: "Samantha", label: "Samantha", description: "American English" },
  { value: "Daniel", label: "Daniel", description: "British English" },
  { value: "Karen", label: "Karen", description: "Australian English" },
  { value: "Moira", label: "Moira", description: "Irish English" },
  { value: "Fred", label: "Fred", description: "A robot, very clear" },
];

export function ClickTrackCard({ store, songs, onChange }: { store: Store; songs: Song[]; onChange: () => void }) {
  const set = clickSettings(store.project.click);
  const save = (c: Partial<ClickSettings>) => {
    store.setClick(c);
    onChange();
  };
  return (
    <section className="click-card" aria-label="Click track">
      <Toggle
        checked={set.on}
        onChange={(on) => save({ on })}
        label="Make a click track"
        hint="For the players with a click in their ears. Each song gets a click file with a count-in and spoken cues, and a “▶ With click” button in QLC+ that plays it with the lights, so the band and every section, event and flash run off the same clock."
      />
      {set.on && (
        <>
          <div className="click-settings">
            <div className="field">
              <span className="field-label">Count-in</span>
              <Segmented
                label="Bars of count-in"
                value={String(set.countIn)}
                onChange={(v) => save({ countIn: Number(v) })}
                options={[
                  { value: "0", label: "None" },
                  { value: "1", label: "1 bar" },
                  { value: "2", label: "2 bars" },
                  { value: "4", label: "4 bars" },
                ]}
              />
            </div>
            <div className="field">
              <span className="field-label">Click sound</span>
              <span className="click-sound">
                <Dropdown
                  label="Click sound"
                  value={set.sound}
                  options={CLICK_SOUNDS.map((c) => ({ value: c.id, label: c.label, description: c.hint }))}
                  onChange={(sound: ClickSound) => {
                    save({ sound });
                    playSamples(clickSample({ ...set, sound }));
                  }}
                />
                <button type="button" className="ghost small icon-only" onClick={() => playSamples(clickSample(set))} aria-label="Hear a bar of this click" title="Hear a bar of this click">
                  <Icon name="play" size={14} />
                </button>
              </span>
            </div>
            <label className="field click-level">
              <span className="field-label">Click volume</span>
              <input type="range" min={0.1} max={1} step={0.05} value={set.clickLevel} onChange={(e) => save({ clickLevel: Number(e.target.value) })} aria-label="Click volume" />
            </label>
            <label className="field click-level">
              <span className="field-label">Voice volume</span>
              <input type="range" min={0.1} max={1} step={0.05} value={set.voiceLevel} onChange={(e) => save({ voiceLevel: Number(e.target.value) })} disabled={!set.voice} aria-label="Voice volume" />
            </label>
          </div>
          <div className="click-settings click-before">
            <div className="field">
              <span className="field-label">Click before the count-in</span>
              <Segmented
                label="Bars of click before the count-in"
                value={String(set.leadIn)}
                onChange={(v) => save({ leadIn: Number(v) })}
                options={[
                  { value: "0", label: set.voice && set.announceSong ? "Just enough" : "None" },
                  { value: "1", label: "1 bar" },
                  { value: "2", label: "2 bars" },
                  { value: "4", label: "4 bars" },
                ]}
              />
            </div>
            {set.voice && set.countInVoice && set.countIn > 0 && (
              <div className="field">
                <span className="field-label">Count-in words</span>
                <Segmented
                  label="Count-in words"
                  value={set.countInWords}
                  onChange={(countInWords: "up" | "down") => save({ countInWords })}
                  options={[
                    { value: "up", label: "1, 2, 3, 4" },
                    { value: "down", label: "4, 3, 2, 1" },
                  ]}
                />
              </div>
            )}
          </div>
          <div className="click-toggles">
            <Toggle checked={set.announceSong} onChange={(announceSong) => save({ announceSong })} label="Announce the song" hint="Its name over the click before the count-in, so the band hears the tempo first. “Just enough” gives the name the bars it needs." />
            <Toggle checked={set.voice} onChange={(voice) => save({ voice })} label="Spoken cues" hint="Before each section, its name, then a count into it. Change the words, or add cues of your own, on a section's Timing tab. To hear them as you work, switch on the metronome on the Songs page." />
            <Toggle checked={set.countInVoice} onChange={(countInVoice) => save({ countInVoice })} label="Say the count-in" hint="The count over the last bar of the count-in, its last word on the beat before the song starts." />
            <Toggle checked={set.eighths} onChange={(eighths) => save({ eighths })} label="Eighth notes" hint="A softer click between the beats." />
          </div>
          {set.voice && (
            <div className="field count-style">
              <span className="field-label">Counting into a change</span>
              <Segmented label="How the voice counts into a change" value={set.countStyle} onChange={(countStyle: CountStyle) => save({ countStyle })} options={COUNT_STYLES.map((c) => ({ value: c.id, label: c.label }))} />
              <small className="hint">
                {set.countStyle === "bar"
                  ? "The way guide tracks cue a band: the name on the first beat of the bar before the change, then that bar's own beats, “2, 3, 4”. You're counting the bar you already feel, so the change is simply the next one."
                  : set.countStyle === "off"
                  ? "Just the section's name, on the beat a bar before it."
                  : `The count is on the beats${set.countStyle === "ready-go" ? " (“ready” two beats before “go”)" : ""} and ends ${set.countGap ? `${set.countGap === 1 ? "a beat" : `${set.countGap} beats`} early: ${["", "one more click", "two more clicks", "three more clicks"][set.countGap]}, then the change` : "on the last beat before the change"}. The name is an announcement just before the count, wherever it fits.`}
              </small>
              {set.countStyle !== "bar" && set.countStyle !== "off" && (
                <>
                  <span className="field-label" style={{ marginTop: "0.75rem" }}>Beats after the count</span>
                  <Segmented
                    label="Beats of click between the end of the count and the change"
                    value={String(set.countGap)}
                    onChange={(v: string) => save({ countGap: +v })}
                    options={[
                      { value: "0", label: "None" },
                      { value: "1", label: "1 beat" },
                      { value: "2", label: "2 beats" },
                      { value: "3", label: "3 beats" },
                    ]}
                  />
                  <small className="hint">Room to breathe after “{set.countStyle === "ready-go" ? "go" : "1"}”: the clicks in between let you feel your way into the change instead of jumping straight in.</small>
                </>
              )}
            </div>
          )}
          <OffGridNotice store={store} songs={songs} />
          <ClickListen songs={songs} settings={set} />
          {set.voice && <VoiceLibrary songs={songs} settings={set} />}
        </>
      )}
    </section>
  );
}

/**
 * Sections that aren't whole bars, usually marked on a recording that wasn't played
 * to a click. The click keeps to whole beats anyway, but with a click the band plays
 * exactly at each song's tempo, so the lengths need to be the bars actually played.
 */
function OffGridNotice({ store, songs }: { store: Store; songs: Song[] }) {
  const odd = songs.flatMap((song) => song.sections.filter(offGrid).map((s) => ({ song, s })));
  if (!odd.length) return null;
  const example = odd[0]!;
  const round = () => {
    store.beginGesture();
    for (const song of songs) {
      if (!song.sections.some(offGrid)) continue;
      store.updateSong({ ...song, sections: song.sections.map((s) => (offGrid(s) ? { ...s, bars: Math.max(1, Math.round(s.bars)) } : s)) });
    }
    store.endGesture();
  };
  return (
    <div className="notice warn stacked click-offgrid">
      <strong>
        {odd.length} {odd.length === 1 ? "section isn't" : "sections aren't"} a whole number of bars
      </strong>
      <p>
        Like {example.song.title || "Untitled song"}'s {example.s.name}, at {Math.round(example.s.bars * 100) / 100} bars. That usually means they were marked on a recording that wasn't played to a click. The click keeps to whole beats anyway, so every count lands on the beat. But with a click the band plays exactly at each song's tempo, so set each section to the bars you actually play (its Timing tab), and check each song's tempo.
      </p>
      <div className="row">
        <button type="button" className="ghost small" onClick={round} title="Each of these sections to its nearest whole bar. Undo puts them back.">
          Round them to whole bars
        </button>
        <span className="hint">
          {[...new Set(odd.map((o) => o.song.title || "Untitled song"))].join(", ")}
        </span>
      </div>
    </div>
  );
}

/** Hear a song's click track here, from the top, and download it. */
function ClickListen({ songs, settings }: { songs: Song[]; settings: ClickSettings }) {
  const [id, setId] = useState(songs[0]?.id ?? "");
  const song = songs.find((s) => s.id === id) ?? songs[0];
  const [heard, setHeard] = useState<{ url: string; missing: string[]; for: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => void (heard && URL.revokeObjectURL(heard.url)), [heard]);
  if (!song) return null;
  const listen = async () => {
    setBusy(true);
    try {
      const f = await songClickFile(song, settings);
      setHeard({ url: URL.createObjectURL(f.wav), missing: f.missing, for: song.id });
    } finally {
      setBusy(false);
    }
  };
  const current = heard?.for === song.id ? heard : null;
  return (
    <div className="click-listen">
      <h3>Listen</h3>
      <div className="row">
        <Dropdown label="Song to listen to" value={song.id} options={songs.map((s) => ({ value: s.id, label: s.title || "Untitled song" }))} onChange={(v) => setId(v)} />
        <button type="button" className="ghost" onClick={() => void listen()} disabled={busy}>
          <Icon name="play" size={16} /> {busy ? "Making it…" : current ? "Make it again" : "Make and play"}
        </button>
        <button
          type="button"
          className="ghost"
          onClick={() => void songClickFile(song, settings).then((f) => download(clickFileName(song.title), f.wav))}
          title="The click file for this song, as QLC+ will play it"
        >
          <Icon name="download" size={16} /> Download
        </button>
      </div>
      {current && (
        <>
          <audio className="click-audio" controls autoPlay src={current.url} />
          {current.missing.length > 0 && <p className="hint">A chime marks where a phrase has no recording yet: {current.missing.map((m) => `“${m}”`).join(", ")}.</p>}
        </>
      )}
    </div>
  );
}

/** Every phrase the songs say, recorded once each: with the microphone, or from files. */
function VoiceLibrary({ songs, settings }: { songs: Song[]; settings: ClickSettings }) {
  const clips = useVoiceClips();
  const phrases = useMemo(() => phrasesFor(songs, settings), [songs, settings]);
  const missing = phrases.filter((p) => !clips.has(p.key));
  const titles = new Set(songs.map((x) => sayKey(x.title)));
  const [take, setTake] = useState<{ key: string; text: string; stop: () => Promise<Float32Array>; cancel: () => void } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [voice, setVoice] = useState(() => localStorage.getItem("lightsmith-mac-voice") ?? "Samantha");
  const [copied, setCopied] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const limit = useRef(0);
  useEffect(() => () => take?.cancel(), [take]);

  const record = async (key: string, text: string) => {
    setNote(null);
    if (take) return finish();
    try {
      const t = await startTake();
      setTake({ key, text, ...t });
      // A phrase is short: stop by itself after 4 seconds.
      window.clearTimeout(limit.current);
      limit.current = window.setTimeout(() => document.querySelector<HTMLButtonElement>(".voice-row.taking .voice-rec")?.click(), 4000);
    } catch {
      setNote("The microphone isn't available. Allow this page to use it (the icon at the right of the address bar), or add sound files instead.");
    }
  };
  const finish = async () => {
    if (!take) return;
    window.clearTimeout(limit.current);
    const t = take;
    setTake(null);
    const pcm = await t.stop();
    if (pcm.length < 2000) return setNote(`Nothing was heard for “${t.text}”. Try again, a little closer to the microphone.`);
    await saveClip(t.text, pcm);
    playSamples(pcm);
  };
  const addFiles = async (files: File[]) => {
    const { added, failed } = await addVoiceFiles(files);
    const used = added.filter((k) => phrases.some((p) => p.key === k)).length;
    setNote(
      [
        added.length ? `Added ${added.length} ${added.length === 1 ? "recording" : "recordings"}${used < added.length ? ` (${used} used by these songs; the rest are kept for later)` : ""}.` : "No sound files there.",
        failed.length ? `Couldn't read ${failed.join(", ")}.` : "",
      ].join(" "),
    );
  };
  const command = macVoiceCommand(missing.map((m) => m.text), voice);

  return (
    <div className="voice-library">
      <h3>The voice</h3>
      <p className="hint">
        Each phrase is recorded once and used wherever it's said, in every song. {phrases.length - missing.length} of {phrases.length} recorded.
      </p>
      {[
        { title: "The count", list: phrases.filter((p) => COUNT_WORDS.test(p.key)) },
        { title: "Songs", list: phrases.filter((p) => titles.has(p.key) && !COUNT_WORDS.test(p.key)) },
        { title: "Cues", list: phrases.filter((p) => !COUNT_WORDS.test(p.key) && !titles.has(p.key)) },
      ].filter((g) => g.list.length).map((g) => (
      <div key={g.title} className="voice-group">
      <h4>{g.title}</h4>
      <ul className="voice-list">
        {g.list.map((p) => {
          const c = clips.get(p.key);
          const taking = take?.key === p.key;
          return (
            <li key={p.key} className={`voice-row${c ? " has" : ""}${taking ? " taking" : ""}`}>
              <span className="voice-dot" aria-hidden="true" />
              <span className="voice-text">{p.text}</span>
              <span className="voice-uses">{c ? `${(clipMs(c) / 1000).toFixed(1)} s` : "Not recorded"}</span>
              <span className="voice-actions">
                {c && (
                  <button type="button" className="ghost small icon-only" onClick={() => playSamples(c.pcm, c.sampleRate)} aria-label={`Play “${p.text}”`} title="Play">
                    <Icon name="play" size={14} />
                  </button>
                )}
                <button type="button" className={`ghost small voice-rec${taking ? " on" : ""}`} onClick={() => void record(p.key, p.text)} disabled={!!take && !taking} aria-label={taking ? `Stop recording “${p.text}”` : `Record “${p.text}”`}>
                  <Icon name={taking ? "stop" : "mic"} size={14} /> {taking ? "Stop" : c ? "Again" : "Record"}
                </button>
                {c && (
                  <button type="button" className="ghost small icon-only danger" onClick={() => void deleteClip(p.key)} aria-label={`Delete the recording of “${p.text}”`} title="Delete this recording">
                    <Icon name="trash" size={14} />
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      </div>
      ))}
      {note && <p className="hint voice-note">{note}</p>}
      <div className="row">
        <input
          ref={pick}
          type="file"
          multiple
          accept="audio/*,.wav,.aiff,.aif,.mp3,.m4a"
          hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void addFiles(files);
          }}
        />
        <button type="button" className="ghost" onClick={() => pick.current?.click()} title="Sound files named for their phrase: Chorus.wav, 3.wav">
          <Icon name="upload" size={16} /> Add voice files
        </button>
      </div>
      {missing.length > 0 && (
        <details className="mac-voice">
          <summary>Make the {missing.length === phrases.length ? "" : "missing "}recordings with your Mac's voice</summary>
          <ol>
            <li>
              Pick a voice:{" "}
              <Dropdown
                label="Mac voice"
                value={voice}
                options={MAC_VOICES}
                onChange={(v) => {
                  setVoice(v);
                  localStorage.setItem("lightsmith-mac-voice", v);
                }}
              />
            </li>
            <li>
              Open Terminal (in Applications → Utilities), paste this, and press Return. It makes a file for each phrase in a folder called “Lightsmith voice” on your Desktop.
              <pre className="mac-command">{command}</pre>
              <button
                type="button"
                className="ghost small"
                onClick={() => {
                  void navigator.clipboard.writeText(command).then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 1500);
                  });
                }}
              >
                <Icon name={copied ? "check" : "copy"} size={14} /> {copied ? "Copied" : "Copy"}
              </button>
            </li>
            <li>Click <strong>Add voice files</strong>, open the “Lightsmith voice” folder on your Desktop, select all the files in it (Cmd+A), and choose Open.</li>
          </ol>
        </details>
      )}
    </div>
  );
}

/** Save every song's click file: into a folder you pick (the show's), or as downloads. */
export async function saveClickFiles(songs: Song[], settings: Partial<ClickSettings>): Promise<string> {
  const picker = (window as unknown as { showDirectoryPicker?: (o: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  if (picker) {
    let dir: FileSystemDirectoryHandle;
    try {
      dir = await picker({ id: "lightsmith-show", mode: "readwrite", startIn: "documents" });
    } catch {
      return "";
    }
    for (const song of songs) {
      const f = await songClickFile(song, settings);
      const h = await dir.getFileHandle(clickFileName(song.title), { create: true });
      const w = await h.createWritable();
      await w.write(f.wav);
      await w.close();
    }
    return `Saved ${songs.length} click ${songs.length === 1 ? "file" : "files"} in “${dir.name}”.`;
  }
  for (const song of songs) {
    const f = await songClickFile(song, settings);
    download(clickFileName(song.title), f.wav);
    await new Promise((r) => setTimeout(r, 400));
  }
  return `Downloaded ${songs.length} click ${songs.length === 1 ? "file" : "files"}.`;
}

