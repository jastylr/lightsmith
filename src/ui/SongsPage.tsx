import { createPortal } from "react-dom";
import { createContext, forwardRef, startTransition, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import {
  COLORS,
  LIBRARY,
  mainColor,
  musicalPosition,
  newStop,
  canFade,
  isWhole,
  entryFadeMs,
  effectOf,
  splitStops,
  splitCallouts,
  sectionCueText,
  sectionName,
  cuePreview,
  clickSettings,
  type ClickSettings,
  type Callout,
  restOf,
  STOP_STYLES,
  stopLabel,
  stopsOf,
  type SectionStop,
  type StopStyle,
  STROBE_RATES,
  LOOK_COLOR,
  strobeRateOf,
  COLOR_CHANGES,
  EFFECTS,
  ENERGY,
  MOODS,
  MOVEMENTS,
  PATTERNS,
  SECTION_TYPES,
  SONG_TEMPLATES,
  templateSections,
  SPREADS,
  moodById,
  newId,
  newSection,
  patternById,
  sectionMs,
  sequenceMs,
  fadeInMs,
  sectionJump,
  barsForLength,
  barsToStartAt,
  sectionStartBar,
  type Snap,
  clampOffset,
  recordingMs,
  timelineMs,
  applyLook,
  matchingLook,
  copyLook,
  copiedStops,
  moverTiming,
  COLOR_JOBS,
  jobPalette,
  switchesColors,
  openGobo,
  strobeRange,
  type BeamSettings,
  type ColorChange,
  type FixtureProfile,
  type Rig,
  type LookPreset,
  type MoverShape,
  EFX_MAX,
  DEFAULT_PAN_RANGE,
  DEFAULT_TILT_RANGE,
  emptyShowControl,
  triggerFor,
  type ShowControl,
  UPRIGHT_TILT,
  aimOf,
  type Sequence,
  type StrobeSpeed,
  type Workspace,
  isBlackout,
  lengthLabel,
  sectionTypeById,
  sectionsFromTemplate,
  chaserFit,
  formatDuration,
  effectTargets,
  MATRIX_EFFECTS,
  stageOrder,
  focusLights,
  patternTargets,
  colorById,
  energyOf,
  colorLayoutOf,
  lightLevels,
  type ColorJob,
  type ColorTarget,
  type Side,
  type EffectId,
  type Focus,
  type MoverSpread,
  type Section,
  type Song,
  type Transition,
  stopsInTimeOrder,
  stopsPastEnd,
  isFade,
  bringStopsIn,
} from "../core";
import { AddColor, cssColor, MAX_COLORS, PaletteEditor } from "./ColorPicker";
import { makePosition, PositionEditor, unusedSuggestions } from "./PositionsCard";
import { EventChaser, SequencesCard } from "./Sequences";
import { MotionTrace } from "./MotionTrace";
import { atLeast, MoreInFull, useLevel, useReveal, type Level } from "./level";
import { CopyLook, PresetBar } from "./PresetBar";
import { TriggerField, triggerText } from "./TriggerField";

/**
 * Restarting the preview: `skip` starts sequences at once; `at` starts the
 * animations that many seconds into `section` (playing the song from the middle).
 */
const reduceMotionPref = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

type Replay = { n: number; skip: boolean; at?: number; section?: string };
import { ActionMenu, ChoiceCards, Dropdown, PeekPop, DurationInput, EnergyMeter, Field, NumberInput, OnOff, Panel, Row, Segmented, SwitchRow, TapTempo, Toggle, useDismiss, type Option } from "./controls";
import { Icon, type IconName } from "./icons";
import { askConfirm } from "./ConfirmDialog";
import { IndividualLights } from "./IndividualLights";
import { describeLights, LightPicker, type Light } from "./LightPicker";
import { ExtraChannelsEditor } from "./ExtraChannels";
import { SectionGear } from "./Gear";
import { CoachPanel, VariationsDialog } from "./Coach";
import { SongBuilder, type BuilderResult } from "./SongBuilder";
import { changedSections, sendCommand, useCommands } from "./commands";
import { toast } from "./Toast";
import { LookLibraryDialog } from "./LookLibrary";
import { PreviewWindow } from "./PreviewWindow";
import { RecordingControls, WaveLane, type WaveSize } from "./Recording";
import { MiniTransport, songSignature, TransportBar } from "./Transport";
import { savedRecordingVolume, saveRecordingVolume, loadAudioFile, SongPlayer, useSongAudio, type AudioTrack } from "./songAudio";
import { metronomeSamples, useVoiceClips, VOICE_RATE } from "./voice";
import { PlayheadContext, SongSectionsContext, StagePreview } from "./StagePreview";
import type { Store } from "./store";
import { moveItem, useSortable } from "./useSortable";

/** The click track's settings, for the sections' and events' spoken cues (shown while it's on). */
const ClickContext = createContext<Partial<ClickSettings> | undefined>(undefined);

const fmt = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const paletteOf = (s: Section) => (s.colors.length ? s.colors : moodById(s.mood).colors).map(cssColor);
const cssVars = (v: Record<string, string>) => v as CSSProperties;
/** Start and end of a drag, so the whole drag is one undo step. */
type Gesture = { begin: () => void; end: () => void };

const PATTERN_GROUP: Record<string, string> = {
  solid: "Steady",
  drift: "Moving",
  slowWaves: "Moving",
  waves: "Moving",
  stripes: "Moving",
  sineWave: "Moving",
  fillUp: "Moving",
  fillCenter: "Moving",
  circles: "Moving",
  alternate: "Moving",
  marquee: "Moving",
  sparkle: "Atmosphere",
  rainfall: "Atmosphere",
  drizzle: "Atmosphere",
  snow: "Atmosphere",
  bubbles: "Atmosphere",
  starfield: "Atmosphere",
  balls: "Party",
  plasma: "Party",
  fireworks: "Party",
  rainbow: "Party",
  strobe: "Party",
};
const EFFECT_ICON: Record<EffectId, IconName> = { lightning: "bolt", blinder: "sun", beatPulse: "pulse", sparkle: "sparkle", strobe: "strobe" };

export function SongsPage({ store, songId, setSongId, onNext }: { store: Store; songId: string; setSongId: (id: string) => void; onNext: () => void }) {
  const songs = store.project.songs;
  const song = songs.find((s) => s.id === songId) ?? songs[0];
  const playheadAt = useRef({ current: 0, playing: false }).current;
  // The section you were on (remembered across a refresh), else the first.
  const [selected, setSelected] = useState<string | null>(() => {
    const last = remembered(SECTION_KEY, "");
    return song?.sections.some((x) => x.id === last) ? last : (song?.sections[0]?.id ?? null);
  });
  useEffect(() => {
    if (selected) remember(SECTION_KEY, selected);
  }, [selected]);
  // While the song plays, the section under the playhead. The settings follow it
  // ("Follow the music"), switched as a low-priority update that React can
  // interrupt, so rebuilding the panel doesn't stall the playback; clicking another
  // block while it plays pins the settings to that block until you follow again or stop.
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [countingIn, setCountingIn] = useState(false);
  const playingRef = useRef<string | null>(null);
  // While the preview fills the screen, the section being edited can't change: the
  // settings panel would be rebuilt, preview and all, and that ends full screen. So the
  // timeline's choices (stopping, jumping between sections) only move what the preview
  // shows, and the section is selected once you leave full screen.
  const [stageId, setStageId] = useState<string | null>(null);
  const stageRef = useRef<string | null>(null);
  stageRef.current = stageId;
  const choose = (id: string) => {
    if (document.fullscreenElement) setStageId(id);
    else setSelected(id);
    // Picking a block while the song plays: the settings stay on it (another block), or follow again (the playing one).
    if (playingRef.current) setPinned(id !== playingRef.current);
  };
  useEffect(() => {
    const onChange = () => {
      if (document.fullscreenElement) return;
      const id = playingRef.current ?? stageRef.current;
      if (stageRef.current) setStageId(null);
      if (id && !playingRef.current) setSelected(id);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const [followPlay, setFollowPlayState] = useState(() => remembered(FOLLOW_KEY, "1") !== "0");
  const setFollowPlay = (on: boolean) => {
    setFollowPlayState(on);
    remember(FOLLOW_KEY, on ? "1" : "0");
    if (on) {
      setPinned(false);
      if (playingRef.current) startTransition(() => setSelected(playingRef.current));
    }
  };
  const [pinned, setPinned] = useState(false);
  const following = followPlay && !pinned;
  const followingRef = useRef(following);
  followingRef.current = following;
  // Hands on a control (dragging a slider, typing a value): the settings wait to switch until
  // you let go, so a change never lands on the section that just started.
  const busy = useRef(false);
  const owed = useRef<string | null>(null);
  const follow = (id: string) => {
    if (busy.current || (document.activeElement instanceof HTMLElement && document.activeElement.matches("input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, [contenteditable]"))) {
      owed.current = id;
      return;
    }
    owed.current = null;
    startTransition(() => setSelected(id));
  };
  useEffect(() => {
    const down = () => (busy.current = true);
    const up = () => {
      busy.current = false;
      const id = owed.current;
      if (id && followingRef.current && playingRef.current === id) setTimeout(() => follow(id), 0);
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    document.addEventListener("focusout", up, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
      document.removeEventListener("focusout", up, true);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onPlaying = (id: string | null) => {
    // Stopping selects the section you stopped in, unless you'd pinned the settings to another.
    if (id === null && playingRef.current && followingRef.current) choose(playingRef.current);
    if (id === null) setPinned(false);
    else if (followingRef.current && !document.fullscreenElement) follow(id);
    playingRef.current = id;
    setPlayingId(id);
  };
  const [popped, setPopped] = useState(false);
  const [pview, setPviewState] = useState<PreviewView>(rememberedView);
  const setPview = (v: PreviewView) => {
    setPviewState(v);
    rememberView(v);
  };
  // Which sections use each chaser, across every song: for "shared with" notes.
  const chaserUses = useMemo(() => {
    const m = new Map<string, { song: string; section: string; sectionId: string }[]>();
    for (const sg of store.project.songs) for (const x of sg.sections) for (const u of x.sequences ?? []) m.set(u.id, [...(m.get(u.id) ?? []), { song: sg.title || "Untitled song", section: x.name, sectionId: x.id }]);
    return m;
  }, [store.project.songs]);
  const fixtureNames = useMemo(() => new Map((store.showFile?.fixtures ?? []).map((f) => [f.id, f.name])), [store.showFile]);
  // Replaying the preview restarts its animations; "skip" starts sequences at once.
  const [replay, setReplay] = useState<Replay>({ n: 0, skip: false });
  // The song's recording: kept in the browser, played with the lights.
  // Muted or not is remembered in this browser, for every song, like the volume.
  const [muted, setMutedNow] = useState(() => remembered(MUTE_KEY, "0") === "1");
  const setMuted = (v: boolean) => {
    setMutedNow(v);
    remember(MUTE_KEY, v ? "1" : "0");
  };
  // The recording's volume in the app, remembered in this browser (the computer's own volume on top).
  const [volume, setVolumeNow] = useState(savedRecordingVolume);
  const setVolume = (v: number) => {
    setVolumeNow(v);
    saveRecordingVolume(v);
  };
  const [audioVersion, setAudioVersion] = useState(0);
  const track = useSongAudio(song?.audio, muted, audioVersion, volume);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const filePick = useRef<HTMLInputElement>(null);
  // Where the timeline puts its transport: above it, beside the song's tempo.
  const [transportSlot, setTransportSlot] = useState<HTMLDivElement | null>(null);
  // A second place for the transport: floating over the preview when it fills the screen.
  const [stageTransportSlot, setStageTransportSlot] = useState<HTMLDivElement | null>(null);
  const [pinTransportSlot, setPinTransportSlot] = useState<HTMLDivElement | null>(null);
  // The section whose variations are open, if any.
  const [variationsFor, setVariationsFor] = useState<string | null>(null);
  // The section the look library is open for, if any.
  const [libraryFor, setLibraryFor] = useState<string | null>(null);
  // The Song Builder, when it's open.
  const [building, setBuilding] = useState(false);
  const anotherNext = useRef(false);
  // Nothing changes until "Make the song" at the end (and Undo brings the old sections back), so no need to ask first.
  const openBuilder = () => {
    if (song) setBuilding(true);
  };
  useCommands((c) => {
    if (c.type === "select-section") setSelected(c.id);
    else if (c.type === "open-builder") void openBuilder();
    else if (c.type === "open-library" && selected) setLibraryFor(selected);
    else if (c.type === "open-variations" && selected && !isBlackout(song?.sections.find((x) => x.id === selected) ?? ({} as Section))) setVariationsFor(selected);
  });
  const finishBuilder = async ({ patch, recording: file, offsetMs, cueing, bandColors, another }: BuilderResult) => {
    if (!song) return;
    // The band's colors and how the show is cued are the project's, not just this song's.
    store.setBandColors(bandColors);
    if (cueing && cueing !== (store.project.control?.cueing ?? "jump")) store.setControl({ ...(store.project.control ?? emptyShowControl()), cueing });
    // The next song goes straight into the builder once this one closes (it starts from this song's style).
    anotherNext.current = another;
    // The builder asks where the song starts in the recording (a count-in to skip).
    let audio: Song["audio"] = song.audio && offsetMs !== undefined ? { ...song.audio, offsetMs } : undefined;
    if (file) {
      try {
        const a = await loadAudioFile(file);
        audio = { key: a.key, name: a.name, durationMs: a.durationMs, offsetMs: offsetMs ?? 0 };
      } catch (err) {
        setAudioError(err instanceof Error ? err.message : "That file couldn't be read.");
      }
    }
    store.updateSong({ ...song, ...patch, ...(audio ? { audio } : {}) });
    if (audio) setAudioVersion((v) => v + 1);
    setSelected(patch.sections[0]?.id ?? null);
    sendCommand({ type: "flash", ids: patch.sections.map((x) => x.id) });
    toast(`Made ${patch.title}: ${patch.sections.length} sections`);
  };
  // The section list beside the editor: the timeline has every section too, so it's optional.
  const [showList, setShowListState] = useState<boolean>(() => remembered(LIST_KEY, "0") === "1");
  const setShowList = (on: boolean) => {
    setShowListState(on);
    remember(LIST_KEY, on ? "1" : "0");
  };
  useEffect(() => setAudioError(null), [song?.id]);

  useEffect(() => {
    if (song && !song.sections.some((s) => s.id === selected)) setSelected(song.sections[0]?.id ?? null);
  }, [song, selected]);

  if (!song) {
    return (
      <section className="page">
        <header className="page-head">
          <h1>Songs</h1>
        </header>
        <div className="empty">
          <p>No songs yet. Add one and give it some light.</p>
          <button className="primary" onClick={() => setSongId(store.addSong())}>
            <Icon name="plus" /> Add a song
          </button>
        </div>
      </section>
    );
  }

  const set = (patch: Partial<Song>) => store.updateSong({ ...song, ...patch });
  const gesture: Gesture = { begin: store.beginGesture, end: store.endGesture };
  /** The song's tempo: sections at the old song tempo follow it; ones with their own keep theirs. */
  const setTempo = (bpm: number) => set({ bpm, sections: song.sections.map((s) => (s.bpm === song.bpm ? { ...s, bpm } : s)) });
  /** The song's time signature: sections in the old one change; ones with their own keep theirs. */
  const setSignature = (beatsPerBar: number) => {
    const was = songSignature(song.sections);
    set({ sections: song.sections.map((s) => (s.beatsPerBar === was ? { ...s, beatsPerBar } : s)) });
  };
  // Events are kept in the order they happen, so their numbers read left to right on the timeline.
  const setSection = (id: string, patch: Partial<Section>) => set({ sections: song.sections.map((s) => (s.id === id ? { ...s, ...patch, ...(patch.stops ? { stops: stopsInTimeOrder(patch.stops) } : {}) } : s)) });
  const move = (from: number, to: number) => set({ sections: moveItem(song.sections, from, to) });
  /**
   * A new section where it was asked for: before or after the selected section, or at the
   * end (before a closing blackout, which stays last). It takes its neighbor's tempo and
   * time signature, so it fits a song that changes tempo.
   */
  const insert = (make: (bpm: number, at: number) => Section, where: AddPlace = "end") => {
    const all = song.sections;
    const sel = all.findIndex((x) => x.id === selected);
    const lastDark = all.length > 1 && isBlackout(all.at(-1)!) ? all.length - 1 : all.length;
    let at = where === "before" && sel >= 0 ? sel : where === "after" && sel >= 0 ? sel + 1 : lastDark;
    // Nothing but another blackout goes after the song's closing blackout.
    if (at > lastDark && !isBlackout(newSection(typeOfNext.current, song.bpm))) at = lastDark;
    const fresh = make(song.bpm, at);
    const near = all[Math.max(0, at - 1)] ?? all[at];
    const s: Section = near && !isBlackout(near) ? { ...fresh, bpm: near.bpm, beatsPerBar: near.beatsPerBar } : fresh;
    set({ sections: [...all.slice(0, at), s, ...all.slice(at)] });
    setSelected(s.id);
  };
  const typeOfNext = useRef("custom");
  // A plain new section matches the song: another section of its kind, else the song's Song
  // Builder style, else its stock look in the colors of the section before it.
  const add = (type: string, where?: AddPlace, match = true) => {
    typeOfNext.current = type;
    let said = "";
    insert((bpm, at) => {
      const s = newSection(type, bpm);
      const m = match && song.sections.length ? matchingLook(song, type, at, { hasMovers: store.project.rig.fixtures.some((f) => f.role === "mover") }) : null;
      if (!m) return s;
      said = m.from;
      return applyLook(s, { id: "", name: "", type, look: m.look });
    }, where);
    if (said) toast(`Added ${sectionTypeById(type).label}, with ${said}`);
  };
  const addFromPreset = (p: LookPreset, where?: AddPlace) => {
    typeOfNext.current = p.type;
    insert((bpm) => applyLook(newSection(p.type, bpm), p), where);
  };
  const duplicate = (s: Section) => {
    const i = song.sections.findIndex((x) => x.id === s.id);
    // A copy doesn't take the section's own MIDI trigger: two sections can't answer one pad.
    const copy: Section = { ...s, id: newId("sec"), name: `${s.name} copy`, effects: { ...s.effects }, colors: [...s.colors], trigger: undefined };
    set({ sections: [...song.sections.slice(0, i + 1), copy, ...song.sections.slice(i + 1)] });
    setSelected(copy.id);
  };
  /**
   * Split a section into two linked halves: the same look, the first going
   * straight into the second, so the cue that started the whole section
   * still plays both. Chasers and lightning stay with the first half, since
   * they're timed from the start; the second half can then get its own look.
   */
  const splitInto = (s: Section, firstBars: number) => {
    const i = song.sections.findIndex((x) => x.id === s.id);
    const base = s.name.replace(/ \(1 of 2\)$/, "");
    // Each half keeps the events in its own part (one running across the cut carries on into the second).
    const [firstStops, secondStops] = splitStops(s.stops, firstBars * s.beatsPerBar);
    const [firstCalls, secondCalls] = splitCallouts(s.callouts, firstBars * s.beatsPerBar);
    const first: Section = { ...s, bars: firstBars, name: `${base} (1 of 2)`, autoAdvance: true, stops: firstStops, callouts: firstCalls };
    // The second part carries straight on, so the click track says nothing as it starts.
    const second: Section = { ...s, id: newId("sec"), bars: s.bars - firstBars, name: `${base} (2 of 2)`, trigger: undefined, sequences: [], effects: { ...s.effects, lightning: false }, colors: [...s.colors], transition: "snap", autoAdvance: s.autoAdvance, stops: secondStops, callouts: secondCalls, cue: { ...s.cue, text: "" } };
    set({ sections: [...song.sections.slice(0, i), first, second, ...song.sections.slice(i + 1)] });
    setSelected(second.id);
  };
  // Halves on a bar line, so neither part ends partway through a bar (which would put two
  // downbeats in a row on the click track); a section of under two whole bars halves exactly.
  const half = (s: Section) => (Number.isInteger(s.bars) && s.bars >= 2 ? Math.floor(s.bars / 2) : s.bars / 2);
  const split = (s: Section) => splitInto(s, half(s));
  /**
   * Split a section into two separate sections, each waiting for its own cue: like a duplicate
   * cut in half, with each part keeping the events and click-track callouts in its own half.
   * The second doesn't take the first's own MIDI trigger (two sections can't answer one pad).
   */
  const splitSeparate = (s: Section) => {
    const i = song.sections.findIndex((x) => x.id === s.id);
    const cut = half(s);
    const [firstStops, secondStops] = splitStops(s.stops, cut * s.beatsPerBar);
    const [firstCalls, secondCalls] = splitCallouts(s.callouts, cut * s.beatsPerBar);
    const base = s.name.replace(/ \((?:1 of 2|1)\)$/, "");
    const first: Section = { ...s, bars: cut, name: `${base} (1)`, autoAdvance: false, stops: firstStops, callouts: firstCalls };
    const second: Section = { ...s, id: newId("sec"), bars: s.bars - cut, name: `${base} (2)`, trigger: undefined, effects: { ...s.effects }, colors: [...s.colors], stops: secondStops, callouts: secondCalls };
    set({ sections: [...song.sections.slice(0, i), first, second, ...song.sections.slice(i + 1)] });
    setSelected(second.id);
  };
  /** Split on the beat nearest the playhead, which has to be inside the section. */
  const splitAtPlayhead = (s: Section) => {
    const i = song.sections.findIndex((x) => x.id === s.id);
    const start = song.sections.slice(0, i).reduce((t, x) => t + sectionMs(x), 0);
    const exact = (playheadAt.current - start) / (60000 / s.bpm);
    const total = s.bars * s.beatsPerBar;
    // On the nearest bar line, so both parts are whole bars (a part ending mid-bar puts two
    // downbeats in a row on the click track); on the nearest beat only if that bar line is an end.
    const bar = Math.round(exact / s.beatsPerBar) * s.beatsPerBar;
    const beats = bar > 0 && bar < total ? bar : Math.round(exact);
    if (beats <= 0 || beats >= total) {
      toast(`Put the playhead inside ${s.name} (not right at its start or end) to split it there.`);
      return;
    }
    splitInto(s, beats / s.beatsPerBar);
  };
  /** Copy a section's individual light settings to every section of its type, or the whole song. */
  const copyLights = (from: Section, scope: "type" | "song") => {
    const own = from.lights ?? {};
    set({
      sections: song.sections.map((x) =>
        x.id === from.id || (scope === "type" && x.type !== from.type) || isBlackout(x)
          ? x
          : { ...x, lights: { ...(x.lights ?? {}), ...Object.fromEntries(Object.entries(own).map(([k, v]) => [k, { ...v }])) } },
      ),
    });
  };

  /** Delete a section after asking, then select its neighbour. */
  const remove = async (s: Section) => {
    const ok = await askConfirm({
      title: "Delete this section?",
      message: (
        <>
          <strong>{s.name}</strong> ({lengthLabel(s)}) will be removed from <strong>{song.title || "this song"}</strong>. You can bring it back with Undo.
        </>
      ),
      confirmLabel: "Delete section",
      danger: true,
    });
    if (!ok) return;
    const i = song.sections.findIndex((x) => x.id === s.id);
    const rest = song.sections.filter((x) => x.id !== s.id);
    set({ sections: rest });
    setSelected(rest[Math.min(i, rest.length - 1)]?.id ?? null);
    toast(`Deleted ${s.name}`);
  };

  /** Read a sound file into the song. Loading a different file than the one the project names asks first. */
  const attachAudio = async (file: File) => {
    setAudioError(null);
    setAudioBusy(true);
    try {
      const a = await loadAudioFile(file);
      const was = song.audio;
      if (was && was.key !== a.key && track.status === "missing") {
        const ok = await askConfirm({
          title: "Use a different recording?",
          message: (
            <>
              This song was laid out against <strong>{was.name}</strong> ({fmt(was.durationMs)}). <strong>{file.name}</strong> ({fmt(a.durationMs)}) isn't the same file, so the sections may not line up with it. Where the recording starts on the timeline is kept.
            </>
          ),
          confirmLabel: "Use this file",
        });
        if (!ok) return;
      }
      set({ audio: { key: a.key, name: a.name, durationMs: a.durationMs, offsetMs: clampOffset(was?.offsetMs ?? 0, a) } });
      setAudioVersion((v) => v + 1);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : "That file couldn't be read.");
    } finally {
      setAudioBusy(false);
    }
  };
  const setOffset = (offsetMs: number) => song.audio && set({ audio: { ...song.audio, offsetMs } });

  const names = new Map(store.fixtures.map((f) => [f.id, f.name]));
  const lights: Light[] = store.project.rig.fixtures
    .filter((f) => f.role !== "ignore" && store.profiles.has(f.fixtureId))
    .sort(stageOrder)
    .map((f) => ({ id: f.fixtureId, name: names.get(f.fixtureId) ?? `Fixture ${f.fixtureId}`, role: f.role, hasRgb: store.profiles.get(f.fixtureId)!.hasRgb, pos: f.pos ?? { x: 0.5, y: 0.5 } }));
  const current = song.sections.find((s) => s.id === selected);

  return (
    <ClickContext.Provider value={store.project.click}>
    <SongSectionsContext.Provider value={song.sections}>
    <CountInContext.Provider value={countingIn}>
    <PlayheadContext.Provider value={playheadAt}>
    <section className="page songs">
      <header className="song-head">
        <div className="song-line">
          {/* The title is typed in place; the arrow beside it switches songs (the same list as the sidebar's). */}
          <div className="song-name">
            {/* The hidden copy of the title sizes the box to the text. */}
            <span className="song-title-wrap" data-value={song.title || "Song title"}>
              <input className="song-title" aria-label="Song title" value={song.title} onChange={(e) => set({ title: e.target.value })} placeholder="Song title" size={1} />
            </span>
            {songs.length > 1 && (
              <Dropdown
                arrowOnly
                label="Switch to another song"
                value={song.id}
                options={songs.map((s) => ({ value: s.id, label: s.title || "Untitled song", description: songLength(s) }))}
                onChange={setSongId}
                className="song-switch"
              />
            )}
          </div>
          <div className="song-actions">
            <button type="button" className="icon-button" onClick={() => setSongId(store.addSong())} aria-label="Add a song" title="Add a song">
              <Icon name="plus" size={17} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                const id = store.duplicateSong(song.id);
                if (!id) return;
                setSongId(id);
                toast(`Made a copy of “${song.title || "Untitled song"}” to rework. It's left out of your sets until you tick it on the Export page.`);
              }}
              aria-label={`Duplicate the song "${song.title || "Untitled song"}"`}
              title="Duplicate this song: a copy with every section, look and event, to rework while the original stays as it is"
            >
              <Icon name="copy" size={16} />
            </button>
            <button
              type="button"
              className="icon-button danger"
              aria-label={`Delete the song "${song.title || "Untitled song"}"`}
              title="Delete this song"
              onClick={async () => {
                const ok = await askConfirm({
                  title: "Delete this song?",
                  message: (
                    <>
                      <strong>{song.title || "Untitled song"}</strong> and its {song.sections.length} {song.sections.length === 1 ? "section" : "sections"} will be removed. You can bring it back with Undo.
                    </>
                  ),
                  confirmLabel: "Delete song",
                  danger: true,
                });
                if (ok) {
                  const next = songs.find((s) => s.id !== song.id);
                  store.deleteSong(song.id);
                  setSongId(next?.id ?? "");
                }
              }}
            >
              <Icon name="trash" size={16} />
            </button>
            <button type="button" className="primary small guide-open" onClick={() => void openBuilder()} title="Answer a few questions and the Song Builder lays out the whole song">
              <Icon name="sparkle" size={15} /> Song Builder
            </button>
          </div>
          {/* The transport sits here, drawn by the timeline (or, before a song has sections, by the page). */}
          <div className="transport-slot" ref={setTransportSlot}>
            {song.sections.length === 0 && <TransportBar sections={[]} songBpm={song.bpm} posMs={0} totalMs={0} playing={false} onPlay={() => undefined} onSeek={() => undefined} onTempo={setTempo} onSignature={setSignature} />}
          </div>
        </div>
      </header>

      {song.sections.length === 0 ? (
        <SongStarter
          onBuild={() => void openBuilder()}
          onAdd={add}
          onTemplate={(id) => {
            const sections = sectionsFromTemplate(id, song.bpm);
            set({ sections });
            setSelected(sections[0]?.id ?? null);
          }}
        />
      ) : (
        <>
          <input
            ref={filePick}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void attachAudio(f);
            }}
          />
          <Timeline
            transportSlot={transportSlot}
            stageTransportSlot={stageTransportSlot}
            pinTransportSlot={pinTransportSlot}
            onEnergy={(id, energy) => setSection(id, { energy })}
            onStops={(id, stops) => setSection(id, { stops })}
            tools={
              <button type="button" className={showList ? "ghost small list-toggle on" : "ghost small list-toggle"} aria-pressed={showList} onClick={() => setShowList(!showList)} title={showList ? "Hide the section list beside the editor" : "Show the sections as a list beside the editor"}>
                <Icon name="list" size={15} /> Section list
              </button>
            }
            onTempo={setTempo}
            onSignature={setSignature}
            audioTrack={track}
            onOffset={setOffset}
            onPickAudio={() => filePick.current?.click()}
            onDropAudio={(f) => void attachAudio(f)}
            recording={(ctx) => <RecordingControls {...ctx} audio={song.audio} track={track} muted={muted} onMute={setMuted} volume={volume} onVolume={setVolume} onPick={() => filePick.current?.click()} onOffset={setOffset} onRemove={() => set({ audio: undefined })} busy={audioBusy} error={audioError} />}
            sequences={store.project.sequences ?? []}
            song={song} selected={stageId ?? (playingId && following ? playingId : selected)} playingSection={playingId} onSelect={choose} onPlaying={onPlaying} onCountIn={setCountingIn} onPlayFrom={(section, at) => setReplay((r) => ({ n: r.n + 1, skip: false, at, section }))} onMove={move} onResize={(id, bars) => setSection(id, { bars })} onLink={(id, on) => setSection(id, { autoAdvance: on })} onDelete={remove} addButton={<AddSectionMenu onAdd={add} presets={store.project.presets ?? []} onAddPreset={addFromPreset} selected={song.sections.find((x) => x.id === selected)} closing={song.sections.length > 1 && isBlackout(song.sections.at(-1)!) ? song.sections.at(-1) : undefined} />} gesture={gesture} />
          <div className={showList ? "songs-body with-list" : "songs-body"}>
            {showList && (
              <div className="cue-panel">
                <div className="cue-panel-head">
                  <h2>Sections</h2>
                  <button type="button" className="ghost small icon-only" onClick={() => setShowList(false)} aria-label="Hide the section list" title="Hide the list (the timeline above has every section too)">
                    <Icon name="chevronLeft" size={15} />
                  </button>
                </div>
                <CueList song={song} selected={selected} onSelect={setSelected} onMove={move} onDuplicate={duplicate} onSplit={split} onDelete={remove} gesture={gesture} />
              </div>
            )}
            {current && playingId && (
              <div className={following ? "follow-bar" : "follow-bar pinned"} role="status">
                {following ? (
                  <span>
                    <Icon name="play" size={12} /> The settings follow the music: you're editing <strong>{current.name}</strong> as it plays.
                  </span>
                ) : (
                  <span>
                    <Icon name="edit" size={12} /> Editing <strong>{current.name}</strong> while <strong>{song.sections.find((x) => x.id === playingId)?.name}</strong> plays.
                  </span>
                )}
                {following ? (
                  <button type="button" className="link" onClick={() => setFollowPlay(false)} title="Keep the settings on the section you're editing; the timeline still shows what's playing">
                    Stay on {current.name}
                  </button>
                ) : (
                  <button type="button" className="link" onClick={() => setFollowPlay(true)} title="Show the settings of whichever section is playing">
                    Follow the music
                  </button>
                )}
              </div>
            )}
            {current && (
              <LookEditor
                key={current.id}
                pinTransportRef={setPinTransportSlot}
                coach={<CoachPanel song={song} context={{ hasMovers: store.project.rig.fixtures.some((f) => f.role === "mover"), rig: store.project.rig, control: store.project.control, click: store.project.click }} onSong={(next) => {
                  const ids = changedSections(song.sections, next.sections);
                  set({ sections: next.sections });
                  sendCommand({ type: "flash", ids });
                }} onSelect={setSelected} onVariations={setVariationsFor} />}
                onVariations={() => setVariationsFor(current.id)}
                onLibrary={() => setLibraryFor(current.id)}
                sectionActions={
                  <SectionMenu
                    name={current.name}
                    items={[
                      { label: "Split into two linked halves", hint: "Same look, one cue plays both", icon: "split", onPick: () => split(current) },
                      { label: "Split at the playhead", hint: "Two linked parts, cut on the bar line nearest the playhead", icon: "split", onPick: () => splitAtPlayhead(current) },
                      { label: "Split into two sections", hint: "Same look, each half waits for its own cue", icon: "split", onPick: () => splitSeparate(current) },
                      { label: "Duplicate", hint: "Add a copy after this section", icon: "copy", onPick: () => duplicate(current) },
                      { label: "Delete", hint: "Undo brings it back", icon: "trash", danger: true, onPick: () => remove(current) },
                    ]}
                  />
                }
                stageTransportRef={setStageTransportSlot} others={song.sections.filter((x) => x.id !== current.id && !isBlackout(x))} onCopyLookTo={(ids, withStops) => {
                  set({ sections: song.sections.map((x) => (ids.includes(x.id) ? (withStops ? { ...copyLook(current, x), stops: copiedStops(current, x) } : copyLook(current, x)) : x)) });
                  sendCommand({ type: "flash", ids });
                  toast(`Copied the look${withStops ? " and events" : ""} of ${current.name} to ${ids.length} ${ids.length === 1 ? "section" : "sections"}`);
                }} previewSection={playingId || stageId ? song.sections.find((x) => x.id === (playingId ?? stageId)) : undefined} previewPlaying={!!playingId} profiles={store.profiles} onRigChange={store.setRig} sequences={store.project.sequences ?? []} onSequences={store.setSequences} presets={store.project.presets ?? []} onPresets={store.setPresets} control={store.project.control} onControl={store.setControl} view={pview} onView={setPview} names={fixtureNames} chaserUses={chaserUses} showFile={store.showFile} replay={replay} onReplay={(skip, at) => setReplay((r) => (at !== undefined ? { n: r.n + 1, skip, at, section: current.id } : { n: r.n + 1, skip }))} s={current} songBpm={song.bpm} gesture={gesture} popped={popped} onPopOut={() => setPopped(true)} onPopIn={() => setPopped(false)} onCopyLights={(scope) => copyLights(current, scope)} rig={store.project.rig} lights={lights} onChange={(p) => setSection(current.id, p)} onChangeSection={setSection} index={song.sections.indexOf(current)} prevSection={song.sections[song.sections.indexOf(current) - 1]} nextSection={song.sections[song.sections.indexOf(current) + 1]} />
            )}
            {libraryFor && song.sections.some((x) => x.id === libraryFor) && (
              <LookLibraryDialog
                s={song.sections.find((x) => x.id === libraryFor)!}
                rig={store.project.rig}
                sequences={store.project.sequences ?? []}
                onApply={(next, name) => {
                  set({ sections: song.sections.map((x) => (x.id === next.id ? next : x)) });
                  sendCommand({ type: "flash", ids: [next.id] });
                  toast(`Used the "${name}" look on ${next.name}`);
                }}
                onClose={() => setLibraryFor(null)}
              />
            )}
            {variationsFor && song.sections.some((x) => x.id === variationsFor) && (
              <VariationsDialog
                s={song.sections.find((x) => x.id === variationsFor)!}
                rig={store.project.rig}
                sequences={store.project.sequences ?? []}
                hasMovers={store.project.rig.fixtures.some((f) => f.role === "mover")}
                onApply={(patch, label) => {
                  setSelected(variationsFor);
                  setSection(variationsFor, patch);
                  sendCommand({ type: "flash", ids: [variationsFor] });
                  toast(`Used "${label}" on ${song.sections.find((x) => x.id === variationsFor)?.name ?? "the section"}`);
                }}
                onClose={() => setVariationsFor(null)}
              />
            )}
            {popped && current && (
              <PreviewWindow
                // While the song plays, the window follows the song: its title, and the section playing.
                title={playingId ? song.title || "Untitled song" : current.name}
                detail={playingId ? `Playing ${song.sections.find((x) => x.id === playingId)?.name ?? ""}` : undefined}
                onClose={() => setPopped(false)}
              >
                <SectionPreview s={(playingId && song.sections.find((x) => x.id === playingId)) || current} rig={store.project.rig} sequences={store.project.sequences} replay={replay} view={pview} names={fixtureNames} loop={rememberedLoop() && !playingId} follow={!!playingId} />
              </PreviewWindow>
            )}
          </div>
        </>
      )}

      {building && (
        <SongBuilder
          song={song}
          rig={store.project.rig}
          sequences={store.project.sequences ?? []}
          hasMovers={store.project.rig.fixtures.some((f) => f.role === "mover")}
          key={song.id}
          existingRecording={song.audio && track.status === "ready" ? { url: track.el.currentSrc || track.el.src, durationMs: song.audio.durationMs, name: song.audio.name, offsetMs: song.audio.offsetMs } : undefined}
          songs={store.project.songs}
          bandColors={store.project.bandColors}
          control={store.project.control}
          onDone={(result) => void finishBuilder(result)}
          onClose={() => {
            if (anotherNext.current) {
              anotherNext.current = false;
              setSongId(store.addSong());
              return;
            }
            setBuilding(false);
          }}
        />
      )}

      <div className="page-actions">
        <button className="primary" onClick={onNext} disabled={song.sections.length === 0}>
          Continue to show control
        </button>
      </div>
    </section>
    </PlayheadContext.Provider>
    </CountInContext.Provider>
    </SongSectionsContext.Provider>
    </ClickContext.Provider>
  );
}

/** What an empty song shows: add sections one by one, or start from a common structure. */
function SongStarter({ onAdd, onTemplate, onBuild }: { onAdd: (type: string) => void; onTemplate: (id: string) => void; onBuild: () => void }) {
  return (
    <div className="starter">
      <button type="button" className="starter-guide" onClick={onBuild}>
        <span className="starter-guide-icon" aria-hidden="true">
          <Icon name="sparkle" size={22} />
        </span>
        <span>
          <strong>Song Builder</strong>
          <small>A few questions (the song, its structure, a vibe, the energy, some signature moments) and it lays out the whole song for you to fine-tune.</small>
        </span>
        <Icon name="chevronRight" size={18} />
      </button>
      <div className="starter-head">
        <h2>Build the song's structure</h2>
        <p className="muted">Add sections in the order the band plays them. You can rename, reorder and adjust them afterwards.</p>
      </div>
      <div className="starter-types">
        {SECTION_TYPES.map((t) => (
          <button key={t.id} onClick={() => onAdd(t.id)}>
            <span className="swatch-row">
              {moodById(t.mood).colors.map((c) => (
                <i key={c} style={{ background: cssColor(c) }} />
              ))}
            </span>
            <Icon name="plus" size={14} />
            {t.label}
          </button>
        ))}
      </div>
      <h3>Or start from a common structure</h3>
      <div className="starter-templates">
        {SONG_TEMPLATES.map((t) => (
          <button key={t.id} onClick={() => onTemplate(t.id)} title={templateSections(t).map((x) => x.name).join(", ")}>
            <span className="template-strip" aria-hidden="true">
              {t.sections.map((type, i) => (
                <i key={i} style={{ height: `${30 + sectionTypeById(type).energy * 14}%`, background: cssColor(moodById(sectionTypeById(type).mood).colors[0]!) }} />
              ))}
            </span>
            <strong>{t.label}</strong>
            <small>{t.hint}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Where a new section goes: before or after the selected one, or at the end (before a closing blackout). */
type AddPlace = "before" | "after" | "end";
const ADD_PLACE_KEY = "lightsmith.addPlace.v1";
const ADD_MATCH_KEY = "lightsmith.addMatch.v1";

function AddSectionMenu({ onAdd, presets = [], onAddPreset, selected, closing }: { onAdd: (type: string, where?: AddPlace, match?: boolean) => void; presets?: LookPreset[]; onAddPreset?: (p: LookPreset, where?: AddPlace) => void; selected?: Section; closing?: Section }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), ref);
  const [place, setPlace] = useState<AddPlace>(() => {
    try {
      const v = localStorage.getItem(ADD_PLACE_KEY);
      return v === "before" || v === "after" || v === "end" ? v : "after";
    } catch {
      return "after";
    }
  });
  const choose = (p: AddPlace) => {
    setPlace(p);
    try {
      localStorage.setItem(ADD_PLACE_KEY, p);
    } catch {
      /* not remembered */
    }
  };
  const [match, setMatch] = useState(() => {
    try {
      return localStorage.getItem(ADD_MATCH_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const chooseMatch = (on: boolean) => {
    setMatch(on);
    try {
      localStorage.setItem(ADD_MATCH_KEY, on ? "1" : "0");
    } catch {
      /* not remembered */
    }
  };
  // Nothing goes after the closing blackout, so with it selected "after" means before it.
  const afterOk = !!selected && selected !== closing;
  const where: AddPlace = !selected ? "end" : place === "after" && !afterOk ? "before" : place;
  return (
    <div className="popover-anchor" ref={ref}>
      <button className="timeline-add" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Add a section">
        <Icon name="plus" />
        <span>Add</span>
      </button>
      {open && (
        <div className="popover add-menu" role="menu">
          <div className="add-place">
            <span>Put it</span>
            <Segmented
              label="Where the new section goes"
              value={where}
              onChange={(v: AddPlace) => choose(v)}
              options={[
                { value: "before", label: "Before", disabled: !selected, title: selected ? `Before ${selected.name}` : "Select a section first" },
                { value: "after", label: "After", disabled: !afterOk, title: !selected ? "Select a section first" : afterOk ? `After ${selected.name}` : "Nothing goes after the song's closing blackout" },
                { value: "end", label: "At the end", title: closing ? `At the end, before ${closing.name}` : "At the end of the song" },
              ]}
            />
            <small>{where === "end" ? (closing ? `At the end, before the closing ${closing.name}` : "At the end of the song") : `${where === "before" ? "Before" : "After"} ${selected!.name}`}</small>
            <label className="check-inline add-match" title="On: the new section copies another section of its kind in this song, else takes the song's Song Builder style, else the colors of the section before it. Off: the kind's stock look.">
              <input type="checkbox" checked={match} onChange={(e) => chooseMatch(e.target.checked)} /> Match the song's look
            </label>
          </div>
          {[...SECTION_TYPES.filter((t) => t.id === "blackout"), ...SECTION_TYPES.filter((t) => t.id !== "blackout")].map((t) => (
            <button
              key={t.id}
              role="menuitem"
              className={t.id === "blackout" ? "menu-blackout" : undefined}
              onClick={() => {
                onAdd(t.id, where, match);
                setOpen(false);
              }}
            >
              <span className="swatch-row">
                {t.id === "blackout" ? (
                  <i className="hatch" />
                ) : (
                  moodById(t.mood).colors.map((c) => <i key={c} style={{ background: cssColor(c) }} />)
                )}
              </span>
              {t.label}
              <small>{t.id === "blackout" ? "All lights off" : moodById(t.mood).label}</small>
            </button>
          ))}
          {presets.length > 0 && onAddPreset && (
            <>
              <span className="menu-group">Your presets</span>
              {presets.map((p) => (
                <button
                  key={p.id}
                  role="menuitem"
                  onClick={() => {
                    onAddPreset(p, where);
                    setOpen(false);
                  }}
                >
                  <span className="swatch-row">
                    {(p.look.colors?.length ? p.look.colors : moodById(p.look.mood ?? "dark").colors).slice(0, 4).map((c, i) => (
                      <i key={`${c}-${i}`} style={{ background: cssColor(c) }} />
                    ))}
                  </span>
                  {p.name}
                  <small>{sectionTypeById(p.type).label}</small>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** The song as a strip of blocks: width = length, height = energy. Drag to reorder. */
/** Seconds between ruler ticks, so labels are at least ~64px apart. */
const tickStep = (scale: number) => [1, 2, 5, 10, 15, 30, 60, 120, 300].find((t) => t * scale >= 64) ?? 600;

/**
 * The song as a strip of blocks on a time scale. Drag a block to reorder it;
 * drag its right edge to change its length (whole bars, or beats with Alt).
 */
function Timeline({
  onCountIn,
  song,
  selected,
  playingSection,
  onSelect,
  onPlaying,
  onMove,
  onResize,
  onLink,
  onDelete,
  addButton,
  gesture,
  onPlayFrom,
  sequences,
  audioTrack,
  onOffset,
  onPickAudio,
  onDropAudio,
  recording,
  transportSlot,
  stageTransportSlot,
  pinTransportSlot,
  onTempo,
  onSignature,
  onEnergy,
  onStops,
  tools,
}: {
  /** Extra controls in the timeline's tool row (such as showing the section list). */
  tools?: ReactNode;
  /** Set a section's energy (1–5) by dragging the dot on top of its block. */
  onEnergy?: (id: string, energy: number) => void;
  /** Under the pinned preview: a small transport, so you can play without scrolling up. */
  pinTransportSlot?: HTMLElement | null;
  onTempo: (bpm: number) => void;
  onSignature: (beatsPerBar: number) => void;
  /** Where the transport bar goes (above the timeline, in the song's header). */
  transportSlot: HTMLElement | null;
  /** Inside the preview: the transport shows there too while the preview fills the screen. */
  stageTransportSlot: HTMLElement | null;
  /** The song's recording, if it has one: drawn under the blocks and played with the lights. */
  audioTrack: AudioTrack;
  onOffset: (ms: number) => void;
  onPickAudio: () => void;
  onDropAudio: (f: File) => void;
  /** The recording's controls, shown under the timeline. */
  recording: (ctx: { playheadMs: number; onSeek: (ms: number) => void; waveSize: WaveSize | null; onWaveSize: (w: WaveSize) => void }) => ReactNode;
  sequences: Sequence[];
  /** Playback started (or jumped) to `at` seconds into a section: restart the preview there. */
  onPlayFrom: (section: string, at: number) => void;
  song: Song;
  selected: string | null;
  /** The section under the playhead while the song plays (marked when it isn't the selected one). */
  playing?: string | null;
  /** The section under the playhead while the song plays, when it isn't the selected one too. */
  playingSection?: string | null;
  onSelect: (id: string) => void;
  /** During playback, the section under the playhead; null when playback stops. */
  onPlaying: (id: string | null) => void;
  /** Whether the song's count-in is playing (the playhead holding at the top until the downbeat). */
  onCountIn?: (on: boolean) => void;
  onMove: (a: number, b: number) => void;
  onResize: (id: string, bars: number) => void;
  /** A section's stops changed by dragging them on the timeline. */
  onStops?: (id: string, stops: SectionStop[]) => void;
  /** Link a section to the next (it goes straight into it, so one cue plays both), or unlink it. */
  onLink: (id: string, on: boolean) => void;
  onDelete: (s: Section) => void;
  addButton: ReactNode;
  gesture: Gesture;
}) {
  // Whether the preview fills the screen (then the transport floats over it too).
  const [stageFullScreen, setStageFullScreen] = useState(false);
  useEffect(() => {
    const onChange = () => setStageFullScreen(!!stageTransportSlot && !!document.fullscreenElement?.contains(stageTransportSlot));
    onChange();
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, [stageTransportSlot]);
  const keys = song.sections.map((s) => s.id);
  const { dragging, itemRef, handle, wasDrag } = useSortable(keys, onMove, "x", gesture);
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [scale, setScaleNow] = useState(10); // pixels per second
  // How much taller than usual the timeline is (px): dragged with the handle under it, or set by
  // the waveform size buttons (small, medium, large are steps of it).
  const [tlExtra, setTlExtraNow] = useState(rememberedTimelineExtra);
  const setTlExtra = (px: number) => {
    setTlExtraNow(px);
    rememberTimelineExtra(px);
  };
  const waveSize = (Object.entries(WAVE_EXTRA) as [WaveSize, number][]).find(([, px]) => Math.abs(px - tlExtra) < 6)?.[0] ?? null;
  const setWaveSize = (w: WaveSize) => setTlExtra(WAVE_EXTRA[w]);
  const tlMax = song.audio ? TIMELINE_MAX_AUDIO : TIMELINE_MAX;
  // Zooming keeps one moment in the same place on screen: where the pointer is, or the playhead.
  const zoomAnchor = useRef<{ sec: number; x: number } | null>(null);
  const zoom = (next: number, clientX?: number) => {
    const box = scroller.current;
    const tr = track.current;
    // Never further out than the whole song: past that the timeline only gets harder to read.
    const v = Math.max(latest.current.fitScale, Math.min(MAX_SCALE, next));
    // Already there (all the way in or out): nothing to do. Leaving an anchor behind would make a
    // later, unrelated change of scale (the window resized) jump the strip to an old spot.
    if (Math.abs(v - latest.current.scale) < 1e-6) return;
    if (box && tr) {
      const b = box.getBoundingClientRect();
      const t0 = tr.getBoundingClientRect().left;
      const head = (posRef.current / 1000) * scale + t0;
      // The pointer, else the playhead if it's in view, else the middle.
      const x = clientX ?? (head >= b.left && head <= b.right ? head : b.left + b.width / 2);
      zoomAnchor.current = { sec: (x - t0) / scale, x: x - b.left };
    }
    // All the way out is the same as Fit: it keeps fitting when the window changes.
    fitted.current = v <= latest.current.fitScale * 1.001;
    setScaleNow(v);
  };
  useLayoutEffect(() => {
    const a = zoomAnchor.current;
    const box = scroller.current;
    const tr = track.current;
    if (!a || !box || !tr) return;
    zoomAnchor.current = null;
    box.scrollLeft += tr.getBoundingClientRect().left + a.sec * scale - (box.getBoundingClientRect().left + a.x);
  }, [scale]);
  // Ctrl or Cmd and the wheel (or a trackpad pinch) zooms around the pointer.
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomRef.current(latest.current.scale * Math.exp(-e.deltaY * 0.004), e.clientX);
    };
    box.addEventListener("wheel", wheel, { passive: false });
    return () => box.removeEventListener("wheel", wheel);
  }, []);
  const [resizing, setResizing] = useState<{ id: string; snap: Snap } | null>(null);
  // How lengths snap: whole bars, beats, or freely (songs not recorded to a click).
  const [snap, setSnapNow] = useState<Snap>(rememberedSnap);
  const setSnap = (v: Snap) => {
    setSnapNow(v);
    rememberSnap(v);
  };
  const audio = song.audio;
  // The recording can run on past the last section: the timeline shows all of it.
  const totalSec = timelineMs(song.sections.reduce((t, s) => t + sectionMs(s), 0), audio) / 1000;
  const el = audioTrack.status === "ready" ? audioTrack.el : null;
  // ---- The metronome: a click with the timeline (and the click track's spoken cues, when
  // they're on), each section at its exact length. With no recording it's the clock.
  const clickSettingsNow = useContext(ClickContext);
  const [metronome, setMetronomeNow] = useState(() => {
    try {
      return localStorage.getItem("lightsmith.metronome.v1") === "1";
    } catch {
      return false;
    }
  });
  const setMetronome = (v: boolean) => {
    setMetronomeNow(v);
    try {
      localStorage.setItem("lightsmith.metronome.v1", v ? "1" : "0");
    } catch {
      /* not remembered */
    }
  };
  const voiceClips = useVoiceClips();
  const [tick, setTick] = useState<{ player: SongPlayer; pre: number } | null>(null);
  const ticker = tick?.player ?? null;
  const pre = tick?.pre ?? 0;
  // Pressed play at the top with a pre-roll: the playhead waits at 0 while the announcement and
  // count-in play, then the song (and the recording) starts on the downbeat.
  const preroll = useRef(false);
  const onCountInRef = useRef(onCountIn);
  onCountInRef.current = onCountIn;
  const tickSig = JSON.stringify([song.bpm, song.sections.map((x) => [x.bpm, x.bars, x.beatsPerBar, x.name, x.cue, x.callouts, x.stops?.map((st) => [st.at, st.say, st.off])]), clickSettingsNow]);
  useEffect(() => {
    if (!metronome || !song.sections.length) {
      setTick(null);
      return;
    }
    let live = true;
    let made: SongPlayer | null = null;
    // Made again a moment after the song stops changing (a drag changes it many times a second).
    const wait = window.setTimeout(() => {
      void metronomeSamples(song, clickSettingsNow ?? {}).then(({ pcm, preMs }) => {
        if (!live) return;
        made = new SongPlayer({ pcm, sampleRate: VOICE_RATE }, "metronome");
        setTick({ player: made, pre: preMs });
      });
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(wait);
      made?.dispose();
    };
  }, [metronome, tickSig, voiceClips]); // eslint-disable-line react-hooks/exhaustive-deps
  // The zoom that shows the whole song: the furthest out the timeline goes.
  const [fitScale, setFitScale] = useState(2);
  const latest = useRef({ song, onResize, scale, snap, totalSec, fitScale });
  latest.current = { song, onResize, scale, snap, totalSec, fitScale };

  // Fit the song to the strip when it's first shown (and when switching songs).
  // While the song is fitted (not zoomed by hand), it stays fitted when the strip changes width,
  // for example when the sidebar folds away.
  const fitted = useRef(true);
  const fitScaleNow = () => Math.max(MIN_SCALE, Math.min(40, ((scroller.current?.clientWidth ?? 800) - 24) / Math.max(latest.current.totalSec, 10)));
  const fit = () => {
    const f = fitScaleNow();
    fitted.current = true;
    setFitScale(f);
    setScaleNow(f);
  };
  // On a phone the whole song squeezes every block to a sliver, names cut off; start zoomed in
  // enough that the shortest section reads (about 72 px), scrolling sideways. Fit still fits.
  useLayoutEffect(() => {
    fit();
    const narrow = (scroller.current?.clientWidth ?? 800) < 560;
    const lit = song.sections.filter((x) => !isBlackout(x)).map((x) => sectionMs(x) / 1000).filter((x) => x > 0);
    if (narrow && lit.length) {
      const readable = Math.min(40, 72 / Math.min(...lit));
      if (readable > latest.current.fitScale) {
        fitted.current = false;
        setScaleNow(readable);
      }
    }
  }, [song.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // A longer or shorter song moves the furthest-out zoom with it.
  useLayoutEffect(() => {
    const f = fitScaleNow();
    setFitScale(f);
    if (fitted.current || latest.current.scale < f) setScaleNow(f);
  }, [totalSec]); // eslint-disable-line react-hooks/exhaustive-deps
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const fitScaleRef = useRef(fitScaleNow);
  fitScaleRef.current = fitScaleNow;
  useEffect(() => {
    const box = scroller.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    let last = box.clientWidth;
    const ro = new ResizeObserver(() => {
      if (box.clientWidth === last) return;
      last = box.clientWidth;
      if (fitted.current) fitRef.current();
      else {
        const f = fitScaleRef.current();
        setFitScale(f);
        if (latest.current.scale < f) setScaleNow(f);
      }
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  // ---- Playback: a playhead runs through the song at each section's length,
  // selecting each section as it starts so the preview shows it.
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0); // ms from the start of the song
  const playheadOut = useContext(PlayheadContext);
  playheadOut.current = pos;
  playheadOut.playing = playing;
  const posRef = useRef(0);
  const totalMs = totalSec * 1000;
  const sectionAt = (ms: number) => {
    let t = 0;
    for (const s of song.sections) {
      t += sectionMs(s);
      if (ms < t) return s;
    }
    return song.sections[song.sections.length - 1];
  };
  const seek = (ms: number) => {
    const t = Math.max(0, Math.min(totalMs, ms));
    posRef.current = t;
    setPos(t);
    if (preroll.current) onCountIn?.(false);
    preroll.current = false;
    // Stopped too: a metronome left at its end (the song played through) would otherwise
    // read as already past the count-in, and the next play would jump to the end.
    if (ticker) ticker.currentTime = (t + pre) / 1000;
    if (el && audio && !el.paused) {
      const r = recordingMs(t, audio);
      // Before the recording comes in or after it ends: silence, and the music waits (or stops).
      if (r === null || r < 0) el.pause();
      else el.currentTime = r / 1000;
    }
    // While playing, the frame loop moves the highlight; stopped, the section you land in is selected.
    const s = sectionAt(t);
    if (s && s.id !== selected && !playing) onSelect(s.id);
    // While playing, restart the preview at the new spot (once the playhead settles), so its
    // clock, and the stops, chasers and timed effects on it, stay in step with the music.
    if (playing && s) {
      window.clearTimeout(resyncTimer.current);
      resyncTimer.current = window.setTimeout(() => {
        const at = posRef.current;
        let start = 0;
        const here = sectionsRef.current.find((x) => (start += sectionMs(x)) > at);
        if (here) onPlayFromRef.current(here.id, Math.max(0, (at - (start - sectionMs(here))) / 1000));
      }, 120);
    }
  };
  const resyncTimer = useRef(0);
  const onPlayFromRef = useRef(onPlayFrom);
  onPlayFromRef.current = onPlayFrom;
  const latestPlay = useRef({ song, selected, onSelect: onPlaying, totalMs, scale, el, ticker, pre });
  latestPlay.current = { song, selected, onSelect: onPlaying, totalMs, scale, el, ticker, pre };
  // When playback stops, hand the section under the playhead to the page to select.
  const onPlayingRef = useRef(onPlaying);
  onPlayingRef.current = onPlaying;
  useEffect(() => {
    if (!playing) {
      onPlayingRef.current(null);
      onCountInRef.current?.(false);
    }
  }, [playing]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let settle = 0;
    let joining = false;
    const frame = (now: number) => {
      const { song: sg, selected: sel, onSelect: pick, totalMs: total, scale: sc, el: music, ticker: tk, pre: lead } = latestPlay.current;
      let t = posRef.current + (now - last);
      last = now;
      if (preroll.current) {
        // The announcement and count-in: the playhead holds at the top until the downbeat.
        if (!tk) {
          preroll.current = false;
          onCountInRef.current?.(false);
        }
        else {
          if (tk.paused && !tk.ended) {
            tk.currentTime = 0;
            void tk.play().catch(() => undefined);
          }
          if (tk.currentTime * 1000 < lead) {
            raf = requestAnimationFrame(frame);
            return;
          }
          preroll.current = false;
          onCountInRef.current?.(false);
          joining = true;
          t = tk.currentTime * 1000 - lead;
          const first = sg.sections[0];
          if (first) onPlayFromRef.current(first.id, Math.max(0, t / 1000));
        }
      }
      // With a recording, the music is the clock: the playhead follows it, so lights and sound can't drift apart.
      const a = sg.audio;
      if (music && a) {
        if (!music.paused && !music.ended) t = music.currentTime * 1000 - a.offsetMs;
        else if (music.paused) {
          const r = recordingMs(t, a);
          if (r !== null && r >= 0) {
            music.currentTime = r / 1000;
            void music.play().catch(() => undefined);
            // Joining a metronome that's already going (after the count-in): straight in, on its
            // beat, by the audio clock they share.
            if (joining && tk && !tk.paused) music.clockTime = tk.clockTime - lead / 1000 + a.offsetMs / 1000;
            settle = now + 400;
          }
        }
      } else if (tk && !tk.paused && Number.isFinite(tk.duration) && !tk.ended) t = tk.currentTime * 1000 - lead;
      // The metronome follows the playhead: started where it is, and kept within 40 ms of the
      // recording when there is one (both run on the sound card's clock, so it rarely moves).
      if (tk && Number.isFinite(tk.duration)) {
        // (A player holds still until its first sound reaches the speakers, so just after either
        // one starts they look apart: they're left to settle before being compared.)
        if (tk.paused && t + lead < tk.duration * 1000) {
          tk.currentTime = (t + lead) / 1000;
          void tk.play().catch(() => undefined);
          settle = now + 400;
        } else if (now > settle && !tk.paused && music && a && !music.paused) {
          // Compared on the audio clock they share, not the time as heard (an estimate that
          // jitters): a restart is only for a real difference, since each one can be heard.
          const want = music.clockTime - a.offsetMs / 1000 + lead / 1000;
          if (Math.abs(tk.clockTime - want) > 0.03) {
            tk.clockTime = want;
            settle = now + 400;
          }
        }
      }
      if (t >= total) {
        posRef.current = total;
        setPos(total);
        setPlaying(false);
        music?.pause();
        return;
      }
      posRef.current = t;
      setPos(t);
      joining = false;
      // Select the section under the playhead.
      let acc = 0;
      const cur = sg.sections.find((s) => (acc += sectionMs(s)) > t);
      if (cur && cur.id !== sel) pick(cur.id);
      // Keep the playhead in view.
      const el = scroller.current;
      const x = (t / 1000) * sc;
      if (el && (x > el.scrollLeft + el.clientWidth - 80 || x < el.scrollLeft)) el.scrollLeft = Math.max(0, x - 80);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      latestPlay.current.el?.pause();
      latestPlay.current.ticker?.pause();
    };
  }, [playing]);
  const togglePlay = () => {
    if (!playing) {
      const from = posRef.current >= totalMs - 1 ? 0 : posRef.current;
      seek(from);
      // Start the preview's clock at the playhead, so sequences and patterns line up with the song.
      let start = 0;
      const s = song.sections.find((x) => (start += sectionMs(x)) > from) ?? song.sections[0];
      if (s && from < 1 && ticker && pre > 0) {
        // From the top with the click track on: the announcement and count-in first, from its start.
        ticker.currentTime = 0;
        preroll.current = true;
        onCountIn?.(true);
        onPlaying(s.id);
      } else if (s) {
        onPlayFrom(s.id, Math.max(0, (from - (start - sectionMs(s))) / 1000));
        onPlaying(s.id);
      }
    }
    setPlaying((p) => !p);
  };
  // Dragging the playhead, or along the ruler, moves through the song (and the music with it).
  const [scrubbing, setScrubbing] = useState(false);
  const scrubbingRef = useRef(false);
  const seekRef = useRef(seek);
  seekRef.current = seek;
  const sectionsRef = useRef(song.sections);
  sectionsRef.current = song.sections;
  const scrub = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const at = (clientX: number) => {
      const t = track.current;
      return t ? ((clientX - t.getBoundingClientRect().left) / latest.current.scale) * 1000 : 0;
    };
    scrubbingRef.current = true;
    seek(at(e.clientX));
    setScrubbing(true);
    document.body.classList.add("is-scrubbing");
    const move = (ev: PointerEvent) => seekRef.current(at(ev.clientX));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.classList.remove("is-scrubbing");
      scrubbingRef.current = false;
      setScrubbing(false);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  // Space plays and pauses, unless you're typing or on a control.
  const toggleRef = useRef(togglePlay);
  toggleRef.current = togglePlay;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // Space plays and pauses; Return goes back to the start, as in most DAWs;
      // the left and right arrows step between sections, like markers.
      const arrow = e.key === "ArrowLeft" || e.key === "ArrowRight";
      if ((e.code !== "Space" && e.key !== "Enter" && !arrow) || (e.repeat && !arrow) || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const t = e.target as HTMLElement;
      // The transport's and the preview's own buttons keep the arrows working after a click.
      const playerButton = arrow && t.closest(".transport-bar button, .preview-tools button, .preview-views button");
      if (!playerButton && t.closest("input, textarea, select, button, [contenteditable], [role=radio], [role=checkbox], .lights-pop")) return;
      // Arrows also move between tabs, blocks and other focused things: leave those alone.
      if (arrow) {
        if (!playerButton && t.closest("[tabindex], [role=listitem], [role=tab], [role=slider], [role=listbox], [role=option]")) return;
        const ms = sectionJump(sectionsRef.current, posRef.current, e.key === "ArrowLeft" ? -1 : 1);
        if (ms !== null) {
          e.preventDefault();
          seekRef.current(ms);
        }
        return;
      }
      // Return also opens a focused section, link or tab: leave those alone.
      if (e.key === "Enter" && t.closest("a, [tabindex], [role=listitem], [role=tab]")) return;
      e.preventDefault();
      if (e.key === "Enter") seekRef.current(0);
      else toggleRef.current();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  // Stop when switching songs.
  useEffect(() => {
    setPlaying(false);
    posRef.current = 0;
    setPos(0);
  }, [song.id]);

  // Keep the selected section in view in the timeline (for example one just
  // added at the end). Only the timeline scrolls sideways: the page stays put,
  // so picking a section while you're deep in its settings doesn't jump you up.
  useEffect(() => {
    const box = scroller.current;
    const el = selected ? box?.querySelector<HTMLElement>(`[data-id="${selected}"]`) : null;
    // Not while the playhead is being dragged: crossing into the next section selects it, and the
    // strip must stay where you're working.
    if (playing || scrubbingRef.current || !box || !el) return;
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const seen = r.right > b.left && r.left < b.right;
    let by = 0;
    if (r.width > b.width - 32) {
      // Wider than the strip (zoomed in): any of it showing is enough. Scrolling to its start
      // would lose the moment you're looking at. Off screen, bring in its nearer end.
      if (!seen) by = r.left >= b.right ? r.left - b.left - 16 : r.right - b.right + 16;
    } else by = r.left < b.left ? r.left - b.left - 16 : r.right > b.right ? r.right - b.right + 16 : 0;
    if (by) box.scrollBy({ left: by, behavior: reduceMotionPref() ? "auto" : "smooth" });
  }, [selected, song.sections.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sections a change just touched (a coach fix, a variation, a copied look) glow for a moment.
  const [flashing, setFlashing] = useState<Set<string>>(new Set());
  useCommands((c) => {
    if (c.type !== "flash" || !c.ids.length) return;
    setFlashing(new Set(c.ids));
    window.setTimeout(() => setFlashing(new Set()), 1400);
  });
  /** Drag the dot on top of a block up or down to set its energy; the block's height follows. */
  const startEnergy = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0 || !onEnergy) return;
    e.stopPropagation();
    e.preventDefault();
    const lane = (e.currentTarget as HTMLElement).closest(".blocks") as HTMLElement | null;
    if (!lane) return;
    gesture.begin();
    const at = (clientY: number) => {
      const r = lane.getBoundingClientRect();
      const pct = ((r.bottom - clientY) / r.height) * 100;
      return Math.max(1, Math.min(5, Math.round((pct - 38) / 12)));
    };
    const move = (ev: PointerEvent) => {
      const energy = at(ev.clientY);
      const s = latest.current.song.sections.find((x) => x.id === id);
      if (s && s.energy !== energy) onEnergy(id, energy);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      gesture.end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  /**
   * Drag a stop on the timeline: its body moves it, its right edge sets its length. Both
   * snap to sixteenths (Option/Alt for free), and the whole drag is one undo step.
   */
  const startStopDrag = (e: ReactPointerEvent<HTMLElement>, id: string, stopId: string, edge: boolean) => {
    if (e.button !== 0 || !onStops) return;
    e.stopPropagation();
    e.preventDefault();
    const block = (e.currentTarget as HTMLElement).closest(".block") as HTMLElement | null;
    const s0 = latest.current.song.sections.find((x) => x.id === id);
    const st0 = s0?.stops?.find((x) => x.id === stopId);
    if (!block || !s0 || !st0) return;
    gesture.begin();
    const total = s0.bars * s0.beatsPerBar;
    const beatPx = block.getBoundingClientRect().width / total;
    const x0 = e.clientX;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const d = (ev.clientX - x0) / beatPx;
      if (Math.abs(ev.clientX - x0) > 2) moved = true;
      const snap = (v: number) => (ev.altKey ? v : Math.round(v * 4) / 4);
      const s = latest.current.song.sections.find((x) => x.id === id);
      if (!s?.stops) return;
      const next = s.stops.map((x) => {
        if (x.id !== stopId) return x;
        if (edge) return { ...x, length: Math.max(0.25, Math.min(total - x.at, snap(st0.length + d))) };
        return { ...x, at: Math.max(0, Math.min(total - x.length, snap(st0.at + d))) };
      });
      onStops(id, next);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      gesture.end();
      // A click without a drag opens the stop in the editor.
      if (!moved) {
        onSelect(id);
        sendCommand({ type: "show-stop", id: stopId });
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const startResize = (e: ReactPointerEvent<HTMLElement>, id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const block = (e.currentTarget as HTMLElement).parentElement!;
    gesture.begin(); // the whole drag is one undo step
    const left = block.offsetLeft;
    // Where on the handle it was grabbed, so the edge doesn't jump to the pointer (it shows when not snapping).
    const grab = block.getBoundingClientRect().right - e.clientX;
    let clientX = e.clientX;
    // Option (Alt) snaps one step finer; Option and Shift together don't snap at all.
    let alt = e.altKey;
    let shift = e.shiftKey;
    const mode = () => finerSnap(latest.current.snap, alt, shift);
    let raf = 0;
    setResizing({ id, snap: mode() });
    const update = () => {
      const { song: sg, onResize: resize, scale: sc } = latest.current;
      const s = sg.sections.find((x) => x.id === id);
      const t = track.current;
      if (!s || !t) return;
      const x = clientX + grab - t.getBoundingClientRect().left - left;
      const bars = barsForLength((x / sc) * 1000, s, mode());
      if (Math.abs(bars - s.bars) > 1e-9) resize(id, bars);
    };
    // Scroll the strip when dragging near its ends.
    const tick = () => {
      const el = scroller.current;
      if (el) {
        const r = el.getBoundingClientRect();
        // Faster the further into the edge zone, up to 6px a frame.
        const into = clientX > r.right - 48 ? clientX - (r.right - 48) : clientX < r.left + 48 ? clientX - (r.left + 48) : 0;
        const step = Math.sign(into) * Math.ceil(Math.min(48, Math.abs(into)) / 8);
        if (step) {
          el.scrollLeft += step;
          update();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const move = (ev: PointerEvent) => {
      clientX = ev.clientX;
      alt = ev.altKey;
      shift = ev.shiftKey;
      setResizing({ id, snap: mode() });
      update();
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Alt" && ev.key !== "Shift") return;
      alt = ev.altKey;
      shift = ev.shiftKey;
      setResizing({ id, snap: mode() });
      update();
    };
    const end = () => {
      gesture.end();
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      document.body.classList.remove("is-resizing");
      setResizing(null);
    };
    document.body.classList.add("is-resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
  };

  // Shift + arrows: a bar longer or shorter; with Alt, a beat. With snapping off, 50 ms (with Alt, 10 ms).
  const resizeKey = (e: ReactKeyboardEvent, s: Section) => {
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const ms = sectionMs(s);
    const beatMs = 60000 / s.bpm;
    const barMs = beatMs * s.beatsPerBar;
    if (snap === "off") return onResize(s.id, barsForLength(ms + dir * (e.altKey ? 10 : 50), s, "off"));
    const unit = e.altKey || snap === "beat" ? beatMs : barMs;
    // Step to the next line of the grid, so a length between lines lands on one.
    const at = ms / unit;
    const next = (dir > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1) * unit;
    onResize(s.id, barsForLength(next, s, unit === barMs ? "bar" : "beat"));
  };

  const step = tickStep(scale);
  const width = totalSec * scale;
  return (
    <div
      className="timeline-wrap"
      onDragOver={(e) => {
        if ([...e.dataTransfer.items].some((i) => i.kind === "file" && i.type.startsWith("audio/"))) e.preventDefault();
      }}
      onDrop={(e) => {
        const f = [...e.dataTransfer.files].find((x) => x.type.startsWith("audio/"));
        if (!f) return;
        e.preventDefault();
        onDropAudio(f);
      }}
    >
      <div className={audio ? "timeline-row with-audio" : "timeline-row"} style={cssVars({ "--tl-extra": `${Math.min(tlExtra, tlMax)}px` })}>
        <div className="timeline" ref={scroller}>
          <div className="timeline-track" ref={track} style={{ width: width + 16 }}>
            <div className="ruler" title="Click or drag to move the playhead" onPointerDown={scrub}>
              {Array.from({ length: Math.floor(totalSec / step) + 1 }, (_, i) => (
                <span key={i} style={{ left: i * step * scale }}>
                  {fmt(i * step * 1000)}
                </span>
              ))}
            </div>
            <div className="blocks" role="list" aria-label="Song timeline. Drag sections to reorder, or drag a section's right edge to change its length.">
              {/* The song's energy arc: a line through the top of each block. */}
              {(() => {
                let x = 0;
                const pts: string[] = [];
                for (const s of song.sections) {
                  const w = (sectionMs(s) / 1000) * scale;
                  if (!isBlackout(s)) pts.push(`${x + w / 2},${100 - (38 + s.energy * 12)}`);
                  x += w;
                }
                return pts.length > 1 ? (
                  <svg className="energy-arc" viewBox={`0 0 ${Math.max(1, x)} 100`} preserveAspectRatio="none" aria-hidden="true" style={{ width: x }}>
                    <polyline points={pts.join(" ")} vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : null;
              })()}
              {/* Blackouts are dark and often short, so each gets a marker you can see (and click) at any zoom. */}
              {(() => {
                let x = 0;
                return song.sections.map((s) => {
                  const w = (sectionMs(s) / 1000) * scale;
                  const at = x + w / 2;
                  x += w;
                  if (!isBlackout(s)) return null;
                  return (
                    <button key={`bo-${s.id}`} type="button" className={selected === s.id ? "blackout-marker on" : "blackout-marker"} style={{ left: at }} onClick={() => onSelect(s.id)} title={`${s.name}: all lights off for ${lengthLabel(s)}`} aria-label={`${s.name}, a blackout. Select it.`}>
                      <Icon name="moon" size={13} />
                    </button>
                  );
                });
              })()}
              {song.sections.map((s, i) => {
                const pal = paletteOf(s);
                const ms = sectionMs(s);
                // Where it starts in the song: the bar the transport shows, and the time.
                const from = `from bar ${sectionStartBar(song.sections, i)} (${fmt(song.sections.slice(0, i).reduce((t, x) => t + sectionMs(x), 0))})`;
                const w = (ms / 1000) * scale;
                const h = handle(s.id);
                return (
                  <div
                    key={s.id}
                    role="listitem"
                    data-id={s.id}
                    ref={itemRef(s.id)}
                    className={`block${isBlackout(s) ? " blackout" : ""}${flashing.has(s.id) ? " flash" : ""}${selected === s.id ? " on" : ""}${playingSection === s.id && selected !== s.id ? " now-playing" : ""}${dragging === s.id ? " dragging" : ""}${resizing?.id === s.id ? " resizing" : ""}`}
                    style={{ width: w, ...cssVars({ "--h": `${38 + s.energy * 12}%`, "--g": `linear-gradient(90deg, ${pal.join(", ")})` }) }}
                    tabIndex={0}
                    title={`${s.name}: ${isBlackout(s) ? "blackout" : moodById(s.mood).label}, ${lengthLabel(s)}, ${fmt(ms)}, ${from}`}
                    aria-label={`${s.name}, ${lengthLabel(s)}, ${fmt(ms)}, ${from}. Enter to edit, Alt and arrows to move, Shift and arrows to change the length, Delete to remove.`}
                    onPointerDown={h.onPointerDown}
                    onKeyDown={(e) => {
                      if (e.key === "Delete" || e.key === "Backspace") {
                        e.preventDefault();
                        onDelete(s);
                      } else if (e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
                        e.preventDefault();
                        resizeKey(e, s);
                      } else h.onKeyDown(e);
                    }}
                    onClick={() => !wasDrag() && onSelect(s.id)}
                    onKeyDownCapture={(e) => e.key === "Enter" && onSelect(s.id)}
                  >
                    <span className="block-light" />
                    {/* Where each chaser runs in the section: solid for the first run, faint where it repeats. */}
                    {(s.sequences ?? []).map((u, k) => {
                      const q = sequences.find((x) => x.id === u.id);
                      if (!q) return null;
                      const fit = chaserFit(q, u.delay, s);
                      const pct = (v: number) => `${Math.min(100, (v / Math.max(1, fit.sectionMs)) * 100)}%`;
                      return (
                        <span key={u.id} className={u.off ? "block-chaser off" : fit.overMs > 0 ? "block-chaser over" : "block-chaser"} style={{ left: pct(fit.startMs), width: `calc(${pct(fit.repeats ? fit.sectionMs : fit.endMs)} - ${pct(fit.startMs)})`, bottom: `${3 + k * 5}px` }} title={u.off ? `${q.name} is switched off: it doesn't play` : `${q.name}: ${formatDuration(fit.startMs)} to ${formatDuration(fit.endMs)}${fit.repeats ? ", repeating" : ""}`}>
                          <i style={{ width: fit.repeats ? `${Math.min(100, (fit.runMs / Math.max(1, fit.sectionMs - fit.startMs)) * 100)}%` : "100%" }} />
                        </span>
                      );
                    })}
                    {/* Events left past the end after the section was shortened: a mark on its right edge. */}
                    {(() => {
                      const past = stopsPastEnd(s);
                      return past.length > 0 ? (
                        <span className="block-past" title={`${past.length} ${past.length === 1 ? "event starts" : "events start"} after ${s.name} ends and never ${past.length === 1 ? "plays" : "play"}: open its Events tab to bring ${past.length === 1 ? "it" : "them"} in or delete ${past.length === 1 ? "it" : "them"}`}>
                          +{past.length}
                        </span>
                      ) : null;
                    })()}
                    {/* Events inside the section: slices where something happens for a moment
                        (and outlines where one is switched off). */}
                    {!isBlackout(s) &&
                      [...stopsOf(s), ...(s.stops ?? []).filter((x) => x.off)].map((st) => {
                        const total = s.bars * s.beatsPerBar;
                        // Numbered as in the section editor: in the order they happen.
                        const n = (s.stops ?? []).findIndex((x) => x.id === st.id) + 1;
                        return (
                          <span
                            key={st.id}
                            className={`block-stop ${st.style}${st.off ? " off" : ""}${isWhole(st) ? "" : " some"}`}
                            style={{ left: `${(st.at / total) * 100}%`, width: `${(Math.min(st.length, total - st.at) / total) * 100}%`, ...(!st.off && st.style === "color" && st.color ? { background: cssColor(st.color) } : {}), ...(!st.off && st.style === "flash" && st.flashColor === "look" ? { background: cssColor(mainColor(s)), boxShadow: `0 0 8px ${cssColor(mainColor(s))}` } : {}) }}
                            title={
                              st.off
                                ? `Event ${n} is switched off (${stopLabel(st, song.sections)}): it doesn't play. Switch it on in the section's Events tab.`
                                : "shown" in st && st.shown
                                  ? `Event ${n}: ${stopLabel(st, song.sections)} over ${beatsText((s.stops ?? []).find((x) => x.id === st.id)?.length ?? 0)}${st.shown === "fadeout" ? ", then dark to the end of the section" : ", dark before it"}. Drag to move it; set how long the fade takes in the Events tab.`
                                  : `Event ${n}: ${stopLabel(st, song.sections)} for ${beatsText(st.length)}. Drag to move it, drag its right edge to change its length.`
                            }
                            onPointerDown={(e) => startStopDrag(e, s.id, st.id, false)}
                          >
                            {!("shown" in st && st.shown) && <span className="stop-edge" onPointerDown={(e) => startStopDrag(e, s.id, st.id, true)} aria-hidden="true" />}
                            <button
                              type="button"
                              className="stop-badge"
                              aria-label={`Event ${n} in ${s.name}: edit it`}
                              title={`Event ${n}: click to edit it, drag to move it`}
                              onPointerDown={(e) => startStopDrag(e, s.id, st.id, false)}
                            >
                              {n}
                            </button>
                          </span>
                        );
                      })}
                    <span className="block-text">
                      <strong>{s.name}</strong>
                      <small>{fmt(ms)}</small>
                    </span>
                    {onEnergy && !isBlackout(s) && (
                      <span
                        className="block-energy"
                        role="slider"
                        tabIndex={0}
                        aria-label={`${s.name} energy`}
                        aria-valuemin={1}
                        aria-valuemax={5}
                        aria-valuenow={s.energy}
                        aria-valuetext={`${energyOf(s.energy).label} (${s.energy} of 5)`}
                        title={`Energy: ${energyOf(s.energy).label.toLowerCase()}. Drag up or down to change it.`}
                        onPointerDown={(e) => startEnergy(e, s.id)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          const d = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
                          if (!d) return;
                          e.preventDefault();
                          e.stopPropagation();
                          onEnergy(s.id, Math.max(1, Math.min(5, s.energy + d)));
                        }}
                      />
                    )}
                    <span className="block-resize" title="Drag to change the length (hold Alt / Option for single beats)" onPointerDown={(e) => startResize(e, s.id)} />
                  </div>
                );
              })}
            </div>
            {/* Links between sections: a linked section goes straight into the next, so one cue plays both. */}
            <div className="links">
              {song.sections.slice(0, -1).map((s, i) => {
                let x = 0;
                for (let k = 0; k <= i; k++) x += (sectionMs(song.sections[k]!) / 1000) * scale;
                const next = song.sections[i + 1]!;
                const on = !!s.autoAdvance;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={on ? "link-toggle on" : "link-toggle"}
                    style={{ left: x - 1.5 }}
                    aria-pressed={on}
                    aria-label={on ? `${s.name} goes straight into ${next.name}. Unlink them` : `Link ${s.name} to ${next.name}, so one cue plays both`}
                    title={on ? `Linked: ${next.name} starts straight after ${s.name}, so one cue plays both. Click to unlink.` : `Link ${s.name} to ${next.name}: one cue plays both, ${next.name} starting straight after.`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => onLink(s.id, !on)}
                  >
                    <Icon name="link" size={12} />
                  </button>
                );
              })}
            </div>
            {audio && <WaveLane audio={audio} track={audioTrack} scale={scale} sections={song.sections} onSeek={seek} onOffset={onOffset} onPick={onPickAudio} gesture={gesture} />}
            <div className={scrubbing ? "playhead scrubbing" : "playhead"} style={{ left: (pos / 1000) * scale }}>
              <span className="playhead-grip" onPointerDown={scrub} title="Drag to move the playhead" aria-hidden="true" />
            </div>
            {resizing &&
              (() => {
                const s = song.sections.find((v) => v.id === resizing.id);
                if (!s) return null;
                let right = 0;
                for (const v of song.sections) {
                  right += (sectionMs(v) / 1000) * scale;
                  if (v.id === s.id) break;
                }
                return (
                  <div className="resize-bubble" style={{ left: right }}>
                    <span>
                      <strong>{lengthLabel(s)}</strong> · {resizing.snap === "off" ? formatDuration(sectionMs(s)) : fmt(sectionMs(s))}
                    </span>
                    <small>{SNAP_HINT[resizing.snap]}</small>
                  </div>
                );
              })()}
          </div>
        </div>
        {/* Outside the scrolling strip, so its menu isn't clipped. */}
        {addButton}
      </div>
      <TimelineSizer extra={Math.min(tlExtra, tlMax)} max={tlMax} onExtra={setTlExtra} />
      <div className="timeline-foot">
        {transportSlot && createPortal(<TransportBar sections={song.sections} songBpm={song.bpm} posMs={pos} totalMs={totalMs} playing={playing} onPlay={togglePlay} onSeek={seek} onTempo={onTempo} onSignature={onSignature} metronome={metronome} onMetronome={setMetronome} metronomeCues={!!clickSettingsNow?.on && clickSettingsNow.voice !== false} />, transportSlot)}
        {!stageFullScreen &&
          pinTransportSlot &&
          createPortal(
            <MiniTransport
              sections={song.sections}
              posMs={pos}
              totalMs={totalMs}
              playing={playing}
              onPlay={togglePlay}
              onSeek={seek}
              // The section you're editing, so the playhead can jump to it.
              editing={(() => {
                const i = song.sections.findIndex((x) => x.id === selected);
                return i < 0 ? undefined : { name: song.sections[i]!.name, index: i, startMs: song.sections.slice(0, i).reduce((t, x) => t + sectionMs(x), 0) };
              })()}
            />,
            pinTransportSlot,
          )}
        {stageFullScreen && stageTransportSlot && createPortal(<TransportBar sections={song.sections} songBpm={song.bpm} posMs={pos} totalMs={totalMs} playing={playing} onPlay={togglePlay} onSeek={seek} onTempo={onTempo} onSignature={onSignature} metronome={metronome} onMetronome={setMetronome} metronomeCues={!!clickSettingsNow?.on && clickSettingsNow.voice !== false} />, stageTransportSlot)}
        {recording({ playheadMs: pos, onSeek: seek, waveSize, onWaveSize: setWaveSize })}
        {!audio && <p className="hint">Drag a block to reorder it, or its right edge to change its length. Select one and press Delete to remove it.</p>}
        {/* The timeline's tools, kept together: when the row is too narrow they move as one. */}
        <div className="timeline-tools">
          {tools}
          <div className="snap-pick" title="How a section's length snaps when you drag its edge. Hold Option (Alt) for one step finer, or Option and Shift to not snap at all.">
            <span>Snap</span>
            <Segmented label="Snap section lengths to" value={snap} onChange={setSnap} options={[{ value: "bar", label: "Bars" }, { value: "beat", label: "Beats" }, { value: "off", label: "Off" }]} />
          </div>
          <div className="zoom" role="group" aria-label="Zoom the timeline" title="Zoom the timeline. Ctrl or Cmd and scroll, or pinch, zooms around the pointer.">
            <button type="button" className="ghost small icon-only" onClick={() => zoom(scale / 1.5)} disabled={scale <= fitScale + 0.01} aria-label="Zoom out" title="Zoom out">
              <Icon name="minus" size={14} />
            </button>
            {/* From the whole song (left) to single beats (right). Logarithmic, so each step zooms by the same amount. */}
            <input
              type="range"
              className="zoom-slider"
              min={0}
              max={1000}
              value={Math.round(zoomFraction(scale, fitScale) * 1000)}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v <= 0) fit();
                else zoom(fitScale * Math.pow(MAX_SCALE / fitScale, v / 1000));
              }}
              aria-label="Zoom"
              aria-valuetext={`${Math.round(scale)} pixels a second`}
              style={{ "--fill": `${zoomFraction(scale, fitScale) * 100}%` } as CSSProperties}
            />
            <button type="button" className="ghost small icon-only" onClick={() => zoom(scale * 1.5)} disabled={scale >= MAX_SCALE} aria-label="Zoom in" title="Zoom in">
              <Icon name="plus" size={14} />
            </button>
            <button type="button" className={fitted.current ? "ghost small fit on" : "ghost small fit"} onClick={fit} aria-pressed={fitted.current} title="Show the whole song">
              Fit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CueList({ song, selected, onSelect, onMove, onDuplicate, onSplit, onDelete, gesture }: { song: Song; selected: string | null; onSelect: (id: string) => void; onMove: (a: number, b: number) => void; onDuplicate: (s: Section) => void; onSplit: (s: Section) => void; onDelete: (s: Section) => void; gesture: Gesture }) {
  const keys = song.sections.map((s) => s.id);
  const { dragging, itemRef, handle } = useSortable(keys, onMove, "y", gesture);
  return (
    <ol className="cues" aria-label="Sections in order">
      {song.sections.map((s, i) => (
        <li key={s.id} ref={itemRef(s.id)} className={`cue${selected === s.id ? " on" : ""}${dragging === s.id ? " dragging" : ""}`}>
          <span className="cue-grip" aria-label={`Drag to move ${s.name}`} title="Drag to reorder (or Alt + arrow keys)" tabIndex={0} {...handle(s.id)}>
            <Icon name="grip" size={16} />
          </span>
          <button
            className="cue-main"
            onClick={() => onSelect(s.id)}
            onKeyDown={(e) => {
              if (e.key === "Delete" || e.key === "Backspace") {
                e.preventDefault();
                onDelete(s);
              }
            }}
            aria-pressed={selected === s.id}
          >
            <span className="cue-num">{i + 1}</span>
            <span className="swatch-row">
              {isBlackout(s) ? <i className="hatch" /> : paletteOf(s).map((c, k) => <i key={k} style={{ background: c }} />)}
            </span>
            <span className="cue-text">
              <strong>{s.name}</strong>
              <small>
                {isBlackout(s) ? "All lights off" : moodById(s.mood).label}, {fmt(sectionMs(s))}
                {s.autoAdvance && i < song.sections.length - 1 && (
                  <span className="cue-linked" title={`Goes straight into ${song.sections[i + 1]!.name}: one cue plays both`}>
                    {" "}
                    <Icon name="link" size={11} /> linked
                  </span>
                )}
              </small>
            </span>
            <Icon name="chevronRight" size={16} className="cue-chevron" />
          </button>
          {/* Shown on hover and on the selected section. */}
          <span className="cue-actions">
            <button type="button" className="cue-action" onClick={() => onSplit(s)} aria-label={`Split ${s.name} into two linked parts`} title="Split into two linked halves: same look, one cue plays both">
              <Icon name="split" size={15} />
            </button>
            <button type="button" className="cue-action" onClick={() => onDuplicate(s)} aria-label={`Duplicate ${s.name}`} title="Duplicate this section">
              <Icon name="copy" size={15} />
            </button>
            <button type="button" className="cue-action danger" onClick={() => onDelete(s)} aria-label={`Delete ${s.name}`} title="Delete this section (or press Delete)">
              <Icon name="trash" size={15} />
            </button>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** A titled block of settings with a one-line explanation. */
/** Which settings cards are closed. Remembered across sections and visits. */
const CLOSED_KEY = "lightsmith.closedCards.v1";
function useClosedCards() {
  const [closed, setClosedState] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(CLOSED_KEY) ?? "[]") as string[]);
    } catch {
      return new Set();
    }
  });
  const setClosed = (next: Set<string>) => {
    setClosedState(next);
    try {
      localStorage.setItem(CLOSED_KEY, JSON.stringify([...next]));
    } catch {
      /* not remembered; fine */
    }
  };
  return [closed, setClosed] as const;
}

/**
 * A settings card. Click its header to close it: a closed card shows a
 * one-line summary of what's set, and "Changed" when it has settings of its
 * own beyond what the mood gives.
 */
function Group({
  icon,
  title,
  description,
  children,
  aside,
  card,
}: {
  icon: IconName;
  title: string;
  description: string;
  children: ReactNode;
  aside?: ReactNode;
  card?: { id: string; closed: boolean; onToggle?: () => void; summary: string; changed: boolean; hidden?: boolean; more?: boolean };
}) {
  const bodyId = useId();
  if (card?.hidden) return null;
  const closed = !!card?.closed;
  const heading = (
    <>
      <span className="group-icon">
        <Icon name={icon} size={18} />
      </span>
      <div className="group-titles">
        <h3>
          {title}
          {closed && card?.changed && (
            <span className="group-changed" title="This card has settings of its own">
              Changed
            </span>
          )}
          {card?.more && (
            <span className="group-more" title="This card has more settings in Full view. Switch View mode to Full at the top right, or use More options at the bottom of the card.">
              <Icon name="hidden" size={12} /> More in Full
            </span>
          )}
        </h3>
        <p>{closed ? card!.summary : description}</p>
      </div>
    </>
  );
  return (
    <section className={closed ? "group closed" : "group"} id={card ? `card-${card.id}` : undefined} data-card={card?.id}>
      <header className="group-head">
        {card?.onToggle ? (
          <button type="button" className="group-toggle-head" aria-expanded={!closed} aria-controls={bodyId} onClick={card.onToggle} title={closed ? `Open ${title}` : `Close ${title}`}>
            {heading}
            <Icon name={closed ? "chevronDown" : "chevronUp"} size={18} />
          </button>
        ) : (
          heading
        )}
        {!closed && aside}
      </header>
      {!closed && (
        <div className="group-body" id={bodyId}>
          {children}
        </div>
      )}
    </section>
  );
}

const JOB_LABEL: Record<ColorJob, string> = { backdrop: "Backdrop", side: "Wash lights", mover: "Moving heads", front: "Front" };

/** For each kind of light on the stage: mix the palette across them, or pick one color. */
/**
 * Brightness per kind of light. Each starts on Auto (from the mood and
 * energy); moving a slider sets that kind's own level for this section.
 */
function BrightnessEditor({ s, rig, onChange, gesture }: { s: Section; rig: Store["project"]["rig"]; onChange: (p: Partial<Section>) => void; gesture: Gesture }) {
  const jobs = (["backdrop", "side", "mover", "front"] as ColorJob[]).filter((j) => rig.fixtures.some((f) => f.role === j));
  if (!jobs.length) return null;
  const levels = lightLevels(s);
  const set = (job: ColorJob, v: number | undefined) => {
    const next = { ...(s.brightness ?? {}) };
    if (v === undefined) delete next[job];
    else next[job] = v;
    onChange({ brightness: next });
  };
  return (
    <div className="light-brightness">
      <h4 className="subhead">Brightness</h4>
      {jobs.map((job) => {
        const { level, auto } = levels[job];
        const pct = Math.round(level * 100);
        return (
          <div key={job} className={auto ? "bright-row auto" : "bright-row"}>
            <span className="layout-job">{JOB_LABEL[job]}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pct}
              style={{ "--pct": `${pct}%` } as CSSProperties}
              aria-label={`${JOB_LABEL[job]} brightness`}
              onPointerDown={gesture.begin}
              onPointerUp={gesture.end}
              onChange={(e) => set(job, Number(e.target.value) / 100)}
            />
            <span className="bright-value">{pct}%</span>
            {auto ? (
              <span className="bright-auto" title="Set by the mood and energy. Move the slider to choose your own.">
                Auto
              </span>
            ) : (
              <button type="button" className="link small bright-reset" onClick={() => set(job, undefined)} title="Go back to the mood and energy's brightness (Auto)">
                Reset
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ColorLayoutEditor({
  s,
  rig,
  palette,
  changing,
  onChange,
  onAddToJob,
}: {
  s: Section;
  rig: Store["project"]["rig"];
  palette: string[];
  changing: boolean;
  onChange: (p: Partial<Section>) => void;
  /** Add a color (new to the section or not) to just one kind of light. */
  onAddToJob: (job: ColorJob, color: string) => void;
}) {
  const jobs = COLOR_JOBS.filter((j) => rig.fixtures.some((f) => f.role === j));
  if (!jobs.length) return null;
  const layout = colorLayoutOf(s);
  const set = (job: ColorJob, t: ColorTarget) => onChange({ colorLayout: { ...(s.colorLayout ?? {}), [job]: t } });
  /** Click a color: from Mix or white, use just that color; otherwise add it or take it out (keeping at least one). */
  const toggle = (job: ColorJob, c: string) => {
    const v = layout[job];
    const now = v === "mix" || v === "white" ? [] : (jobPalette(v, palette) as string[]);
    if (!now.length) return set(job, [c]);
    const next = now.includes(c) ? now.filter((x) => x !== c) : [...now, c];
    if (next.length) set(job, palette.filter((x) => next.includes(x)));
  };
  /** Steady, with the section, or at this kind of light's own rate. */
  const setRate = (job: ColorJob, v: string) => {
    const rates = { ...(s.colorRates ?? {}) };
    delete rates[job];
    if (v !== "steady" && v !== "section") rates[job] = v as ColorChange;
    onChange({ colorSwitch: { ...(s.colorSwitch ?? {}), [job]: v !== "steady" }, colorRates: rates });
  };
  const sectionRate = COLOR_CHANGES.find((c) => c.id === (s.colorChange === "mood" ? moodById(s.mood).colorChange : s.colorChange));
  const rateOptions: Option<string>[] = [
    { value: "steady", label: "Steady", description: "These lights keep their colors" },
    { value: "section", label: "With the section", description: `Change when the section's colors do (${changing ? sectionRate?.label.toLowerCase() ?? "" : "they're steady now"})` },
    ...COLOR_CHANGES.filter((c) => c.id !== "hold").map((c) => ({ value: c.id, label: c.label, description: "Their own rate", group: "Their own rate" })),
  ];
  return (
    <div className="color-layout">
      <h4 className="subhead">Which lights get which color</h4>
      <p className="hint layout-hint">
        Mix spreads all your colors across those lights. Or click colors to pick just the ones they use: one color puts them all in it, several spread just those. Ringed colors are in use; faded ones are on offer. The last swatch is warm white.
 The menu at the end of each row sets how often those lights change color: steady, with the section, or at their own rate.
      </p>
      {jobs.map((job) => {
        const v = layout[job];
        const mode = v === "mix" ? "mix" : v === "white" ? "white" : "pick";
        const chosen = mode === "pick" ? (jobPalette(v, palette) as string[]) : [];
        const rateNow = !switchesColors(s, job) ? "steady" : s.colorRates?.[job] ?? "section";
        const several = mode === "mix" ? palette.length > 1 : chosen.length > 1;
        return (
          <div key={job} className="layout-row">
            <span className="layout-job">{JOB_LABEL[job]}</span>
            <div className="layout-options" role="group" aria-label={`Colors for ${JOB_LABEL[job]}`}>
              <button type="button" aria-pressed={mode === "mix"} className={mode === "mix" ? "lo on" : "lo"} onClick={() => set(job, "mix")} title="Spread all the colors across these lights">
                <span className="lo-mix" style={{ background: `conic-gradient(${palette.map(cssColor).join(", ")}, ${cssColor(palette[0]!)})` }} />
                Mix
              </button>
              {palette.map((c, i) => {
                const on = chosen.includes(c);
                return (
                  <button
                    key={`${c}-${i}`}
                    type="button"
                    aria-pressed={on}
                    className={on ? "lo on" : "lo"}
                    onClick={() => toggle(job, c)}
                    title={on ? `Stop using ${colorById(c).label.toLowerCase()} on ${JOB_LABEL[job].toLowerCase()}` : `Use ${colorById(c).label.toLowerCase()} on ${JOB_LABEL[job].toLowerCase()}`}
                  >
                    <span className="lo-swatch" style={{ background: cssColor(c) }} />
                    <span className="visually-hidden">{colorById(c).label}</span>
                  </button>
                );
              })}
              <button type="button" aria-pressed={mode === "white"} className={mode === "white" ? "lo on" : "lo"} onClick={() => set(job, "white")} title="Warm white">
                <span className="lo-swatch" style={{ background: "#ffd9a8" }} />
                <span className="visually-hidden">Warm white</span>
              </button>
              <AddColor
                compact
                label={`Add a color for ${JOB_LABEL[job].toLowerCase()}`}
                title={`Add a color just for ${JOB_LABEL[job].toLowerCase()}`}
                chosen={mode === "mix" ? palette : chosen}
                full={palette.length >= MAX_COLORS}
                onAdd={(c) => onAddToJob(job, c)}
              />
              {several && (
                <span className="lo-rate" title={`How often ${JOB_LABEL[job].toLowerCase()} change color`}>
                  <Dropdown label={`How often ${JOB_LABEL[job].toLowerCase()} change color`} value={rateNow} options={rateOptions} onChange={(v) => setRate(job, v)} />
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The stage preview for a section, or the "All lights off" panel for a blackout. */
/**
 * True while a song's announcement and count-in play, before its downbeat. On stage the
 * lights wait for the downbeat, showing whatever came before (the song before's ending,
 * usually dark), so the preview shows the stage dark rather than the first section's look.
 */
const CountInContext = createContext(false);

function SectionPreview(props: { s: Section; rig: Store["project"]["rig"]; sequences?: Sequence[]; replay?: Replay; compact?: boolean; view?: PreviewView; names?: Map<number, string>; loop?: boolean; follow?: boolean }) {
  const { s, follow, replay } = props;
  const song = useContext(SongSectionsContext);
  const countingIn = useContext(CountInContext) && !!follow;
  // A section that fades in comes up over what was showing, as it will in QLC+. Two slots
  // take turns: the outgoing picture stays where it is (so it carries on moving rather
  // than starting over) and the new one comes up over it. From the song's first section,
  // or after a blackout, the lights rise from dark.
  const [fade, setFade] = useState<{ front: "a" | "b"; back: Section | null; ms: number }>({ front: "a", back: null, ms: 0 });
  const last = useRef<{ s: Section; follow: boolean; n: number }>({ s, follow: !!follow, n: replay?.n ?? 0 });
  const dark = (x: Section): Section => ({ ...newSection("blackout", x.bpm), bars: x.bars, beatsPerBar: x.beatsPerBar });
  // What plays just before a section starts: the section before it, or dark.
  const before = (x: Section): Section => {
    const i = song.findIndex((y) => y.id === x.id);
    const prev = i > 0 ? song[i - 1] : undefined;
    return prev && !isBlackout(prev) ? prev : dark(x);
  };
  useLayoutEffect(() => {
    const was = last.current;
    const n = replay?.n ?? 0;
    last.current = { s, follow: !!follow, n };
    const ms = isBlackout(s) ? 0 : entryFadeMs(s);
    let from: Section | null = null;
    if (follow && was.follow && was.s.id !== s.id) {
      // Playing on into the next section.
      from = isBlackout(was.s) ? dark(s) : was.s;
    } else if (n !== was.n && (!replay?.section || replay.section === s.id) && (replay?.at ?? 0) < 0.05) {
      // Played (or replayed) from the very start of this section.
      from = before(s);
    } else if (!follow) {
      setFade((f) => (f.back ? { ...f, back: null } : f));
      return;
    }
    if (!from || !ms) {
      setFade((f) => (f.back ? { ...f, back: null } : f));
      return;
    }
    setFade((f) => ({ front: f.front === "a" ? "b" : "a", back: from, ms }));
    const t = window.setTimeout(() => setFade((f) => ({ ...f, back: null })), ms);
    return () => window.clearTimeout(t);
  }, [s, follow, replay?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const slot = (k: "a" | "b") =>
    k === fade.front ? (
      <div key={k} className={fade.back ? "preview-over fading" : "preview-over"} style={fade.back ? ({ "--fade-ms": `${fade.ms}ms` } as CSSProperties) : undefined}>
        <SectionPicture {...props} />
      </div>
    ) : fade.back ? (
      <div key={k} className="preview-under" aria-hidden="true">
        {/* Dark is drawn as the stage with every light off, not the blackout panel. */}
        {isBlackout(fade.back) ? <StagePreview section={fade.back} rig={props.rig} compact={props.compact} view={props.view} names={props.names} loop={false} /> : <SectionPicture {...props} s={fade.back} />}
      </div>
    ) : null;
  if (countingIn) return <StagePreview section={dark(s)} rig={props.rig} compact={props.compact} view={props.view} names={props.names} loop={false} />;
  return (
    <div className="preview-crossfade">
      {slot("a")}
      {slot("b")}
    </div>
  );
}

function SectionPicture({ s, rig, sequences, replay, compact, view, names, loop }: { s: Section; rig: Store["project"]["rig"]; sequences?: Sequence[]; replay?: Replay; compact?: boolean; view?: PreviewView; names?: Map<number, string>; loop?: boolean }) {
  if (!isBlackout(s)) return <StagePreview key={`${replay?.n ?? 0}-${view ?? "front"}-${s.id}`} section={s} rig={rig} sequences={sequences} skipDelay={replay?.skip} startAt={replay?.section === s.id ? replay.at : 0} compact={compact} view={view} names={names} loop={loop} />;
  if (compact) return <div className="blackout-preview compact"><Icon name="moon" size={18} /></div>;
  return (
    <div className="blackout-preview">
      <Icon name="moon" size={26} />
      <strong>All lights off</strong>
      <span>
        {s.transition === "snap" ? "The lights cut to black" : "The lights fade to black over one bar"} for {lengthLabel(s)}.
      </span>
    </div>
  );
}

function LookEditor({
  s,
  songBpm,
  rig,
  lights,
  index,
  onChange,
  onChangeSection,
  gesture,
  popped,
  onPopOut,
  onPopIn,
  onCopyLights,
  profiles,
  onRigChange,
  sequences,
  onSequences,
  showFile,
  replay,
  onReplay,
  presets,
  onPresets,
  control,
  onControl,
  view,
  onView,
  names,
  chaserUses,
  prevSection,
  nextSection,
  previewSection,
  previewPlaying,
  stageTransportRef,
  pinTransportRef,
  others,
  onCopyLookTo,
  sectionActions,
  coach,
  onVariations,
  onLibrary,
}: {
  /** Open the look library for this section. */
  onLibrary?: () => void;
  /** Open the variations for this section. */
  onVariations?: () => void;
  /** The show coach, under the pinned stage. */
  coach?: ReactNode;
  /** Split, duplicate and delete, beside the section's name. */
  sectionActions?: ReactNode;
  /** Where a small transport sits under the pinned preview. */
  pinTransportRef?: (el: HTMLDivElement | null) => void;
  /** The song's other sections (not blackouts), to copy this look to. */
  others?: Section[];
  onCopyLookTo?: (ids: string[], withStops: boolean) => void;
  /** Whether `previewSection` is there because the song is playing (or only picked in full screen). */
  previewPlaying?: boolean;
  /** Where the song's transport floats while the preview fills the screen. */
  stageTransportRef?: (el: HTMLDivElement | null) => void;
  /** While the song plays, the section to show in the preview (the one under the playhead). */
  previewSection?: Section;
  /** The sections either side, for linking (going straight into the next). */
  prevSection?: Section;
  nextSection?: Section;
  chaserUses: Map<string, { song: string; section: string; sectionId: string }[]>;
  view: PreviewView;
  onView: (v: PreviewView) => void;
  names: Map<number, string>;
  control: ShowControl | undefined;
  onControl: (c: ShowControl) => void;
  presets: LookPreset[];
  onPresets: (next: LookPreset[]) => void;
  sequences: Sequence[];
  onSequences: (next: Sequence[]) => void;
  showFile: Workspace | null;
  replay: Replay;
  /** Play the section again; `at` (seconds in) starts it partway, as at an event. */
  onReplay: (skipDelay: boolean, at?: number) => void;
  profiles: Map<number, FixtureProfile>;
  onRigChange: (rig: Store["project"]["rig"]) => void;
  s: Section;
  songBpm: number;
  rig: Store["project"]["rig"];
  lights: Light[];
  index: number;
  onChange: (p: Partial<Section>) => void;
  /** Changes another section (the one before, for "Starts at the playhead"). */
  onChangeSection: (id: string, p: Partial<Section>) => void;
  gesture: Gesture;
  popped: boolean;
  onPopOut: () => void;
  onPopIn: () => void;
  onCopyLights: (scope: "type" | "song") => void;
}) {
  const countingIn = useContext(CountInContext);
  const mood = moodById(s.mood);
  const moodPattern = patternById(mood.pattern);
  const moodMove = MOVEMENTS.find((m) => m.id === mood.movement)!;
  const moodChange = COLOR_CHANGES.find((c) => c.id === mood.colorChange)!;
  const moveId = s.movement === "mood" ? mood.movement : s.movement;
  const changeId = s.colorChange === "mood" ? mood.colorChange : s.colorChange;
  const palette = s.colors.length ? s.colors : mood.colors;
  const pattern = patternById(s.pattern === "mood" ? mood.pattern : s.pattern);

  const moodOptions: Option<string>[] = MOODS.map((m) => ({ value: m.id, label: m.label, description: m.description, swatches: m.colors.map(cssColor), group: m.group ?? "Moods" }));
  const patternOptions: Option<string>[] = [
    { value: "mood", label: `The mood's pattern (${moodPattern.label})`, description: `${moodPattern.description}, the pattern the ${mood.label} mood suggests` },
    ...PATTERNS.map((p) => ({ value: p.id, label: p.label, description: p.description, group: PATTERN_GROUP[p.id] ?? "More" })),
  ];
  const moveIcon = (path: string) => (
    <svg className="opt-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  const moveOptions: Option<string>[] = [
    { value: "mood", label: `Follow the mood (${moodMove.label})`, description: moodMove.description, icon: moveIcon(moodMove.icon) },
    ...MOVEMENTS.map((m) => ({ value: m.id, label: m.label, description: m.description, icon: moveIcon(m.icon) })),
  ];
  const changeOptions: Option<string>[] = [{ value: "mood", label: `Follow the mood (${moodChange.label.toLowerCase()})` }, ...COLOR_CHANGES.map((c) => ({ value: c.id, label: c.label }))];
  const hasMovers = rig.fixtures.some((f) => f.role === "mover");
  const positions = rig.positions ?? [];
  const aimed = s.aim ? positions.find((p) => p.id === s.aim) : undefined;
  // A new color isn't handed to every light on "Mix": those keep the colors
  // they had, and the new one goes only where it's picked.
  const setColors = (colors: string[]) => {
    const added = colors.some((c) => !palette.includes(c));
    if (!added || !palette.length) return onChange({ colors });
    const layoutNow = colorLayoutOf(s);
    const kept = { ...(s.colorLayout ?? {}) };
    for (const j of COLOR_JOBS) if (layoutNow[j] === "mix") kept[j] = [...palette];
    onChange({ colors, colorLayout: kept });
  };
  /** A color for one kind of light only: added to the section's colors if it's new, and picked for that row. */
  const addToJob = (job: ColorJob, c: string) => {
    const layoutNow = colorLayoutOf(s);
    const v = layoutNow[job];
    const current = v === "white" ? [] : v === "mix" ? [...palette] : (jobPalette(v, palette) as string[]);
    if (current.includes(c)) return;
    const isNew = !palette.includes(c);
    if (isNew && palette.length >= MAX_COLORS) return;
    const colors = isNew ? [...palette, c] : palette;
    const next = { ...(s.colorLayout ?? {}) };
    // Rows on Mix keep the colors they had, so the new one goes only here.
    if (isNew) for (const j of COLOR_JOBS) if (j !== job && layoutNow[j] === "mix") next[j] = [...palette];
    next[job] = colors.filter((x) => current.includes(x) || x === c);
    onChange({ colors, colorLayout: next });
  };
  const moveDef = MOVEMENTS.find((m) => m.id === moveId);
  // What will really run: slowed down when the heads can't get round the shape in time.
  const timing = moverTiming(s, moveDef ?? { bars: 0, width: 0, height: 0 }, rig);
  const cycleBeats = timing.beats;
  const moverProfiles = rig.fixtures.filter((f) => f.role === "mover").flatMap((f) => (profiles.get(f.fixtureId) ? [profiles.get(f.fixtureId)!] : []));
  const nameOf = new Map(lights.map((l) => [l.id, l.name]));
  const focusOptions = (["SL", "C", "SR"] as Side[]).map((side) => ({ side, ids: focusLights({ fixtures: rig.fixtures.filter((f) => lights.some((l) => l.id === f.fixtureId)) }, side) }));
  const focusIds = s.focus === "all" ? [] : focusOptions.find((f) => f.side === s.focus)?.ids ?? [];
  const sideName: Record<Side, string> = { SL: "Stage left", C: "Center", SR: "Stage right" };
  const blackout = isBlackout(s);
  const hasMoversAll = rig.fixtures.some((f) => f.role === "mover");
  // Heads without a front pan: the preview can only sketch where they point.
  const unfacedHeads = rig.fixtures.filter((f) => f.role === "mover" && f.panFront === undefined).length;
  /**
   * A small preview for beside an open list, leaving the main one alone: `section` (usually this
   * one, changed) looping on the stage, with chasers not saved yet (`extra`) added for it.
   */
  // Hovering an effect card (off): a small preview beside it of the section with the effect on.
  const [cardPeek, setCardPeek] = useState<{ id: string; el: HTMLElement } | null>(null);
  const mini = (title: string, section: Section, extra: Sequence[] = [], note?: string): ReactNode => (
    <>
      <div className="peek-title">
        <strong>{title}</strong>
        {note && <small>{note}</small>}
      </div>
      <StagePreview key={`${title}-${section.bars}-${extra.map((q) => q.id).join()}`} section={section} rig={rig} sequences={extra.length ? [...sequences, ...extra] : sequences} compact view={view} names={names} skipDelay loop />
    </>
  );
  // A mood only shows where the section follows it: its own colors, color changes,
  // movement or brightness hide it. Previewing a mood shows all of it, and picking
  // one asks whether to take all of it (as previewed) or only the mood.
  const ownOverMood = [s.colors.length > 0 && "colors", s.colorChange !== "mood" && "color changes", hasMoversAll && s.movement !== "mood" && "movement", Object.keys(s.brightness ?? {}).length > 0 && "brightness"].filter((x): x is string => !!x);
  const wholeMood = (m: string): Partial<Section> => ({ mood: m, colors: [], colorChange: "mood", movement: "mood", brightness: undefined, colorLayout: undefined, colorSwitch: undefined, colorRates: undefined });
  const pickMood = async (m: string) => {
    if (m === s.mood) return;
    if (!ownOverMood.length) return onChange({ mood: m });
    const label = moodById(m).label;
    const list = ownOverMood.length > 1 ? `${ownOverMood.slice(0, -1).join(", ")} and ${ownOverMood[ownOverMood.length - 1]}` : ownOverMood[0];
    const all = await askConfirm({
      title: `Use all of the ${label} mood?`,
      message: (
        <>
          <strong>{s.name}</strong> has its own {list}, so changing only the mood would barely show. Use {label}'s {list} too, as the preview showed, or keep yours and change only the mood?
        </>
      ),
      confirmLabel: `Use all of ${label}`,
      cancelLabel: "Keep mine",
    });
    onChange(all ? wholeMood(m) : { mood: m });
  };

  // ---- collapsible cards: what each one says when closed, and whether it has settings of its own
  const [closed, setClosed] = useClosedCards();
  const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const ownLights = Object.keys(s.lights ?? {}).length;
  const hasExtras = Object.keys(s.extras ?? {}).length > 0;
  const usedSequences = (s.sequences ?? []).flatMap((u) => sequences.filter((q) => q.id === u.id));
  // Playing from further down the page: bring the preview into view first, then play.
  const previewRef = useRef<HTMLElement>(null);
  const playInView = (skipDelay: boolean, at?: number) => {
    const el = previewRef.current;
    if (!popped && el) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) {
        el.scrollIntoView({ behavior: reduceMotionPref() ? "auto" : "smooth", block: "start" });
        window.setTimeout(() => onReplay(skipDelay, at), 450);
        return;
      }
    }
    onReplay(skipDelay, at);
  };
  const effectsOn = EFFECTS.filter((e) => s.effects[e.id]);
  const beamBits = [
    s.beam?.zoom !== undefined ? `${ZOOMS.reduce((a, b) => (Math.abs((b.zoom ?? 9) - s.beam!.zoom!) < Math.abs((a.zoom ?? 9) - s.beam!.zoom!) ? b : a)).label.toLowerCase()} zoom` : "",
    s.beam?.strobe ? `${s.beam.strobe} strobe` : "",
    s.beam?.gobo ? s.beam.gobo : "",
    s.beam?.prism ? "prism" : "",
  ].filter(Boolean);
  const typeDefault = sectionTypeById(s.type).transition;
  const transitionLabel = blackout ? (s.transition === "snap" ? "Cut to black" : "Fade to black") : s.transition === "snap" ? "Changes instantly" : `Fades in over ${fadeLabel(s)}`;
  // ---- Simple / Full: what shows. Hidden settings keep working;
  // a card says when it has some in use, and "More options" shows them here.
  const { level } = useLevel();
  // Timing's Full panels (a section's own cue, its click-track words) in Simple: shown when set.
  const timingMore = useReveal();
  const clickCtx = useContext(ClickContext);
  const clickOn = !!clickCtx?.on && clickCtx.voice !== false;
  const showOnStage = timingMore.on || !!s.trigger;
  const showSpoken = timingMore.on || !!s.cue || (s.callouts ?? []).length > 0;
  const [peek, setPeek] = useState<Set<string>>(new Set());
  const sees = (id: string, min: Level) => atLeast(level, min) || peek.has(id);
  // One button per card, even when it reveals several groups of settings: [id, items] pairs.
  const moreOf = (groups: [string, [Level, boolean][]][]) => {
    const live = groups.map(([id, items]) => [id, items.filter(([min]) => !sees(id, min))] as const).filter(([, hidden]) => hidden.length);
    if (!live.length) return null;
    const used = live.reduce((n, [, hidden]) => n + hidden.filter(([, set]) => set).length, 0);
    return <MoreOptions used={used} onShow={() => setPeek(new Set([...peek, ...live.map(([id]) => id)]))} />;
  };
  // What each card hides in Simple (the same lists its "More options" uses),
  // so its header can say there's more there in Full.
  const hiddenIn = (groups: [string, [Level, boolean][]][]) => groups.reduce((n, [id, items]) => n + items.filter(([min]) => !sees(id, min)).length, 0);
  const songSections = useContext(SongSectionsContext);
  const playhead = useContext(PlayheadContext);
  const cards: Record<string, { summary: string; changed: boolean }> = {
    mood: { summary: `${mood.label}, ${lower(energyOf(s.energy).label)} energy${Object.keys(s.brightness ?? {}).length ? ", own brightness" : ""}`, changed: Object.keys(s.brightness ?? {}).length > 0 },
    colors: {
      summary: `${palette.map((c) => colorById(c).label).join(", ")} · ${lower(COLOR_CHANGES.find((c) => c.id === changeId)?.label ?? "")}`,
      changed: s.colors.length > 0 || Object.keys(s.colorLayout ?? {}).length > 0 || Object.keys(s.colorSwitch ?? {}).length > 0 || s.colorChange !== "mood" || s.colorFade,
    },
    // Lights: the focus (a spotlight on one player) and any lights with settings of their own.
    lights: {
      summary: [s.focus === "all" ? "" : `Spotlight on ${lower(sideName[s.focus])}`, ownLights ? `${ownLights} ${ownLights === 1 ? "light has" : "lights have"} settings of their own` : "", hasExtras ? "extra channels set" : ""].filter(Boolean).join(" · ") || "No focus; every light follows the settings above",
      changed: ownLights > 0 || hasExtras || s.focus !== "all",
    },
    pattern: {
      summary: pattern.algorithm
        ? [`${pattern.label} on ${patternTargets(s, rig).length} lights`, s.patternSpeed ? (PATTERN_SPEEDS.find((x) => x.speed === s.patternSpeed)?.label.toLowerCase() ?? "") : ""].filter(Boolean).join(" · ")
        : pattern.label,
      changed: s.pattern !== "solid",
    },
    movers: {
      summary: hasMovers
        ? [aimed?.name ?? "Home position", MOVEMENTS.find((m) => m.id === moveId)?.label ?? "", moveId !== "static" && s.moverBeats ? `${MOVER_SPEEDS.find((m) => m.beats === s.moverBeats)?.label.toLowerCase() ?? `${s.moverBeats} beats`}` : "", ...beamBits].filter(Boolean).join(" · ")
        : "No moving heads on your stage",
      changed: !!s.aim || s.movement !== "mood" || s.moverSpread !== "together" || !!s.beam || !!s.moverBeats,
    },
    // Effects: the built-in effects and any chasers, both layered on top of the look.
    effects: {
      summary: effectsOn.map((e) => e.label).join(", ") || "None",
      changed: effectsOn.length > 0,
    },
    chasers: {
      summary: usedSequences.map((q) => q.name).join(", ") || "None",
      changed: usedSequences.length > 0,
    },
    events: {
      summary: (s.stops ?? []).length ? `${(s.stops ?? []).length} ${(s.stops ?? []).length === 1 ? "event" : "events"}: ${[...new Set(stopsOf(s).map((x) => stopLabel(x, songSections).toLowerCase()))].join(", ") || "all switched off"}` : "None",
      changed: (s.stops ?? []).length > 0,
    },
    timing: {
      summary: `${transitionLabel} · ${s.autoAdvance && nextSection ? `goes straight into ${nextSection.name}` : prevSection?.autoAdvance ? `linked after ${prevSection.name}` : "waits for the next cue"}${control?.cueing === "step" ? (s.trigger ? ` · ${triggerText(s.trigger, control)}` : "") : triggerFor(control, s, index) ? ` · ${triggerText(triggerFor(control, s, index), control)}` : ""}`,
      changed: s.transition !== typeDefault || s.autoAdvance || !!s.trigger,
    },
  };
  const showChasers = sees("sequences", "full") || (s.sequences ?? []).length > 0;
  const visibleCards = blackout ? ["timing"] : Object.keys(cards).filter((id) => id !== "chasers" || showChasers);
  // The cards come in five steps, in the order a look is usually built.
  const visibleSteps = STEPS.filter((st) => st.cards.some((c) => visibleCards.includes(c)));
  // ---- Tabs: one card at a time, or "All" for the long page with every card.
  const [tab, setTabState] = useState<string>(rememberedTab);
  const [loop, setLoopState] = useState<boolean>(rememberedLoop);
  const setLoop = (on: boolean) => {
    setLoopState(on);
    rememberLoop(on);
  };
  const setTab = (id: string) => {
    setTabState(id);
    rememberTab(id);
  };
  // An event's number on the timeline was clicked: open Events, and that event in it
  // (asked for here, since the Events editor may not be on the page yet).
  const [askEvent, setAskEvent] = useState<{ id: string; n: number } | null>(null);
  useCommands((c) => {
    if (c.type !== "show-stop") return;
    if (tab !== "all" && tab !== "events") setTab("events");
    setAskEvent((a) => ({ id: c.id, n: (a?.n ?? 0) + 1 }));
  });
  // Cards fold away (to a one-line summary) in All, and in a step with more
  // than one card; a step with one card has nothing to fold it out of the way of.
  const foldable = (id: string) => tab === "all" || (STEPS.find((st) => st.cards.includes(id))?.cards.filter((c) => visibleCards.includes(c)).length ?? 0) > 1;
  const card = (id: string) => ({
    ...cards[id]!,
    id,
    more: hiddenIn((hides as Record<string, Hidden | undefined>)[id] ?? []) > 0,
    hidden: tab !== "all" && !STEPS.find((st) => st.id === shownTab)?.cards.includes(id),
    closed: foldable(id) && closed.has(id),
    onToggle:
      foldable(id)
        ? () => {
            const next = new Set(closed);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            setClosed(next);
          }
        : undefined,
  });
  const allClosed = visibleCards.every((id) => closed.has(id));

  const shape = s.moverShape ?? {};
  // A floor head at tilt 128 points straight up; pan then only turns the
  // beam round its own axis, so a sweep or circle shrinks to a small wobble.
  const pointsUp = rig.fixtures.filter((f) => f.role === "mover" && Math.abs(aimOf(s, rig, f).tilt + (shape.tiltNudge ?? 0) - 128) < UPRIGHT_TILT);
  const proShapeSet = shape.width !== undefined || shape.height !== undefined || !!shape.rotation || !!shape.panNudge || !!shape.tiltNudge || !!shape.fan;
  const setShape = (patch: Partial<MoverShape>) => {
    const next: MoverShape = { ...shape, ...patch };
    for (const k of Object.keys(next) as (keyof MoverShape)[]) if (next[k] === undefined) delete next[k];
    onChange({ moverShape: Object.keys(next).length ? next : undefined });
  };
  const showOwnLights = sees("lights", "full") || ownLights > 0;
  type Hidden = [string, [Level, boolean][]][];
  const hides: Record<"mood" | "colors" | "pattern" | "movers" | "effects" | "lights", Hidden> = {
    mood: [["mood", [["full", Object.keys(s.brightness ?? {}).length > 0]]]],
    colors: [["colors", [["full", s.colorFade || Object.keys(s.colorLayout ?? {}).length > 0 || Object.keys(s.colorSwitch ?? {}).length > 0 || Object.keys(s.colorRates ?? {}).length > 0]]]],
    pattern: pattern.algorithm ? [["pattern", [["full", !!s.patternTargets]]]] : [],
    movers: hasMovers ? [["movers", [["full", s.moverSpread !== "together" || !!s.moverBeats || !!s.beam], ...(moveId !== "static" ? ([["full", proShapeSet]] as [Level, boolean][]) : [])]]] : [],
    effects: [
      ...(effectsOn.length > 0 ? ([["effects", [["full", Object.keys(s.effectTargets ?? {}).length > 0 || !!s.effects.lightningDelaySec || !!s.effects.strobeColor || !!s.effects.strobeOnly || !!s.effects.strobeRate]]]] as Hidden) : []),
      ...(!showChasers ? ([["sequences", [["full", usedSequences.length > 0]]]] as Hidden) : []),
    ],
    lights: !showOwnLights ? [["lights", [["full", ownLights > 0 || hasExtras]]]] : [],
  };

  // ---- the bar that stays at the top: jump to a card, see which one you're in,
  // and a small copy of the preview once the big one has scrolled away.
  const navIds = visibleSteps.map((st) => st.id);
  const navRef = useRef<HTMLDivElement>(null);
  // The tab you picked, or the first one this section has (a blackout has only Timing).
  const shownTab = tab === "all" ? null : navIds.includes(tab) ? tab : (navIds[0] ?? null);
  const [previewGone, setPreviewGone] = useState(false);
  useEffect(() => {
    const el = previewRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setPreviewGone(false);
      return;
    }
    const io = new IntersectionObserver(([e]) => setPreviewGone(!!e && e.intersectionRatio < 0.35 && e.boundingClientRect.top < 0), { threshold: [0, 0.35, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [popped]);
  /** Go to a step, or to a card (opening the step it's in and scrolling to it). */
  const pickTab = (id: string) => {
    const step = id === "all" ? undefined : STEPS.find((st) => st.id === id || st.cards.includes(id));
    const isCard = !!step && step.id !== id;
    if (isCard && tab === "all") {
      document.getElementById(`card-${id}`)?.scrollIntoView({ behavior: reduceMotionPref() ? "auto" : "smooth", block: "start" });
      return;
    }
    setTab(step?.id ?? id);
    // If you've scrolled down, bring the top of the new step up under the bar,
    // or the card that was asked for.
    requestAnimationFrame(() => {
      const card = isCard && step!.cards[0] !== id ? document.getElementById(`card-${id}`) : null;
      if (card) return card.scrollIntoView({ behavior: reduceMotionPref() ? "auto" : "smooth", block: "start" });
      const host = navRef.current?.parentElement;
      if (host && host.getBoundingClientRect().top < 0) window.scrollTo({ top: window.scrollY + host.getBoundingClientRect().top, behavior: "auto" });
    });
  };

  // How wide the stage column is, when you've dragged the handle between it and the settings.
  const layoutRef = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useStageWidth();

  return (
    <article className="editor" aria-label={`Editing ${s.name}`}>
      <div className="editor-layout" ref={layoutRef} style={stageW ? ({ "--stage-user": `${stageW}px` } as CSSProperties) : undefined}>
      <header className="editor-head">
        <div className="editor-id">
          <span className="editor-num" aria-hidden="true">{index + 1}</span>
          <div className="editor-id-text">
            <input className="editor-name" aria-label="Section name" value={s.name} onChange={(e) => onChange({ name: e.target.value })} />
            <p className="editor-meta">
              <span className="swatch-row">{blackout ? <i className="hatch" /> : paletteOf(s).map((c, k) => <i key={k} style={{ background: c }} />)}</span>
              <span>{blackout ? "All lights off" : `${mood.label}, ${lower(energyOf(s.energy).label)} energy`}</span>
              <span className="editor-meta-time">
                Bar {sectionStartBar(songSections, index)} ({fmt(songSections.slice(0, index).reduce((t, x) => t + sectionMs(x), 0))}) · {lengthLabel(s)} ({fmt(sectionMs(s))}) at {s.bpm} BPM
              </span>
            </p>
          </div>
          <label className="editor-type" title="The kind of section. Changing it sets a matching mood, energy and start.">
            <span className="editor-type-label">Section type</span>
            <Dropdown
              label="Section type"
              className="type-pick"
              value={s.type}
              options={SECTION_TYPES.map((t) => ({ value: t.id, label: t.label }))}
              onChange={(type) => {
                const t = sectionTypeById(type);
                const renamed = SECTION_TYPES.some((x) => x.label === s.name) || !s.name;
                onChange({ type: t.id, ...(renamed ? { name: t.label } : {}), mood: t.mood, energy: t.energy, transition: t.transition });
              }}
            />
          </label>
          {/* Split, duplicate, delete: beside the section's name and type, as they're about the section itself. */}
          {sectionActions && <div className="editor-manage" aria-label="Section">{sectionActions}</div>}
        </div>
        <div className="editor-toolbar" role="toolbar" aria-label={`${s.name}: actions`}>
          {!blackout && (
            <div className="toolbar-group creative">
              {onVariations && (
                <button type="button" className="tool-btn feature" onClick={onVariations} title="See three other ways this section could look, side by side">
                  <Icon name="sparkle" size={16} />
                  <strong>Try variations</strong>
                </button>
              )}
              {onLibrary && (
                <button type="button" className="tool-btn" onClick={onLibrary} title="Ready-made looks by genre, to start this section from">
                  <Icon name="stack" size={15} /> Look library
                </button>
              )}
              {onCopyLookTo && others && others.length > 0 && <CopyLook s={s} others={others} onCopy={onCopyLookTo} />}
            </div>
          )}
        </div>
      </header>

      <div className="editor-grid">
        <div className="editor-preview">
          <div className="stage-caption" aria-hidden="true">
            <span className="card-nav-num">{index + 1}</span>
            <strong>{s.name || "Untitled section"}</strong>
            <span className="swatch-row">{blackout ? <i className="hatch" /> : paletteOf(s).map((c, k) => <i key={k} style={{ background: c }} />)}</span>
          </div>
          {popped ? (
            <div className="preview-docked">
              <Icon name="popout" size={16} />
              <span>The stage preview is in its own window.</span>
              <button type="button" className="link small" onClick={onPopIn}>
                Put it back here
              </button>
            </div>
          ) : (
            <figure className="preview-figure" ref={previewRef}>
              <div className="preview-frame">
                {/* While the song plays it moves from section to section itself: looping a
                    section would start it over at its end, a moment before the next one takes over. */}
                <SectionPreview s={previewSection ?? s} rig={rig} sequences={sequences} replay={replay} view={view} names={names} loop={loop && !previewPlaying} follow={!!previewPlaying} />
                {/* Replay, where the eye already is: over the stage, on hover. Not while the
                    song plays (it moves on by itself). */}
                {!previewPlaying && (
                  <button type="button" className="preview-replay" onClick={() => onReplay(false)} aria-label="Replay this section from its start" title="Replay this section from its start">
                    <Icon name="reset" size={22} />
                    <span>Replay section</span>
                  </button>
                )}
                {/* What the preview shows, always: the section you're editing, or what's playing. */}
                {(
                  <span className={previewPlaying ? "preview-playing on" : "preview-playing"}>
                    {previewPlaying && countingIn ? "Counting in: the stage waits, dark" : previewPlaying ? `▶ Playing: ${previewSection?.name ?? s.name}` : previewSection && previewSection.id !== s.id ? `Showing: ${previewSection.name}` : `${s.name} · editing`}
                  </span>
                )}
                <div className="preview-views" role="radiogroup" aria-label="View the stage from">
                  {(
                    [
                      ["front", "Audience"],
                      ["above", "Above"],
                    ] as const
                  ).map(([v, label]) => (
                    <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? "on" : ""} onClick={() => onView(v)} title={v === "front" ? "The stage as the audience sees it" : "From above: where every light sits and where the moving heads point"}>
                      {label}
                    </button>
                  ))}
                  <button type="button" role="switch" aria-checked={loop} className={loop ? "on loop" : "loop"} onClick={() => setLoop(!loop)} title={loop ? "Starts the section over when it ends. Click to play it once." : "Plays the section once. Click to start it over each time it ends."}>
                    <Icon name="repeat" size={13} /> Loop
                  </button>
                  {!previewPlaying && (
                    <button type="button" className="replay" onClick={() => onReplay(false)} title={s.transition !== "snap" && !blackout ? "Play this section from its start, fading in from the section before it (or from dark)" : "Play this section from its start"}>
                      <Icon name="reset" size={13} /> Replay
                    </button>
                  )}
                </div>
                <div className="stage-transport" ref={stageTransportRef} />
                <div className="preview-tools">
                  <button
                    type="button"
                    className="preview-popout"
                    onClick={(e) => {
                      const frame = (e.currentTarget as HTMLElement).closest(".preview-frame") as HTMLElement | null;
                      if (document.fullscreenElement) void document.exitFullscreen();
                      else void frame?.requestFullscreen?.();
                    }}
                    title="Fill the screen with the preview (Esc to come back)"
                  >
                    <Icon name="expand" size={15} /> <span className="tool-label">Full screen</span>
                  </button>
                  <button type="button" className="preview-popout" onClick={onPopOut} title="Open the preview in a floating window you can move and resize">
                    <Icon name="popout" size={15} /> <span className="tool-label">Pop out</span>
                  </button>
                </div>
              </div>
              <figcaption className="hint">
                {blackout ? "A blackout: a gap, a pause or a dramatic stop with no lights." : "A sketch of this section on your stage, at its tempo."}
                {!blackout && unfacedHeads > 0 && (
                  <span className="preview-unfaced">
                    {" "}
                    <Icon name="info" size={13} /> Where the moving heads point is a guess here: {unfacedHeads === 1 ? "one head doesn't" : `${unfacedHeads} heads don't`} know which way is the audience yet. Set <strong>Where it faces</strong> for each on the Stage page.
                  </span>
                )}
              </figcaption>
            </figure>
          )}
          <div className="pin-transport" ref={pinTransportRef} />
          {coach}
        </div>

        <StageSplitter layout={layoutRef} width={stageW} onWidth={setStageW} />
        <div className="editor-controls">
          <CardNav
            ref={navRef}
            editing={
              <>
                <span className="card-nav-num">{index + 1}</span>
                <span className="card-nav-label">Editing</span>
                <strong className="card-nav-name">{s.name || "Untitled section"}</strong>
                <span className="swatch-row">{blackout ? <i className="hatch" /> : paletteOf(s).map((c, k) => <i key={k} style={{ background: c }} />)}</span>
              </>
            }
            items={[
              ...visibleSteps.map((st) => {
                const own = st.cards.filter((c) => visibleCards.includes(c));
                return { id: st.id, label: st.label, icon: st.icon, changed: own.some((c) => cards[c]!.changed), summary: own.map((c) => `${CARD_LABELS[c]?.label ?? c}: ${cards[c]!.summary}`).join("; ") };
              }),
              ...(navIds.length > 1 ? [{ id: "all", label: "All", icon: "stack" as IconName, changed: false, summary: "" }] : []),
            ]}
            active={shownTab ?? "all"}
            onJump={pickTab}
            mini={
              previewGone && !popped ? (
                <button type="button" className="card-nav-mini" onClick={() => previewRef.current?.scrollIntoView({ behavior: reduceMotionPref() ? "auto" : "smooth", block: "start" })} title="Back up to the full preview">
                  <SectionPreview s={s} rig={rig} sequences={sequences} replay={replay} compact view={view} names={names} />
                </button>
              ) : null
            }
            onPlay={previewGone || popped ? () => onReplay(false) : undefined}
          />
          {/* Presets are whole looks, so they sit with the overall feel: on the Look step (and All). */}
          {!blackout && (tab === "all" || shownTab === "look") && <PresetBar s={s} presets={presets} onSection={onChange} onPresets={onPresets} />}
          {tab === "all" && (
            <div className="cards-bar">
              <button
                type="button"
                className="ghost small"
                onClick={() => {
                  const next = new Set(closed);
                  for (const id of visibleCards) {
                    if (allClosed) next.delete(id);
                    else next.add(id);
                  }
                  setClosed(next);
                }}
              >
                <Icon name={allClosed ? "chevronDown" : "chevronUp"} size={16} />
                {allClosed ? "Expand all" : "Collapse all"}
              </button>
            </div>
          )}
          {!blackout && (
            <>
          <Group card={card("mood")} icon="sun" title="Mood and energy" description="The overall feel. The mood sets starting colors and movement, and suggests a pattern; energy sets brightness and speed. Fine-tune brightness for each kind of light below.">
            <Panel>
            <Row label="Mood" hint={(() => {
              // The mood is a starting point: each of these follows it until you set it in its tab.
              const parts = [
                { tab: "colors", label: "Colors", plain: "one warm white", follows: s.colors.length === 0 },
                { tab: "colors", label: "Color changes", plain: "steady", follows: s.colorChange === "mood" },
                { tab: "pattern", label: "Pattern", plain: "none", follows: s.pattern === "mood" },
                { tab: "movers", label: "Movement", plain: "still heads", follows: s.movement === "mood", hide: !hasMovers },
              ].filter((x) => !x.hide);
              const link = (x: (typeof parts)[number]) => (
                <button key={x.label} type="button" className="link small" onClick={() => pickTab(x.tab)}>
                  {x.label}
                </button>
              );
              const follow = parts.filter((x) => x.follows);
              const own = parts.filter((x) => !x.follows);
              const list = (xs: typeof parts) => xs.flatMap((x, i) => [i ? (i === xs.length - 1 ? " and " : ", ") : "", link(x)]);
              if (s.mood === "custom")
                return (
                  <p className="hint mood-parts">
                    {follow.length ? (
                      <>
                        Custom suggests nothing, so these stay plain until you set them: {follow.flatMap((x, i) => [i ? (i === follow.length - 1 ? " and " : ", ") : "", link(x), ` (${x.plain})`])}.{" "}
                      </>
                    ) : (
                      <>Every part of this look is your own. </>
                    )}
                    {own.length ? <>Your own: {list(own)}. </> : null}
                    Energy sets the brightness and pace.
                  </p>
                );
              return (
                <p className="hint mood-parts">
                  {follow.length ? <>From the mood: {list(follow)}. </> : <>Nothing follows the mood anymore; it still sets brightness with the energy. </>}
                  {own.length ? <>Your own: {list(own)}. </> : null}
                  Set any of them in its tab to make it your own.
                </p>
              );
            })()}>
              <Dropdown label="Mood" value={s.mood} options={moodOptions} onChange={(m) => void pickMood(m)} className="wide" peek={(m) => mini(`The ${moodById(m).label} mood`, { ...s, ...wholeMood(m) })} />
            </Row>
            <Row label="Energy" hint="Brightness and pace.">
              <EnergyMeter value={s.energy} onChange={(energy) => onChange({ energy })} labels={ENERGY} />
            </Row>
            </Panel>
            {sees("mood", "full") && (
              <Panel title="Brightness" description="Each kind of light, over or under what the energy gives it.">
                <Row stack>
                  <BrightnessEditor s={s} rig={rig} onChange={onChange} gesture={gesture} />
                </Row>
              </Panel>
            )}
            {moreOf(hides.mood)}
          </Group>

          <Group card={card("colors")} icon="palette" title="Colors" description={`The section's colors (up to ${MAX_COLORS}), then which ones each kind of light uses and whether they change over time. A + on a row adds a color for those lights only; the other rows show it faded, in case you want it there too.`}>
            <Panel title="Palette">
              <Row stack>
                <PaletteEditor colors={s.colors} fallback={mood.colors} onChange={setColors} />
              </Row>
              <Row label="Switch between colors" hint="For lights that change with the section.">
                <Dropdown label="Color changes" value={s.colorChange} options={changeOptions} onChange={(v) => onChange({ colorChange: v as Section["colorChange"] })} peek={(v) => mini(changeOptions.find((o) => o.value === v)?.label ?? v, { ...s, colorChange: v as Section["colorChange"] })} />
              </Row>
              {changeId !== "hold" && sees("colors", "full") && <SwitchRow checked={s.colorFade} onChange={(colorFade) => onChange({ colorFade })} label="Crossfade" hint="Blend into the next color instead of jumping." />}
            </Panel>
            {sees("colors", "full") && (
              <Panel title="Which lights get which color" description="Mix spreads all your colors across those lights; or click colors to pick the ones they use. Ringed colors are in use, faded ones are on offer, and the last is warm white. The menu on a row sets how often those lights change color.">
                <Row stack>
                  <ColorLayoutEditor s={s} rig={rig} palette={palette} changing={changeId !== "hold"} onChange={onChange} onAddToJob={addToJob} />
                </Row>
              </Panel>
            )}
            {moreOf(hides.colors)}
          </Group>


          <Group card={card("pattern")} icon="backdrop" title="Pattern" description="An animated pattern, like waves or rain, that runs across a set of lights. It works best on bars or pixel lights.">
            <Panel>
            <Row label="Pattern" hint={pattern.algorithm ? pattern.description : "No pattern: the lights keep the look."}>
              <Dropdown label="Pattern" value={s.pattern} options={patternOptions} onChange={(p) => onChange({ pattern: p })} className="wide" peek={(p) => mini(patternOptions.find((o) => o.value === p)?.label ?? p, { ...s, pattern: p })} />
            </Row>
            {pattern.algorithm && (
              <Row
                label="Speed"
                hint={
                  s.patternSpeed
                    ? `${PATTERN_SPEEDS.find((x) => x.speed === s.patternSpeed)?.hint ?? `${s.patternSpeed} times its usual pace`}, whatever the section's energy.`
                    : `Auto follows the section's energy: ${lower(energyOf(s.energy).label)} energy runs it at ${energyOf(s.energy).speed === 1 ? "its usual pace" : `${energyOf(s.energy).speed}× its usual pace`}.`
                }
              >
                <Segmented
                  label="Pattern speed"
                  value={s.patternSpeed ? String(s.patternSpeed) : "auto"}
                  onChange={(v) => onChange({ patternSpeed: v === "auto" ? undefined : Number(v) })}
                  options={[{ value: "auto", label: "Auto" }, ...PATTERN_SPEEDS.map((x) => ({ value: String(x.speed), label: x.label, title: x.hint }))]}
                />
              </Row>
            )}
            {pattern.algorithm && sees("pattern", "full") && (
              <Row label="Runs on" hint={patternTargets(s, rig).length === 0 ? "Choose some lights for the pattern to run on; you have no backdrop lights." : s.patternTargets ? "The lights you chose." : "The backdrop lights, unless you choose others."} className={patternTargets(s, rig).length === 0 ? "prow-warn" : ""}>
                <LightPicker title="Pattern runs on" chosen={patternTargets(s, rig)} custom={!!s.patternTargets} lights={lights} needsRgb onChange={(ids) => onChange({ patternTargets: ids })} />
              </Row>
            )}
            {pattern.algorithm && !sees("pattern", "full") && patternTargets(s, rig).length === 0 && <Row className="prow-warn" hint="Choose some lights for the pattern to run on; you have no backdrop lights." />}
            </Panel>
            {moreOf(hides.pattern)}
          </Group>

          <Group card={card("movers")} icon="mover" title="Moving heads" description="Where the moving heads point in this section, and how they move. Any movement runs around the place they point.">
            {hasMovers ? (
              <>
                <Panel title="Where they point">
                <Row label="Position" hint={aimed ? undefined : "Each head rests where you set its home position on the Stage page. Pick or add a position to point them somewhere else."}>
                  <Dropdown
                    label="Where they point"
                    value={aimed ? aimed.id : "home"}
                    options={[
                      // Adding a new one first, so it isn't buried under a long list of positions.
                      { value: "new:", label: "New position…", description: "A new position with its own name: set it up below", group: "Add a position" },
                      ...unusedSuggestions(rig).map((n) => ({ value: `new:${n}`, label: n, description: "New: set it up below", group: "Add a position" })),
                      { value: "home", label: "Home position", description: "Where each head rests, set on the Stage page", group: "Your positions" },
                      ...positions.map((p) => ({ value: p.id, label: p.name, group: "Your positions" })),
                    ]}
                    peek={(v) => (v.startsWith("new:") ? null : mini(v === "home" ? "Home position" : (positions.find((p) => p.id === v)?.name ?? "Position"), { ...s, aim: v === "home" ? undefined : v }))}
                    onChange={(v) => {
                      if (v.startsWith("new:")) {
                        const p = makePosition(rig, v.slice(4) || `Position ${positions.length + 1}`);
                        onRigChange({ ...rig, positions: [...positions, p] });
                        onChange({ aim: p.id });
                      } else onChange({ aim: v === "home" ? undefined : v });
                    }}
                    className="wide"
                  />
                </Row>
                {aimed && (
                  <Row stack>
                  <div className="aim-editor">
                    <div className="position-title">
                      <input className="position-name" value={aimed.name} aria-label="Position name" onChange={(e) => onRigChange({ ...rig, positions: positions.map((x) => (x.id === aimed.id ? { ...x, name: e.target.value } : x)) })} />
                    </div>
                    <PositionEditor rig={rig} position={aimed} names={(f) => lights.find((l) => l.id === f.fixtureId)?.name ?? `Fixture ${f.fixtureId}`} onChange={(p) => onRigChange({ ...rig, positions: positions.map((x) => (x.id === p.id ? p : x)) })} />
                    <p className="hint">Changes here apply to every section that points the heads at "{aimed.name}". Find good values in QLC+'s Simple Desk; the preview only sketches the aim.</p>
                  </div>
                  </Row>
                )}
                </Panel>
                <Panel title="How they move">
                <Row label="Movement" hint={moveId === "static" ? "The heads hold still where they point." : "The shape they trace around where they point."}>
                  <Dropdown label="Movement" value={s.movement} options={moveOptions} onChange={(movement) => onChange({ movement })} className="wide" peek={(m) => mini(moveOptions.find((o) => o.value === m)?.label ?? m, { ...s, movement: m })} />
                </Row>
                {moveDef?.algorithm && sees("movers", "full") && (
                  <Row stack>
                    <MotionTrace s={s} rig={rig} movement={moveDef} names={(f) => lights.find((l) => l.id === f.fixtureId)?.name ?? `Fixture ${f.fixtureId}`} />
                  </Row>
                )}
                {timing.slowed && (
                  <Row stack><div className="notice warn">
                    <Icon name="info" />
                    <span>
                      Too fast for your heads: a {lower(moveDef?.label ?? "movement")} this size every {fmtBeats(timing.asked)} {timing.asked === 1 ? "beat" : "beats"} ({((timing.asked * 60) / s.bpm).toFixed(1)} s) needs about {(timing.minMs / 1000).toFixed(1)} s, so the motors would fall behind and the beams just twitch. It runs every {fmtBeats(timing.beats)} beats ({((timing.beats * 60) / s.bpm).toFixed(1)} s) instead, here and in QLC+.{" "}
                      {s.moverShape?.width !== undefined || s.moverShape?.height !== undefined
                        ? "This section's shape has its own width or height under Fine-tune the shape: set them back to Auto, or lower them, to move faster."
                        : "To move faster, make it smaller."} If your heads are quicker than Lightsmith thinks, set how fast they pan on the Stage page.
                    </span>
                  </div></Row>
                )}
                {moveId !== "static" && pointsUp.length > 0 && (
                  <Row stack><div className="notice warn">
                    <Icon name="info" />
                    <span>
                      {pointsUp.length === 1 ? "A head points" : "The heads point"} almost straight up here (tilt near 128), so this movement will mostly spin {pointsUp.length === 1 ? "its beam" : "the beams"} in place: a small circle, not a sweep. Pick a position aimed at the stage or the crowd above, or set {aimed ? "this position" : "the home position on the Stage page"} with a tilt well away from 128.
                    </span>
                  </div></Row>
                )}
                {moveId !== "static" && (
                  <Row label="Size" hint={shape.width !== undefined || shape.height !== undefined ? "Width and height are set exactly below." : "How far the heads travel around the place they point."}>
                    <Segmented
                      label="Movement size"
                      value={String(shape.size ?? 1)}
                      onChange={(v: string) => setShape({ size: v === "1" ? undefined : Number(v) })}
                      options={MOVER_SIZES.map((m) => ({ value: String(m.size), label: m.label }))}
                    />
                  </Row>
                )}
                {moveId !== "static" && sees("movers", "full") && (
                  <Row label="Together" hint={SPREADS.find((x) => x.id === s.moverSpread)?.description}>
                    <Segmented label="How heads move together" value={s.moverSpread} onChange={(v: MoverSpread) => onChange({ moverSpread: v })} options={SPREADS.map((x) => ({ value: x.id, label: x.label, title: x.description }))} />
                  </Row>
                )}
                {moveId !== "static" && sees("movers", "full") && (
                  <Row label="Speed" hint={`One full movement every ${fmtBeats(cycleBeats)} ${cycleBeats === 1 ? "beat" : "beats"} (${(cycleBeats * 60 / s.bpm).toFixed(1)} s at ${s.bpm} BPM)${timing.slowed ? ", slowed so the heads can keep up" : ""}.${s.moverBeats ? "" : " Auto follows the movement and the section's energy."}`}>
                    <Segmented
                      label="Movement speed"
                      value={s.moverBeats ? String(s.moverBeats) : "auto"}
                      onChange={(v: string) => onChange({ moverBeats: v === "auto" ? undefined : Number(v) })}
                      options={[{ value: "auto", label: "Auto" }, ...MOVER_SPEEDS.map((m) => ({ value: String(m.beats), label: m.label, title: `One movement every ${m.beats} beat${m.beats === 1 ? "" : "s"}` }))]}
                    />
                  </Row>
                )}
                {moveId !== "static" && sees("movers", "full") && (
                  // The exact shape is for fine-tuning, so it starts folded away (open when something in it is set).
                  <Row stack>
                  <details className="fine-tune" open={proShapeSet || undefined}>
                    <summary>
                      <Icon name="chevronRight" size={14} /> Fine-tune the shape{proShapeSet ? " (in use)" : ""}
                    </summary>
                    <ShapeControls shape={shape} movement={MOVEMENTS.find((m) => m.id === moveId)!} spreadOffset={s.moverSpread === "offset"} onChange={setShape} />
                  </details>
                  </Row>
                )}
                </Panel>
                {sees("movers", "full") && (
                  <Panel title="Beam" className="beam-panel">
                    <Row stack>
                      <BeamControls beam={s.beam ?? {}} heads={moverProfiles} onChange={(beam) => onChange({ beam })} />
                    </Row>
                  </Panel>
                )}
                {moreOf(hides.movers)}
              </>
            ) : (
              <p className="hint">You have no moving heads on your stage. Give a light the Moving head job on the Stage step to use these settings.</p>
            )}
          </Group>

          <Group card={card("effects")} icon="sparkle" title="Effects" description="Hits and flashes layered on top of the look and pattern. Each effect runs on its usual lights; click the lights chip on an effect to choose others.">
            <div className="effects">
              {EFFECTS.map((e) => {
                const on = !!s.effects[e.id];
                const needsRgb = MATRIX_EFFECTS.includes(e.id);
                const possible = lights.filter((l) => !needsRgb || l.hasRgb);
                return (
                  <div key={e.id} className={on ? "effect on" : "effect"} onPointerEnter={(ev) => !on && possible.length && setCardPeek({ id: e.id, el: ev.currentTarget })} onPointerLeave={() => setCardPeek(null)}>
                    {cardPeek?.id === e.id && !on && <PeekPop at={cardPeek.el} list={cardPeek.el}>{mini(e.label, { ...s, effects: { ...s.effects, [e.id]: true, ...(e.id === "lightning" ? { lightningDelaySec: 0 } : {}) } })}</PeekPop>}
                    <button type="button" aria-pressed={on} disabled={!possible.length} title={possible.length ? undefined : "None of your lights can show this effect"} onClick={() => onChange({ effects: { ...s.effects, [e.id]: !on } })}>
                      <Icon name={EFFECT_ICON[e.id]} size={20} />
                      <span>
                        <strong>{e.label}</strong>
                        <small>{e.description}</small>
                      </span>
                      {/* A switch: the whole card turns it on and off. */}
                      <span className="effect-switch" aria-hidden="true" />
                    </button>
                    {on && sees("effects", "full") && (
                      <div className="effect-extra">
                        <LightPicker
                          title={`${e.label} runs on`}
                          chosen={effectTargets(s, e.id, rig)}
                          custom={!!s.effectTargets?.[e.id]}
                          lights={lights}
                          needsRgb={needsRgb}
                          onChange={(ids) => {
                            const next = { ...(s.effectTargets ?? {}) };
                            if (ids) next[e.id] = ids;
                            else delete next[e.id];
                            onChange({ effectTargets: next });
                          }}
                        />
                        {e.id === "lightning" && (
                          <label className="inline-field compact" title="Start the lightning this many seconds into the section">
                            <Icon name="clock" size={14} />
                            <DurationInput label="Lightning delay" valueMs={(s.effects.lightningDelaySec ?? 0) * 1000} maxMs={600_000} stepMs={500} onChange={(ms) => onChange({ effects: { ...s.effects, lightningDelaySec: ms / 1000 } })} />
                          </label>
                        )}
                      </div>
                    )}
                    {!on && !possible.length && <p className="effect-extra effect-off">No lights can show this</p>}
                  </div>
                );
              })}
            </div>
            {s.effects.strobe && sees("effects", "full") && (
              <Panel title="Strobe hits" className="strobe-panel">
                <Row label="Color" hint={s.effects.strobeColor === LOOK_COLOR ? "Each light flashes the color its look gives it, and changes when the look's colors change." : undefined}>
                <div className="strobe-colors" role="radiogroup" aria-label="Strobe color">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={s.effects.strobeColor === LOOK_COLOR}
                    className={s.effects.strobeColor === LOOK_COLOR ? "lo lo-look on" : "lo lo-look"}
                    title="Each light flashes in the color its look gives it, and follows the look's color changes"
                    onClick={() => onChange({ effects: { ...s.effects, strobeColor: LOOK_COLOR } })}
                  >
                    <i style={{ background: `conic-gradient(${[...paletteOf(s), paletteOf(s)[0]].join(", ")})` }} />
                    The look's colors
                  </button>
                  {STROBE_COLORS.map((c) => {
                    const sel = (s.effects.strobeColor ?? "white") === c;
                    const label = COLORS.find((x) => x.id === c)?.label ?? c;
                    return (
                      <button key={c} type="button" role="radio" aria-checked={sel} className={sel ? "lo on" : "lo"} title={label} aria-label={`${label} strobe`} onClick={() => onChange({ effects: { ...s.effects, strobeColor: c === "white" ? undefined : c } })}>
                        <i style={{ background: cssColor(c) }} />
                      </button>
                    );
                  })}
                  <label className={s.effects.strobeColor?.startsWith("#") ? "safe-custom on" : "safe-custom"} title="Any color">
                    <input type="color" value={s.effects.strobeColor?.startsWith("#") ? s.effects.strobeColor : "#ff0000"} onChange={(ev) => onChange({ effects: { ...s.effects, strobeColor: ev.target.value } })} aria-label="Custom strobe color" />
                    Other
                  </label>
                </div>
                </Row>
                <Row label="Speed" hint={`${Math.round(((s.bpm * strobeRateOf(s.effects)) / 60) * 10) / 10} flashes a second at ${s.bpm} BPM.`}>
                <Segmented
                  label="Strobe speed"
                  value={String(strobeRateOf(s.effects))}
                  onChange={(v) => onChange({ effects: { ...s.effects, strobeRate: v === "2" ? undefined : Number(v) } })}
                  options={STROBE_RATES.map((r) => ({ value: String(r), label: r === 1 ? "1 per beat" : `${r} per beat`, title: `${Math.round(((s.bpm * r) / 60) * 10) / 10} flashes a second at ${s.bpm} BPM` }))}
                />
                </Row>
                {s.effects.strobeColor === LOOK_COLOR ? (
                  <Row label="Only the strobe on these lights" hint="Always, with the look's colors: their steady look goes dark underneath, so the flashes stand out." />
                ) : (
                  <SwitchRow checked={!!s.effects.strobeOnly} onChange={(strobeOnly) => onChange({ effects: { ...s.effects, strobeOnly: strobeOnly || undefined } })} label="Only the strobe on these lights" hint="Their look goes dark underneath, so they show nothing but the flashes." />
                )}
              </Panel>
            )}
            {moreOf(hides.effects)}
          </Group>
          {showChasers && (
            <Group card={card("chasers")} icon="list" title="Chasers" description="Step-by-step chasers you build or import from your show file. They run on top of this section's look, and become QLC+ chasers when you export.">
              <SequencesCard peekOf={(q) => mini(q.name, chaserAlone(s, q), [q], chaserNote(q, s.bpm))} usedIn={chaserUses} s={s} sequences={sequences} rig={rig} profiles={profiles} lights={lights} showFile={showFile} palette={palette} onSection={onChange} onSequences={onSequences} onPlay={playInView} />
            </Group>
          )}
          <Group card={card("lights")} icon="stage" title="Lights" description="Put one player in the spotlight, or give particular lights settings of their own. Everything else keeps following the mood and the settings above. In Full, you can also enter values for channels Lightsmith doesn't set itself.">
            <Panel title="Focus" description="For a solo or a quiet verse: the lights on that side become a spotlight (warm white at full, unless you choose), even with a color of their own; the other side, floor and moving-head lights dim to half.">
              <Row
                label="Who to light"
                hint={
                  s.focus === "all"
                    ? "Stage left and right are the performers' left and right, so stage left is on the right as the audience sees it."
                    : focusIds.length
                      ? `Spotlight from: ${focusIds.map((id) => nameOf.get(id)).join(", ")}. Lights you've switched off stay off.`
                      : `No lights on ${sideName[s.focus].toLowerCase()} can do this.`
                }
              >
                <Segmented
                  label="Who to light"
                  value={s.focus}
                  onChange={(focus: Focus) => onChange({ focus })}
                  options={[
                    { value: "all", label: "No focus" },
                    ...focusOptions.map((f) => ({ value: f.side, label: sideName[f.side], disabled: f.ids.length === 0, title: f.ids.length ? undefined : `No lights on ${sideName[f.side].toLowerCase()}` })),
                  ]}
                />
              </Row>
              {s.focus !== "all" && (
                <>
                  <Row label="Spotlight color" hint={`${colorById(s.focusColor ?? "warmWhite").label}${s.focusColor ? "" : " (the usual)"}`}>
                    <span className="event-colors" role="radiogroup" aria-label="Spotlight color">
                      {COLORS.map((c) => (
                        <button key={c.id} type="button" role="radio" aria-checked={(s.focusColor ?? "warmWhite") === c.id} aria-label={c.label} title={c.label} className={(s.focusColor ?? "warmWhite") === c.id ? "event-swatch on" : "event-swatch"} style={{ background: cssColor(c.id) }} onClick={() => onChange({ focusColor: c.id === "warmWhite" ? undefined : c.id })} />
                      ))}
                    </span>
                  </Row>
                  <Row label="Spotlight brightness" hint="Lower it if the spotlight glares on stage">
                    <NumberInput label="Spotlight brightness" value={Math.round((s.focusLevel ?? 1) * 100)} min={5} max={100} step={5} suffix="%" onChange={(v) => onChange({ focusLevel: v >= 100 ? undefined : Math.max(5, Math.min(100, v)) / 100 })} />
                  </Row>
                </>
              )}
            </Panel>
            {showOwnLights ? (
              <Panel title="Individual lights" description="Give particular lights their own color or brightness, or switch them off, for this section.">
                <Row stack>
                  <IndividualLights s={s} rig={rig} lights={lights} palette={s.colors.length ? s.colors : mood.colors} onChange={onChange} onCopy={onCopyLights} gesture={gesture} />
                </Row>
              </Panel>
            ) : (
              moreOf(hides.lights)
            )}
            {(sees("lights", "full") || hasExtras) && (
              <Panel title="Extra channels" description="Values from QLC+ for the channels Lightsmith doesn't set itself, such as a moving head's bee-eye or LED ring, or a panel's built-in programs. The preview can't show these: find the values in QLC+'s Simple Desk with the real lights on, then enter them here. They're sent with this section, and put back to rest in sections that leave them unset.">
                <Row stack>
                  <ExtraChannelsEditor s={s} lights={lights} profiles={profiles} onChange={(extras) => onChange({ extras })} gesture={gesture} />
                </Row>
              </Panel>
            )}
          </Group>

            </>
          )}

          {!blackout && (
            <Group card={card("events")} icon="clock" title="Events" description="Things that happen at a moment in this section: a blackout, a flash, a spotlight on someone. Each plays exactly in time from the section's own cue, with no cue of its own.">
              <EventsEditor s={s} onChange={onChange} ask={askEvent} lights={lights} sequences={sequences} chaserKit={{ rig, profiles, palette, onSequences, onPlay: (at) => playInView(false, at) }} mini={mini} spots={Object.fromEntries(focusOptions.map((f) => [f.side, f.ids.map((id) => nameOf.get(id) ?? `Light ${id}`)])) as Record<Side, string[]>} />
            </Group>
          )}

          <Group card={card("timing")} icon="play" title="Timing" description="The section's length and tempo, how the lights change when it begins, and what moves the show on to the next section.">
            <Panel title="Length and tempo">
              <Row label="Tempo" hint={s.bpm === songBpm ? "Same as the song" : <button type="button" className="link small" onClick={() => onChange({ bpm: songBpm })}>Reset to the song's {songBpm}</button>}>
                <NumberInput label="Section tempo in BPM" value={s.bpm} min={30} max={300} suffix="BPM" onChange={(bpm) => onChange({ bpm })} />
                <TapTempo label="Section tempo" onTempo={(bpm) => onChange({ bpm })} />
              </Row>
              <Row
                label="Length"
                hint={
                  lengthLabel(s).includes("+") ? (
                    <>
                      Plus {lengthLabel(s).slice(lengthLabel(s).indexOf("+") + 1).trim()}.{" "}
                      <button type="button" className="link small" onClick={() => onChange({ bars: Math.max(1, Math.floor(s.bars + 1e-6)) })} title="Drop the part bar, so the section ends on a bar line">
                        Make it exactly {Math.max(1, Math.floor(s.bars + 1e-6))} {Math.floor(s.bars + 1e-6) === 1 ? "bar" : "bars"}
                      </button>
                    </>
                  ) : undefined
                }
              >
                <NumberInput label="Length in whole bars" value={Math.max(1, Math.floor(s.bars + 1e-6))} min={1} max={256} suffix="bars" onChange={(bars) => onChange({ bars: Math.max(1, Math.round(bars)) + Math.max(0, s.bars - Math.floor(s.bars + 1e-6)) })} />
                <Dropdown label="Beats per bar" value={String(s.beatsPerBar)} options={["2", "3", "4", "5", "6", "7"].map((v) => ({ value: v, label: `${v}/4` }))} onChange={(v) => onChange({ beatsPerBar: +v })} />
              </Row>
              <Row label="In time" hint="As QLC+ writes it, to the nearest 10 ms.">
                <DurationInput label="Length as a time" valueMs={sectionMs(s)} minMs={100} maxMs={3_600_000} stepMs={(60000 / s.bpm) * s.beatsPerBar} onChange={(ms) => onChange({ bars: barsForLength(ms, s, "off") })} />
              </Row>
              {index > 0 && (
                <Row label="Starts at bar" hint={`${songSections[index - 1]!.name} gets longer or shorter to meet it`}>
                  <NumberInput
                    label="Starts at bar"
                    value={sectionStartBar(songSections, index)}
                    min={sectionStartBar(songSections, index - 1) + 1}
                    max={9999}
                    onChange={(bar) => {
                      if (bar === sectionStartBar(songSections, index)) return;
                      const bars = barsToStartAt(songSections, index, bar);
                      if (bars !== null) onChangeSection(songSections[index - 1]!.id, { bars });
                    }}
                  />
                </Row>
              )}
              <Row label="From the playhead" hint="Put the playhead where this section should begin or end in the music, then click.">
                  {index > 0 && (
                    <button
                      type="button"
                      className="ghost small"
                      onClick={() => {
                        // The section before ends (and so this one starts) on the beat nearest the playhead.
                        const prev = songSections[index - 1]!;
                        const prevStart = songSections.slice(0, index - 1).reduce((t, x) => t + sectionMs(x), 0);
                        const ms = playhead.current - prevStart;
                        if (ms < 60000 / prev.bpm / 2) {
                          toast(`The playhead is before ${prev.name} starts. Move it to where ${s.name} should start.`);
                          return;
                        }
                        onChangeSection(prev.id, { bars: barsForLength(ms, prev, "beat") });
                      }}
                      title={`Start this section on the beat nearest the playhead: put the playhead where ${s.name} begins in the music, then click this. ${songSections[index - 1]?.name ?? "The section before"} gets longer or shorter to meet it, and this section and the ones after move to follow.`}
                    >
                      <Icon name="focus" size={14} /> Start here
                    </button>
                  )}
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => {
                      // The section ends on the beat nearest the playhead (read at the click).
                      const i = songSections.findIndex((x) => x.id === s.id);
                      const start = songSections.slice(0, i).reduce((t, x) => t + sectionMs(x), 0);
                      const ms = playhead.current - start;
                      if (ms < 60000 / s.bpm / 2) {
                        toast(`The playhead is before ${s.name} starts. Move it to where ${s.name} should end.`);
                        return;
                      }
                      onChange({ bars: barsForLength(ms, s, "beat") });
                    }}
                    title="End this section on the beat nearest the playhead: put the playhead where the next part of the song begins, then click this. (The sections after it move to follow.)"
                  >
                    <Icon name="focus" size={14} /> End here
                  </button>
              </Row>
            </Panel>
            <Panel title="Coming in" description="How the lights change as this section starts.">
              <Row stack>
                <div className="prow-stackbody">
            {blackout ? (
              <ChoiceCards
                label="How the lights go out"
                value={s.transition === "snap" ? "snap" : "fade"}
                onChange={(transition: Transition) => onChange({ transition })}
                options={[
                  { value: "snap", title: "Cut to black", text: "Every light goes out at once. Best for a hard stop." },
                  { value: "fade", title: "Fade to black", text: "The previous look fades out over one bar." },
                ]}
              />
            ) : (
              <>
                <ChoiceCards
                  label="How the lights change when this section starts"
                  value={s.transition === "snap" ? "snap" : "fade"}
                  onChange={(v) => onChange(v === "snap" ? { transition: "snap" } : { transition: "fade", fadeBeats: fadeBeatsOf(s) })}
                  options={[
                    { value: "snap", title: "Change instantly", text: "Best for hard hits, like a chorus that kicks in." },
                    { value: "fade", title: "Fade in", text: "Every light glides from the previous look to this one; what stays the same doesn't move. Slow fades suit a spotlight coming up, or a rise into the section." },
                  ]}
                />
                {s.transition !== "snap" && <FadeLength s={s} onChange={(fadeBeats) => onChange({ transition: "fade", fadeBeats })} />}
              </>
            )}

                </div>
              </Row>
            </Panel>
            <Panel title="Moving on" description="What happens when this section ends.">
              <Row stack>
            {nextSection ? (
              <ChoiceCards
                label="What happens when this section ends"
                value={s.autoAdvance ? "auto" : "cue"}
                onChange={(v) => onChange({ autoAdvance: v === "auto" })}
                options={[
                  { value: "cue", title: "Wait for the next cue", text: blackout ? "The lights stay off until the next cue." : "The look holds until the next cue starts the next section. Best when the band doesn't play to a click." },
                  { value: "auto", title: `Go straight into ${nextSection.name}`, text: `Linked: ${nextSection.name} starts by itself after ${lengthLabel(s)} (about ${fmt(sectionMs(s))}), so one cue plays both. Use it to split a section into parts, or after a sample of fixed length.` },
                ]}
              />
            ) : (
              <p className="hint">This is the last section, so its look holds until the song ends.</p>
            )}

              </Row>
            </Panel>
            {showOnStage && (
            <Panel title="On stage" description="What starts this section during the show.">
              <Row stack>
            {prevSection?.autoAdvance && (
              <p className="hint linked-note">
                <Icon name="link" size={14} /> Linked: it starts straight after {prevSection.name}, so it needs no cue of its own. A trigger here only lets you jump straight to it.
              </p>
            )}
            {control?.cueing === "step" ? (
              <Field
                label="Its own cue (optional)"
                hint="This set steps through each song: the next cue (any of the cues on the Show control step) starts this section. Give it a cue of its own when something particular starts it, such as the sample pad that plays with it. That message then also moves the song on, so pick one nobody presses at other times."
              >
                <TriggerField
                  label={`${s.name}`}
                  value={s.trigger}
                  inherited={prevSection?.autoAdvance ? `Straight after ${prevSection.name}` : "The next cue"}
                  control={control ?? emptyShowControl()}
                  inputs={showFile?.inputs ?? []}
                  onChange={(t, withDevices) => {
                    if (withDevices) onControl(withDevices);
                    onChange({ trigger: t });
                  }}
                />
              </Field>
            ) : (
            <Field
                label="MIDI trigger"
                hint={
                  s.trigger
                    ? "This section's own trigger, instead of the one for its place in the song."
                    : control?.slots[index]
                      ? `The trigger for section ${index + 1} of every song, set on the Show control step. Learn one here to give this section its own.`
                      : "Set up pads and footswitches on the Show control step, or learn one just for this section."
                }
              >
                <TriggerField
                  label={`${s.name}`}
                  value={s.trigger}
                  inherited={control?.slots[index] ? `${triggerText(control.slots[index]!, control)} (section ${index + 1})` : "None yet"}
                  control={control ?? emptyShowControl()}
                  inputs={showFile?.inputs ?? []}
                  onChange={(t, withDevices) => {
                    if (withDevices) onControl(withDevices);
                    onChange({ trigger: t });
                  }}
                />
              </Field>
            )}

              </Row>
            </Panel>
            )}
            {showSpoken && <SpokenCues s={s} index={index} onChange={onChange} />}
            <MoreInFull hidden={(showOnStage ? 0 : 1) + (showSpoken || !clickOn ? 0 : 1)} onShow={timingMore.show} />
            <SectionGear s={s} gear={control?.gear ?? []} onChange={onChange} />
          </Group>
        </div>
      </div>
      </div>
    </article>
  );
}

/**
 * What the click track says in a section: before it starts (its name and a
 * countdown, unless changed), and cues of your own anywhere in it. Shown
 * while the click track is on (Export page).
 */
function SpokenCues({ s, index, onChange }: { s: Section; index: number; onChange: (p: Partial<Section>) => void }) {
  const click = useContext(ClickContext);
  const song = useContext(SongSectionsContext);
  const playhead = useContext(PlayheadContext);
  if (!click?.on || click.voice === false) return null;
  const endsSong = index === song.length - 1;
  const words = sectionCueText(s, endsSong);
  const named = sectionCueText({ ...s, cue: undefined }, endsSong);
  const style = clickSettings(click).countStyle;
  const countdown = s.cue?.countdown !== false && style !== "off";
  const callouts = s.callouts ?? [];
  const total = s.bars * s.beatsPerBar;
  const save = (next: Callout[]) => onChange({ callouts: next.length ? [...next].sort((a, b) => a.at - b.at) : undefined });
  const edit = (id: string, p: Partial<Callout>) => save(callouts.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const startMs = song.slice(0, Math.max(0, index)).reduce((t, x) => t + sectionMs(x), 0);
  const beatMs = 60000 / s.bpm;
  // A new cue at the playhead (on its beat) when it's in this section, else at the section's middle.
  const add = () => {
    const inHere = playhead.current >= startMs && playhead.current < startMs + sectionMs(s);
    const at = inHere ? Math.round((playhead.current - startMs) / beatMs) : Math.floor(total / 2 / s.beatsPerBar) * s.beatsPerBar;
    save([...callouts, { id: newId("say"), at: Math.min(Math.max(0, at), Math.max(0, total - 1)), text: "" }]);
  };
  const place = (at: number) => {
    const bar = Math.floor(at / s.beatsPerBar + 1e-9) + 1;
    return { bar, beat: Math.round((at - (bar - 1) * s.beatsPerBar) * 4) / 4 + 1 };
  };
  return (
    <Panel title="On the click track" description="What the voice in the band's ears says around this section." className="spoken-cues">
      <Row stack>
      {index === 0 ? (
        <p className="hint">The song's first section comes in after the count-in, so it says nothing before it.</p>
      ) : (
        <Field label="Said before it starts" hint={words ? `“${cuePreview(words, countdown ? style : "off", s.beatsPerBar)}”, in the bar before ${s.name}.` : "Nothing is said before this section."}>
          <span className="say-row">
            <input className="say-input" value={s.cue?.text ?? ""} placeholder={named ? named : "Nothing"} maxLength={40} onChange={(e) => onChange({ cue: { ...s.cue, text: e.target.value === "" ? undefined : e.target.value } })} aria-label="Words said before this section starts" />
            <label className="check-inline">
              <input type="checkbox" checked={countdown} disabled={style === "off"} onChange={(e) => onChange({ cue: { ...s.cue, countdown: e.target.checked ? undefined : false } })} /> Count in
            </label>
            {words !== "" ? (
              <button type="button" className="ghost small" onClick={() => onChange({ cue: { ...s.cue, text: "" } })} title="Say nothing before this section (a part that carries straight on)">
                Say nothing
              </button>
            ) : (
              <button type="button" className="ghost small" onClick={() => onChange({ cue: { ...s.cue, text: named ? undefined : sectionName(s) } })} title="Say the section's name">
                Say its name
              </button>
            )}
          </span>
        </Field>
      )}
      <div className="callouts">
        {callouts.map((c) => {
          const { bar, beat } = place(c.at);
          return (
            <div key={c.id} className="callout-row">
              <input className="say-input" value={c.text} placeholder="Watch Jason" maxLength={40} autoFocus={!c.text} onChange={(e) => edit(c.id, { text: e.target.value })} aria-label="Words to say" />
              <span className="callout-at">
                <NumberInput label="Bar" value={bar} min={1} max={Math.max(1, Math.ceil(s.bars))} suffix="bar" onChange={(v) => edit(c.id, { at: Math.min(total - 0.25, (Math.round(v) - 1) * s.beatsPerBar + (beat - 1)) })} />
                <NumberInput label="Beat" value={beat} min={1} max={s.beatsPerBar} step={0.5} suffix="beat" onChange={(v) => edit(c.id, { at: Math.min(total - 0.25, (bar - 1) * s.beatsPerBar + (v - 1)) })} />
              </span>
              <label className="check-inline" title="Lead up to this moment with a count, like a section (“Last time, 3, 2, 1”). Otherwise it's said on the moment.">
                <input type="checkbox" checked={!!c.countdown} onChange={(e) => edit(c.id, { countdown: e.target.checked || undefined })} /> Count down to it
              </label>
              <button type="button" className="icon-button danger" onClick={() => save(callouts.filter((x) => x.id !== c.id))} aria-label="Remove this cue" title="Remove this cue">
                <Icon name="x" size={14} />
              </button>
            </div>
          );
        })}
        <button type="button" className="ghost small" onClick={add} title="A cue anywhere in the section: said on its beat, or counted down to. It's added at the playhead when the playhead is in this section.">
          <Icon name="plus" size={14} /> Add a spoken cue
        </button>
        <p className="hint">Bars count from the start of {s.name}. Events can say something before them too (on the Events tab).</p>
      </div>
      </Row>
    </Panel>
  );
}

/** Pattern speeds: how many times its usual pace (Auto follows the section's energy). */
const STROBE_COLORS = ["white", "red", "amber", "yellow", "green", "cyan", "blue", "violet", "magenta"];

const PATTERN_SPEEDS = [
  { speed: 0.5, label: "Half", hint: "Half its usual pace" },
  { speed: 1, label: "Normal", hint: "Its usual pace" },
  { speed: 2, label: "Double", hint: "Twice its usual pace" },
  { speed: 4, label: "Very fast", hint: "Four times its usual pace" },
];

/** Moving-head speeds: beats for one full movement. */
const MOVER_SPEEDS = [
  { beats: 16, label: "Very slow" },
  { beats: 8, label: "Slow" },
  { beats: 4, label: "Medium" },
  { beats: 2, label: "Fast" },
  { beats: 1, label: "Very fast" },
];
const fmtBeats = (b: number) => String(Math.round(b * 10) / 10);

const ZOOMS: { value: string; label: string; zoom?: number }[] = [
  { value: "asis", label: "As set" },
  { value: "narrow", label: "Narrow", zoom: 0.1 },
  { value: "medium", label: "Medium", zoom: 0.5 },
  { value: "wide", label: "Wide", zoom: 0.9 },
];

/** Zoom, strobe, gobo and prism: only the ones the section's moving heads have. */
function BeamControls({ beam, heads, onChange }: { beam: BeamSettings; heads: FixtureProfile[]; onChange: (b: BeamSettings | undefined) => void }) {
  const zoom = heads.some((p) => p.zoom);
  const strobe = heads.some((p) => strobeRange(p));
  const goboHead = heads.find((p) => p.gobo);
  const prism = heads.some((p) => p.prism);
  if (!zoom && !strobe && !goboHead && !prism) return null;
  const set = (patch: Partial<BeamSettings>) => {
    const next: BeamSettings = { ...beam, ...patch };
    for (const k of Object.keys(next) as (keyof BeamSettings)[]) if (next[k] === undefined || next[k] === false) delete next[k];
    onChange(Object.keys(next).length ? next : undefined);
  };
  const open = goboHead?.gobo ? openGobo(goboHead.gobo.capabilities) : undefined;
  const gobos = goboHead?.gobo ? [...new Set(goboHead.gobo.capabilities.filter((c) => c !== open).map((c) => c.name.trim()))] : [];
  const zoomNow = beam.zoom === undefined ? "asis" : ZOOMS.reduce((a, b) => (Math.abs((b.zoom ?? 9) - beam.zoom!) < Math.abs((a.zoom ?? 9) - beam.zoom!) ? b : a)).value;
  return (
    <div className="beam-controls">
      <h4 className="subhead">Beam</h4>
      {zoom && (
        <Field label="Zoom" hint={zoomNow === "asis" ? "Left as the fixture has it." : undefined}>
          <Segmented label="Zoom" value={zoomNow} onChange={(v: string) => set({ zoom: ZOOMS.find((z) => z.value === v)!.zoom })} options={ZOOMS.map((z) => ({ value: z.value, label: z.label }))} />
        </Field>
      )}
      {strobe && (
        <Field label="Strobe">
          <Segmented
            label="Strobe"
            value={beam.strobe ?? "off"}
            onChange={(v: string) => set({ strobe: v === "off" ? undefined : (v as StrobeSpeed) })}
            options={[
              { value: "off", label: "Off" },
              { value: "slow", label: "Slow" },
              { value: "medium", label: "Medium" },
              { value: "fast", label: "Fast" },
            ]}
          />
        </Field>
      )}
      {goboHead && gobos.length > 0 && (
        <Field label="Gobo">
          <Dropdown label="Gobo" value={beam.gobo ?? "open"} options={[{ value: "open", label: open?.name.trim() || "Open" }, ...gobos.map((g) => ({ value: g, label: g }))]} onChange={(v) => set({ gobo: v === "open" ? undefined : v })} />
        </Field>
      )}
      {prism && <Toggle checked={!!beam.prism} onChange={(on) => set({ prism: on || undefined })} label="Prism" hint="Splits each beam into several." />}
    </div>
  );
}

const MOVER_SIZES = [
  { size: 0.5, label: "Small" },
  { size: 1, label: "Medium" },
  { size: 1.5, label: "Large" },
  { size: 2, label: "Huge" },
];

/** "More options": shows a card's controls hidden by the current level, and says when some are in use. */
function MoreOptions({ used, onShow }: { used: number; onShow: () => void }) {
  return (
    <button type="button" className={used ? "more-options used" : "more-options"} onClick={onShow}>
      <Icon name="chevronDown" size={14} />
      {used ? `${used === 1 ? "A hidden setting is" : `${used} hidden settings are`} in use here. Show ${used === 1 ? "it" : "them"}` : "More options"}
    </button>
  );
}

/** Fine-tuning: the movement's exact shape, with QLC+'s own names for each setting. */
function ShapeControls({ shape, movement, spreadOffset, onChange }: { shape: MoverShape; movement: { width: number; height: number }; spreadOffset: boolean; onChange: (p: Partial<MoverShape>) => void }) {
  const size = shape.size ?? 1;
  const row = (label: string, qlc: string, value: number | undefined, auto: number, min: number, max: number, set: (v: number | undefined) => void, unit = "") => (
    <div className="shape-row">
      <span className="shape-label">
        {label} <small>({qlc})</small>
      </span>
      <input type="range" min={min} max={max} value={value ?? auto} aria-label={label} onChange={(e) => set(+e.target.value)} />
      <NumberInput label={`${label} value`} value={value ?? auto} min={min} max={max} suffix={unit} onChange={(v) => set(Math.round(v))} />
      <button type="button" className="link small" disabled={value === undefined} onClick={() => set(undefined)}>
        Auto
      </button>
    </div>
  );
  return (
    <div className="shape-controls">
      <h4 className="subhead">Exact shape</h4>
      {row("Width", "EFX width", shape.width, Math.round(movement.width * size), 0, EFX_MAX, (width) => onChange({ width }))}
      {row("Height", "EFX height", shape.height, Math.round(movement.height * size), 0, EFX_MAX, (height) => onChange({ height }))}
      {row("Rotation", "EFX rotation", shape.rotation, 0, 0, 359, (rotation) => onChange({ rotation: rotation || undefined }), "°")}
      {row("Pan nudge", "X offset", shape.panNudge, 0, -64, 64, (panNudge) => onChange({ panNudge: panNudge || undefined }))}
      {row("Tilt nudge", "Y offset", shape.tiltNudge, 0, -64, 64, (tiltNudge) => onChange({ tiltNudge: tiltNudge || undefined }))}
      {spreadOffset && row("Fan", "start offset per head", shape.fan, 0, 0, 180, (fan) => onChange({ fan: fan || undefined }), "°")}
      <p className="hint">
        Width {shape.width ?? Math.round(movement.width * size)} is about ±{Math.round(((shape.width ?? movement.width * size) * DEFAULT_PAN_RANGE) / 255)}° of pan and height {shape.height ?? Math.round(movement.height * size)} about ±{Math.round(((shape.height ?? movement.height * size) * DEFAULT_TILT_RANGE) / 255)}° of tilt, on heads that pan 540° and tilt 270°. Width and height are QLC+'s numbers: how far the heads travel each way from where they point, up to 127, and never past the end of their range. {spreadOffset ? "Fan sets the degrees between one head and the next round the shape." : "Pick Offset under How they move together to set a fan."}
      </p>
    </div>
  );
}

/** Whether the preview starts a section over when it ends. On unless turned off; remembered in this browser. */
const SNAP_HINT: Record<Snap, string> = {
  bar: "Snapping to bars. Option for beats, Option+Shift for free",
  beat: "Snapping to beats. Option+Shift for free",
  off: "Not snapping",
};
/** One step finer than the timeline's snap while Option (and Shift) are held. */
const finerSnap = (base: Snap, alt: boolean, shift: boolean): Snap => (alt && shift ? "off" : alt ? (base === "bar" ? "beat" : "off") : base);
const SNAP_KEY = "lightsmith.snap.v1";
function rememberedSnap(): Snap {
  try {
    const v = localStorage.getItem(SNAP_KEY);
    return v === "beat" || v === "off" ? v : "bar";
  } catch {
    return "bar";
  }
}
function rememberSnap(v: Snap) {
  try {
    localStorage.setItem(SNAP_KEY, v);
  } catch {
    /* not remembered */
  }
}

/** The timeline's closest zoom: 400 pixels a second, so single beats are easy to place. */
const MAX_SCALE = 400;
/** The furthest out any song goes, even a very long one in a narrow window. */
const MIN_SCALE = 1;
/** Where a zoom sits between the whole song (0) and the closest zoom (1), on a log scale. */
function zoomFraction(scale: number, fitScale: number): number {
  if (MAX_SCALE <= fitScale) return 1;
  return Math.max(0, Math.min(1, Math.log(scale / fitScale) / Math.log(MAX_SCALE / fitScale)));
}

const WAVE_KEY = "lightsmith.waveSize.v1";
const TIMELINE_KEY = "lightsmith.timelineExtra.v1";
/** The waveform size buttons, as extra height for the timeline (as the three sizes were). */
const WAVE_EXTRA: Record<WaveSize, number> = { s: 0, m: 94, l: 188 };
/** The tallest it goes: about two and a half times its usual height (140 px, or 196 with a recording). */
const TIMELINE_MAX = 210;
const TIMELINE_MAX_AUDIO = 300;
function rememberedTimelineExtra(): number {
  try {
    const v = localStorage.getItem(TIMELINE_KEY);
    if (v !== null && Number(v) >= 0) return Number(v);
    // Before the handle, there were three waveform sizes ("tall" before that).
    const w = localStorage.getItem(WAVE_KEY);
    if (w === "m" || w === "l") return WAVE_EXTRA[w];
    return localStorage.getItem("lightsmith.waveTall.v1") === "1" ? WAVE_EXTRA.m : 0;
  } catch {
    return 0;
  }
}
function rememberTimelineExtra(px: number) {
  try {
    localStorage.setItem(TIMELINE_KEY, String(Math.round(px)));
  } catch {
    /* private mode: not remembered */
  }
}

/**
 * The handle under the timeline: drag it down for a taller timeline (a bigger waveform, roomier
 * blocks), up to shrink it back. Never shorter than usual; arrow keys move it; a double click
 * puts it back.
 */
function TimelineSizer({ extra, max, onExtra }: { extra: number; max: number; onExtra: (px: number) => void }) {
  const put = (px: number) => onExtra(Math.round(Math.max(0, Math.min(max, px))));
  return (
    <div
      className="timeline-sizer"
      role="separator"
      aria-orientation="horizontal"
      aria-label="Resize the timeline"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={extra}
      tabIndex={0}
      title="Drag to make the timeline taller or shorter. Double-click to put it back."
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const handle = e.currentTarget;
        handle.setPointerCapture(e.pointerId);
        const y0 = e.clientY;
        const start = extra;
        document.body.classList.add("resizing-timeline");
        const move = (ev: PointerEvent) => put(start + ev.clientY - y0);
        const up = () => {
          handle.removeEventListener("pointermove", move);
          handle.removeEventListener("pointerup", up);
          handle.removeEventListener("pointercancel", up);
          document.body.classList.remove("resizing-timeline");
        };
        handle.addEventListener("pointermove", move);
        handle.addEventListener("pointerup", up);
        handle.addEventListener("pointercancel", up);
      }}
      onDoubleClick={() => onExtra(0)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 60 : 20;
        if (e.key === "ArrowDown") put(extra + step);
        else if (e.key === "ArrowUp") put(extra - step);
        else if (e.key === "Home") onExtra(0);
        else if (e.key === "End") put(max);
        else return;
        e.preventDefault();
      }}
    >
      <span className="timeline-grip" aria-hidden="true" />
    </div>
  );
}

const LOOP_KEY = "lightsmith.previewLoop.v1";
function rememberedLoop(): boolean {
  try {
    return localStorage.getItem(LOOP_KEY) !== "0";
  } catch {
    return true;
  }
}
function rememberLoop(on: boolean) {
  try {
    localStorage.setItem(LOOP_KEY, on ? "1" : "0");
  } catch {
    /* not remembered; fine */
  }
}

/** The stage preview's view: from the audience or from above. Remembered in this browser. */
type PreviewView = "front" | "above";
const VIEW_KEY = "lightsmith.previewView.v1";
function rememberedView(): PreviewView {
  try {
    return localStorage.getItem(VIEW_KEY) === "above" ? "above" : "front";
  } catch {
    return "front";
  }
}
function rememberView(v: PreviewView) {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    /* not remembered; fine */
  }
}

/** The settings tab last picked: every section opens on it. Remembered in this browser. */
const TAB_KEY = "lightsmith.tab.v1";
function rememberedTab(): string {
  try {
    // The old one-card tabs now live in the five steps.
    const t = localStorage.getItem(TAB_KEY) ?? "look";
    const old: Record<string, string> = { mood: "look", colors: "look", pattern: "motion", movers: "motion", effects: "accents", sequences: "accents", focus: "lights" };
    return old[t] ?? t;
  } catch {
    return "look";
  }
}
function rememberTab(id: string) {
  try {
    localStorage.setItem(TAB_KEY, id);
  } catch {
    /* not remembered; fine */
  }
}

/** Short names and icons for the settings cards, as the bar at the top shows them. */
const CARD_LABELS: Record<string, { label: string; icon: IconName }> = {
  mood: { label: "Mood", icon: "sun" },
  colors: { label: "Colors", icon: "palette" },
  lights: { label: "Lights", icon: "stage" },
  pattern: { label: "Pattern", icon: "backdrop" },
  movers: { label: "Moving heads", icon: "mover" },
  effects: { label: "Effects", icon: "sparkle" },
  chasers: { label: "Chasers", icon: "list" },
  events: { label: "Events", icon: "clock" },
  timing: { label: "Timing", icon: "play" },
};

/** The section editor's steps, in the order a look is usually built; each holds one or more cards. */
const STEPS: { id: string; label: string; icon: IconName; cards: string[] }[] = [
  { id: "look", label: "Look", icon: "sun", cards: ["mood", "colors"] },
  { id: "motion", label: "Motion", icon: "mover", cards: ["pattern", "movers"] },
  { id: "accents", label: "Accents", icon: "sparkle", cards: ["effects", "chasers"] },
  { id: "lights", label: "Lights", icon: "stage", cards: ["lights"] },
  { id: "events", label: "Events", icon: "clock", cards: ["events"] },
  { id: "timing", label: "Timing", icon: "play", cards: ["timing"] },
];

/**
 * The bar that stays at the top of the settings while you scroll: one button
 * per card (a dot when it has settings of its own), the card you're in lit up,
 * and a small copy of the preview once the big one has scrolled out of view.
 */
const CardNav = forwardRef<
  HTMLDivElement,
  {
    items: { id: string; label: string; icon: IconName; changed: boolean; summary: string }[];
    active: string | null;
    onJump: (id: string) => void;
    mini: ReactNode;
    onPlay?: () => void;
    editing: ReactNode;
    /** Actions on the whole section, beside its name (such as copying its look). */
    actions?: ReactNode;
  }
>(function CardNav({ items, active, onJump, mini, onPlay, editing, actions }, ref) {
  return (
    <div className={mini ? "card-nav with-mini" : "card-nav"} ref={ref}>
      {mini && (
        <div className="card-nav-preview">
          {mini}
          {onPlay && (
            <button type="button" className="card-nav-play" onClick={onPlay} title="Play this section from the start">
              <Icon name="play" size={14} /> Play
            </button>
          )}
        </div>
      )}
      <div className="card-nav-main">
      <div className="card-nav-head">
        <div className="card-nav-editing" aria-live="polite">{editing}</div>
        {actions}
      </div>
      <div
        className="card-nav-links"
        role="tablist"
        aria-label="Settings"
        onKeyDown={(e) => {
          // Left and right arrows move between tabs, as tabs usually do.
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
          const ids = items.map((it) => it.id);
          const at = Math.max(0, ids.indexOf(active ?? ""));
          const next = e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : (at + (e.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length;
          e.preventDefault();
          onJump(ids[next]!);
          (e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")[next])?.focus();
        }}
      >
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            role="tab"
            data-card={it.id}
            className={active === it.id ? (it.id === "all" ? "card-link all on" : "card-link on") : it.id === "all" ? "card-link all" : "card-link"}
            aria-selected={active === it.id}
            tabIndex={active === it.id ? 0 : -1}
            onClick={() => onJump(it.id)}
            title={it.id === "all" ? "Every card on one page" : `${it.label}: ${it.summary}`}
          >
            <Icon name={it.icon} size={15} />
            <span>{it.label}</span>
            {it.changed && <span className="card-link-dot" aria-label="has settings of its own" />}
          </button>
        ))}
      </div>
      </div>
    </div>
  );
});

/** A song's length as the sidebar shows it, such as 3:59. */
function songLength(song: Song): string {
  const sec = Math.round(song.sections.reduce((t, x) => t + sectionMs(x), 0) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** The fade length in beats: the one chosen, or what "fade" (a beat) and "build" (four bars) always meant. */
function fadeBeatsOf(s: Section): number {
  return s.fadeBeats ?? (s.transition === "build" ? 4 * s.beatsPerBar : 1);
}

/** Fade lengths to pick from, in this section's beats and bars. */
function fadeChoices(s: Section): { beats: number; label: string }[] {
  const bar = s.beatsPerBar;
  const out = [
    { beats: 1, label: "1 beat" },
    { beats: 2, label: "2 beats" },
    { beats: bar, label: "1 bar" },
    { beats: 2 * bar, label: "2 bars" },
    { beats: 4 * bar, label: "4 bars" },
    { beats: 8 * bar, label: "8 bars" },
  ].filter((c, i, all) => all.findIndex((d) => d.beats === c.beats) === i);
  return out.sort((a, b) => a.beats - b.beats);
}

/** A fade length in words: a preset's name, or the exact time. */
function fadeLabel(s: Section): string {
  const preset = fadeChoices(s).find((c) => Math.abs(c.beats - fadeBeatsOf(s)) < 1e-6);
  return preset ? preset.label.toLowerCase() : `${Math.round((fadeBeatsOf(s) * 60) / s.bpm * 10) / 10} s`;
}

/**
 * How long a fade-in takes: quick picks in beats and bars, or an exact length in
 * beats, bars or seconds (to match a sample, say). Kept in beats, like the rest of a
 * section, so it follows the tempo; seconds are worked out at the section's tempo.
 */
function FadeLength({ s, onChange }: { s: Section; onChange: (beats: number) => void }) {
  const [unit, setUnit] = useState<"beats" | "bars" | "seconds">("seconds");
  const beats = fadeBeatsOf(s);
  const per = unit === "seconds" ? s.bpm / 60 : unit === "bars" ? s.beatsPerBar : 1;
  const preset = fadeChoices(s).find((c) => Math.abs(c.beats - beats) < 1e-6);
  return (
    <>
      <Field label="Fade length" hint={fadeHint(s)}>
        <Segmented label="Fade length" value={preset ? String(preset.beats) : ""} onChange={(v) => onChange(+v)} options={fadeChoices(s).map((c) => ({ value: String(c.beats), label: c.label }))} />
      </Field>
      <Field label="Or exactly" hint={unit === "seconds" ? `${Math.round(beats * 100) / 100} beats at ${Math.round(s.bpm * 10) / 10} BPM` : undefined}>
        <span className="stop-len">
          <NumberInput
            label={`Fade length in ${unit}`}
            value={Math.round((beats / per) * 100) / 100}
            min={unit === "seconds" ? 0.05 : unit === "bars" ? 0.05 : 0.1}
            max={unit === "seconds" ? 120 : unit === "bars" ? 64 : 256}
            step={unit === "seconds" ? 0.1 : unit === "bars" ? 0.5 : 1}
            onChange={(v) => v > 0 && onChange(v * per)}
          />
          <Segmented label="Fade length in" value={unit} onChange={setUnit} options={[{ value: "beats", label: "Beats" }, { value: "bars", label: "Bars" }, { value: "seconds", label: "Seconds" }]} />
        </span>
      </Field>
    </>
  );
}

function fadeHint(s: Section): string {
  const ms = fadeInMs(s);
  const whole = fadeBeatsOf(s) * (60000 / s.bpm) >= sectionMs(s);
  const sec = Math.round(ms / 100) / 10;
  return whole ? `Longer than the section, so the look keeps rising through all of it (${sec} s).` : `About ${sec} s at ${Math.round(s.bpm * 10) / 10} BPM.`;
}

const LIST_KEY = "lightsmith.sectionList.v1";
const MUTE_KEY = "lightsmith.recordingMuted.v1";
const FOLLOW_KEY = "lightsmith.followPlay.v1";
const SECTION_KEY = "lightsmith.section.v1";
function remembered(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* not remembered; fine */
  }
}

/** The section's housekeeping (split, duplicate, delete) in one labelled menu. */
function SectionMenu({ name, items }: { name: string; items: { label: string; hint: string; icon: IconName; danger?: boolean; onPick: () => void }[] }) {
  return <ActionMenu label="Section" title={`Split, duplicate or delete ${name}`} menuLabel={`${name}: section actions`} items={items} />;
}


/** A time as the transport shows it: 0:49.6. */
const clockTenths = (ms: number) => {
  const t = Math.max(0, Math.floor(ms / 100 + 1e-6));
  return `${Math.floor(t / 600)}:${String(Math.floor((t % 600) / 10)).padStart(2, "0")}.${t % 10}`;
};

const beatsText = (b: number) => (b === 1 ? "1 beat" : `${Math.round(b * 100) / 100} beats`);

type StopUnit = "beats" | "bars" | "seconds";

/**
 * Stops inside a section: hard stops in the music where the lights go dark,
 * freeze, flash or take another look for a moment, then the section's look
 * comes straight back. Each needs no cue: the section's own cue plays it.
 */
/** "A", "A and B", "A, B and C". */
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** Soft edges on an event's block where it fades in or out (in proportion to its length). */
function fadeMask(st: SectionStop, len: number): CSSProperties {
  if (!canFade(st) || (!st.fadeIn && !st.fadeOut) || len <= 0) return {};
  const a = Math.min(100, ((st.fadeIn ?? 0) / len) * 100);
  const b = Math.max(a, 100 - Math.min(100, ((st.fadeOut ?? 0) / len) * 100));
  const g = `linear-gradient(90deg, rgba(0,0,0,0.25) 0%, #000 ${a}%, #000 ${b}%, rgba(0,0,0,0.25) 100%)`;
  return { maskImage: g, WebkitMaskImage: g };
}

/**
 * The Events tab: things that happen at a moment in the section (a blackout, a flash,
 * a spotlight), each played in time by the section's own cue. A strip shows where each
 * one falls in the section's bars, a short list names them, and one opens at a time to
 * edit, so a section with many events stays readable. `spots`: the lights a focus lands
 * on at each place on stage, by name.
 */
function EventsEditor({ s, onChange, spots, ask, lights, sequences, chaserKit, mini }: { mini: (title: string, section: Section, extra?: Sequence[], note?: string) => ReactNode; s: Section; onChange: (p: Partial<Section>) => void; spots: Record<Side, string[]>; ask: { id: string; n: number } | null; lights: Light[]; sequences: Sequence[]; chaserKit: { rig: Rig; profiles: Map<number, FixtureProfile>; palette: string[]; onSequences: (next: Sequence[]) => void; onPlay: (atSec: number) => void } }) {
  const song = useContext(SongSectionsContext);
  const click = useContext(ClickContext);
  const playhead = useContext(PlayheadContext);
  // Simple shows the everyday kinds of event; the rest (and an event's own fades and words) are
  // in Full, or here after "More options", and always for an event that already uses them.
  const evMore = useReveal();
  const SIMPLE_STYLES = new Set(["blackout", "flash", "hit", "color", "level", "focus", "effect", "fadeout", "fadein"]);
  // The events as you set them, in the order they happen (kept so on every change, so the numbers
  // read left to right); `played` is how they play, where one overlapping the next is cut short.
  const stops = s.stops ?? [];
  const played = new Map(stopsOf(s).map((x) => [x.id, x]));
  // Events left past the end when the section was shortened: they never play.
  const past = stopsPastEnd(s);
  // Count bars from the start of the section, or of the song (as the timeline and transport do).
  const [count, setCountNow] = useState<"section" | "song">(() => {
    try {
      return localStorage.getItem("lightsmith.stopBars.v1") === "section" ? "section" : "song";
    } catch {
      return "song";
    }
  });
  const setCount = (v: "section" | "song") => {
    setCountNow(v);
    try {
      localStorage.setItem("lightsmith.stopBars.v1", v);
    } catch {
      /* not remembered */
    }
  };
  // The one event open for editing.
  const [open, setOpen] = useState<string | null>(null);
  const show = (id: string) => {
    setOpen(id);
    window.setTimeout(() => {
      const row = document.getElementById(`stop-${id}`);
      if (!row) return;
      row.scrollIntoView({ behavior: reduceMotionPref() ? "auto" : "smooth", block: "nearest" });
      row.classList.add("flash");
      window.setTimeout(() => row.classList.remove("flash"), 1400);
    }, 120);
  };
  // An event's number clicked on the timeline opens it here.
  useEffect(() => {
    if (ask && (s.stops ?? []).some((x) => x.id === ask.id)) show(ask.id);
  }, [ask?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const idx = song.findIndex((x) => x.id === s.id);
  // The song bar this section starts on, counted exactly as the transport counts it (a section
  // that ends partway through a bar makes the next one start a new bar).
  const sectionBar = musicalPosition(song, song.slice(0, Math.max(0, idx)).reduce((t, x) => t + sectionMs(x), 0) + 1).bar;
  const startMs = song.slice(0, Math.max(0, idx)).reduce((t, x) => t + sectionMs(x), 0);
  const firstBar = count === "song" ? sectionBar : 1;
  const [units, setUnits] = useState<Record<string, StopUnit>>({});
  const total = s.bars * s.beatsPerBar;
  const save = (next: SectionStop[]) => onChange({ stops: next.length ? next : undefined });
  const edit = (id: string, patch: Partial<SectionStop>) => save(stops.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const beatMs = 60000 / s.bpm;
  /** Hovering a choice for an event: the section with the event changed, previewed from just before the event. */
  /**
   * Hovering a choice for an event: a small preview beside the list of the event on its own, over
   * this section's look: a beat of the look, the event, then the look again, round and round.
   */
  const peekEvent = (st: SectionStop, label: string, patch: Partial<SectionStop>): ReactNode => {
    const next = { ...st, ...patch, off: undefined };
    if (next.style === "chaser") {
      const q = sequences.find((x) => x.id === next.chaser);
      return q ? mini(q.name, chaserAlone(s, q), [], chaserNote(q, s.bpm)) : mini(label, { ...s, stops: undefined, sequences: [] }, [], "No chaser chosen yet");
    }
    const len = Math.max(0.25, Math.min(st.length, 8));
    const bars = Math.max(2, Math.ceil((len + 2) / s.beatsPerBar));
    return mini(label, { ...s, bars, sequences: [], stops: [{ ...next, at: 1, length: len }] }, [], `${beatsText(len)}, then the look`);
  };
  /** What an event becomes as another kind (the defaults picking it in the list gives). */
  const styled = (st: SectionStop, style: StopStyle): Partial<SectionStop> => ({
    style,
    ...(style === "look" && !st.look && others[0] ? { look: { section: others[0].id } } : {}),
    ...(style === "flash" && st.length > 1 ? { length: 0.25 } : {}),
    ...(style === "color" && !st.color ? { color: "white", level: 1 } : {}),
    ...(style === "pattern" && !st.pattern ? { pattern: (s.pattern === "mood" ? moodById(s.mood).pattern : s.pattern) === "stripes" ? "waves" : "stripes", color: undefined } : {}),
    ...(style === "level" && st.level === undefined ? { level: 0.3 } : {}),
    ...(style === "effect" ? { effect: st.effect ?? "strobe", color: undefined, rate: undefined } : {}),
    ...(style === "chaser" ? { lights: undefined } : {}),
  });
  const others = song.filter((x) => x.id !== s.id && !isBlackout(x));
  // What an event does, and on which lights: "Flash on Backdrop · 2".
  const whatOf = (st: SectionStop) => {
    const what = st.style === "chaser" ? (sequences.find((q) => q.id === st.chaser)?.name ?? "A chaser (none chosen)") : stopLabel(st, song);
    return !st.lights ? what : st.lights.length ? `${what} on ${describeLights(new Set(st.lights), lights, false)}` : `${what}, on no lights yet`;
  };
  // A copy with every setting, starting on the first beat at or after the original's end (a
  // sixteenth-long flash's copy lands on the next beat, not a sixteenth later), or, with no room
  // after it, as late as it fits; opened to set its start. Events are listed in the order they
  // play, so it lands right after the original.
  const duplicate = (st: SectionStop) => {
    const room = total - st.length;
    const next = Math.ceil(st.at + st.length - 1e-6);
    const at = next <= room + 1e-9 ? next : Math.max(0, room);
    const copy: SectionStop = { ...structuredClone(st), id: newId("stop"), at };
    save([...stops, copy]);
    show(copy.id);
  };
  const add = () => {
    // The first free beat from the middle of the section on.
    let at = Math.floor(total / 2);
    while (stops.some((x) => at >= x.at && at < x.at + x.length) && at < total - 1) at++;
    const st = newStop(at, 1);
    save([...stops, st]);
    show(st.id);
  };
  // The event ends exactly where the playhead is (read at the click), which has to be after its start, in this section.
  const endAtPlayhead = (st: SectionStop) => {
    const pos = musicalPosition(song, playhead.current);
    const end = (playhead.current - startMs) / beatMs;
    if (pos.section !== idx && end > total + 1e-6) {
      toast(`The playhead is past the end of ${s.name}. Move it to where the event should end.`);
      return;
    }
    if (end <= st.at + 0.01) {
      toast("The playhead is before the event starts. Move it to where the event should end.");
      return;
    }
    edit(st.id, { length: Math.min(end, total) - st.at });
  };
  // Where an event falls, as the transport counts it: bar, beat, sixteenth.
  const placeOf = (st: SectionStop) => {
    const bar = Math.floor(st.at / s.beatsPerBar + 1e-9) + 1;
    const beatIn = st.at - (bar - 1) * s.beatsPerBar;
    const beat = Math.floor(beatIn + 1e-9) + 1;
    const sixteenth = Math.min(4, Math.floor((beatIn - (beat - 1)) * 4 + 1e-6) + 1);
    return { bar, beat, sixteenth, shownBar: bar - 1 + firstBar };
  };
  const pct = (beats: number) => `${(Math.max(0, Math.min(total, beats)) / Math.max(1e-9, total)) * 100}%`;
  // Bar numbers along the strip: every bar in a short section, fewer in a long one.
  const barsShown = Math.max(1, Math.ceil(s.bars));
  const every = barsShown <= 16 ? 1 : barsShown <= 32 ? 2 : barsShown <= 64 ? 4 : 8;
  return (
    <div className="events">
      <div className="events-bar">
        <div className="stops-count">
          <span>Count bars from</span>
          <Segmented label="Count bars from" value={count} onChange={(v: "section" | "song") => setCount(v)} options={[{ value: "section", label: "This section" }, { value: "song", label: "The song" }]} />
        </div>
        <button type="button" className="ghost small" onClick={add}>
          <Icon name="plus" size={14} /> Add an event
        </button>
      </div>
      {past.length > 0 && (
        <div className="notice warn events-past">
          <Icon name="info" />
          <span>
            {past.length === 1 ? "One event starts" : `${past.length} events start`} after {s.name} ends ({s.bars} {s.bars === 1 ? "bar" : "bars"}), so {past.length === 1 ? "it never plays" : "they never play"} and the timeline can't show {past.length === 1 ? "it" : "them"}: {past.map((st) => `${stops.indexOf(st) + 1}`).join(", ")}.
          </span>
          <span className="events-past-actions">
            <button type="button" className="small" onClick={() => save(bringStopsIn(s) ?? [])} title="Each keeps its place in the phrase: bar 28 of 32 goes to bar 12 of 16, on the same beat">
              Bring {past.length === 1 ? "it" : "them"} in
            </button>
            <button type="button" className="ghost small" onClick={() => save(stops.filter((x) => !past.includes(x)))}>
              <Icon name="trash" size={14} /> Delete {past.length === 1 ? "it" : "them"}
            </button>
          </span>
        </div>
      )}
      {stops.length === 0 ? (
        <p className="hint events-empty">No events yet. Add one for a stop in the music, a drum hit, or a spotlight on a solo: it starts at the bar and beat you choose and lasts as long as you set, then the section's look carries on.</p>
      ) : (
        <>
          <div className="event-strip" aria-hidden="true">
            <div className="event-ruler">
              {Array.from({ length: barsShown }, (_, b) => (
                <span key={b} className={b % every === 0 ? "event-bar labelled" : "event-bar"} style={{ left: pct(b * s.beatsPerBar) }}>
                  {b % every === 0 && <i>{firstBar + b}</i>}
                </span>
              ))}
            </div>
            {stops.map((st, n) => {
              const len = played.get(st.id)?.length ?? Math.min(st.length, total - st.at);
              return (
                <div key={st.id} className={open === st.id ? "event-lane on" : "event-lane"} onClick={() => (open === st.id ? setOpen(null) : show(st.id))}>
                  <span className="event-lane-num">{n + 1}</span>
                  <span className="event-lane-track">
                    <span
                      className={`event-block ev-${st.style}${st.off ? " off" : ""}${isWhole(st) ? "" : " some"}`}
                      style={{ left: pct(st.at), width: `max(4px, ${pct(len)})`, ...fadeMask(st, len), ...(!st.off && st.style === "flash" && st.flashColor === "look" ? { background: cssColor(mainColor(s)) } : !st.off && st.style === "color" && st.color ? { background: cssColor(st.color) } : {}) }}
                      title={`Event ${n + 1}: ${whatOf(st)}`}
                    />
                  </span>
                </div>
              );
            })}
          </div>
          <ol className="event-list">
            {stops.map((st, n) => {
              const { bar, beat, sixteenth, shownBar } = placeOf(st);
              const isOpen = open === st.id;
              const unit = units[st.id] ?? "beats";
              const lenIn = unit === "beats" ? st.length : unit === "bars" ? st.length / s.beatsPerBar : (st.length * beatMs) / 1000;
              const toBeats = (v: number) => (unit === "beats" ? v : unit === "bars" ? v * s.beatsPerBar : (v * 1000) / beatMs);
              const at = (barN: number, beatN: number, six: number) => Math.max(0, Math.min(total - 0.25, (barN - firstBar) * s.beatsPerBar + (beatN - 1) + (six - 1) / 4));
              // Read the playhead at the moment of the click (the editor doesn't redraw as the playhead moves).
              const placeAtPlayhead = () => {
                const pos = musicalPosition(song, playhead.current);
                if (pos.section !== idx) {
                  toast(`The playhead is in ${song[pos.section]?.name ?? "another section"}. Move it into ${s.name} first.`);
                  return;
                }
                // Exactly where the playhead is, so its time matches the transport's to the tenth of a second.
                edit(st.id, { at: Math.max(0, Math.min(total - 0.25, (playhead.current - startMs) / beatMs)) });
              };
              const lookValue = st.look && "section" in st.look ? `s:${st.look.section}` : st.look && "library" in st.look ? `l:${st.look.library}` : "";
              const editorId = `event-edit-${st.id}`;
              return (
                <li key={st.id} id={`stop-${st.id}`} className={`event-item${isOpen ? " open" : ""}${st.off ? " off" : ""}`}>
                  <div className="event-row">
                    <button type="button" className="event-open" aria-expanded={isOpen} aria-controls={editorId} onClick={() => (isOpen ? setOpen(null) : show(st.id))}>
                      <span className="stop-num" aria-hidden="true">
                        {n + 1}
                      </span>
                      <span className="event-what">
                        <strong>{whatOf(st)}</strong>
                        <small>
                          {st.off ? "Off: kept, but not played · " : ""}Bar {shownBar}, beat {beat}
                          {sixteenth > 1 ? ` (16th ${sixteenth})` : ""} · {beatsText(played.get(st.id)?.length ?? st.length)}
                        </small>
                      </span>
                      <Icon name={isOpen ? "chevronUp" : "chevronDown"} size={16} />
                    </button>
                    <OnOff label={`Event ${n + 1}`} on={!st.off} onChange={(on) => edit(st.id, { off: on ? undefined : true })} />
                    <button type="button" className="icon-button" onClick={() => duplicate(st)} aria-label={`Duplicate event ${n + 1}`} title="Duplicate this event: the copy starts where this one ends, with all its settings">
                      <Icon name="copy" size={14} />
                    </button>
                    <button type="button" className="icon-button danger" onClick={() => save(stops.filter((x) => x.id !== st.id))} aria-label={`Remove event ${n + 1}`} title="Remove this event (Undo brings it back)">
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                  {isOpen && (
                    <div className="stop-row event-edit panel-box" id={editorId}>
                      {/* What it does, when and for how long, then its own settings, how it fades, and last what the click says. */}
                      <Row label="What happens">
                        <Dropdown
                          label="What the lights do during the event"
                          value={st.style}
                          options={STOP_STYLES.filter((x) => (!st.lights || st.style === "chaser" ? true : x.on !== "all")).filter((x) => evMore.on || SIMPLE_STYLES.has(x.id) || x.id === st.style).map((x) => ({ value: x.id, label: x.id === "blackout" && !st.lights ? "Blackout" : x.label, description: x.description }))}
                          peek={(style) => peekEvent(st, STOP_STYLES.find((x) => x.id === style)!.label, styled(st, style))}
                          onChange={(style: StopStyle) => edit(st.id, styled(st, style))}
                        />
                      </Row>
                      {/* When and how long first: the settings of what happens (a chaser's steps can run long) come after. */}
                      <Row label="Starts at" hint={`${clockTenths(startMs + st.at * beatMs)} into the song · ` + (count === "song" ? `bar ${bar} of this section` : `bar ${sectionBar - 1 + bar} of the song`)}>
                        <span className="stop-at">
                          <NumberInput label="Bar" value={shownBar} min={firstBar} max={firstBar - 1 + Math.max(1, Math.ceil(s.bars))} suffix="bar" onChange={(v) => edit(st.id, { at: at(v, beat, sixteenth) })} />
                          <NumberInput label="Beat" value={beat} min={1} max={s.beatsPerBar} suffix="beat" onChange={(v) => edit(st.id, { at: at(shownBar, Math.round(v), sixteenth) })} />
                          <NumberInput label="Sixteenth" value={sixteenth} min={1} max={4} suffix="16th" onChange={(v) => edit(st.id, { at: at(shownBar, beat, Math.round(v)) })} />
                          <button type="button" className="ghost small" onClick={placeAtPlayhead} title="Start the event where the timeline's playhead is: the bar, beat and sixteenth the transport shows">
                            <Icon name="focus" size={14} /> At the playhead
                          </button>
                        </span>
                      </Row>
                      <Row
                        label={isFade(st) ? "Fade takes" : "Lasts"}
                        hint={
                          isFade(st)
                            ? st.style === "fadeout"
                              ? "From the event's start; the lights then stay dark until the section ends (or a later event lights them)."
                              : "Ending this long after the event's start; the lights are dark from the section's start until the event."
                            : st.off
                            ? undefined
                            : played.get(st.id)?.cut
                              ? `Plays for ${beatsText(played.get(st.id)!.length)}: the next event starts then`
                              : !played.has(st.id)
                                ? "Doesn't play: another event starts at the same moment"
                                : unit === "seconds"
                                  ? undefined
                                  : `${Math.round(st.length * beatMs) / 1000} s`
                        }
                      >
                        <span className="stop-len">
                          <NumberInput label="Length" value={Math.round(lenIn * 100) / 100} min={unit === "seconds" ? 0.05 : 0.25} max={unit === "seconds" ? 60 : 64} step={unit === "seconds" ? 0.1 : 0.5} onChange={(v) => edit(st.id, { length: Math.max(0.1, toBeats(v)) })} />
                          <Segmented label="Length in" value={unit} onChange={(u: StopUnit) => setUnits({ ...units, [st.id]: u })} options={[{ value: "beats", label: "Beats" }, { value: "bars", label: "Bars" }, { value: "seconds", label: "Seconds" }]} />
                          <button type="button" className="ghost small" onClick={() => endAtPlayhead(st)} title="End the event exactly where the timeline's playhead is: put the playhead where it should end, then click this">
                            <Icon name="focus" size={14} /> Ends at the playhead
                          </button>
                          {st.style !== "fadein" && Math.abs(st.at + st.length - total) > 1e-6 && (
                            <button type="button" className="link small" onClick={() => edit(st.id, { length: Math.max(0.25, total - st.at) })} title={st.style === "fadeout" ? "Fade over the rest of the section" : "Last until the section ends"}>
                              To the end of the section
                            </button>
                          )}
                        </span>
                      </Row>
                      {(st.style === "color" || st.style === "focus") && (() => {
                        const unset = st.style === "focus" ? "warmWhite" : "white";
                        const cur = st.color ?? unset;
                        return (
                          <Row label={st.style === "focus" ? "Spotlight color" : "Color"} hint={`${colorById(cur).label}${st.style === "focus" && !st.color ? " (the usual)" : ""}`}>
                            <span className="event-colors" role="radiogroup" aria-label={st.style === "focus" ? "Spotlight color" : "Color"}>
                              {COLORS.map((c) => (
                                <button key={c.id} type="button" role="radio" aria-checked={cur === c.id} aria-label={c.label} title={c.label} className={cur === c.id ? "event-swatch on" : "event-swatch"} style={{ background: cssColor(c.id) }} onClick={() => edit(st.id, { color: st.style === "focus" && c.id === unset ? undefined : c.id })} />
                              ))}
                            </span>
                          </Row>
                        );
                      })()}
                      {(st.style === "color" || st.style === "level" || st.style === "focus") && (
                        <Row label={st.style === "focus" ? "Spotlight brightness" : "Brightness"} hint={st.style === "level" ? "0% is off; the lights keep their colors" : st.style === "focus" ? "Lower it if the spotlight glares on stage" : undefined}>
                          <NumberInput label="Brightness" value={Math.round((st.level ?? (st.style === "level" ? 0.5 : 1)) * 100)} min={0} max={100} step={5} suffix="%" onChange={(v) => edit(st.id, { level: Math.max(0, Math.min(100, v)) / 100 })} />
                        </Row>
                      )}
                      {st.style === "chaser" && (
                        <Row label="Which chaser" hint={sequences.length ? "It runs from the event's start for its length; lights not in its steps carry on underneath. Pick one of yours or make a new one here." : "Make one here: build it, start from a quick start, or start empty. It's yours to use in any section."}>
                          <EventChaser value={st.chaser} s={s} sequences={sequences} rig={chaserKit.rig} profiles={chaserKit.profiles} lights={lights} palette={chaserKit.palette} lengthBeats={st.length} onSequences={chaserKit.onSequences} onPick={(v, length) => edit(st.id, length ? { chaser: v, length } : { chaser: v })} onPlay={() => chaserKit.onPlay((st.at * 60) / s.bpm)} peekOf={(q) => mini(q.name, chaserAlone(s, q), [q], chaserNote(q, s.bpm))} atBeats={st.at} onLength={(length) => edit(st.id, { length })} onSectionBars={(bars, length) => onChange({ bars, stops: stops.map((x) => (x.id === st.id ? { ...x, length } : x)) })} />
                        </Row>
                      )}
                      {st.style === "pattern" && (
                        <>
                          <Row label="Pattern" hint={patternById(st.pattern ?? "stripes").description}>
                            <Dropdown label="The pattern the event runs" value={st.pattern ?? "stripes"} options={PATTERNS.map((p) => ({ value: p.id, label: p.label, description: p.description }))} peek={(p) => peekEvent(st, patternById(p).label, { pattern: p })} onChange={(pattern: string) => edit(st.id, { pattern })} className="wide" />
                          </Row>
                          <Row label="Speed" hint={st.patternSpeed ? undefined : "Auto follows the section's energy"}>
                            <Segmented
                              label="The event's pattern speed"
                              value={st.patternSpeed ? String(st.patternSpeed) : "auto"}
                              onChange={(v: string) => edit(st.id, { patternSpeed: v === "auto" ? undefined : Number(v) })}
                              options={[{ value: "auto", label: "Auto" }, ...PATTERN_SPEEDS.map((x) => ({ value: String(x.speed), label: x.label, title: x.hint }))]}
                            />
                          </Row>
                          <Row label="Colors" hint={st.color ? colorById(st.color).label : `${s.name}'s colors`}>
                            <span className="event-colors" role="radiogroup" aria-label="The pattern's color">
                              <button type="button" role="radio" aria-checked={!st.color} className={!st.color ? "chip on" : "chip"} onClick={() => edit(st.id, { color: undefined })}>
                                The section's
                              </button>
                              {COLORS.map((c) => (
                                <button key={c.id} type="button" role="radio" aria-checked={st.color === c.id} aria-label={c.label} title={c.label} className={st.color === c.id ? "event-swatch on" : "event-swatch"} style={{ background: cssColor(c.id) }} onClick={() => edit(st.id, { color: c.id })} />
                              ))}
                            </span>
                          </Row>
                        </>
                      )}
                      {st.style === "effect" && (
                        <>
                          <Row label="Effect" hint={EFFECTS.find((x) => x.id === effectOf(st))!.description.replace(" as the section starts", "") + (effectOf(st) === "blinder" ? ", fading over the event's length" : effectOf(st) === "lightning" ? ", as the event starts" : ", for the event's length")}>
                            <Dropdown label="The effect the event runs" value={effectOf(st)} options={EFFECTS.map((x) => ({ value: x.id, label: x.label }))} peek={(e) => peekEvent(st, EFFECTS.find((x) => x.id === e)!.label, { effect: e, ...(e !== "strobe" ? { color: undefined, rate: undefined } : {}) })} onChange={(effect: EffectId) => edit(st.id, { effect, ...(effect !== "strobe" ? { color: undefined, rate: undefined } : {}) })} />
                          </Row>
                          {effectOf(st) === "strobe" && (
                            <>
                              <Row label="Strobe color" hint={st.color === LOOK_COLOR ? "Each light flashes the color its look gives it" : colorById(st.color ?? "white").label}>
                                <span className="event-colors" role="radiogroup" aria-label="Strobe color">
                                  <button type="button" role="radio" aria-checked={st.color === LOOK_COLOR} className={st.color === LOOK_COLOR ? "chip on" : "chip"} onClick={() => edit(st.id, { color: LOOK_COLOR })}>
                                    The look's colors
                                  </button>
                                  {STROBE_COLORS.map((c) => {
                                    const on = (st.color ?? "white") === c;
                                    const label = colorById(c).label;
                                    return <button key={c} type="button" role="radio" aria-checked={on} aria-label={label} title={label} className={on ? "event-swatch on" : "event-swatch"} style={{ background: cssColor(c) }} onClick={() => edit(st.id, { color: c === "white" ? undefined : c })} />;
                                  })}
                                </span>
                              </Row>
                              <Row label="Strobe speed" hint={`${Math.round(((s.bpm * strobeRateOf({ strobeRate: st.rate })) / 60) * 10) / 10} flashes a second at ${s.bpm} BPM`}>
                                <Segmented
                                  label="Strobe speed"
                                  value={String(strobeRateOf({ strobeRate: st.rate }))}
                                  onChange={(v: string) => edit(st.id, { rate: v === "2" ? undefined : Number(v) })}
                                  options={STROBE_RATES.map((r) => ({ value: String(r), label: `${r} per beat` }))}
                                />
                              </Row>
                            </>
                          )}
                        </>
                      )}
                      {st.style === "flash" && (
                        <Row label="Flash color">
                          <Segmented
                            label="Flash color"
                            value={st.flashColor ?? "white"}
                            onChange={(v: "white" | "look") => edit(st.id, { flashColor: v === "look" ? "look" : undefined })}
                            options={[
                              { value: "white", label: "White" },
                              { value: "look", label: `${s.name}'s color` },
                            ]}
                          />
                        </Row>
                      )}
                      {st.style === "focus" && (
                        <>
                          {!st.lights && (
                            <Row
                              label="Focus on"
                              hint={spots[st.focus ?? "SR"].length ? `${colorById(st.color ?? "warmWhite").label} at ${Math.round((st.level ?? 1) * 100)}% on ${listOf(spots[st.focus ?? "SR"])}` : "Your rig has no lights there: pick another place, or choose the lights yourself under Lights."}
                            >
                              <Segmented
                                label="Focus on"
                                value={st.focus ?? "SR"}
                                onChange={(v: Side) => edit(st.id, { focus: v === "SR" ? undefined : v })}
                                options={[
                                  { value: "SL", label: "Stage left" },
                                  { value: "C", label: "Center" },
                                  { value: "SR", label: "Stage right" },
                                ]}
                              />
                            </Row>
                          )}
                          <Row
                            label="Everything else"
                            hint={
                              restOf(st) === "as-is"
                                ? `The other lights carry on with ${s.name}'s look; only the focus ${st.lights?.length === 1 ? "light" : "lights"} change, to the spotlight color`
                                : restOf(st) === "dark"
                                  ? "Every other light goes dark, the stage held still"
                                  : restOf(st) === "dim-moving"
                                    ? "The rest of the look carries on at half, still moving; its effects and chasers wait until the event ends"
                                    : "The rest of the look stays on at half, held still"
                            }
                          >
                            <Segmented
                              label="Everything else"
                              value={restOf(st)}
                              onChange={(v: "as-is" | "dark" | "dim" | "dim-moving") => edit(st.id, { focusRest: v })}
                              options={[
                                { value: "as-is", label: "As it is" },
                                { value: "dim-moving", label: "Dimmed" },
                                { value: "dim", label: "Dimmed, held still" },
                                { value: "dark", label: "Dark" },
                              ]}
                            />
                          </Row>
                        </>
                      )}
                      {st.style === "look" && (
                        <Row label="Which look">
                          <Dropdown
                            label="Which look the event takes"
                            value={lookValue}
                            options={[
                              ...others.map((x) => ({ value: `s:${x.id}`, label: x.name, group: "Another part of this song" })),
                              ...LIBRARY.map((l) => ({ value: `l:${l.id}`, label: l.name, description: l.description, group: "The look library" })),
                            ]}
                            onChange={(v: string) => edit(st.id, { look: v.startsWith("s:") ? { section: v.slice(2) } : { library: v.slice(2) } })}
                            peek={(v: string) => peekEvent(st, v.startsWith("s:") ? (others.find((x) => x.id === v.slice(2))?.name ?? "Look") : (LIBRARY.find((l) => l.id === v.slice(2))?.name ?? "Look"), { look: v.startsWith("s:") ? { section: v.slice(2) } : { library: v.slice(2) } })}
                          />
                        </Row>
                      )}
                      {st.style !== "chaser" && (
                        <Row label="Lights" hint={!st.lights ? undefined : st.lights.length ? (isWhole(st) ? undefined : "Every other light carries on with the section's look, without a break") : "Pick the lights this event changes"}>
                          <span className="event-lights">
                            <Segmented
                              label="Which lights"
                              value={st.lights ? "some" : "all"}
                              onChange={(v: "all" | "some") => {
                                if (v === "all") return edit(st.id, { lights: undefined });
                                // Freeze, Focus and another look take the whole stage: start chosen lights with a flash.
                                const fits = STOP_STYLES.find((x) => x.id === st.style)!.on !== "all";
                                edit(st.id, { lights: lights.filter((l) => l.role === "backdrop").map((l) => l.id), ...(fits ? {} : { style: "flash", length: Math.min(st.length, 1) }) });
                              }}
                              options={[
                                st.style === "effect"
                                  ? { value: "all", label: "The effect's lights", title: "The lights this section's own effect of the kind would use (set on the Accents tab), leaving out moving heads" }
                                  : { value: "all", label: st.style === "pattern" ? "The pattern's lights" : "Every light", ...(st.style === "pattern" ? { title: "The lights the section's pattern runs on (the backdrop, unless you changed them on the Look tab)" } : {}) },
                                { value: "some", label: "Chosen lights" },
                              ]}
                            />
                            {st.lights && <LightPicker title={`Event ${n + 1} changes`} chosen={st.lights ?? []} custom={false} lights={lights} needsRgb={st.style === "effect" && MATRIX_EFFECTS.includes(effectOf(st))} onChange={(ids) => edit(st.id, { lights: ids ?? [] })} />}
                          </span>
                        </Row>
                      )}
                      {canFade(st) && (evMore.on || !!st.fadeIn || !!st.fadeOut) && (
                        <Row label="Fades" hint={`In ${unit === "seconds" ? "seconds" : unit}: how long the lights take to reach the event's look, and to go back to what follows (0 changes at once). A fade can't be longer than the event.`}>
                          <span className="event-fades">
                            <NumberInput label="Fade in" value={Math.round(((st.fadeIn ?? 0) / (toBeats(1) || 1)) * 100) / 100} min={0} max={unit === "seconds" ? 60 : 64} step={unit === "seconds" ? 0.1 : 0.5} suffix="in" onChange={(v) => edit(st.id, { fadeIn: v > 0 ? toBeats(v) : undefined })} />
                            <NumberInput label="Fade out" value={Math.round(((st.fadeOut ?? 0) / (toBeats(1) || 1)) * 100) / 100} min={0} max={unit === "seconds" ? 60 : 64} step={unit === "seconds" ? 0.1 : 0.5} suffix="out" onChange={(v) => edit(st.id, { fadeOut: v > 0 ? toBeats(v) : undefined })} />
                          </span>
                        </Row>
                      )}
                      {click?.on && click.voice !== false && (evMore.on || !!st.say) && (
                        <Row label="Say on the click" hint={st.say?.trim() ? `Counted in on the click track: “${cuePreview(st.say.trim(), clickSettings(click).countStyle, s.beatsPerBar)}”.` : "Words the click track says before this event, then a count into it. Empty: nothing."}>
                          <input className="say-input" value={st.say ?? ""} placeholder="Stop" maxLength={40} onChange={(e) => edit(st.id, { say: e.target.value || undefined })} aria-label="Words said before this event on the click track" />
                        </Row>
                      )}
                      <MoreInFull
                        hidden={evMore.on ? 0 : 1 + (canFade(st) && !st.fadeIn && !st.fadeOut ? 1 : 0) + (click?.on && click.voice !== false && !st.say ? 1 : 0)}
                        what="settings"
                        onShow={evMore.show}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}

const STAGE_KEY = "lightsmith.stageWidth.v1";
/** The stage column's width you dragged to (px), remembered in this browser; null is the default. */
function useStageWidth(): [number | null, (w: number | null) => void] {
  const [w, setW] = useState<number | null>(() => {
    try {
      const v = Number(localStorage.getItem(STAGE_KEY));
      return v > 0 ? v : null;
    } catch {
      return null;
    }
  });
  const set = (v: number | null) => {
    setW(v);
    try {
      if (v) localStorage.setItem(STAGE_KEY, String(Math.round(v)));
      else localStorage.removeItem(STAGE_KEY);
    } catch {
      /* not remembered */
    }
  };
  return [w, set];
}

/** The settings need about this much room to stay usable (the step tabs, a row's name and control). */
const SETTINGS_MIN = 520;
/** The narrowest the stage column goes, for a layout this wide (it starts at half). */
const stageDefault = (layoutW: number) => Math.min(560, Math.max(340, layoutW * 0.42));

/**
 * The handle between the settings and the stage, which start half and half: drag it left for a
 * bigger stage, right for more room for the settings. The stage never gets narrower than it used
 * to be, nor the settings narrower than they can be used. Arrow keys move it too; a double click
 * puts it back to half.
 */
function StageSplitter({ layout, width, onWidth }: { layout: RefObject<HTMLDivElement | null>; width: number | null; onWidth: (w: number | null) => void }) {
  const range = () => {
    const w = layout.current?.getBoundingClientRect().width ?? 0;
    return { min: stageDefault(w), max: Math.max(stageDefault(w), w - SETTINGS_MIN), w };
  };
  const current = () => {
    const el = layout.current?.querySelector<HTMLElement>(".editor-preview");
    return el?.getBoundingClientRect().width ?? range().min;
  };
  const put = (px: number) => {
    const { min, max } = range();
    onWidth(Math.max(min, Math.min(max, px)));
  };
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const right = layout.current?.getBoundingClientRect().right ?? 0;
    document.body.classList.add("resizing-stage");
    const move = (ev: PointerEvent) => put(right - ev.clientX);
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      document.body.classList.remove("resizing-stage");
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  };
  const { min, max } = range();
  return (
    <div
      className="stage-splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the stage preview"
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(width ?? Math.max(min, Math.min(max, range().w / 2)))}
      tabIndex={0}
      title="Drag to make the stage bigger or smaller. Double-click to go back to half and half."
      onPointerDown={drag}
      onDoubleClick={() => onWidth(null)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 80 : 24;
        if (e.key === "ArrowLeft") put(current() + step);
        else if (e.key === "ArrowRight") put(current() - step);
        else if (e.key === "Home") put(max);
        else if (e.key === "End") onWidth(null);
        else return;
        e.preventDefault();
      }}
    >
      <span className="stage-grip" aria-hidden="true" />
    </div>
  );
}

/**
 * A section for previewing one chaser from start to finish: this section's look (its events and
 * other chasers left out), long enough for the whole chaser, which starts at once.
 */
function chaserAlone(s: Section, q: Sequence): Section {
  const beats = (sequenceMs(q, s.bpm) * s.bpm) / 60000;
  return { ...s, bars: Math.max(1, Math.ceil((beats + 1) / s.beatsPerBar)), stops: undefined, sequences: [{ id: q.id, delay: 0 }] };
}
/** How long a chaser runs, for its preview: "3.2 s, 7 steps, once". */
function chaserNote(q: Sequence, bpm: number): string {
  const ms = sequenceMs(q, bpm);
  return `${ms >= 10000 ? Math.round(ms / 1000) : (ms / 1000).toFixed(1)} s, ${q.steps.length} steps${q.order === "loop" ? ", loops" : q.order === "bounce" ? ", back and forth" : ""}`;
}
