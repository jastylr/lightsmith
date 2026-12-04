/**
 * The guided song builder: a song's structure, a vibe (which mood each kind
 * of section gets), an energy arc and a few signature moments, turned into
 * sections. Pure, so the builder's preview and its tests see the same song.
 */
import { aimOf, isBlackout, lookOf, newSection, patternSpeedOf, UPRIGHT_TILT, type BuildStyle, type Rig, type Section, type SectionLook } from "./model";
import { colorById, kindOf, moodById, PATTERNS, SONG_TEMPLATES, sectionTypeById, templateSections, type RGB } from "./presets";
import { genreLooksFor } from "./library";
import { intoPalette, mainColorOf, recolorSong, songPalette, withIntensity } from "./variety";

/** One section of the plan: what kind it is, what it's called and how long it is. */
export interface PlannedSection {
  type: string;
  name: string;
  bars: number;
  /** Its own tempo, when it isn't the song's (kept when restyling a song that changes tempo). */
  bpm?: number;
}

export interface SongPlan {
  bpm: number;
  beatsPerBar: number;
  sections: PlannedSection[];
  vibe: string;
  /** A genre from the look library; its looks are used where it has one for a kind of section, the vibe elsewhere. */
  genre?: string;
  arc: string;
  moments: string[];
  /** Up to three color IDs every look leans toward: the band's own colors. */
  bandColors?: string[];
  /** Above 0: a different take on the looks, within the same choices ("Shuffle the looks"). */
  shuffle?: number;
  /** One main color the song is recolored around (in place of the band's colors, for this song). */
  songColor?: string;
  /** The style turned down (below 0) or up (above 0), -2 to 2. */
  intensity?: number;
}

/** A vibe: the mood for each kind of section (`default` for any other). */
export interface Vibe {
  id: string;
  label: string;
  description: string;
  moods: Record<string, string>;
}

export const VIBES: Vibe[] = [
  {
    id: "rock",
    label: "Big rock",
    description: "Moody verses that explode into hot, bright choruses",
    moods: { intro: "moody", verse: "moody", prechorus: "warm", chorus: "energetic", bridge: "warm", solo: "aggressive", breakdown: "dark", outro: "moody", default: "moody" },
  },
  {
    id: "dark",
    label: "Dark and heavy",
    description: "Deep blues and reds, hard white hits",
    moods: { intro: "dark", verse: "dark", prechorus: "moody", chorus: "aggressive", bridge: "dread", solo: "energetic", breakdown: "twilight", outro: "dark", default: "dark" },
  },
  {
    id: "pop",
    label: "Bright and poppy",
    description: "Saturated color everywhere, a party in the chorus",
    moods: { intro: "calm", verse: "lively", prechorus: "colorful", chorus: "celebration", bridge: "dreamy", solo: "colorful", breakdown: "calm", outro: "lively", default: "lively" },
  },
  {
    id: "dreamy",
    label: "Dreamy and floating",
    description: "Soft pinks, violets and teals that drift",
    moods: { intro: "calm", verse: "dreamy", prechorus: "dreamy", chorus: "colorful", bridge: "twilight", solo: "lively", breakdown: "mist", outro: "calm", default: "dreamy" },
  },
  {
    id: "warm",
    label: "Warm and intimate",
    description: "Ambers and embers, like a small room",
    moods: { intro: "ember", verse: "warm", prechorus: "warm", chorus: "energetic", bridge: "calm", solo: "energetic", breakdown: "ember", outro: "ember", default: "warm" },
  },
  {
    id: "eerie",
    label: "Eerie and melancholy",
    description: "Bruised twilight, haunted mist and decay",
    moods: { intro: "mist", verse: "twilight", prechorus: "dread", chorus: "dread", bridge: "mist", solo: "ember", breakdown: "mist", outro: "twilight", default: "twilight" },
  },
];

/** An energy arc: the energy (1–5) for each section, given the whole plan. */
export interface Arc {
  id: string;
  label: string;
  description: string;
  energies: (sections: PlannedSection[]) => number[];
}

const clamp = (n: number) => Math.max(1, Math.min(5, Math.round(n)));
const BASE: Record<string, number> = { intro: 2, verse: 2, prechorus: 3, chorus: 4, postchorus: 4, bridge: 3, interlude: 3, solo: 5, breakdown: 1, outro: 2, custom: 3, blackout: 1 };
/** A chorus, post-chorus or solo: the big parts. */
const isBig = (type: string) => kindOf(type) === "chorus" || type === "solo";
const lastIndexOf = (xs: PlannedSection[], type: string) => xs.map((x) => x.type).lastIndexOf(type);

export const ARCS: Arc[] = [
  {
    id: "punch",
    label: "Verse and chorus punch",
    description: "Calm verses, big choruses, the last chorus biggest",
    energies: (xs) => {
      const last = lastIndexOf(xs, "chorus");
      return xs.map((x, i) => clamp((BASE[x.type] ?? 3) + (i === last && xs.filter((y) => y.type === "chorus").length > 1 ? 1 : 0)));
    },
  },
  {
    id: "build",
    label: "Slow build",
    description: "Starts low and climbs all the way to the end",
    energies: (xs) =>
      xs.map((x, i) => {
        if (x.type === "outro" && i === xs.length - 1) return 2;
        const lift = isBig(x.type) ? 1 : 0;
        return clamp(1 + (3 * i) / Math.max(1, xs.length - 1) + lift);
      }),
  },
  {
    id: "steady",
    label: "Steady groove",
    description: "An even feel, the choruses a step up",
    energies: (xs) => xs.map((x) => (isBig(x.type) ? 4 : x.type === "intro" || x.type === "outro" || x.type === "breakdown" ? 2 : 3)),
  },
  {
    id: "finish",
    label: "Big finish",
    description: "Held back early, everything in the last third",
    energies: (xs) =>
      xs.map((x, i) => {
        if (x.type === "outro" && i === xs.length - 1) return 3;
        const late = i >= Math.floor((xs.length * 2) / 3);
        return clamp((BASE[x.type] ?? 3) - (late ? -1 : 1) + (late && (isBig(x.type)) ? 1 : 0));
      }),
  },
  {
    id: "quietLoud",
    label: "Quiet, loud, quiet",
    description: "Hushed verses, choruses that explode, then it drops away again",
    energies: (xs) => xs.map((x) => (isBig(x.type) ? 5 : x.type === "prechorus" ? 3 : x.type === "verse" || x.type === "custom" || x.type === "interlude" ? 2 : 1)),
  },
  {
    id: "twoPeaks",
    label: "Two peaks",
    description: "Up to a big middle, a dip to catch your breath, then bigger still",
    energies: (xs) => {
      const mid = Math.floor(xs.length / 2);
      return xs.map((x, i) => {
        const big = isBig(x.type);
        if (i === xs.length - 1 && x.type === "outro") return 2;
        if (i < mid) return clamp(1 + (3 * i) / Math.max(1, mid) + (big ? 1 : 0));
        if (i <= mid + 1 && !big) return 2;
        return clamp(3 + (big ? 2 : 0) + (i > (xs.length * 3) / 4 ? 1 : 0));
      });
    },
  },
  {
    id: "natural",
    label: "Let the sections decide",
    description: "No arc: each kind of section keeps its usual energy",
    energies: (xs) => xs.map((x) => clamp(sectionTypeById(x.type).energy)),
  },
];

export interface Moment {
  id: string;
  label: string;
  description: string;
  /** Where in the song it happens, to group them. */
  group: "open" | "hits" | "end";
  /** Only offered when the stage has moving heads. */
  needsMovers?: boolean;
}

export const MOMENTS: Moment[] = [
  { id: "fadeIntro", group: "open", label: "Fade the intro in slowly", description: "The first look rises over two bars" },
  { id: "darkIntro", group: "open", label: "A low, still intro", description: "The intro stays dim and steady, so the first verse feels bigger" },
  { id: "lightningIntro", group: "open", label: "Lightning in the intro", description: "Flashes of lightning while the song finds its feet" },
  { id: "cutChorus", group: "hits", label: "Cut into every chorus", description: "The chorus look lands on the downbeat instead of fading in" },
  { id: "blinder", group: "hits", label: "A blinder hit on the first chorus", description: "A flash of white as the first chorus starts" },
  { id: "sweep", group: "hits", label: "Moving heads sweep the crowd in the choruses", description: "A slow sweep side to side whenever the chorus comes round", needsMovers: true },
  { id: "buildLastChorus", group: "hits", label: "Build into the last chorus", description: "The part before the last chorus climbs, faster and brighter" },
  { id: "spotlightSolo", group: "hits", label: "Spotlight the solo", description: "The front lights pick out the soloist (center stage; change the side later)" },
  { id: "darkBridge", group: "hits", label: "A dark, intimate bridge", description: "The bridge drops to a low, still glow before the big return" },
  { id: "strobePeak", group: "hits", label: "Strobe at the peak", description: "Strobe hits, in the look's own colors, in the biggest section" },
  { id: "ending", group: "end", label: "Blackout on the last hit", description: "The song ends with a cut to black, so everyone knows it's over" },
];

export const MOMENT_GROUPS: { id: Moment["group"]; label: string }[] = [
  { id: "open", label: "Openings" },
  { id: "hits", label: "Big hits" },
  { id: "end", label: "Endings" },
];

/** Moments ticked to start with. */
export const DEFAULT_MOMENTS = ["ending", "cutChorus", "sweep"];

/** A plan's sections from one of the common structures, numbered where a kind repeats. */
export function planFromTemplate(templateId: string): PlannedSection[] {
  const t = SONG_TEMPLATES.find((x) => x.id === templateId);
  if (!t) return [];
  return templateSections(t).map(({ type, name }) => ({ type, name, bars: sectionTypeById(type).bars }));
}

/**
 * A plan's sections from section changes marked while the recording played:
 * the times (ms) where each new section starts, after the first at 0. Lengths
 * are rounded to whole beats; kinds are a first guess (intro, then verse and
 * chorus in turn, outro last) to be corrected.
 */
export function planFromMarks(marksMs: number[], totalMs: number, bpm: number, beatsPerBar: number): PlannedSection[] {
  const beatMs = 60000 / bpm;
  const starts = [0, ...marksMs.filter((m) => m > beatMs && m < totalMs - beatMs).sort((a, b) => a - b)];
  const n = starts.length;
  const counts: Record<string, number> = {};
  return renumber(starts.map((start, i) => {
    const end = i + 1 < n ? starts[i + 1]! : totalMs;
    const beats = Math.max(1, Math.round((end - start) / beatMs));
    const type = n === 1 ? "verse" : i === 0 ? "intro" : i === n - 1 ? "outro" : i % 2 === 1 ? "verse" : "chorus";
    counts[type] = (counts[type] ?? 0) + 1;
    return { type, name: `${sectionTypeById(type).label} ${counts[type]}`, bars: beats / beatsPerBar };
  }));
}

/**
 * A song's own sections as a plan, to restyle it without redoing its layout.
 * A blackout at the very end becomes the "ending" moment instead, so it isn't
 * doubled; any other blackout is left out (the builder adds its own darkness).
 */
export function planFromSong(sections: Section[], songBpm: number): { sections: PlannedSection[]; endsInBlackout: boolean } {
  const last = sections.at(-1);
  const endsInBlackout = !!last && isBlackout(last);
  const plan = sections
    .filter((x) => !isBlackout(x))
    .map((x) => ({ type: x.type === "blackout" ? "custom" : x.type, name: x.name, bars: x.bars, ...(x.bpm && x.bpm !== songBpm ? { bpm: x.bpm } : {}) }));
  return { sections: plan, endsInBlackout };
}

/** What the signature moments did to each built section, for markers on the song strip. */
export function momentMarks(sections: Section[]): { id: string; label: string }[][] {
  return sections.map((s, i) => {
    const out: { id: string; label: string }[] = [];
    if (isBlackout(s) && i === sections.length - 1) out.push({ id: "ending", label: "Blackout on the last hit" });
    if (isBlackout(s)) return out;
    if (s.effects.blinder) out.push({ id: "blinder", label: "Blinder" });
    if (s.effects.strobe) out.push({ id: "strobePeak", label: "Strobe" });
    if (s.movement === "sweep") out.push({ id: "sweep", label: "Heads sweep" });
    if (s.type === "chorus" && s.transition === "snap") out.push({ id: "cutChorus", label: "Cuts in" });
    if (i === 0 && s.type === "intro" && s.transition === "fade" && (s.fadeBeats ?? 0) > 1) out.push({ id: "fadeIntro", label: "Slow fade in" });
    if (s.effects.lightning) out.push({ id: "lightningIntro", label: "Lightning" });
    if (s.type === "solo" && s.focus !== "all") out.push({ id: "spotlightSolo", label: "Spotlight" });
    if ((s.type === "bridge" || s.type === "breakdown") && s.mood === STILL_MOOD && s.energy === 1 && s.pattern === "solid" && s.movement === "static") out.push({ id: "darkBridge", label: "Dark bridge" });
    if (sections[i + 1]?.type === "chorus" && i + 1 === sections.map((x) => x.type).lastIndexOf("chorus") && s.colorChange === "beat" && s.patternSpeed) out.push({ id: "buildLastChorus", label: "Builds up" });
    return out;
  });
}

/** Gives repeated kinds numbers (Verse 1, Verse 2) and single ones plain names. */
export function renumber(sections: PlannedSection[]): PlannedSection[] {
  const totals: Record<string, number> = {};
  for (const s of sections) totals[s.type] = (totals[s.type] ?? 0) + 1;
  const seen: Record<string, number> = {};
  return sections.map((s) => {
    const label = sectionTypeById(s.type).label;
    seen[s.type] = (seen[s.type] ?? 0) + 1;
    // Only names that are still the automatic kind-and-number get renamed.
    const auto = s.name === label || new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\d+$`).test(s.name) || /^Part \d+$/.test(s.name) || s.name === "";
    if (!auto) return s;
    return { ...s, name: (totals[s.type] ?? 0) > 1 ? `${label} ${seen[s.type]}` : label };
  });
}

/** The sections a plan makes, with the vibe's moods, the arc's energies and the moments. */
export function buildSong(plan: SongPlan, opts: { hasMovers: boolean }): Section[] {
  const vibe = VIBES.find((v) => v.id === plan.vibe) ?? VIBES[0]!;
  const arc = ARCS.find((a) => a.id === plan.arc) ?? ARCS[0]!;
  const energies = arc.energies(plan.sections);
  const has = (m: string) => plan.moments.includes(m) && (!MOMENTS.find((x) => x.id === m)?.needsMovers || opts.hasMovers);

  const sections: Section[] = plan.sections.map((p, i) => {
    const s = newSection(p.type, p.bpm ?? plan.bpm);
    const energy = energies[i] ?? s.energy;
    const base = { ...s, name: p.name, bars: p.bars, beatsPerBar: plan.beatsPerBar };
    // Each kind of section gets the same take, so the choruses still match each other.
    const roll = plan.shuffle ? plan.shuffle * 7 + hashOf(p.type) : 0;
    // A genre's own look for this kind of section, with the arc's energy.
    const looks = plan.genre ? genreLooksFor(plan.genre, p.type) : [];
    const fromGenre = looks[roll % Math.max(1, looks.length)];
    if (fromGenre) return { ...base, ...structuredClone(fromGenre.look), energy };
    const mood = vibe.moods[p.type] ?? vibe.moods[kindOf(p.type)] ?? vibe.moods.default ?? s.mood;
    const plain = p.type === "intro" || p.type === "outro" || p.type === "breakdown";
    return {
      ...base,
      mood,
      energy,
      // Let each mood bring its own pattern; intros and outros stay plainer. A shuffle picks another moving pattern.
      pattern: plain ? "solid" : roll ? SHUFFLE_PATTERNS[roll % SHUFFLE_PATTERNS.length]! : "mood",
    };
  });

  const choruses = sections.filter((s) => s.type === "chorus");
  if (has("cutChorus")) for (const s of choruses) s.transition = "snap";
  if (has("sweep")) for (const s of choruses) s.movement = "sweep";
  if (has("blinder") && choruses[0]) choruses[0].effects = { ...choruses[0].effects, blinder: true };
  const intro = sections[0]?.type === "intro" ? sections[0] : undefined;
  if (intro && has("darkIntro")) Object.assign(intro, stillGlow(intro));
  if (intro && has("fadeIntro")) Object.assign(intro, { transition: "fade", fadeBeats: plan.beatsPerBar * 2 });
  if (intro && has("lightningIntro")) intro.effects = { ...intro.effects, lightning: true };
  if (has("spotlightSolo")) for (const s of sections.filter((x) => x.type === "solo")) s.focus = "C";
  if (has("darkBridge")) for (const s of sections.filter((x) => x.type === "bridge" || x.type === "breakdown")) Object.assign(s, stillGlow(s));
  const lastChorus = sections.map((x) => x.type).lastIndexOf("chorus");
  if (has("buildLastChorus") && lastChorus > 0) {
    const before = sections[lastChorus - 1]!;
    Object.assign(before, { energy: Math.max(before.energy, Math.min(4, sections[lastChorus]!.energy)), patternSpeed: 2 * patternSpeedOf(before), colorChange: "beat" });
  }
  if (has("strobePeak") && sections.length) {
    const top = Math.max(...sections.map((s) => s.energy));
    const peak = [...sections].reverse().find((s) => s.energy === top)!;
    peak.effects = { ...peak.effects, strobe: true, strobeColor: "look" };
  }
  if (has("ending")) sections.push({ ...newSection("blackout", plan.bpm), bars: 1, beatsPerBar: plan.beatsPerBar, transition: "snap" });
  const colored = plan.songColor ? recolorSong(sections, plan.songColor) : plan.bandColors?.length ? withBandColors(sections, plan.bandColors) : sections;
  return withIntensity(colored, plan.intensity ?? 0);
}

/**
 * A low, still glow in the section's own colors. Everything that moves stops:
 * the pattern, the heads, the color changes, and the wash lights swapping
 * sides (which some moods do every bar or beat; the "ember" mood's washes
 * hold still, and it's dim), and flashes like lightning or a beat pulse. Its
 * colors are kept, so it still fits the song.
 */
function stillGlow(s: Section): Partial<Section> {
  return { colors: s.colors.length ? [...s.colors] : [...moodById(s.mood).colors], mood: STILL_MOOD, energy: 1, pattern: "solid", movement: "static", colorChange: "hold", effects: {} };
}
const STILL_MOOD = "ember";

/** Moving patterns a shuffle chooses from (the ones that move, so a shuffle is easy to see). */
const SHUFFLE_PATTERNS = PATTERNS.filter((p) => p.id !== "solid" && p.id !== "mood" && p.id !== "none").map((p) => p.id);
const hashOf = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);

/**
 * Leans every section toward the band's colors: each color in a look becomes
 * the band color nearest to it in hue. Whites and near-whites stay, so blinders
 * and warm washes still read as white.
 */
export function withBandColors(sections: Section[], band: string[]): Section[] {
  const bandHues = band.map((id) => ({ id, hsv: hsvOf(colorById(id).rgb) }));
  const nearest = (id: string) => {
    const { h, s } = hsvOf(colorById(id).rgb);
    if (s < 0.3) return id;
    return bandHues.reduce((a, b) => (hueGap(b.hsv.h, h) < hueGap(a.hsv.h, h) ? b : a)).id;
  };
  return sections.map((x) => {
    if (isBlackout(x)) return x;
    const palette = x.colors.length ? x.colors : moodById(x.mood).colors;
    const colors = [...new Set(palette.map(nearest))];
    // A look that collapsed to one band color gets a second one in the bigger parts, so they still have contrast.
    const firstBand = colors.find((c) => band.includes(c));
    if (x.energy >= 3 && band.length > 1 && colors.filter((c) => band.includes(c)).length === 1 && firstBand) colors.push(band[(band.indexOf(firstBand) + 1) % band.length]!);
    return { ...x, colors, colorLayout: undefined };
  });
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
function hsvOf([r, g, b]: RGB): { h: number; s: number } {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0 };
}

/**
 * The look for a new section of `type` going in at `at`, so it fits the song rather than
 * arriving in its kind's stock colors: a section of the same kind in the song (the nearest),
 * else the song's Song Builder style for that kind (in the song's own color), else the stock
 * look in the colors of the section before it. `from` says which, for the person adding it.
 */
export function matchingLook(song: { bpm: number; sections: Section[]; build?: BuildStyle }, type: string, at: number, opts: { hasMovers: boolean }): { look: SectionLook; from: string } | null {
  if (type === "blackout") return null;
  const lit = song.sections.map((s, i) => ({ s, i })).filter((x) => !isBlackout(x.s));
  const same = lit.filter((x) => x.s.type === type).sort((a, b) => Math.abs(a.i - at) - Math.abs(b.i - at))[0];
  if (same) return { look: lookOf(same.s), from: `the same look as ${same.s.name}` };
  const b = song.build;
  if (b && lit.length) {
    const { sections } = planFromSong(song.sections, song.bpm);
    const k = Math.min(at, sections.length);
    const fresh = newSection(type, song.bpm);
    sections.splice(k, 0, { type, name: fresh.name, bars: fresh.bars });
    const color = b.colorUsed ?? (b.songColor && b.songColor !== "auto" ? b.songColor : b.songColor === "auto" ? mainColorOf(lit.map((x) => x.s)) : undefined);
    const built = buildSong({ bpm: song.bpm, beatsPerBar: song.sections[0]?.beatsPerBar ?? 4, sections, vibe: b.vibe, genre: b.route === "genre" ? b.genre : undefined, arc: b.arc, moments: [], bandColors: b.bandColors, songColor: color, intensity: b.intensity }, opts);
    const made = built[k];
    // The style's look for the kind, in the song's colors as they stand (the style can give a
    // kind contrasting colors of its own; a section added later should fit what's there).
    if (made) {
      const look = lookOf(made);
      const palette = songPalette(lit.map((x) => x.s));
      return { look: { ...look, colors: intoPalette(made.colors.length ? made.colors : moodById(made.mood).colors, palette), colorLayout: undefined, aim: nearAim(lit, at) }, from: "the song's style, in its colors" };
    }
  }
  const near = lit.filter((x) => x.i < at).at(-1)?.s ?? lit[0]?.s;
  if (!near) return null;
  const stock = newSection(type, song.bpm);
  return { look: { ...lookOf(stock), colors: [...(near.colors.length ? near.colors : moodById(near.mood).colors)], colorLayout: undefined, aim: near.aim }, from: `the colors of ${near.name}` };
}
/** Where the heads point in the section before `at` (else the first), for a new section beside it. */
const nearAim = (lit: { s: Section; i: number }[], at: number) => (lit.filter((x) => x.i < at).at(-1) ?? lit[0])?.s.aim;

/** Whether a section's heads (any of them) point almost straight up, where their movement mostly spins the beams in place. */
export function headsUpright(s: Section, rig: Pick<Rig, "fixtures" | "positions">): boolean {
  return rig.fixtures.filter((f) => f.role === "mover").some((f) => Math.abs(aimOf(s, rig, f).tilt + (s.moverShape?.tiltNudge ?? 0) - 128) < UPRIGHT_TILT);
}

// Which saved positions suit which kinds of section, by their names (the band's own words).
const AIM_WORDS: [RegExp, string[]][] = [
  [/lead|guitar|solo|shred/i, ["solo"]],
  [/crowd|audience|fans|sweep|out front|house/i, ["chorus", "postchorus", "solo"]],
  [/sing|vocal|voice|front ?man|mic/i, ["verse", "prechorus"]],
  [/drum|kit|band|stage|back|cross|x\b/i, ["intro", "outro", "bridge", "breakdown", "interlude"]],
];
const AIM_ORDER = ["chorus", "verse", "bridge", "solo", "intro", "prechorus", "interlude", "postchorus", "breakdown", "outro", "custom"];

/**
 * Sections whose heads would point almost straight up (no position of their own, and a home
 * that points up) aimed from the rig's saved positions instead: a position whose name suits
 * the kind of section ("Audience sweep" for a chorus, "On the lead" for a solo), else the
 * positions in turn by kind, so each kind of section has its own and the song moves around.
 * Positions that point up themselves aren't used. `only`: just these sections (any aim).
 */
export function aimSections(sections: Section[], rig: Pick<Rig, "fixtures" | "positions">, only?: Set<string>): Section[] {
  const heads = rig.fixtures.filter((f) => f.role === "mover");
  if (!heads.length) return sections;
  const usable = (rig.positions ?? []).filter((p) => !headsUpright({ ...newSection("verse", 120), aim: p.id }, rig));
  if (!usable.length) return sections;
  const kinds = [...new Set(sections.map((s) => kindOf(s.type)))].sort((a, b) => AIM_ORDER.indexOf(a) - AIM_ORDER.indexOf(b));
  const pick = new Map<string, string>();
  let turn = 0;
  for (const k of kinds) {
    // The first rule for the kind that some position's name fits (a solo: "lead" before "crowd").
    const named = AIM_WORDS.filter(([, ks]) => ks.includes(k)).map(([re]) => usable.find((p) => re.test(p.name))).find(Boolean);
    pick.set(k, (named ?? usable[turn++ % usable.length]!).id);
  }
  return sections.map((s) => {
    if (isBlackout(s)) return s;
    if (only ? !only.has(s.id) : s.aim || !headsUpright(s, rig)) return s;
    return { ...s, aim: pick.get(kindOf(s.type)) };
  });
}
