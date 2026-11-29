/**
 * Stops inside a section: a hard stop in the music where the lights do
 * something else for a moment (go dark, freeze, flash, or take another look),
 * then the section's own look comes straight back. No cue of their own: the
 * section's cue plays them, in time.
 */
import { applyLibraryLook, LIBRARY } from "./library";
import { lightLevels, LOOK_KEYS, newId, newSection, sectionMs, type Rig, type Section, type Side } from "./model";
import { moodById } from "./presets";
import { focusLights } from "./rig";

export type StopStyle = "blackout" | "freeze" | "hit" | "flash" | "focus" | "look";

export interface SectionStop {
  id: string;
  /** Where it starts, in beats from the start of the section. */
  at: number;
  /** How long it lasts, in beats. */
  length: number;
  style: StopStyle;
  /** For "look": another section's look (its id in the same song), or a look from the library (its id). */
  look?: { section: string } | { library: string };
  /** For "flash": white (the default), or the section's main color. */
  flashColor?: "white" | "look";
  /** For "focus": where the spotlight is (stage right when unset). */
  focus?: Side;
  /** For "focus": everything else dark (the default), or the look held still and dimmed. */
  focusRest?: "dark" | "dim";
  /** Switched off: kept, but not played (in the show or the preview) until switched back on. */
  off?: boolean;
}

/** How far a dimmed focus stop dims the backdrop: as far as a Focus dims the rest (FOCUS_DIM). */
export const STOP_FOCUS_DIM = 0.5;

export const STOP_STYLES: { id: StopStyle; label: string; description: string }[] = [
  { id: "blackout", label: "Blackout", description: "Every light off" },
  { id: "freeze", label: "Freeze", description: "Everything holds still: no movement, no patterns, no color changes" },
  { id: "hit", label: "Hit, then dark", description: "A white flash as the event starts, then black for the rest of it" },
  { id: "flash", label: "Flash", description: "Every light flashes full white for the event's length, then the look comes straight back: for drum hits and accents" },
  { id: "focus", label: "Focus", description: "A spotlight on one place on stage, everything else dark: for a solo or a spoken bit while the band stops" },
  { id: "look", label: "Another look", description: "Another part's look, or one from the look library" },
];

/** A new stop: a beat of blackout, at the given beat. */
export function newStop(at: number, length = 1): SectionStop {
  return { id: newId("stop"), at, length, style: "blackout" };
}

/**
 * A section's stops, in order, inside the section and not overlapping. Where two
 * overlap, each keeps the start you gave it and the earlier one ends where the
 * next begins (`cut` says by how many beats).
 */
export function stopsOf(s: Pick<Section, "stops" | "bars" | "beatsPerBar">): (SectionStop & { cut?: number })[] {
  const total = s.bars * s.beatsPerBar;
  // A stop that's switched off plays no part, and doesn't cut short the one before it.
  const sorted = [...(s.stops ?? [])].filter((st) => !st.off).map((st) => ({ ...st, at: Math.max(0, Math.min(total, st.at)) })).sort((a, b) => a.at - b.at);
  const out: (SectionStop & { cut?: number })[] = [];
  sorted.forEach((st, i) => {
    const room = Math.min(total, sorted[i + 1]?.at ?? total) - st.at;
    const length = Math.max(0, Math.min(room, st.length));
    if (length <= 0) return;
    const cut = st.length - length;
    out.push({ ...st, length, ...(cut > 1e-6 ? { cut } : {}) });
  });
  return out;
}

/**
 * The section's look picking up again `ms` into the section, after an event: it cuts
 * straight back in, and what runs on a clock from the section's start carries on from
 * where it would have been rather than starting over. A chaser that hasn't started yet
 * waits the rest of its delay; one already running picks up partway (a negative delay
 * says how far in); lightning still to come waits the rest of its delay, and lightning
 * or a blinder hit already past doesn't strike again.
 */
export function resumeAt(s: Section, ms: number): Section {
  const sec = ms / 1000;
  const effects = { ...s.effects };
  if (effects.blinder && ms > 0) delete effects.blinder;
  if (effects.lightning) {
    const left = (effects.lightningDelaySec ?? 0) - sec;
    if (left < 0) {
      delete effects.lightning;
      delete effects.lightningDelaySec;
    } else effects.lightningDelaySec = left;
  }
  return {
    ...s,
    transition: "snap",
    effects,
    ...(s.sequences ? { sequences: s.sequences.map((u) => ({ ...u, delay: u.delay - sec })) } : {}),
  };
}

/** Whether a section has anything on a clock from its start (so each pick-up after an event differs). */
export function hasClock(s: Section): boolean {
  return !!s.effects.lightning || !!s.effects.blinder || (s.sequences ?? []).some((u) => !u.off);
}

/** One stretch of a section: its own look, or a stop. Times in ms from the section's start. */
export interface SectionPhase {
  startMs: number;
  endMs: number;
  stop?: SectionStop;
}

/** The section's timeline: look, stop, look… (just the look when it has no stops). */
/**
 * Another section's stops, for "Copy look to": each a fresh copy at the same
 * place, leaving out any that would start past the end of a shorter section and
 * shortening one that would run past it.
 */
export function copiedStops(from: Pick<Section, "stops">, to: Pick<Section, "bars" | "beatsPerBar">): SectionStop[] {
  const beats = to.bars * to.beatsPerBar;
  return (from.stops ?? [])
    .filter((st) => st.at < beats)
    .map((st) => ({ ...structuredClone(st), id: newId(), length: Math.min(st.length, beats - st.at) }));
}

export function sectionPhases(s: Section): SectionPhase[] {
  const beatMs = 60000 / s.bpm;
  const total = sectionMs(s);
  const out: SectionPhase[] = [];
  let t = 0;
  for (const st of stopsOf(s)) {
    const a = st.at * beatMs;
    const b = a + st.length * beatMs;
    if (a > t) out.push({ startMs: t, endMs: a });
    out.push({ startMs: a, endMs: b, stop: st });
    t = b;
  }
  if (t < total || !out.length) out.push({ startMs: t, endMs: Math.max(t, total) });
  return out;
}

/**
 * The section's look during a stop, as a section of its own; undefined means all lights off.
 * A focus stop needs the rig to know which lights to leave on; without it, the rest is dimmed.
 */
export function stopLook(s: Section, st: SectionStop, song: Section[] = [], rig?: Rig): Section | undefined {
  const still = (x: Section): Section => ({ ...x, pattern: "solid", movement: "static", colorChange: "hold", colorFade: false, effects: {}, sequences: [], transition: "snap", patternSpeed: undefined });
  switch (st.style) {
    case "blackout":
      return undefined;
    case "freeze":
      return still(s);
    case "flash":
      if (st.flashColor === "look") return { ...flashOf(s), colors: [mainColor(s)] };
      return flashOf(s);
    case "focus": {
      // The section's own Focus, held still: the focus lights full warm white, the rest
      // dimmed; or, by default, the rest off.
      const side = st.focus ?? "SR";
      const look: Section = { ...still(s), focus: side };
      if (st.focusRest === "dim" || !rig) {
        // A section's Focus dims the floor, front and moving lights; a dimmed focus stop
        // dims the backdrop too, so the spot stands out.
        const back = lightLevels(s).backdrop.level;
        return { ...look, brightness: { ...look.brightness, backdrop: back * STOP_FOCUS_DIM } };
      }
      const keep = new Set(focusLights({ fixtures: rig.fixtures.filter((f) => f.role !== "ignore") }, side));
      const lights: NonNullable<Section["lights"]> = {};
      for (const f of rig.fixtures) if (!keep.has(f.fixtureId)) lights[String(f.fixtureId)] = { off: true };
      return { ...look, lights };
    }
    case "hit":
      // A white hit; the dark after it is the generator's (and the preview's) job.
      return flashOf(s);
    case "look": {
      const ref = st.look;
      if (ref && "section" in ref) {
        const from = song.find((x) => x.id === ref.section);
        if (!from) return undefined;
        const look: Partial<Section> = {};
        for (const k of LOOK_KEYS) if (k !== "sequences" && k !== "transition" && k !== "fadeBeats") (look as Record<string, unknown>)[k] = structuredClone(from[k]);
        return { ...s, ...look, sequences: [], transition: "snap" };
      }
      if (ref && "library" in ref) {
        const l = LIBRARY.find((x) => x.id === ref.library);
        return l ? { ...applyLibraryLook(s, l), sequences: [], transition: "snap" } : undefined;
      }
      return undefined;
    }
  }
}

/** Every light full on in one color (white unless given): a hit or a flash. */
function flashOf(s: Section): Section {
  return { ...newSection("custom", s.bpm), bars: s.bars, beatsPerBar: s.beatsPerBar, mood: "aggressive", colors: ["white"], energy: 5, pattern: "solid", movement: "static", colorChange: "hold", transition: "snap" };
}

/** A section's main color: its first own color, else its mood's. */
export function mainColor(s: Pick<Section, "colors" | "mood">): string {
  return s.colors[0] ?? moodById(s.mood).colors[0] ?? "white";
}

/** How long the white flash of a "hit" lasts before it goes dark. */
export const HIT_MS = 180;

/** What a stop's look is, in words. */
export function stopLabel(st: SectionStop, song: Section[] = []): string {
  if (st.style !== "look") return STOP_STYLES.find((x) => x.id === st.style)!.label;
  const ref = st.look;
  if (ref && "section" in ref) return `${song.find((x) => x.id === ref.section)?.name ?? "another part"}'s look`;
  if (ref && "library" in ref) return `“${LIBRARY.find((x) => x.id === ref.library)?.name ?? "a library look"}”`;
  return "Blackout";
}
