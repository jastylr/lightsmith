/**
 * The click track, on the Export page: whether to make it, how it counts in,
 * the voice (a recording of each phrase), listening to a song's click, and
 * saving the click files next to the show file.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { CLICK_SOUNDS, COUNT_STYLES, clickFileName, offGrid, sayKey, clickSample, clickSettings, macVoiceCommand, phrasesFor, type ClickSettings, type ClickSound, type CountStyle, type Song } from "../core";
import { Dropdown, PageSection, Panel, Row, Segmented, Switch, SwitchRow } from "./controls";
import { MoreInFull, useReveal } from "./level";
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
  // Simple keeps the click's basics; the finer timing (click before the count-in, how a change is
  // counted, beats after the count, the count's pace) is Full, or shown once changed.
  const more = useReveal();
  const showLeadIn = more.on || set.leadIn !== 0;
  const showGoGap = more.on || set.countInGap !== 1;
  const songWords = set.voice && set.countInVoice && set.countIn > 0 && set.countInWords === "song";
  /** Whether the song's name is said before the count (by itself, or in the "song" count-in). */
  const named = set.voice && (set.announceSong || songWords);
  const showAfter = named && (more.on || set.afterName !== 0);
  const showStyle = more.on || set.countStyle !== "bar";
  const showPace = more.on || set.countPace !== "auto";
  const save = (c: Partial<ClickSettings>) => {
    store.setClick(c);
    onChange();
  };
  const countHint =
    set.countStyle === "bar"
      ? "The way guide tracks cue a band: the name on the first beat of the bar before the change, then that bar's own beats. You count the bar you already feel, so the change is simply the next one."
      : set.countStyle === "off"
      ? "Just the section's name, on the beat a bar before it."
      : `The count is on the beats${set.countStyle === "ready-go" ? " (“ready” two beats before “go”)" : ""}, ending ${set.countGap ? `${set.countGap === 1 ? "a beat" : `${set.countGap} beats`} before the change` : "on the last beat before the change"}. The name comes just before the count.`;
  return (
    <PageSection
      className="click-card"
      title="Click track"
      description="For the players with a click in their ears: a click file per song, with a count-in and spoken cues, and a “▶ With click” button in QLC+ that plays it with the lights, all off the same clock."
      control={<Switch checked={set.on} onChange={(on) => save({ on })} label="Make a click track" />}
    >
      {set.on && (
        <>
          <Panel title="Sound">
            <Row label="Click sound">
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
            </Row>
            <Row label="Click volume">
              <input type="range" min={0.1} max={1} step={0.05} value={set.clickLevel} onChange={(e) => save({ clickLevel: Number(e.target.value) })} aria-label="Click volume" />
            </Row>
            <Row label="Voice volume">
              <input type="range" min={0.1} max={1} step={0.05} value={set.voiceLevel} onChange={(e) => save({ voiceLevel: Number(e.target.value) })} disabled={!set.voice} aria-label="Voice volume" />
            </Row>
            <SwitchRow checked={set.eighths} onChange={(eighths) => save({ eighths })} label="Eighth notes" hint="A softer click between the beats." />
          </Panel>

          <Panel title="Start of each song" description="What the band hears before the first downbeat.">
            <SwitchRow checked={set.announceSong} onChange={(announceSong) => save({ announceSong })} label="Announce the song" hint={songWords ? "The count-in says the name (“Song in 3, 2, 1, go”), so it isn't said again." : "Its name over the click, before the count-in."} />
            {showLeadIn && <Row label={named ? "Click before the name" : "Click before the count-in"} hint={named ? "Bars of click to set the tempo; the song's name comes on the next downbeat (with none, after the first click)." : "Bars of click to set the tempo before counting."}>
              <Segmented
                label={named ? "Bars of click before the song's name" : "Bars of click before the count-in"}
                value={String(set.leadIn)}
                onChange={(v) => save({ leadIn: Number(v) })}
                options={[
                  { value: "0", label: "None" },
                  { value: "1", label: "1 bar" },
                  { value: "2", label: "2 bars" },
                  { value: "4", label: "4 bars" },
                ]}
              />
            </Row>}
            {showAfter && (
              <Row label="Click after the name" hint={songWords ? (set.afterName ? "The name on its own, this much click, then “3, 2, 1, go”." : "None runs the name straight into “in 3, 2, 1, go”; with click after it, the name is said on its own and the count is “3, 2, 1, go”.") : "Bars of click between the song's name and the count-in."}>
                <Segmented
                  label="Bars of click between the song's name and the count-in"
                  value={String(set.afterName)}
                  onChange={(v) => save({ afterName: Number(v) })}
                  options={[
                    { value: "0", label: "None" },
                    { value: "1", label: "1 bar" },
                    { value: "2", label: "2 bars" },
                    { value: "4", label: "4 bars" },
                  ]}
                />
              </Row>
            )}
            <Row label="Count-in" hint={songWords ? "At least this many bars for “3, 2, 1, go”; more when the numbers come every other beat." : "Bars counted out loud, ending on the song's first beat."}>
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
            </Row>
            {set.countIn > 0 && <SwitchRow checked={set.countInVoice} onChange={(countInVoice) => save({ countInVoice })} label="Say the count-in" hint="Spoken over its last bar, the last word on the beat before the song starts." />}
            {set.voice && set.countInVoice && set.countIn > 0 && (
              <Row label="Count-in words" hint={set.countInWords === "song" ? "The song's name, then “in 3, 2, 1, go” on the beats (or, with click after the name, the name, the click, then “3, 2, 1, go”): in place of announcing the song. At a fast tempo the numbers come every other beat (Count pace, under Spoken cues)." : undefined}>
                <Segmented
                  label="Count-in words"
                  value={set.countInWords}
                  onChange={(countInWords: "up" | "down" | "song") => save({ countInWords })}
                  options={[
                    { value: "up", label: "1, 2, 3, 4" },
                    { value: "down", label: "4, 3, 2, 1" },
                    { value: "song", label: "Song in 3, 2, 1, go" },
                  ]}
                />
              </Row>
            )}
            {set.voice && set.countInVoice && set.countIn > 0 && set.countInWords === "song" && showGoGap && (
              <Row label="Beats after “go”" hint="Plain clicks between “go” and the song's first beat, to feel the downbeat coming.">
                <Segmented
                  label="Beats of click between go and the song"
                  value={String(set.countInGap)}
                  onChange={(v: string) => save({ countInGap: +v })}
                  options={[
                    { value: "0", label: "None" },
                    { value: "1", label: "1 beat" },
                    { value: "2", label: "2 beats" },
                    { value: "3", label: "3 beats" },
                  ]}
                />
              </Row>
            )}
            <MoreInFull hidden={(showLeadIn ? 0 : 1) + (named && !showAfter ? 1 : 0) + (set.voice && set.countInVoice && set.countIn > 0 && set.countInWords === "song" && !showGoGap ? 1 : 0)} onShow={more.show} />
          </Panel>

          <Panel title="Spoken cues" description="Change the words or add cues of your own on a section's Timing tab. To hear them as you work, switch on the metronome on the Songs page.">
            <SwitchRow checked={set.voice} onChange={(voice) => save({ voice })} label="Say each section's name" hint="Before each section, its name, then a count into it." />
            {set.voice && showStyle && (
              <Row label="Counting into a change" hint={countHint}>
                <Dropdown label="How the voice counts into a change" value={set.countStyle} onChange={(countStyle: CountStyle) => save({ countStyle })} options={COUNT_STYLES.map((c) => ({ value: c.id, label: c.label }))} />
              </Row>
            )}
            {set.voice && set.countStyle !== "bar" && set.countStyle !== "off" && (
              <Row label="Beats after the count" hint={`Plain clicks between “${set.countStyle === "ready-go" ? "go" : "1"}” and the change, to feel your way in instead of jumping.`}>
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
              </Row>
            )}
            {set.voice && showPace && (set.countStyle === "numbers" || set.countStyle === "in" || (set.countInVoice && set.countInWords === "song")) && (
              <Row label="Count pace" hint="Every other beat gives each number time to be said in full at a fast tempo. Auto counts every other beat only when a number takes longer to say than a beat lasts.">
                <Segmented
                  label="How fast the numbers of a countdown come"
                  value={set.countPace}
                  onChange={(countPace: "auto" | "beat" | "two") => save({ countPace })}
                  options={[
                    { value: "auto", label: "Auto" },
                    { value: "beat", label: "Every beat" },
                    { value: "two", label: "Every other beat" },
                  ]}
                />
              </Row>
            )}
            <MoreInFull hidden={set.voice ? (showStyle ? 0 : 1) + (!showPace && (set.countStyle === "numbers" || set.countStyle === "in" || (set.countInVoice && set.countInWords === "song")) ? 1 : 0) : 0} onShow={more.show} />
          </Panel>
          <OffGridNotice store={store} songs={songs} />
          <ClickListen songs={songs} settings={set} />
          {set.voice && <VoiceLibrary songs={songs} settings={set} />}
        </>
      )}
    </PageSection>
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
  const titles = [...new Set(odd.map((o) => o.song.title || "Untitled song"))].join(", ");
  return (
    <Panel title="Section lengths" description="With a click, the band plays exactly at each song's tempo, so each section needs to be the bars you actually play.">
      <Row
        className="prow-warn"
        label={
          <>
            <Icon name="alert" size={15} /> {odd.length} {odd.length === 1 ? "section isn't" : "sections aren't"} a whole number of bars
          </>
        }
        hint={`In ${titles}. Like ${example.song.title || "Untitled song"}'s ${example.s.name}, at ${Math.round(example.s.bars * 100) / 100} bars: probably marked on a recording that wasn't played to a click. Set each to the bars you play on its Timing tab, or round them all as a start (Undo puts them back).`}
      >
        <button type="button" className="ghost" onClick={round} title="Each of these sections to its nearest whole bar. Undo puts them back.">
          Round to whole bars
        </button>
      </Row>
    </Panel>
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
    <Panel title="Listen" description="Hear a song's click track from the top, as QLC+ will play it.">
      <Row label="Song">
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
      </Row>
      {current && (
        <Row stack hint={current.missing.length > 0 ? `A chime marks where a phrase has no recording yet: ${current.missing.map((m) => `“${m}”`).join(", ")}.` : undefined}>
          <audio className="click-audio" controls autoPlay src={current.url} />
        </Row>
      )}
    </Panel>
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
    <Panel
      className="voice-library"
      collapsible
      defaultOpen={false}
      title="Voice recordings"
      description={`Each phrase is recorded once and used wherever it's said, in every song. ${phrases.length - missing.length} of ${phrases.length} recorded.`}
      actions={
        <>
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
          <button type="button" className="ghost small" onClick={() => pick.current?.click()} title="Sound files named for their phrase: Chorus.wav, 3.wav">
            <Icon name="upload" size={14} /> Add voice files
          </button>
        </>
      }
      footer={note ?? undefined}
    >
      {[
        { title: "The count", list: phrases.filter((p) => COUNT_WORDS.test(p.key)) },
        { title: "Songs", list: phrases.filter((p) => titles.has(p.key) && !COUNT_WORDS.test(p.key)) },
        { title: "Cues", list: phrases.filter((p) => !COUNT_WORDS.test(p.key) && !titles.has(p.key)) },
      ]
        .filter((g) => g.list.length)
        .map((g) => (
          <Fragment key={g.title}>
            <div className="prow-sub">{g.title}</div>
            {g.list.map((p) => {
              const c = clips.get(p.key);
              const taking = take?.key === p.key;
              return (
                <Row
                  key={p.key}
                  className={`voice-row${c ? " has" : ""}${taking ? " taking" : ""}`}
                  label={
                    <>
                      <span className="voice-dot" aria-hidden="true" />
                      {p.text}
                    </>
                  }
                  hint={taking ? "Recording… say it now" : c ? `${(clipMs(c) / 1000).toFixed(1)} s` : "Not recorded"}
                >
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
                </Row>
              );
            })}
          </Fragment>
        ))}
      {missing.length > 0 && (
        <Row stack>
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
        </Row>
      )}
    </Panel>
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

