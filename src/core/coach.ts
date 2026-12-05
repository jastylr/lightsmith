/**
 * The show coach and look variations: suggestions that make a song's lighting
 * land better (contrast between verse and chorus, a clear ending, movement),
 * and alternative looks for one section to choose from.
 *
 * Everything here is pure: a tip's fix and a variation's patch return new
 * data and never change what they're given.
 */
import { aimOf, isBlackout, moverTiming, newSection, sectionMs, UPRIGHT_TILT, type Rig, type Section, type ShowControl, type Song } from "./model";
import { stopsPastEnd } from "./stops";
import { aimSections, headsUpright } from "./builder";
import type { ClickSettings } from "./click";
import { COLOR_CHANGES, MOODS, MOVEMENTS, colorById, hexToRgb, moodById, patternById, type ColorChange } from "./presets";

/** One suggestion. `fix` (when there is one) returns the song with it applied. */
export interface CoachTip {
  /** Stable across edits, for dismissing: the rule, and the section it's about. */
  id: string;
  sectionId?: string;
  title: string;
  detail: string;
  fix?: { label: string; apply: (song: Song) => Song };
  /** A suggestion the app acts on itself, such as opening variations for a section. */
  action?: "variations";
  /** "warn": something that would go wrong at the gig; otherwise an idea for the look. */
  kind?: "warn";
}

/** What the coach knows beyond the song: the rig, the show control and the click track. */
export interface CoachContext {
  hasMovers: boolean;
  rig?: Pick<Rig, "fixtures" | "positions">;
  control?: ShowControl;
  click?: Partial<ClickSettings>;
}

const VERSE_LIKE = new Set(["verse", "prechorus"]);

/** What a section really shows, with "follow the mood" resolved. */
export function effectiveLook(s: Section) {
  const mood = moodById(s.mood);
  return {
    palette: s.colors.length ? s.colors : mood.colors,
    pattern: s.pattern === "mood" ? mood.pattern : s.pattern,
    movement: s.movement === "mood" ? mood.movement : s.movement,
    colorChange: (s.colorChange === "mood" ? mood.colorChange : s.colorChange) as ColorChange,
  };
}

/** Two sections that would look the same on stage (same mood, energy, colors, pattern and movement). */
export function looksAlike(a: Section, b: Section): boolean {
  const x = effectiveLook(a);
  const y = effectiveLook(b);
  return a.mood === b.mood && a.energy === b.energy && x.pattern === y.pattern && x.movement === y.movement && x.colorChange === y.colorChange && x.palette.join() === y.palette.join() && !!a.effects.strobe === !!b.effects.strobe;
}

const patchSection = (song: Song, id: string, patch: Partial<Section>): Song => ({ ...song, sections: song.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) });

/** A step faster through the color changes: hold → every 4 bars → … → every beat. */
function fasterChange(c: ColorChange): ColorChange {
  const order = ["hold", "4bars", "2bars", "bar", "2beats", "beat"] as ColorChange[];
  const i = order.indexOf(c);
  return order[Math.min(order.length - 1, Math.max(0, i) + 1)]!;
}
function slowerChange(c: ColorChange): ColorChange {
  const order = ["hold", "4bars", "2bars", "bar", "2beats", "beat"] as ColorChange[];
  const i = order.indexOf(c);
  return order[Math.max(0, (i < 0 ? 1 : i) - 1)]!;
}

/**
 * Suggestions for a song, most useful first. `hasMovers` says whether the
 * stage has moving heads (the movement tip only makes sense with them).
 */
export function coachSong(song: Song, opts: CoachContext): CoachTip[] {
  const warnings = gigWarnings(song, opts);
  const tips: CoachTip[] = [];
  const lit = song.sections.filter((s) => !isBlackout(s));
  if (lit.length < 2) return warnings;

  // Chorus versus the verse before it: the chorus should feel bigger.
  song.sections.forEach((s, i) => {
    if (s.type !== "chorus" || isBlackout(s)) return;
    const before = song.sections.slice(0, i).reverse().find((x) => VERSE_LIKE.has(x.type) && !isBlackout(x));
    if (!before) return;
    if (s.energy <= before.energy && s.energy < 5) {
      const energy = Math.min(5, before.energy + 1);
      tips.push({
        id: `lift:${s.id}`,
        sectionId: s.id,
        title: `${s.name} isn't bigger than ${before.name}`,
        detail: `A chorus lands when it lifts: more energy means brighter, busier lights and faster changes. ${s.name} is at ${s.energy} and ${before.name} at ${before.energy}.`,
        fix: { label: `Raise ${s.name} to ${energy}`, apply: (song) => patchSection(song, s.id, { energy }) },
      });
    } else if (looksAlike(s, before)) {
      const change = fasterChange(effectiveLook(s).colorChange);
      tips.push({
        id: `same:${s.id}`,
        sectionId: s.id,
        title: `${s.name} looks just like ${before.name}`,
        detail: "With the same mood, colors and movement, the audience won't see the song change. Try a variation, or speed up its color changes.",
        fix: { label: "Change colors faster", apply: (song) => patchSection(song, s.id, { colorChange: change }) },
        action: "variations",
      });
    }
    // A chorus that fades in softens the hit; cutting in suits it better.
    if (s.transition === "fade" && (s.fadeBeats ?? 1) >= 4 && VERSE_LIKE.has(song.sections[i - 1]?.type ?? "")) {
      tips.push({
        id: `cut:${s.id}`,
        sectionId: s.id,
        title: `${s.name} fades in slowly`,
        detail: "A slow fade blurs the moment the chorus kicks in. Changing instantly makes the hit.",
        fix: { label: "Change instantly", apply: (song) => patchSection(song, s.id, { transition: "snap" }) },
      });
    }
  });

  // Three or more sections in a row that look the same.
  for (let i = 0; i + 2 < song.sections.length; i++) {
    const [a, b, c] = [song.sections[i]!, song.sections[i + 1]!, song.sections[i + 2]!];
    if ([a, b, c].some(isBlackout) || !looksAlike(a, b) || !looksAlike(b, c)) continue;
    tips.push({
      id: `run:${b.id}`,
      sectionId: b.id,
      title: `${a.name}, ${b.name} and ${c.name} look the same`,
      detail: "Three sections in a row with one look can feel long. Give the middle one a twist.",
      action: "variations",
    });
    i += 2;
  }

  // The whole song at one energy.
  if (lit.length >= 3 && lit.every((s) => s.energy === lit[0]!.energy)) {
    tips.push({
      id: "flat",
      title: "The whole song sits at one energy",
      detail: "A show feels alive when it rises and falls: calmer verses, a bigger chorus, a peak near the end. Drag the energy dots on the timeline to shape it.",
    });
  }

  // Moving heads that never move.
  if (opts.hasMovers && lit.every((s) => effectiveLook(s).movement === "static")) {
    const targets = lit.filter((s) => s.type === "chorus");
    const top = targets.length ? targets : lit.filter((s) => s.energy === Math.max(...lit.map((x) => x.energy)));
    tips.push({
      id: "still-heads",
      title: "The moving heads never move",
      detail: `They hold still in every section. A slow sweep in ${top.length === 1 ? top[0]!.name : "the biggest sections"} uses them for what they do best.`,
      fix: { label: `Sweep in ${top.length === 1 ? top[0]!.name : `${top.length} sections`}`, apply: (song) => ({ ...song, sections: song.sections.map((s) => (top.some((t) => t.id === s.id) ? { ...s, movement: "sweep" } : s)) }) },
    });
  }

  // A long section where nothing changes.
  for (const s of lit) {
    const look = effectiveLook(s);
    const busy = look.pattern !== "solid" || look.movement !== "static" || look.colorChange !== "hold" || Object.values(s.effects).some(Boolean) || (s.sequences ?? []).some((u) => !u.off);
    if (s.bars >= 24 && !busy) {
      tips.push({
        id: `still:${s.id}`,
        sectionId: s.id,
        title: `Nothing changes for ${Math.round(s.bars)} bars in ${s.name}`,
        detail: "A long section with one steady look can go flat. Switching colors every couple of bars keeps it moving without getting busy.",
        fix: { label: "Change colors every 2 bars", apply: (song) => patchSection(song, s.id, { colorChange: "2bars" }) },
      });
    }
  }

  // No clear ending.
  const last = song.sections[song.sections.length - 1]!;
  if (!isBlackout(last)) {
    tips.push({
      id: "ending",
      title: "The song has no ending",
      detail: `The last look holds after ${last.name} until the next cue. A blackout on the last hit tells the audience the song is over; then Safe look while you talk.`,
      fix: {
        label: "Add a blackout ending",
        apply: (song) => {
          const end = { ...newSection("blackout", last.bpm), bars: 1, beatsPerBar: last.beatsPerBar, transition: "snap" as const };
          return { ...song, sections: [...song.sections, end] };
        },
      },
    });
  }
  tips.push(...lookIdeas(song, lit));
  return [...warnings, ...tips];
}

/** Things that would go wrong at the gig: these come first. */
function gigWarnings(song: Song, opts: CoachContext): CoachTip[] {
  const out: CoachTip[] = [];
  const warn = (t: Omit<CoachTip, "kind">) => out.push({ ...t, kind: "warn" });
  // Events left past a shortened section's end.
  for (const s of song.sections) {
    const past = stopsPastEnd(s);
    if (past.length)
      warn({
        id: `past:${s.id}`,
        sectionId: s.id,
        title: `${past.length === 1 ? "An event" : `${past.length} events`} in ${s.name} never ${past.length === 1 ? "plays" : "play"}`,
        detail: `${past.length === 1 ? "It starts" : "They start"} after the section ends, since it was shortened. Its Events tab can bring ${past.length === 1 ? "it" : "them"} back in or delete ${past.length === 1 ? "it" : "them"}.`,
      });
  }
  // Sections that start after the recording has ended.
  const audio = song.audio;
  if (audio?.durationMs) {
    const end = audio.durationMs - audio.offsetMs;
    let at = 0;
    const late: Section[] = [];
    for (const s of song.sections) {
      if (!isBlackout(s) && at > end + 500) late.push(s);
      at += sectionMs(s);
    }
    if (late.length)
      warn({
        id: "past-recording",
        sectionId: late[0]!.id,
        title: `${late.length === 1 ? late[0]!.name : `${late.length} sections`} ${late.length === 1 ? "starts" : "start"} after the recording ends`,
        detail: `Played with the recording, ${late.length === 1 ? "it has" : "they have"} no music under ${late.length === 1 ? "it" : "them"}. Check the sections' lengths and tempos against the waveform, or where the recording starts.`,
      });
  }
  // Moving heads: movements slowed down, and heads pointing straight up.
  if (opts.hasMovers && opts.rig) {
    const heads = opts.rig.fixtures.filter((f) => f.role === "mover");
    const upright: Section[] = [];
    for (const s of song.sections) {
      if (isBlackout(s)) continue;
      const mv = MOVEMENTS.find((m) => m.id === effectiveLook(s).movement);
      if (!mv?.algorithm) continue;
      const timing = moverTiming(s, mv, opts.rig);
      if (timing.slowed)
        warn({
          id: `slowed:${s.id}`,
          sectionId: s.id,
          title: `The heads can't keep up in ${s.name}`,
          detail: `A ${mv.label.toLowerCase()} this size every ${beats(timing.asked)} is faster than they can move, so it runs every ${beats(timing.beats)} instead (${(timing.beats * 60 / s.bpm).toFixed(1)} s). Make it smaller or slower on the Motion tab if you want it on the beat.`,
        });
      if (heads.some((f) => Math.abs(aimOf(s, opts.rig!, f).tilt + (s.moverShape?.tiltNudge ?? 0) - 128) < UPRIGHT_TILT)) upright.push(s);
    }
    // One warning for every section where it happens (usually it's the home position, shared by all).
    const ids = new Set(upright.map((s) => s.id));
    const aimable = upright.length > 0 && aimSections(upright, opts.rig, ids).some((s, i) => s.aim !== upright[i]!.aim);
    if (upright.length) {
      const names = upright.length <= 3 ? listNames(upright.map((s) => s.name)) : `${upright.slice(0, 2).map((s) => s.name).join(", ")} and ${upright.length - 2} more`;
      warn({
        id: "upright",
        sectionId: upright[0]!.id,
        title: `In ${names}, the moving heads point almost straight up`,
        detail: `So their movement mostly spins the beams in place. Point them at the stage or over the crowd: the home position on the Stage page, or Where they point on a section's Motion tab.${aimable ? " Or let Lightsmith aim them from your saved positions, one for each kind of section." : ""}`,
        ...(aimable ? { fix: { label: "Aim them from my positions", apply: (song: Song) => ({ ...song, sections: aimSections(song.sections, opts.rig!, new Set(song.sections.filter((x) => !isBlackout(x) && headsUpright(x, opts.rig!)).map((x) => x.id))) }) } } : {}),
      });
    }
  }
  // Two saved positions with different names that point every head the same place (one copied
  // from the other and never re-aimed): the names promise different spots that the heads don't hit.
  if (opts.hasMovers && opts.rig?.positions?.length) {
    const heads = opts.rig.fixtures.filter((f) => f.role === "mover");
    const used = new Set(song.sections.map((s) => s.aim).filter(Boolean));
    const key = (p: { aims: Record<string, { pan: number; tilt: number }> }) => heads.map((f) => { const a = p.aims[String(f.fixtureId)]; return a ? `${a.pan},${a.tilt}` : "-"; }).join("|");
    const groups = new Map<string, string[]>();
    for (const p of opts.rig.positions) groups.set(key(p), [...(groups.get(key(p)) ?? []), p.id]);
    for (const ids of groups.values()) {
      if (ids.length < 2 || !ids.some((id) => used.has(id))) continue;
      const names = ids.map((id) => opts.rig!.positions!.find((p) => p.id === id)!.name);
      warn({
        id: `same-aim:${ids.join(",")}`,
        title: `${listNames(names)} point the heads at the same place`,
        detail: `Their pan and tilt are identical for every head, so they look the same in the show, whatever their names say (one was probably copied from the other). Aim each where its name says on the Stage page, under Positions; with Aim on the rig, the real heads move as you drag.`,
      });
    }
  }
  // Long strobing: worth knowing for anyone in the room sensitive to flashing light.
  for (const s of song.sections) {
    if (s.effects.strobe && sectionMs(s) > 30000)
      warn({
        id: `strobe:${s.id}`,
        sectionId: s.id,
        title: `${s.name} strobes for ${Math.round(sectionMs(s) / 1000)} seconds`,
        detail: "Long strobing tires an audience and can affect people sensitive to flashing light; many venues ask for short bursts. Strobe hits on events, or a shorter section, keep the punch.",
      });
  }
  // A section of whole beats that ends partway through a bar (usually a split off the bar line):
  // the click restarts the bar at the next section, so two downbeats come in a row.
  song.sections.forEach((s, i) => {
    const next = song.sections[i + 1];
    const beatsIn = s.bars * s.beatsPerBar;
    const partial = beatsIn % s.beatsPerBar;
    if (!next || Math.abs(beatsIn - Math.round(beatsIn)) > 1e-6 || partial < 1e-6) return;
    // When the next section makes up the missing beats, its warning (and fix) covers both.
    const nextBeats = next.bars * next.beatsPerBar;
    if (next.beatsPerBar === s.beatsPerBar && nextBeats % s.beatsPerBar > 1e-6 && (beatsIn + nextBeats) % s.beatsPerBar < 1e-6) return;
    const whole = Math.floor(s.bars);
    const prev = song.sections[i - 1];
    // Most often the section before it took the missing beats: move the line between them.
    const pair = prev && prev.beatsPerBar === s.beatsPerBar && Math.abs(((prev.bars * prev.beatsPerBar + beatsIn) % s.beatsPerBar)) < 1e-6 ? prev : undefined;
    const prevBeats = pair ? pair.bars * pair.beatsPerBar : 0;
    const fixedPrev = pair ? Math.round(prevBeats / s.beatsPerBar) : 0;
    const fixedThis = pair ? (prevBeats + beatsIn) / s.beatsPerBar - fixedPrev : 0;
    warn({
      id: `part-bar:${s.id}`,
      sectionId: s.id,
      title: `${s.name} ends partway through a bar`,
      detail: `It's ${whole} bars and ${Math.round(partial)} ${Math.round(partial) === 1 ? "beat" : "beats"}, so the click starts a new bar for its last ${Math.round(partial) === 1 ? "beat" : "beats"} and again at ${next.name}: two downbeats in a row, and the spoken cues land off the bar. Usually it comes from a split off the bar line.`,
      ...(pair
        ? {
            fix: {
              label: `Make ${pair.name} ${fixedPrev} and ${s.name} ${fixedThis} bars`,
              apply: (song: Song) => ({ ...song, sections: song.sections.map((x) => (x.id === pair.id ? { ...x, bars: fixedPrev } : x.id === s.id ? { ...x, bars: fixedThis } : x)) }),
            },
          }
        : {}),
    });
  });
  // Show control: a stepped song nothing can move on.
  const c = opts.control;
  if (c?.devices.length) {
    if (c.cueing === "step" && !c.nextSection && !(c.cues ?? []).length && !song.sections.some((s) => s.trigger))
      warn({
        id: "no-go",
        title: "Nothing moves the song on",
        detail: "Each song steps through its sections, but no switch or message is set to do it. Learn your GO switch on Show control (Next section).",
      });
    if (!c.safeLook)
      warn({
        id: "no-safe",
        title: "No switch brings up the safe look",
        detail: "If something goes wrong mid-song, the safe look is the way out. Learn a switch for it on Show control.",
      });
  }
  return out;
}

const beats = (n: number) => { const r = Math.round(n * 10) / 10; return `${r} ${r === 1 ? "beat" : "beats"}`; };
const listNames = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** More ideas for the look, after the main ones. */
function lookIdeas(song: Song, lit: Section[]): CoachTip[] {
  const out: CoachTip[] = [];
  // A bridge in the colors of the section before it.
  song.sections.forEach((s, i) => {
    if (s.type !== "bridge" || isBlackout(s)) return;
    const before = song.sections.slice(0, i).reverse().find((x) => !isBlackout(x));
    if (before && effectiveLook(s).palette.join() === effectiveLook(before).palette.join())
      out.push({
        id: `bridge:${s.id}`,
        sectionId: s.id,
        title: `${s.name} keeps ${before.name}'s colors`,
        detail: "A bridge is the song going somewhere new; new colors tell the audience so, and make the last chorus feel like coming home.",
        action: "variations",
      });
  });
  // A solo with no spotlight.
  for (const s of song.sections) {
    if (s.type !== "solo" || isBlackout(s)) continue;
    if (s.focus === "all" && !(s.stops ?? []).some((st) => st.style === "focus" && !st.off))
      out.push({
        id: `solo:${s.id}`,
        sectionId: s.id,
        title: `Nobody's spotlit in ${s.name}`,
        detail: "A Focus on the soloist (Lights tab) points every eye at them: their side lit, the rest dimmed.",
      });
  }
  // The last chorus no bigger than the first.
  const choruses = song.sections.filter((s) => s.type === "chorus" && !isBlackout(s));
  if (choruses.length >= 2) {
    const first = choruses[0]!;
    const last = choruses.at(-1)!;
    if (last.energy <= first.energy && last.energy < 5) {
      const energy = Math.min(5, first.energy + 1);
      out.push({
        id: `last-chorus:${last.id}`,
        sectionId: last.id,
        title: `${last.name} is no bigger than ${first.name}`,
        detail: "The last chorus is usually the peak of the song. A step up in energy makes it feel like one.",
        fix: { label: `Raise ${last.name} to ${energy}`, apply: (song) => patchSection(song, last.id, { energy }) },
      });
    }
  }
  // Never quiet.
  if (lit.length >= 4 && lit.every((s) => s.energy >= 4))
    out.push({
      id: "never-quiet",
      title: "The song never gets quiet",
      detail: "Every section is at energy 4 or 5. A calmer verse or breakdown gives the big moments something to rise from.",
    });
  return out;
}

/** A short pointer to something useful, shown under the coach's suggestions so it always has one. */
export interface CoachHint {
  id: string;
  text: string;
}

/** Hints that fit this song and stage, the most fitting first. */
export function coachHints(song: Song, opts: CoachContext): CoachHint[] {
  const h: CoachHint[] = [];
  const add = (when: boolean, id: string, text: string) => when && h.push({ id, text });
  add(!!song.audio, "mark", "Press M while the recording plays to mark where each section starts.");
  add(!!song.audio, "playhead-event", "Pause the recording on a hit and add an event At the playhead: it lands exactly there.");
  add(opts.hasMovers, "trace", "On the Motion tab, the box under Movement shows each head's real path, as QLC+ will run it.");
  add(opts.hasMovers, "aim", "In Full view, Aim on the rig (Stage page) moves a real head as you drag its pan and tilt.");
  add(!!opts.click?.on && !opts.control?.playWithClick, "play-switch", "Show control → Play a whole song: one switch starts the song with its click track, and stops it.");
  add(true, "variations", "Try variations deals three different looks for a section, side by side; Undo takes back any you use.");
  add(true, "energy", "Drag the energy dots on the timeline to shape how the song rises and falls.");
  add(true, "search", "Ctrl+K (⌘K on a Mac) finds any command, setting or song.");
  add(true, "copy-look", "Copy look to… puts this section's look on every section of its type, or ones you pick.");
  add(true, "split", "Section menu → Split into two sections cuts a long section in half, each with its own events.");
  add(true, "popout", "Pop the preview out onto a second screen, or full screen, from the buttons above it.");
  add(true, "send", "Export → Send to QLC+ loads your latest change into the running QLC+ in seconds.");
  add(true, "library", "The Look library has over a hundred ready-made looks by genre; each previews on your own stage.");
  return h;
}

// ---------------------------------------------------------------------------
// Variations: three alternatives for one section's look.

export interface Variation {
  id: string;
  label: string;
  description: string;
  patch: Partial<Section>;
}

/** Patterns that read as busy from the back of the room. */
const BOLD_PATTERNS = ["marquee", "alternate", "stripes", "waves", "fillCenter", "circles", "sineWave", "fillUp"];
/** Patterns that read as still, or nearly. */
const CALM_PATTERNS = ["solid", "drift", "slowWaves", "snow", "starfield"];
const BIG_MOVES = ["ballyhoo", "figure8", "diamond", "circle"];

/** A small, repeatable shuffle: the same seed gives the same picks. */
function pick<T>(list: T[], seed: number, avoid?: T): T {
  const options = list.filter((x) => x !== avoid);
  const pool = options.length ? options : list;
  const i = Math.abs(Math.imul(seed + 1, 2654435761) >>> 0) % pool.length;
  return pool[i]!;
}

/** Brightness settings without the ones that dim (all of them, or one kind of light's). */
function unDimmed(b: Section["brightness"], only?: keyof NonNullable<Section["brightness"]>): Section["brightness"] {
  if (!b) return undefined;
  const out = Object.fromEntries(Object.entries(b).filter(([job, v]) => (only && job !== only) || (v ?? 1) >= 1));
  return Object.keys(out).length ? out : undefined;
}

/** A color's hue (0–360), or null for a white or grey. */
function hueOf(c: string): number | null {
  const rgb = c.startsWith("#") ? hexToRgb(c) : colorById(c).rgb;
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => v / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 0.2) return null;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/** How far a palette's colors are from another's: the mean hue distance, 0 (same) to 180. */
function paletteDistance(a: string[], b: string[]): number {
  const ha = a.map(hueOf).filter((h): h is number => h !== null);
  const hb = b.map(hueOf).filter((h): h is number => h !== null);
  if (!ha.length || !hb.length) return ha.length === hb.length ? 0 : 90;
  const near = (h: number, list: number[]) => Math.min(...list.map((x) => Math.min(Math.abs(h - x), 360 - Math.abs(h - x))));
  return (ha.reduce((n, h) => n + near(h, hb), 0) / ha.length + hb.reduce((n, h) => n + near(h, ha), 0) / hb.length) / 2;
}

/** How busy a look is: a moving pattern, moving heads, colors that change. */
function busyness(look: ReturnType<typeof effectiveLook>, hasMovers: boolean): number {
  let n = 0;
  if (!CALM_PATTERNS.includes(look.pattern) && look.pattern !== "drizzle") n += 1;
  if (hasMovers && look.movement !== "static" && look.movement !== "sweep") n += 1;
  if (["bar", "2beats", "beat"].includes(look.colorChange)) n += 1;
  return n;
}

/**
 * Three looks to try for a section, each a clear change you can see in a small preview: the
 * motion turned the other way (busy if it's calm, still if it's busy), colors far from the ones it
 * has, and the energy two steps the other way. `seed` reshuffles.
 */
export function variationsOf(s: Section, seed: number, opts: { hasMovers: boolean }): Variation[] {
  const look = effectiveLook(s);
  const out: Variation[] = [];

  if (busyness(look, opts.hasMovers) >= 2) {
    out.push({
      id: "still",
      label: "Hold still",
      description: opts.hasMovers ? "A steady wash in the same colors, the heads parked: let the music move" : "A steady wash in the same colors: let the music move",
      patch: { pattern: "solid", ...(opts.hasMovers ? { movement: "static" } : {}), colorChange: "hold" },
    });
  } else {
    const pattern = pick(BOLD_PATTERNS, seed, look.pattern);
    const move = opts.hasMovers ? pick(BIG_MOVES, seed + 7, look.movement) : undefined;
    out.push({
      id: "motion",
      label: "More motion",
      description: move ? "A fast pattern, quicker color changes, the heads in big moves" : "A fast pattern and quicker color changes",
      patch: {
        pattern,
        patternSpeed: 2,
        // The pattern runs on the backdrop: make sure it can be seen there, in all the colors,
        // switching (a dimmed, one-color backdrop hides any pattern).
        colorLayout: { ...s.colorLayout, backdrop: "mix" },
        colorSwitch: { ...s.colorSwitch, backdrop: true },
        brightness: unDimmed(s.brightness, "backdrop"),
        colorChange: fasterChange(fasterChange(look.colorChange)),
        colorFade: false,
        ...(move ? { movement: move, moverShape: { ...s.moverShape, size: 1.5 }, moverSpread: "chase" as const, moverBeats: s.beatsPerBar } : {}),
      },
    });
  }

  // The moods' palettes farthest from this one's colors; the seed picks among the three farthest.
  const palettes = MOODS.filter((m) => m.id !== "custom" && m.colors.length > 1)
    .map((m) => ({ m, d: paletteDistance(m.colors, look.palette) }))
    .sort((a, b) => b.d - a.d);
  const mood = pick(palettes.slice(0, 3), seed + 3).m;
  out.push({
    id: "colors",
    label: "Other colors",
    description: `The ${mood.label.toLowerCase()} colors, far from yours; everything else as it is`,
    patch: { colors: [...mood.colors], colorLayout: undefined },
  });

  if (s.energy <= 3) {
    out.push({
      id: "bigger",
      label: "Bigger",
      description: "Two steps more energy: brighter, faster, a pulse on the beat and sparkle",
      patch: { energy: Math.min(5, s.energy + 2), brightness: unDimmed(s.brightness), colorSwitch: undefined, colorChange: fasterChange(fasterChange(look.colorChange)), patternSpeed: s.patternSpeed ? Math.min(4, s.patternSpeed * 2) : undefined, effects: { ...s.effects, beatPulse: true, sparkle: true } },
    });
  } else {
    out.push({
      id: "calmer",
      label: "A breath",
      description: "Two steps down: dimmer, a gentle pattern, slow changes, no effects",
      patch: {
        energy: Math.max(1, s.energy - 2),
        colorChange: slowerChange(slowerChange(look.colorChange)),
        pattern: pick(CALM_PATTERNS.filter((p) => p !== "solid"), seed + 5, look.pattern),
        patternSpeed: undefined,
        ...(opts.hasMovers ? { movement: "sweep" } : {}),
        effects: { strobeColor: s.effects.strobeColor, strobeRate: s.effects.strobeRate },
      },
    });
  }
  return out;
}

/** What a variation changes, as short lines to show under it ("Pattern: Marquee, double speed"). */
export function variationChanges(s: Section, patch: Partial<Section>): string[] {
  const was = effectiveLook(s);
  const now = effectiveLook({ ...s, ...patch });
  const lines: string[] = [];
  if (now.pattern !== was.pattern || (patch.patternSpeed ?? s.patternSpeed) !== s.patternSpeed) {
    const sp = patch.patternSpeed;
    lines.push(`Pattern: ${patternById(now.pattern).label}${sp === 2 ? ", double speed" : sp === 4 ? ", very fast" : ""}`);
  }
  if (now.movement !== was.movement) lines.push(now.movement === "static" ? "Heads: parked" : `Heads: ${MOVEMENTS.find((m) => m.id === now.movement)?.label ?? now.movement}${patch.moverShape?.size && patch.moverShape.size > 1 ? ", bigger" : ""}`);
  if (now.palette.join() !== was.palette.join()) lines.push(`Colors: ${now.palette.map((c) => (c.startsWith("#") ? c : colorById(c).label.toLowerCase())).join(", ")}`);
  if (now.colorChange !== was.colorChange) lines.push(now.colorChange === "hold" ? "Colors hold" : `Colors change ${colorChangeLabel(now.colorChange).toLowerCase()}`);
  if (patch.energy !== undefined && patch.energy !== s.energy) lines.push(`Energy ${s.energy} → ${patch.energy}`);
  const dimmed = (b: Section["brightness"]) => Object.entries(b ?? {}).filter(([, v]) => (v ?? 1) < 1).map(([k]) => k);
  const raised = "brightness" in patch ? dimmed(s.brightness).filter((k) => !dimmed(patch.brightness).includes(k)) : [];
  const jobName: Record<string, string> = { backdrop: "backdrop", side: "side lights", mover: "moving heads", front: "front lights", floor: "floor lights" };
  if (raised.length) lines.push(`The ${raised.map((k) => jobName[k] ?? k).join(" and ")} back to full brightness`);
  if (patch.colorLayout?.backdrop === "mix" && s.colorLayout?.backdrop !== undefined && s.colorLayout.backdrop !== "mix") lines.push("The backdrop in all your colors");
  const fx = patch.effects;
  if (fx) {
    const on = (["beatPulse", "sparkle"] as const).filter((k) => fx[k] && !s.effects[k]);
    const off = (["lightning", "strobe", "blinder", "beatPulse", "sparkle"] as const).filter((k) => !fx[k] && s.effects[k]);
    const name = { lightning: "lightning", strobe: "strobe", blinder: "blinder", beatPulse: "beat pulse", sparkle: "sparkle" };
    if (on.length) lines.push(`Adds ${on.map((k) => name[k]).join(" and ")}`);
    if (off.length) lines.push(`No ${off.map((k) => name[k]).join(" or ")}`);
  }
  return lines;
}

/** The color-change label, for describing a variation. */
export const colorChangeLabel = (c: ColorChange) => COLOR_CHANGES.find((x) => x.id === c)?.label ?? c;
