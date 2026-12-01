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
  /** Count down to each change ("3, 2, 1"). Off: only the words. */
  countdowns: boolean;
}

export const DEFAULT_CLICK: ClickSettings = { on: false, countIn: 1, countInVoice: true, eighths: false, voice: true, clickLevel: 0.7, voiceLevel: 0.9, countdowns: true };

export function clickSettings(p?: Partial<ClickSettings>): ClickSettings {
  const s = { ...DEFAULT_CLICK, ...(p ?? {}) };
  return { ...s, countIn: Math.max(0, Math.min(4, Math.round(s.countIn))), clickLevel: clamp01(s.clickLevel), voiceLevel: clamp01(s.voiceLevel) };
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8);

/** The key a phrase's recording is kept under: case, spacing and end punctuation don't matter. */
export const sayKey = (text: string) => text.trim().replace(/\s+/g, " ").replace(/[.!?,;:]+$/, "").toLowerCase();

/** What a section says before it starts ("" for nothing): its words, or its name without a number or a note in brackets ("Verse 2" and "Verse (1 of 2)" say "Verse"). */
export const sectionCueText = (s: Pick<Section, "name" | "cue">) => (s.cue?.text ?? s.name.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+\d+$/, "")).trim();

/** A section's callouts, split at a beat: those before stay, the rest move to the second part. */
export function splitCallouts(callouts: Callout[] | undefined, cut: number): [Callout[] | undefined, Callout[] | undefined] {
  const a = (callouts ?? []).filter((c) => c.at < cut);
  const b = (callouts ?? []).filter((c) => c.at >= cut).map((c) => ({ ...c, at: c.at - cut }));
  return [a.length ? a : undefined, b.length ? b : undefined];
}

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
  voice: { ms: number; text: string; key: string; kind: "count" | "cue" }[];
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
export function clickPlan(song: Pick<Song, "sections" | "bpm">, settings: Partial<ClickSettings> = {}, sayMs: (key: string) => number | undefined = () => undefined): ClickPlan {
  const set = clickSettings(settings);
  const sections = song.sections;
  const first = sections[0];
  const inBpm = first?.bpm ?? song.bpm ?? 120;
  const inPer = Math.max(1, Math.round(first?.beatsPerBar ?? 4));
  const inBeatMs = 60000 / inBpm;
  const countInMs = set.countIn * inPer * inBeatMs;

  // Every beat of the file: the count-in, then each section's beats at its own tempo.
  const beats: Beat[] = [];
  for (let k = 0; k < set.countIn * inPer; k++) beats.push({ ms: k * inBeatMs, inBar: k % inPer, perBar: inPer, beatMs: inBeatMs });
  const starts: number[] = [];
  let t = countInMs;
  for (const s of sections) {
    starts.push(t);
    const beatMs = 60000 / s.bpm;
    const per = Math.max(1, Math.round(s.beatsPerBar));
    const len = sectionMs(s);
    for (let k = 0; k * beatMs < len - 1; k++) beats.push({ ms: t + k * beatMs, inBar: k % per, perBar: per, beatMs });
    t += len;
  }
  const lengthMs = Math.ceil(t + 600);

  const ticks: ClickPlan["ticks"] = [];
  for (const b of beats) {
    ticks.push({ ms: b.ms, kind: b.inBar === 0 ? "accent" : "beat" });
    if (set.eighths) ticks.push({ ms: b.ms + b.beatMs / 2, kind: "half" });
  }

  const voice: ClickPlan["voice"] = [];
  const say = (ms: number, text: string, kind: "count" | "cue") => {
    const words = text.trim();
    if (words && ms >= 0) voice.push({ ms, text: words, key: sayKey(words), kind });
  };
  const lengthOf = (text: string) => sayMs(sayKey(text)) ?? guessSayMs(text);

  // The count-in: "1, 2, 3, 4" over its last bar, "1 … 2 …" over the bar before (in 4/4).
  if (set.voice && set.countInVoice && set.countIn > 0) {
    const last = (set.countIn - 1) * inPer;
    for (let k = 0; k < inPer; k++) say((last + k) * inBeatMs, String(k + 1), "count");
    if (set.countIn >= 2 && inPer === 4) {
      say((last - 4) * inBeatMs, "1", "count");
      say((last - 2) * inBeatMs, "2", "count");
    }
  }

  // A cue leading up to a moment: its words on the beat a bar before it ("the one", when the
  // moment starts a bar), then a countdown on the last beats ("Chorus, 3, 2, 1"). Words that
  // need longer get a shorter countdown ("Last chorus, 2, 1"), and long ones start a bar earlier.
  const lead = (target: number, text: string, wanted: boolean) => {
    const countdown = wanted && set.countdowns;
    const before = beats.filter((b) => b.ms < target - 1);
    if (!before.length || !text.trim()) return;
    const per = before.at(-1)!.perBar;
    const dur = lengthOf(text);
    const one = Math.max(0, before.length - per);
    const fitsBefore = (k: number, ms: number) => before[k]!.ms + dur <= ms - 40;
    if (!countdown) {
      say(before[fitsBefore(one, target) || one < per ? one : one - per]!.ms, text, "cue");
      return;
    }
    const full = Math.min(countdownBeats(per), before.length - 1);
    let c = full;
    while (c > Math.max(1, Math.ceil(full / 2)) && !fitsBefore(one, before[before.length - c]!.ms)) c--;
    let k = one;
    if (c < 1 || !fitsBefore(one, before[before.length - Math.max(1, c)]!.ms)) {
      c = full;
      k = Math.max(0, one - per);
    }
    say(before[k]!.ms, text, "cue");
    for (let i = 0; i < c; i++) say(before[before.length - c + i]!.ms, String(c - i), "count");
  };

  if (set.voice) {
    sections.forEach((s, i) => {
      const start = starts[i]!;
      // The first section has the count-in instead.
      if (i > 0) lead(start, sectionCueText(s), s.cue?.countdown !== false);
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
  const sounds: Record<TickKind, Float32Array> = {
    accent: tick(sampleRate, 1760, set.clickLevel),
    beat: tick(sampleRate, 1175, set.clickLevel * 0.85),
    half: tick(sampleRate, 1175, set.clickLevel * 0.4, 20),
  };
  for (const t of plan.ticks) addAt(out, sounds[t.kind], at(t.ms));
  const ready = new Map<string, Float32Array>();
  const missing = new Set<string>();
  const bell = chime(sampleRate, set.voiceLevel);
  for (const v of plan.voice) {
    let pcm = ready.get(v.key);
    if (!pcm) {
      const c = clips(v.key);
      if (c) ready.set(v.key, (pcm = resample(c, sampleRate)));
    }
    if (pcm) addAt(out, pcm, at(v.ms), set.voiceLevel);
    else {
      missing.add(v.text);
      addAt(out, bell, at(v.ms));
    }
  }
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
  const lines = texts.map((t) => `say -v ${q(voice)} -r 185 -o ${q(voiceFileName(t))} --file-format=WAVE --data-format=LEI16@44100 ${q(t)}`);
  return [`mkdir -p ~/${q(dir)} && cd ~/${q(dir)}`, ...lines].join(" && \\\n");
}
