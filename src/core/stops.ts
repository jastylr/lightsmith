/**
 * Events inside a section (called stops in the data, where they began): something
 * that happens at a moment, on every light or on chosen ones (a blackout, a flash,
 * a spotlight, a color, a chaser), then the section's look carries on. No cue of
 * their own: the section's cue plays them, in time. Where events overlap, the one
 * that started later wins for the lights they share, and when it ends the earlier
 * one carries on.
 */
import { applyLibraryLook, LIBRARY } from "./library";
import { fadeInMs, lightLevels, LOOK_KEYS, newId, newSection, sectionMs, type Rig, type Section, type Side } from "./model";
import { colorById, EFFECTS, moodById, type EffectId } from "./presets";
import { effectTargets, focusLights, patternTargets } from "./rig";

export type StopStyle = "blackout" | "freeze" | "hit" | "flash" | "focus" | "look" | "color" | "level" | "chaser" | "fadeout" | "fadein" | "pattern" | "effect";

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
  /**
   * For "focus": everything else dark, dimmed and held still ("dim"), dimmed but still
   * moving ("dim-moving"), or carrying on as it is. Unset: dark when the focus picks its
   * lights by place, as it is when you chose them.
   */
  focusRest?: "dark" | "dim" | "dim-moving" | "as-is";
  /** Switched off: kept, but not played (in the show or the preview) until switched back on. */
  off?: boolean;
  /** The lights it affects (fixture IDs); unset means every light. */
  lights?: number[];
  /**
   * For "color" and "focus": the color the lights take (a color ID or "#rrggbb"); a focus's is warm
   * white when unset. For "pattern": one color for the pattern; unset, the section's colors.
   */
  color?: string;
  /** For "color", "level" and "focus": how bright, 0–1. */
  level?: number;
  /** For "pattern": the pattern that runs for the event's length (a pattern ID), in place of the section's. */
  pattern?: string;
  /** For "pattern": how fast it runs, as a multiple of its usual pace; unset follows the section's energy. */
  patternSpeed?: number;
  /** For "effect": which effect runs for the event's length (strobe hits when unset). */
  effect?: EffectId;
  /** For an "effect" of strobe hits: flashes per beat, 1, 2 (the default) or 4. Its color is `color` (white when unset, "look" for each light's own). */
  rate?: number;
  /** For "chaser": which of the project's chasers runs for the event's length. */
  chaser?: string;
  /** Beats the lights take to reach the event's look as it starts (0 or unset: straight away). */
  fadeIn?: number;
  /** Beats they take to go back to what follows as it ends (0 or unset: straight away). */
  fadeOut?: number;
  /** Words the click track says before it, counted in ("Stop, 3, 2, 1"). Unset: nothing. */
  say?: string;
}

/** Whether an event can fade in and out (a hit is a snap; a chaser has fades of its own). */
export const canFade = (st: Pick<SectionStop, "style">) => st.style !== "hit" && st.style !== "chaser" && st.style !== "effect" && st.style !== "fadeout" && st.style !== "fadein";

/** A Fade out or Fade in: the event's length is how long the fade takes. */
export const isFade = (st: Pick<SectionStop, "style">) => st.style === "fadeout" || st.style === "fadein";

/** What a Focus does with every other light (see `focusRest`). */
export const restOf = (st: Pick<SectionStop, "lights" | "focusRest">) => st.focusRest ?? (st.lights ? "as-is" : "dark");

/**
 * Whether an event takes over the whole look (every light) rather than chosen lights or a
 * layer on top. A Focus that leaves everything else as it is changes only its own lights;
 * one that darkens or dims the rest takes the whole stage.
 */
export function isWhole(st: Pick<SectionStop, "lights" | "style" | "focusRest">): boolean {
  if (st.style === "chaser" || st.style === "pattern" || st.style === "effect") return false;
  if (st.style === "focus") return restOf(st) !== "as-is";
  return !st.lights;
}

/** The lights an event changes: the ones chosen, or for a Focus by place, the lights there. */
export function eventLights(st: SectionStop, rig?: Rig, s?: Section): number[] {
  if (st.lights) return st.lights;
  // A pattern event, by default, on the lights the section's pattern runs on (the backdrop).
  if (st.style === "pattern" && rig) return s ? patternTargets(s, rig) : rig.fixtures.filter((f) => f.role === "backdrop").map((f) => f.fixtureId);
  if (st.style === "effect" && rig) return eventEffectLights(st, rig, s);
  if (st.style === "focus" && rig) return focusLights({ fixtures: rig.fixtures.filter((f) => f.role !== "ignore") }, st.focus ?? "SR");
  return [];
}

/** The effect an "effect" event runs. */
export const effectOf = (st: Pick<SectionStop, "effect">): EffectId => st.effect ?? "strobe";

/**
 * The lights an effect event uses, unless chosen: the lights the section's own effect of that
 * kind would use, leaving out moving heads. The show picks an event's lights up again from
 * the look's start when it ends, which a pattern hardly shows but a head jumping back
 * to the start of its movement would; choose them to include them.
 */
export function eventEffectLights(st: SectionStop, rig: Rig, s?: Section): number[] {
  if (st.lights) return st.lights;
  const movers = new Set(rig.fixtures.filter((f) => f.role === "mover").map((f) => f.fixtureId));
  return effectTargets(s ?? { lights: {} }, effectOf(st), rig).filter((id) => !movers.has(id));
}

/** How far a dimmed focus stop dims the backdrop: as far as a Focus dims the rest (FOCUS_DIM). */
export const STOP_FOCUS_DIM = 0.5;

/**
 * What an event can do. `on`: whether it works on every light ("all"), on chosen
 * lights ("some"), either ("both"), or neither (a chaser, whose own steps say which
 * lights it lights).
 */
export const STOP_STYLES: { id: StopStyle; label: string; description: string; on: "all" | "some" | "both" | "layer" }[] = [
  { id: "blackout", label: "Off", description: "The lights go dark", on: "both" },
  { id: "flash", label: "Flash", description: "The lights flash full white (or the part's color) for the event's length, then carry on: for drum hits and accents", on: "both" },
  { id: "hit", label: "Hit, then dark", description: "A white flash as the event starts, then dark for the rest of it", on: "both" },
  { id: "color", label: "A color", description: "The lights turn one color, at the brightness you choose", on: "both" },
  { id: "fadeout", label: "Fade out", description: "The lights fade to dark over the event's length, starting at its start, and stay dark until the section ends", on: "both" },
  { id: "fadein", label: "Fade in", description: "The lights are dark until the event, then fade up to the section's look over its length", on: "both" },
  { id: "pattern", label: "A pattern", description: "Another pattern runs on the backdrop (or the lights you choose) for the event's length, in the section's colors, then the section's own pattern comes back; everything else carries on", on: "both" },
  { id: "effect", label: "An effect", description: "Strobe hits, a blinder hit, lightning, sparkle or a beat pulse for the event's length, over the look; everything else carries on", on: "both" },
  { id: "level", label: "Brightness", description: "The lights keep their color at the brightness you choose: dim them, or bring them up", on: "both" },
  { id: "chaser", label: "A chaser", description: "One of your chasers runs for the event's length, on top of everything else; lights not in its steps carry on", on: "layer" },
  { id: "freeze", label: "Freeze", description: "Everything holds still: no movement, no patterns, no color changes", on: "all" },
  { id: "focus", label: "Focus", description: "A warm-white spotlight on one place on stage, or on the lights you choose; everything else dark, dimmed, or carrying on as it is: for a solo, or a spoken bit", on: "both" },
  { id: "look", label: "Another look", description: "Another part's look, or one from the look library", on: "all" },
];

/** A new stop: a beat of blackout, at the given beat. */
export function newStop(at: number, length = 1): SectionStop {
  return { id: newId("stop"), at, length, style: "blackout" };
}

/**
 * A section's events that play, in order of their start, kept inside the section.
 * Overlapping events both play: where they share lights, the later one wins (see
 * `sectionPhases`). (`cut` is no longer set; it stays in the type for older callers.)
 */
export function stopsOf(s: Pick<Section, "stops" | "bars" | "beatsPerBar">): (SectionStop & { cut?: number; shown?: StopStyle })[] {
  const total = s.bars * s.beatsPerBar;
  // A fade is played as the dark it leads to or from: a Fade out is dark from its start to the
  // section's end, faded into over its length; a Fade in is dark from the section's start until
  // it, faded out of over its length. (`shown` keeps what it is, for naming it.)
  const played = (st: SectionStop): SectionStop & { shown?: StopStyle } =>
    st.style === "fadeout"
      ? { ...st, style: "blackout", length: Math.max(0, total - st.at), fadeIn: st.length, fadeOut: undefined, shown: st.style }
      : st.style === "fadein"
        ? { ...st, style: "blackout", at: 0, length: Math.max(0.01, st.at), fadeIn: undefined, fadeOut: st.length, shown: st.style }
        : st;
  // An event that's switched off plays no part.
  return (s.stops ?? [])
    .map((st, i) => ({ st: played(st), i }))
    .filter(({ st }) => !st.off)
    .map(({ st, i }) => ({ st: { ...st, at: Math.max(0, Math.min(total, st.at)) }, i }))
    .map(({ st, i }) => ({ st: { ...st, length: Math.max(0, Math.min(st.length, total - st.at)) }, i }))
    .filter(({ st }) => st.length > 0)
    // By start; at the same moment, the one added later counts as later.
    .sort((a, b) => a.st.at - b.st.at || a.i - b.i)
    .map(({ st }) => st);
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

/**
 * One stretch of a section between two moments where something changes. `active`:
 * the events playing through it, in order of their start (later ones win), each
 * with `afterHit` once a "hit, then dark" has gone dark. `stop`: the latest event
 * taking over the whole look, if any.
 */
export interface SectionPhase {
  startMs: number;
  endMs: number;
  active: { ev: SectionStop; afterHit: boolean }[];
  stop?: SectionStop;
  /** How long this stretch takes to fade in from the one before: an event fading in as it starts, or out as it ends. */
  fadeInMs?: number;
}

/**
 * A section's events shared between its two halves when it's split `cut` beats in: those
 * before the cut stay in the first, those after move to the second (counted from its
 * start), and one that runs across the cut carries on into the second for the rest of it.
 */
/** A section's events that start at or past its end (after it was shortened): they never play. */
export function stopsPastEnd(s: Pick<Section, "stops" | "bars" | "beatsPerBar">): SectionStop[] {
  const total = s.bars * s.beatsPerBar;
  return (s.stops ?? []).filter((st) => st.at >= total - 1e-9);
}

/**
 * Bring events past a shortened section's end back inside it, each at the same place in the
 * phrase: a 32-bar section cut to 16 puts bar 28's event on bar 12, on the same beat. Lengths
 * are cut to fit. Events already inside are left as they are.
 */
export function bringStopsIn(s: Pick<Section, "stops" | "bars" | "beatsPerBar">): SectionStop[] | undefined {
  const total = s.bars * s.beatsPerBar;
  if (!s.stops?.length || total <= 0) return s.stops;
  const bar = s.beatsPerBar;
  // Whole bars, so an event keeps its beat; a section shorter than a bar wraps on its own length.
  const span = Math.floor(total / bar) * bar || total;
  return s.stops.map((st) => {
    if (st.at < total - 1e-9) return st;
    const at = st.at % span;
    return { ...st, at, length: Math.max(0.25, Math.min(st.length, total - at)) };
  });
}

export function splitStops(stops: SectionStop[] | undefined, cut: number): [SectionStop[] | undefined, SectionStop[] | undefined] {
  const first: SectionStop[] = [];
  const second: SectionStop[] = [];
  for (const st of stops ?? []) {
    if (st.at >= cut - 1e-9) second.push({ ...st, at: st.at - cut });
    else {
      first.push({ ...st, length: Math.min(st.length, cut - st.at) });
      const rest = st.at + st.length - cut;
      // Its fade in played in the first half; the rest picks up at once.
      if (rest > 1e-9) second.push({ ...st, id: newId(), at: 0, length: rest, fadeIn: undefined });
    }
  }
  return [first.length ? first : undefined, second.length ? second : undefined];
}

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

/**
 * The section cut at every moment an event starts or ends (and where a hit goes dark),
 * each stretch with the events playing through it. Just the look when nothing plays.
 */
export function sectionPhases(s: Section): SectionPhase[] {
  const beatMs = 60000 / s.bpm;
  const total = sectionMs(s);
  const evs = stopsOf(s).map((ev) => ({ ev, a: ev.at * beatMs, b: (ev.at + ev.length) * beatMs }));
  const edges = new Set<number>([0, total]);
  for (const x of evs) {
    edges.add(x.a);
    edges.add(Math.min(total, x.b));
    if (x.ev.style === "hit" && x.a + HIT_MS < x.b) edges.add(x.a + HIT_MS);
  }
  const at = [...edges].filter((t) => t >= 0 && t <= total).sort((p, q) => p - q);
  const out: SectionPhase[] = [];
  for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i]!;
    const b = at[i + 1]!;
    if (b - a < 0.5) continue;
    const active = evs.filter((x) => x.a <= a + 0.25 && x.b >= b - 0.25).map((x) => ({ ev: x.ev, afterHit: x.ev.style === "hit" && a >= x.a + HIT_MS - 0.25 }));
    const key = active.map((x) => `${x.ev.id}${x.afterHit ? "!" : ""}`).join(",");
    const prev = out.at(-1);
    // Run on when nothing changes (a hit's dark carries straight on, say).
    if (prev && prev.active.map((x) => `${x.ev.id}${x.afterHit ? "!" : ""}`).join(",") === key) prev.endMs = b;
    else out.push({ startMs: a, endMs: b, active, stop: [...active].reverse().find((x) => isWhole(x.ev))?.ev });
  }
  // Fades: into a stretch where an event starts (its fade in) or ends (its fade out), at
  // most as long as the event and the stretch (a fade is cut short where something else changes).
  // At the section's very start, an event there fading in fades the section in from what came
  // before (the section before, or dark), as the section's own fade in would.
  for (const ph of out) {
    const fades = evs.flatMap((x) => {
      if (!canFade(x.ev)) return [];
      const len = x.b - x.a;
      const f: number[] = [];
      if (Math.abs(x.a - ph.startMs) < 0.5 && x.ev.fadeIn) f.push(Math.min(len, x.ev.fadeIn * beatMs));
      if (ph.startMs > 0 && Math.abs(Math.min(total, x.b) - ph.startMs) < 0.5 && x.ev.fadeOut) f.push(x.ev.fadeOut * beatMs);
      return f;
    });
    const ms = Math.min(Math.max(0, ...fades), ph.endMs - ph.startMs);
    if (ms >= 1) ph.fadeInMs = Math.round(ms);
  }
  if (!out.length) out.push({ startMs: 0, endMs: total, active: [] });
  return out;
}

/** Whether a stretch is the section's own look, untouched by any event. */
export const plainPhase = (ph: SectionPhase) => ph.active.length === 0;

/**
 * The lights the section's events change, or "all" when some event takes over the
 * whole look. The show runs the other lights' look straight through the section
 * (patterns and movement never restart for them) and cuts only these at each event.
 */
export function touchedLights(s: Section, rig?: Rig): Set<number> | "all" {
  const evs = stopsOf(s);
  if (evs.some(isWhole)) return "all";
  return new Set(evs.flatMap((ev) => (ev.style === "chaser" ? [] : eventLights(ev, rig, s))));
}

/**
 * The look for one stretch of a section, from its events: the latest whole-look event
 * (or the section's own look, picked up on its clock), then every later event on
 * chosen lights over it, and chasers on top. Undefined: every light dark.
 * `layersElsewhere`: the section's own chasers run separately, straight through (the
 * show does that when events touch only some lights), so they're left out here.
 */
export function phaseLook(s: Section, ph: SectionPhase, k: number, song: Section[] = [], rig?: Rig, layersElsewhere = false): Section | undefined {
  const beatMs = 60000 / s.bpm;
  const topAt = ph.active.map((x) => isWhole(x.ev)).lastIndexOf(true);
  const top = topAt >= 0 ? ph.active[topAt]! : undefined;
  const own = k === 0 ? s : resumeAt(s, ph.startMs);
  let base: Section | undefined = !top ? (layersElsewhere ? { ...own, sequences: [] } : own) : top.afterHit || top.ev.style === "blackout" ? undefined : stopLook(s, top.ev, song, rig);
  const over = ph.active.slice(topAt + 1);
  if (!over.length) return base;
  // Something lights up over a dark stage: the stage with every light off, then that.
  if (!base) {
    if (!rig) return undefined;
    base = darkStage(s, rig);
  }
  const lights: NonNullable<Section["lights"]> = { ...(base.lights ?? {}) };
  const sequences = [...(base.sequences ?? [])];
  const known = rig ? new Set(rig.fixtures.map((f) => f.fixtureId)) : undefined;
  for (const { ev, afterHit } of over) {
    if (ev.style === "pattern") {
      // The section's pattern swapped for the event's, on its lights; the rest of the look as it is.
      base = { ...base, pattern: ev.pattern ?? base.pattern, patternSpeed: ev.patternSpeed, ...(ev.lights ? { patternTargets: ev.lights } : {}), ...(ev.color ? { colors: [ev.color], colorLayout: undefined } : {}) };
      continue;
    }
    if (ev.style === "effect") {
      // The effect switched on for the stretch, on the event's lights; the look as it is.
      const e = effectOf(ev);
      const ms = ev.length * beatMs;
      const effects: Section["effects"] = {
        ...base.effects,
        [e]: true,
        ...(e === "lightning" ? { lightningDelaySec: 0 } : {}),
        ...(e === "blinder" ? { blinderMs: ms } : {}),
        ...(e === "strobe" ? { strobeColor: ev.color, strobeRate: ev.rate, strobeOnly: undefined } : {}),
      };
      base = { ...base, effects, effectTargets: { ...base.effectTargets, [e]: rig ? eventEffectLights(ev, rig, s) : ev.lights } };
      continue;
    }
    if (ev.style === "chaser") {
      // From the event's start: a negative delay picks it up partway, after an earlier change.
      if (ev.chaser) sequences.push({ id: ev.chaser, delay: (ev.at * beatMs - ph.startMs) / 1000 });
      continue;
    }
    const setting = (prev: NonNullable<Section["lights"]>[string] | undefined) => {
      if (afterHit || ev.style === "blackout") return { off: true };
      if (ev.style === "flash" || ev.style === "hit") return { color: ev.flashColor === "look" ? mainColor(s) : "white", level: 1 };
      if (ev.style === "color") return { color: ev.color ?? "white", level: ev.level ?? 1 };
      if (ev.style === "focus") return { color: ev.color ?? "warmWhite", level: ev.level ?? 1 };
      if (ev.style === "level") return { ...(prev?.off ? {} : prev), off: undefined, level: ev.level ?? 0.5 };
      return prev ?? {};
    };
    for (const id of eventLights(ev, rig)) {
      if (known && !known.has(id)) continue;
      lights[String(id)] = setting(lights[String(id)]);
    }
  }
  return { ...base, lights, sequences, transition: k === 0 && !top ? base.transition : "snap" };
}

/** The stage with every light off and nothing running, to light chosen lights over. */
export function darkStage(s: Section, rig: Rig): Section {
  const lights: NonNullable<Section["lights"]> = {};
  for (const f of rig.fixtures) lights[String(f.fixtureId)] = { off: true };
  return { ...s, pattern: "solid", movement: "static", colorChange: "hold", colorFade: false, effects: {}, sequences: [], transition: "snap", focus: "all", lights, stops: undefined };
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
      // A spotlight: on the lights chosen, full warm white; or, by place, the section's own
      // Focus there. Held still, with the rest off (by default) or dimmed.
      const side = st.focus ?? "SR";
      const rest = restOf(st);
      // Dimmed but moving: the look carries on (its patterns, movement and color changes),
      // at half; its effects and chasers wait, since they'd strike through at full.
      const spot = { focusColor: st.color, focusLevel: st.level };
      const look: Section = rest === "dim-moving" ? { ...s, transition: "snap", effects: {}, sequences: [], focus: st.lights ? "all" : side, ...spot } : { ...still(s), focus: st.lights ? "all" : side, ...spot };
      const keep = new Set(eventLights(st, rig));
      const lights: NonNullable<Section["lights"]> = {};
      if (st.lights) for (const id of keep) lights[String(id)] = { color: st.color ?? "warmWhite", level: st.level ?? 1 };
      if (rest === "dim" || rest === "dim-moving" || !rig) {
        // A section's Focus dims the floor, front and moving lights; a dimmed focus event
        // dims the backdrop too (and, with lights chosen, every kind), so the spot stands out.
        const back = lightLevels(s).backdrop.level;
        const dims = st.lights ? { backdrop: back * STOP_FOCUS_DIM, side: lightLevels(s).side.level * STOP_FOCUS_DIM, mover: lightLevels(s).mover.level * STOP_FOCUS_DIM, front: lightLevels(s).front.level * STOP_FOCUS_DIM } : { backdrop: back * STOP_FOCUS_DIM };
        return { ...look, lights, brightness: { ...look.brightness, ...dims } };
      }
      for (const f of rig.fixtures) if (!keep.has(f.fixtureId)) lights[String(f.fixtureId)] = { off: true };
      return { ...look, lights };
    }
    case "hit":
      // A white hit; the dark after it is the generator's (and the preview's) job.
      return flashOf(s);
    case "color": {
      // Every light one color, held still.
      const lights: NonNullable<Section["lights"]> = {};
      if (rig) for (const f of rig.fixtures) lights[String(f.fixtureId)] = { color: st.color ?? "white", level: st.level ?? 1 };
      return rig ? { ...still(s), focus: "all", lights } : { ...still(s), colors: [st.color ?? "white"], colorLayout: undefined };
    }
    case "level": {
      // The look carries on, every kind of light at this brightness.
      const L = Math.max(0, Math.min(1, st.level ?? 0.5));
      return { ...s, brightness: { backdrop: L, side: L, mover: L, front: L }, transition: "snap", sequences: [], effects: {} };
    }
    case "chaser":
      // A layer, not a look of its own (see `phaseLook`).
      return { ...s, transition: "snap" };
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
  const shown = (st as { shown?: StopStyle }).shown;
  if (shown) return STOP_STYLES.find((x) => x.id === shown)!.label;
  // Every light off is a blackout.
  if (st.style === "blackout" && isWhole(st)) return "Blackout";
  if (st.style === "color") return st.color ? `${colorById(st.color).label}${st.level !== undefined && st.level < 1 ? ` at ${Math.round(st.level * 100)}%` : ""}` : "A color";
  if (st.style === "effect") return EFFECTS.find((x) => x.id === effectOf(st))!.label;
  if (st.style === "level") return `Brightness ${Math.round((st.level ?? 0.5) * 100)}%`;
  if (st.style !== "look") return STOP_STYLES.find((x) => x.id === st.style)!.label;
  const ref = st.look;
  if (ref && "section" in ref) return `${song.find((x) => x.id === ref.section)?.name ?? "another part"}'s look`;
  if (ref && "library" in ref) return `“${LIBRARY.find((x) => x.id === ref.library)?.name ?? "a library look"}”`;
  return "Blackout";
}

/**
 * How long a section takes to come in from what was before it: its own fade in, or longer
 * when an event at its very start fades in (a spotlight rising as the section begins).
 */
export function entryFadeMs(s: Section): number {
  const own = fadeInMs(s);
  if (!s.stops?.length) return own;
  const first = sectionPhases(s)[0];
  return Math.max(own, first && first.startMs === 0 ? (first.fadeInMs ?? 0) : 0);
}
