/**
 * The click track: an audio file per song with a click on every beat (the
 * first beat of each bar accented), a count-in, and spoken cues, for the
 * players who play to it in their ears. QLC+ plays it with the lights on
 * one timeline, so the lights and the band run off the same clock.
 *
 * Spoken cues:
 * - Each section says its name (or words of your own) as the bar before it
 *   starts, then counts down on the last beats: "Chorus, 3, 2, 1".
 * - More cues anywhere in a section ("Watch me", "Last time"), said on the
 *   spot or counted in like a section.
 * - An event can be counted in too ("Stop, 3, 2, 1").
 *
 * The voice comes from short recordings, one per phrase, kept in the
 * browser: your own voice, or files made by a computer voice (a Mac makes
 * them with one Terminal command). A phrase with no recording yet plays a
 * short chime, so the timing is still there.
 */
import { sectionMs, type Section, type Song } from "./model";

/** What a section says as it comes up. */
export interface SectionCue {
  /** The words. Missing: the section's name. Empty: say nothing. */
  text?: string;
  /** Count down the last beats before it ("3, 2, 1"). Missing: yes. */
  countdown?: boolean;
}

/** A spoken cue anywhere in a section. */
export interface Callout {
  id: string;
  /** The moment it's about, in beats from the start of the section. */
  at: number;
  text: string;
  /** Lead up to the moment with a countdown, like a section's cue. Otherwise it's said on the moment. */
  countdown?: boolean;
}

export interface ClickSettings {
  /** Make a click file for each song, and a "▶ With click" button in QLC+ that plays it with the lights. */
  on: boolean;
  /** Bars of click before the song starts, 0–4. */
  countIn: number;
  /** Say the count-in: "1, 2, 3, 4" (and "1 … 2 …" in the bar before, with two bars or more). */
  countInVoice: boolean;
  /** A softer click between the beats. */
  eighths: boolean;
  /** Say the cues (sections, callouts, events). Off: click only. */
  voice: boolean;
  /** How loud the click is, 0–1. */
  clickLevel: number;
  /** How loud the voice is, 0–1. */
  voiceLevel: number;
  /** How the voice counts into a change, after announcing it. */
  countStyle: CountStyle;
  /** Older projects: false meant no countdowns (now countStyle "off"). */
  countdowns?: boolean;
  /** What the click sounds like. */
  sound: ClickSound;
  /** Say the song's name over the click before the count-in. */
  announceSong: boolean;
  /**
   * Bars of click before the song's name is announced (or before the count-in, with no
   * announcement), so the musicians hear the tempo first, 0–4.
   */
  leadIn: number;
  /**
   * Bars of click between the song's name and the count-in, 0–4. With the "song" count-in,
   * 0 runs the name into "in 3, 2, 1, go"; more says the name on its own, then "3, 2, 1, go".
   */
  afterName: number;
  /**
   * The count-in's words: "1, 2, 3, 4" (up), "4, 3, 2, 1" (down), or the song's name then
   * "in 3, 2, 1, go" ("song"), which takes the place of announcing the song.
   */
  countInWords: "up" | "down" | "song";
  /** For the "song" count-in: beats of click between "go" and the song's first beat, 0–3. */
  countInGap: number;
  /**
   * How fast a countdown's numbers come: one a beat, one every other beat, or "auto": every
   * other beat when a word takes longer than a beat to say (so a fast song's count isn't
   * rushed or clipped). For "3, 2, 1" countdowns and the "song" count-in.
   */
  countPace: "auto" | "beat" | "two";
  /**
   * Beats of click left between the end of a countdown ("1", "go") and the change, 0–3. With 0
   * the count ends on the last beat before it. Not for the guide-track style, whose "2, 3, 4"
   * are the bar's own beats.
   */
  countGap: number;
}

/**
 * How a cue counts into its moment. The words ("Chorus") are an announcement,
 * said just before the count, not on a beat; the count is on the beats and
 * ends on the last one before the change.
 * - bar: "Chorus, 2, 3, 4", the way guide tracks cue a band: the name on the first beat of the
 *   bar before the change, then that bar's own beats counted up, so the change is the next "1"
 * - numbers: "Chorus … 3, 2, 1"
 * - in: "Chorus in … 3, 2, 1"
 * - ready-go: "Chorus … ready … go" (ready two beats before go)
 * - off: just "Chorus", on the beat a bar before
 */
export type CountStyle = "bar" | "numbers" | "in" | "ready-go" | "off";

export const COUNT_STYLES: { id: CountStyle; label: string }[] = [
  { id: "bar", label: "Chorus, 2, 3, 4" },
  { id: "numbers", label: "Chorus, 3, 2, 1" },
  { id: "in", label: "Chorus in 3, 2, 1" },
  { id: "ready-go", label: "Chorus, ready, go" },
  { id: "off", label: "Just “Chorus”" },
];

/** What a cue sounds like in a style, for showing: "Chorus in 3, 2, 1". */
export function cuePreview(text: string, style: CountStyle, perBar = 4): string {
  const nums = [4, 3, 2, 1].slice(4 - countdownBeats(perBar)).join(", ");
  if (style === "bar") return [text, ...Array.from({ length: Math.max(0, Math.round(perBar) - 1) }, (_, i) => String(i + 2))].join(", ");
  if (style === "numbers") return `${text}, ${nums}`;
  if (style === "in") return `${text} in ${nums}`;
  if (style === "ready-go") return `${text}, ready, go`;
  return text;
}

export type ClickSound = "beep" | "wood" | "stick" | "cowbell" | "hihat" | "classic";

export const CLICK_SOUNDS: { id: ClickSound; label: string; hint: string }[] = [
  { id: "beep", label: "Beep", hint: "A clean electronic tone, higher on the one" },
  { id: "wood", label: "Woodblock", hint: "Short and dry, cuts through without being harsh" },
  { id: "stick", label: "Sticks", hint: "Like drumsticks clicked together" },
  { id: "cowbell", label: "Cowbell", hint: "Loud and pitched, easy to hear over a band" },
  { id: "hihat", label: "Hi-hat", hint: "A closed hat, open on the one" },
  { id: "classic", label: "Metronome", hint: "A mechanical metronome: a bell on the one, a tick on the rest" },
]

export const DEFAULT_CLICK: ClickSettings = { on: false, countIn: 1, countInVoice: true, eighths: false, voice: true, clickLevel: 0.7, voiceLevel: 0.9, countStyle: "bar", sound: "beep", announceSong: true, leadIn: 0, afterName: 0, countInWords: "up", countGap: 0, countInGap: 1, countPace: "auto" };

export function clickSettings(p?: Partial<ClickSettings>): ClickSettings {
  const s = { ...DEFAULT_CLICK, ...(p?.countdowns === false && !p.countStyle ? { countStyle: "off" as const } : {}), ...(p ?? {}) };
  return { ...s, leadIn: Math.max(0, Math.min(4, Math.round(s.leadIn))), afterName: Math.max(0, Math.min(4, Math.round(s.afterName) || 0)), countIn: Math.max(0, Math.min(4, Math.round(s.countIn))), countGap: Math.max(0, Math.min(3, Math.round(s.countGap) || 0)), countInGap: Math.max(0, Math.min(3, Math.round(s.countInGap) || 0)), clickLevel: clamp01(s.clickLevel), voiceLevel: clamp01(s.voiceLevel) };
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8);

/** The key a phrase's recording is kept under: case, spacing and end punctuation don't matter. */
export const sayKey = (text: string) => text.trim().replace(/\s+/g, " ").replace(/[.!?,;:]+$/, "").toLowerCase();

/**
 * What a section says before it starts ("" for nothing): its words, or its name without a number
 * or a note in brackets ("Verse 2" and "Verse (1 of 2)" say "Verse"). A blackout that ends the
 * song says nothing unless given words: the song's over, there's nothing to come in on.
 */
export const sectionCueText = (s: Pick<Section, "name" | "cue"> & { type?: string }, endsSong = false) => (s.cue?.text ?? (endsSong && s.type === "blackout" ? "" : sectionName(s))).trim();
/** A section's name as it's said: without a number or a note in brackets at the end. */
export const sectionName = (s: Pick<Section, "name">) => s.name.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+\d+$/, "").trim();

/** A section's callouts, split at a beat: those before stay, the rest move to the second part. */
export function splitCallouts(callouts: Callout[] | undefined, cut: number): [Callout[] | undefined, Callout[] | undefined] {
  const a = (callouts ?? []).filter((c) => c.at < cut);
  const b = (callouts ?? []).filter((c) => c.at >= cut).map((c) => ({ ...c, at: c.at - cut }));
  return [a.length ? a : undefined, b.length ? b : undefined];
}

/**
 * How long a section lasts on the click track: its length rounded to whole
 * beats, so the click runs on one unbroken grid. A section marked against a
 * recording that wasn't played to a click ends partway through a beat; the
 * click (and the lights with it) keeps to the beat instead.
 */
export const clickBeats = (s: Pick<Section, "bars" | "beatsPerBar">) => Math.max(1, Math.round(s.bars * s.beatsPerBar));
export const clickSectionMs = (s: Pick<Section, "bars" | "beatsPerBar" | "bpm">) => clickBeats(s) * (60000 / s.bpm);

/** Sections that aren't a whole number of bars, which a click track can't follow as they are. */
export const offGrid = (s: Pick<Section, "bars">) => Math.abs(s.bars - Math.round(s.bars)) > 1e-6;

/** How many beats a countdown takes in a bar of this many beats: 3 in 4/4, 2 in 3/4, never more than 4. */
export const countdownBeats = (perBar: number) => Math.max(1, Math.min(4, Math.round(perBar) - 1));

export type TickKind = "accent" | "beat" | "half";

export interface ClickPlan {
  /** Where the song starts in the file (after the count-in). */
  countInMs: number;
  /** How long the file is. */
  lengthMs: number;
  ticks: { ms: number; kind: TickKind }[];
  /** Every word said, in order: where it starts, the words, and the key of its recording. */
  voice: { ms: number; text: string; key: string; kind: "count" | "cue" | "song" }[];
}

interface Beat {
  ms: number;
  /** 0 for the first beat of a bar. */
  inBar: number;
  perBar: number;
  beatMs: number;
}

/** A guess at how long an unrecorded phrase takes to say, for placing it. */
export const guessSayMs = (text: string) => 180 + 220 * text.trim().split(/\s+/).filter(Boolean).length;

/**
 * Where every click and word goes. `sayMs` gives how long a phrase's
 * recording is (when known), so a long phrase can start early enough to
 * finish before its countdown.
 */
export function clickPlan(
  song: Pick<Song, "sections" | "bpm"> & { title?: string },
  settings: Partial<ClickSettings> = {},
  sayMs: (key: string) => number | undefined = () => undefined,
  /**
   * `exact`: each section at its exact length, as the timeline plays it (the metronome while
   * you work), instead of rounded to whole beats as the click track is.
   */
  opts: { exact?: boolean } = {},
): ClickPlan {
  const set = clickSettings(settings);
  const sections = song.sections;
  const first = sections[0];
  const inBpm = first?.bpm ?? song.bpm ?? 120;
  const inPer = Math.max(1, Math.round(first?.beatsPerBar ?? 4));
  const inBeatMs = 60000 / inBpm;
  const barMs = inPer * inBeatMs;
  // The song's name, said over the click after its first beat, finished a beat before the count-in.
  const lengthOf = (text: string) => sayMs(sayKey(text)) ?? guessSayMs(text);
  // A countdown's pace: a word every beat, or every other beat when a word won't fit in one.
  const paceFor = (beatMs: number, words: string[]) => (set.countPace === "two" ? 2 : set.countPace === "beat" ? 1 : Math.max(...words.map(lengthOf)) > beatMs * 0.85 ? 2 : 1);
  // "First Time … in … 3, 2, 1, go": the count on the beats (every other one at a fast tempo),
  // "go" leaving `countInGap` beats before the song; "in" on the beat before the "3", at the
  // count's pace, so there's room after it; the name ending a pause (half a beat, at least
  // 250 ms) before "in".
  const songIn = set.voice && set.countInVoice && set.countIn > 0 && set.countInWords === "song";
  const songName = (song.title ?? "").trim();
  const inPace = songIn ? paceFor(inBeatMs, ["3", "2", "1", "go"]) : 1;
  const title = set.voice && (set.announceSong || songIn) ? songName : "";
  const titleMs = title ? lengthOf(title) : 0;
  // In order: the click before the name (`leadIn` bars); the name, on the first beat after
  // them (the second beat of the file with none, so a click comes first) in as many bars as it
  // needs; the click after it (`afterName` bars); then the count-in. The "song" count-in with
  // nothing after the name says the name itself, running into "in 3, 2, 1, go".
  const glued = songIn && set.afterName === 0;
  const announce = !!title && !glued;
  const nameAt = set.leadIn * barMs + (set.leadIn === 0 ? inBeatMs : 0);
  const nameBars = announce ? Math.ceil((nameAt - set.leadIn * barMs + titleMs + inBeatMs / 2) / barMs) : 0;
  const afterBars = announce ? set.afterName : 0;
  const namePause = Math.max(250, inBeatMs / 2);
  // The "song" count-in needs its count, its gap, and room before them for "in" (and the name).
  const songInBeats = songIn ? 4 * inPace + set.countInGap + (glued ? 1 + Math.ceil((titleMs + namePause) / inBeatMs) + 1 : 1) : 0;
  const countBars = Math.max(set.countIn, Math.ceil(songInBeats / inPer));
  const bars = set.leadIn + nameBars + afterBars + countBars;
  const countInMs = bars * barMs;

  // Every beat of the file: the lead-in and count-in, then each section's beats at its own tempo.
  const beats: Beat[] = [];
  for (let k = 0; k < bars * inPer; k++) beats.push({ ms: k * inBeatMs, inBar: k % inPer, perBar: inPer, beatMs: inBeatMs });
  const starts: number[] = [];
  let t = countInMs;
  for (const s of sections) {
    starts.push(t);
    const beatMs = 60000 / s.bpm;
    const per = Math.max(1, Math.round(s.beatsPerBar));
    const len = opts.exact ? sectionMs(s) : clickSectionMs(s);
    // A section that isn't a whole number of beats long (the timeline's exact lengths) ends on a
    // part beat: under half a beat, it belongs to the next section's first beat, not a click of
    // its own a moment before it.
    const tail = opts.exact ? beatMs / 2 : 1;
    for (let k = 0; k * beatMs < len - tail; k++) beats.push({ ms: t + k * beatMs, inBar: k % per, perBar: per, beatMs });
    t += len;
  }
  const lengthMs = Math.ceil(t + 600);

  const ticks: ClickPlan["ticks"] = [];
  for (const b of beats) {
    ticks.push({ ms: b.ms, kind: b.inBar === 0 ? "accent" : "beat" });
    if (set.eighths) ticks.push({ ms: b.ms + b.beatMs / 2, kind: "half" });
  }

  const voice: ClickPlan["voice"] = [];
  const say = (ms: number, text: string, kind: "count" | "cue" | "song") => {
    const words = text.trim();
    if (words && ms >= 0) voice.push({ ms, text: words, key: sayKey(words), kind });
  };
  if (announce) say(nameAt, title, "song");
  if (songIn) {
    const all = bars * inPer;
    const last = all - 1 - set.countInGap;
    const slots = [3, 2, 1, 0].map((k) => last - k * inPace);
    ["3", "2", "1", "go"].forEach((w, i) => say(slots[i]! * inBeatMs, w, "count"));
    // "in" only straight after the name; on its own it's just "3, 2, 1, go".
    if (glued) {
      const inAt = (slots[0]! - inPace) * inBeatMs;
      say(inAt, "in", "count");
      if (title) say(Math.max(0, inAt - namePause - titleMs), title, "song");
    }
  }
  // The count-in: "1, 2, 3, 4" (or "4, 3, 2, 1") over its last bar, "1 … 2 …" over the bar before (in 4/4).
  if (set.voice && set.countInVoice && set.countIn > 0 && !songIn) {
    const last = (bars - 1) * inPer;
    for (let k = 0; k < inPer; k++) say((last + k) * inBeatMs, String(set.countInWords === "down" ? inPer - k : k + 1), "count");
    if (set.countIn >= 2 && inPer === 4 && set.countInWords === "up") {
      say((last - 4) * inBeatMs, "1", "count");
      say((last - 2) * inBeatMs, "2", "count");
    }
  }

  // A cue leading up to a moment. With a count, the count is on the last beats before it,
  // ending on the last one ("3, 2, 1" or "ready … go"), and the words are an announcement just
  // before the count, wherever they fit, not on a beat. Without, the words go on the beat a bar
  // before the moment.
  const lead = (target: number, text: string, counted: boolean) => {
    const style: CountStyle = counted ? set.countStyle : "off";
    // The beats before the moment; one less than half a beat before it is the moment itself.
    const before = beats.filter((b) => b.ms < target - Math.max(1, b.beatMs / 2));
    if (!before.length || !text.trim()) return;
    const per = before.at(-1)!.perBar;
    let n = before.length;
    if (style === "off") {
      const one = Math.max(0, n - per);
      const k = before[one]!.ms + lengthOf(text) <= target - 40 || one < per ? one : one - per;
      say(before[k]!.ms, text, "cue");
      return;
    }
    if (style === "bar") {
      // The name takes the place of "one" in the bar before the change, then "2, 3, 4". A name
      // longer than a beat starts early enough to be finished before the "2".
      const one = Math.max(0, n - per);
      const two = before[one + 1];
      const gap = Math.max(60, before[one]!.beatMs * 0.15);
      say(Math.max(0, two ? Math.min(before[one]!.ms, two.ms - gap - lengthOf(text)) : before[one]!.ms), text, "cue");
      for (let k = one + 1; k < n; k++) say(before[k]!.ms, String(k - one + 1), "count");
      return;
    }
    const slots: { ms: number; word: string }[] = [];
    // Beats of click left after the count, as many as fit (the count needs at least one beat).
    n = Math.max(1, n - set.countGap);
    if (style === "ready-go") {
      slots.push({ ms: before[Math.max(0, n - (n >= 3 ? 3 : 2))]!.ms, word: "ready" }, { ms: before[n - 1]!.ms, word: "go" });
      if (n < 2) slots.shift();
    } else {
      // The numbers on the last beats, or every other beat at a fast tempo (as many as fit).
      const want = countdownBeats(per);
      const pace = paceFor(before.at(-1)!.beatMs, Array.from({ length: want }, (_, i) => String(i + 1)));
      const c = Math.min(want, Math.floor((n - 1) / pace) + 1);
      for (let i = 0; i < c; i++) slots.push({ ms: before[n - 1 - (c - 1 - i) * pace]!.ms, word: String(c - i) });
    }
    slots.forEach((x) => say(x.ms, x.word, "count"));
    // The gap between the announcement and the count: a quarter of a beat, at least 60 ms.
    const gap = Math.max(60, before.at(-1)!.beatMs * 0.25);
    let end = slots[0]!.ms - gap;
    if (style === "in") {
      const inStart = slots[0]!.ms - 40 - lengthOf("in");
      say(Math.max(0, inStart), "in", "count");
      end = inStart - 40;
    }
    say(Math.max(0, end - lengthOf(text)), text, "cue");
  };

  if (set.voice) {
    sections.forEach((s, i) => {
      const start = starts[i]!;
      // The first section has the count-in instead.
      if (i > 0) lead(start, sectionCueText(s, i === sections.length - 1), s.cue?.countdown !== false);
      const beatMs = 60000 / s.bpm;
      for (const c of s.callouts ?? []) {
        const at = start + c.at * beatMs;
        if (c.countdown) lead(at, c.text, true);
        else say(at, c.text, "cue");
      }
      for (const st of s.stops ?? []) if (!st.off && st.say?.trim()) lead(start + st.at * beatMs, st.say, true);
    });
  }
  voice.sort((a, b) => a.ms - b.ms);
  return { countInMs, lengthMs, ticks, voice };
}

/** Every phrase a set of songs says, with how often: the recordings to make. Numbers come first, in order. */
export function phrasesFor(songs: Pick<Song, "sections" | "bpm">[], settings: Partial<ClickSettings> = {}): { key: string; text: string; uses: number }[] {
  const m = new Map<string, { key: string; text: string; uses: number }>();
  for (const song of songs)
    for (const v of clickPlan(song, settings).voice) {
      const had = m.get(v.key);
      if (had) had.uses++;
      else m.set(v.key, { key: v.key, text: v.text, uses: 1 });
    }
  const isNum = (k: string) => /^\d+$/.test(k);
  return [...m.values()].sort((a, b) => (isNum(a.key) && isNum(b.key) ? Number(a.key) - Number(b.key) : isNum(a.key) ? -1 : isNum(b.key) ? 1 : a.text.localeCompare(b.text)));
}

/** A recording of a phrase, as samples. */
export interface Clip {
  pcm: Float32Array;
  sampleRate: number;
}

/** A click: a short tone that dies away fast. */
function tick(sampleRate: number, freq: number, level: number, ms = 30): Float32Array {
  const n = Math.round((sampleRate * ms) / 1000);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = i / sampleRate;
    const env = Math.exp(-s * 160) * Math.min(1, i / 24);
    out[i] = level * env * (Math.sin(2 * Math.PI * freq * s) * 0.8 + Math.sin(4 * Math.PI * freq * s) * 0.2);
  }
  return out;
}

/** Noise that's the same every time (so a click file is too). */
function noise(n: number, seed = 7): Float32Array {
  const out = new Float32Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = (x / 0x3fffffff) - 1;
  }
  return out;
}

/** A sound built sample by sample: `f(t)` for `ms`, scaled to `level`. */
function shape(sampleRate: number, ms: number, level: number, f: (t: number, i: number) => number): Float32Array {
  const n = Math.round((sampleRate * ms) / 1000);
  const out = new Float32Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    out[i] = f(i / sampleRate, i) * Math.min(1, i / 16);
    peak = Math.max(peak, Math.abs(out[i]!));
  }
  if (peak > 0) for (let i = 0; i < n; i++) out[i] = (out[i]! / peak) * level;
  return out;
}

/** The click's three sounds (the one, the other beats, the softer off-beat) in a style. */
export function clickSounds(sound: ClickSound, level: number, sampleRate = 44100): Record<TickKind, Float32Array> {
  const sin = (f: number, t: number) => Math.sin(2 * Math.PI * f * t);
  const make = (accent: boolean, soft = false): Float32Array => {
    const lv = level * (soft ? 0.4 : accent ? 1 : 0.8);
    switch (sound) {
      case "wood": {
        const f = accent ? 1250 : 950;
        return shape(sampleRate, 60, lv, (t) => Math.exp(-t * 95) * (sin(f, t) + 0.45 * sin(f * 2.76, t) * Math.exp(-t * 200)));
      }
      case "stick": {
        const nz = noise(Math.round(sampleRate * 0.03), accent ? 3 : 5);
        const f = accent ? 2600 : 2100;
        return shape(sampleRate, 30, lv, (t, i) => Math.exp(-t * 260) * (0.6 * nz[i]! + sin(f, t)));
      }
      case "cowbell": {
        const [a, b] = accent ? [587, 845] : [540, 800];
        const sq = (f: number, t: number) => (sin(f, t) >= 0 ? 1 : -1) * 0.5 + sin(f, t) * 0.5;
        return shape(sampleRate, 160, lv, (t) => (Math.exp(-t * 60) * 0.7 + Math.exp(-t * 18) * 0.3) * (sq(a, t) + sq(b, t)));
      }
      case "hihat": {
        const ms = accent ? 140 : 45;
        const nz = noise(Math.round((sampleRate * ms) / 1000), accent ? 11 : 13);
        // A high-pass (the difference of neighbouring samples) makes noise sound metallic.
        return shape(sampleRate, ms, lv, (t, i) => Math.exp(-t * (accent ? 30 : 110)) * (nz[i]! - (nz[i - 1] ?? 0)));
      }
      case "classic":
        return accent
          ? shape(sampleRate, 180, lv, (t) => Math.exp(-t * 22) * (sin(2093, t) + 0.5 * sin(4186, t) + 0.3 * sin(3136, t)))
          : shape(sampleRate, 25, lv, (t, i) => Math.exp(-t * 300) * (sin(3200, t) + 0.5 * noise(1200, 17)[i % 1200]!));
      default: {
        const f = accent ? 1760 : 1175;
        return shape(sampleRate, soft ? 20 : 30, lv, (t) => Math.exp(-t * 160) * (0.8 * sin(f, t) + 0.2 * sin(2 * f, t)));
      }
    }
  };
  return { accent: make(true), beat: make(false), half: make(false, true) };
}

/** One bar of 4/4 at 120 BPM in a click style, for trying sounds. */
export function clickSample(settings: Partial<ClickSettings>, sampleRate = 44100): Float32Array {
  const set = clickSettings(settings);
  const ticks: ClickPlan["ticks"] = [0, 1, 2, 3].flatMap((k) => [{ ms: k * 500, kind: (k ? "beat" : "accent") as TickKind }, ...(set.eighths ? [{ ms: k * 500 + 250, kind: "half" as TickKind }] : [])]);
  return renderClick({ countInMs: 0, lengthMs: 2300, ticks, voice: [] }, () => undefined, set, sampleRate).pcm;
}

/** Where a phrase has no recording yet: a soft two-note chime, so the moment is still marked. */
function chime(sampleRate: number, level: number): Float32Array {
  const a = tick(sampleRate, 1320, level * 0.5, 90);
  const b = tick(sampleRate, 1760, level * 0.5, 90);
  const gap = Math.round(sampleRate * 0.1);
  const out = new Float32Array(gap + b.length);
  out.set(a);
  for (let i = 0; i < b.length; i++) out[gap + i]! += b[i]!;
  return out;
}

function addAt(out: Float32Array, sound: Float32Array, at: number, gain = 1) {
  const from = Math.max(0, Math.round(at));
  const n = Math.min(sound.length, out.length - from);
  for (let i = 0; i < n; i++) out[from + i]! += sound[i]! * gain;
}

/**
 * Where the word in a recording begins (samples): the first 10 ms that's at least a fifth as loud
 * as its loudest, less 10 ms for the consonant's start. A breath, a click of the mouth or room
 * noise before the word is quieter than that, so it isn't taken for the start.
 */
export function wordOnset(pcm: Float32Array, sampleRate: number): number {
  const win = Math.max(1, Math.round(sampleRate * 0.01));
  const rms: number[] = [];
  for (let i = 0; i < pcm.length; i += win) {
    let sum = 0;
    const end = Math.min(pcm.length, i + win);
    for (let k = i; k < end; k++) sum += pcm[k]! * pcm[k]!;
    rms.push(Math.sqrt(sum / Math.max(1, end - i)));
  }
  const loudest = Math.max(0, ...rms);
  if (loudest <= 0) return 0;
  const first = rms.findIndex((r) => r >= loudest * 0.2);
  return Math.max(0, first * win - win);
}

/** A clip at another sample rate, at this one (straight-line in-betweens: plenty for a voice in a click). */
export function resample(c: Clip, sampleRate: number): Float32Array {
  if (c.sampleRate === sampleRate) return c.pcm;
  const ratio = c.sampleRate / sampleRate;
  const n = Math.floor(c.pcm.length / ratio);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i * ratio;
    const j = Math.floor(x);
    const f = x - j;
    out[i] = (c.pcm[j] ?? 0) * (1 - f) + (c.pcm[j + 1] ?? c.pcm[j] ?? 0) * f;
  }
  return out;
}

/** The click track as samples (mono). `clips` gives each phrase's recording by its key. */
export function renderClick(plan: ClickPlan, clips: (key: string) => Clip | undefined, settings: Partial<ClickSettings> = {}, sampleRate = 44100): { pcm: Float32Array; missing: string[] } {
  const set = clickSettings(settings);
  const out = new Float32Array(Math.ceil((plan.lengthMs / 1000) * sampleRate));
  const at = (ms: number) => (ms / 1000) * sampleRate;
  const sounds = clickSounds(set.sound, set.clickLevel, sampleRate);
  for (const t of plan.ticks) addAt(out, sounds[t.kind], at(t.ms));
  const ready = new Map<string, Float32Array>();
  const missing = new Set<string>();
  const bell = chime(sampleRate, set.voiceLevel);
  const voice = [...plan.voice].sort((x, y) => x.ms - y.ms);
  const fade = Math.round(sampleRate * 0.025);
  voice.forEach((v, i) => {
    let pcm = ready.get(v.key);
    if (!pcm) {
      const c = clips(v.key);
      // Starting at the word itself, so the word (not a breath before it) is what lands on the beat.
      if (c) ready.set(v.key, (pcm = (() => { const r = resample(c, sampleRate); return r.subarray(wordOnset(r, sampleRate)); })()));
    }
    if (pcm) {
      // Two words never talk over each other: one still going when the next is due fades out
      // just as it starts.
      const next = voice[i + 1];
      const room = next ? Math.max(fade, Math.round(at(next.ms) - at(v.ms))) : pcm.length;
      if (pcm.length > room) {
        const cut = pcm.slice(0, room);
        for (let k = 0; k < fade; k++) cut[room - 1 - k]! *= k / fade;
        addAt(out, cut, at(v.ms), set.voiceLevel);
      } else addAt(out, pcm, at(v.ms), set.voiceLevel);
    }
    else {
      missing.add(v.text);
      addAt(out, bell, at(v.ms));
    }
  });
  // Where a word lands on a click, keep it from clipping: soft-limit the peaks.
  for (let i = 0; i < out.length; i++) {
    const v = out[i]!;
    if (v > 0.95 || v < -0.95) out[i] = Math.tanh(v);
  }
  return { pcm: out, missing: [...missing] };
}

/** Samples as a 16-bit mono WAV file. */
export function wavBytes(pcm: Float32Array, sampleRate = 44100): Uint8Array {
  const bytes = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(bytes.buffer);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + pcm.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, pcm[i]!)) * 32767), true);
  return bytes;
}

/**
 * A recorded phrase made ready to use: the silence before and after taken
 * off (so the word starts on its beat), and its loudness evened out.
 */
export function trimSilence(pcm: Float32Array, sampleRate: number): Float32Array {
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  if (peak < 1e-4) return new Float32Array(0);
  const floor = peak * 0.06; // about 24 dB down
  // Loudness over 5 ms windows, so a single crackle doesn't count as the start.
  const win = Math.max(1, Math.round(sampleRate * 0.005));
  const loud = (i: number) => {
    let s = 0;
    for (let k = i; k < Math.min(pcm.length, i + win); k++) s = Math.max(s, Math.abs(pcm[k]!));
    return s > floor;
  };
  let a = 0;
  while (a < pcm.length && !loud(a)) a += win;
  let b = pcm.length - win;
  while (b > a && !loud(b)) b -= win;
  const from = Math.max(0, a - Math.round(sampleRate * 0.004));
  const to = Math.min(pcm.length, b + win + Math.round(sampleRate * 0.04));
  const out = pcm.slice(from, to);
  const gain = 0.9 / peak;
  const fade = Math.min(out.length, Math.round(sampleRate * 0.01));
  for (let i = 0; i < out.length; i++) {
    const edge = Math.min(1, i / Math.max(1, Math.round(sampleRate * 0.002)), (out.length - 1 - i) / Math.max(1, fade));
    out[i] = out[i]! * gain * edge;
  }
  return out;
}

/** The click file's name for a song: QLC+ looks for it next to the show file. */
export const clickFileName = (title: string) => `${(title.trim() || "Untitled").replace(/[\\/:*?"<>|]+/g, "-")} - click.wav`;

/** A phrase's file name, for computer-made recordings: "Chorus.wav". */
export const voiceFileName = (text: string) => `${text.trim().replace(/[\\/:*?"<>|]+/g, "-") || "cue"}.wav`;

/** The phrase a voice file is for, from its name ("Chorus.wav", "chorus.aiff" → "chorus"). */
export const keyFromFileName = (name: string) => sayKey(name.replace(/\.[a-z0-9]+$/i, ""));

/**
 * A Terminal command that makes a recording of each phrase with a Mac's
 * built-in voice, into a folder (on the Desktop unless told otherwise).
 */
export function macVoiceCommand(texts: string[], voice = "Samantha", folder = "~/Desktop/Lightsmith voice"): string {
  const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const dir = folder.replace(/^~\//, "");
  const lines = texts.map((t) => `say -v ${q(voice)} -r 210 -o ${q(voiceFileName(t))} --file-format=WAVE --data-format=LEI16@44100 ${q(t)}`);
  return [`mkdir -p ~/${q(dir)} && cd ~/${q(dir)}`, ...lines].join(" && \\\n");
}
