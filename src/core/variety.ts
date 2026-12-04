/**
 * Making each song its own: a song color that recolors a style around one main color, an
 * intensity that turns a style up or down, and a pick of the song color that stands out
 * most from the rest of the set. Pure, like the builder, so its preview and tests agree.
 */
import { isBlackout, type Section } from "./model";
import { COLORS, colorById, moodById, rgbToHex, type ColorChange, type RGB } from "./presets";

/** The main colors a song can be built around, round the color wheel. */
export const SONG_COLORS = ["red", "orange", "amber", "yellow", "lime", "green", "teal", "cyan", "blue", "indigo", "violet", "magenta", "pink"];

/** How far a style is turned down or up, -2 to 2. */
export const INTENSITIES: { value: number; label: string; description: string }[] = [
  { value: -2, label: "Holding back", description: "Every part a lot calmer, slower color changes, no flashing effects" },
  { value: -1, label: "Gentler", description: "A step calmer, slower color changes, no strobe or blinder" },
  { value: 0, label: "As the style is", description: "The style as it comes" },
  { value: 1, label: "Harder", description: "A step brighter and busier, a pulse on the choruses" },
  { value: 2, label: "All out", description: "Brighter and busier still, a strobe on the peak and a blinder on the first chorus" },
];

const NEUTRAL = new Set(["white", "warmWhite"]);

interface Hsv {
  h: number;
  s: number;
  v: number;
}
function hsv([r, g, b]: RGB): Hsv {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max / 255 };
}
function rgb({ h, s, v }: Hsv): RGB {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
/** Whites and near-whites: they stay as they are when a song is recolored, and don't count toward its palette. */
const isNeutral = (id: string) => NEUTRAL.has(id) || hsv(colorById(id).rgb).s < 0.3;
const paletteOf = (s: Section) => (s.colors.length ? s.colors : moodById(s.mood).colors);

/** The song's main color: the color (not white) that its sections use the most, by length. */
export function mainColorOf(sections: Section[]): string | undefined {
  const use = new Map<string, number>();
  for (const s of sections) {
    if (isBlackout(s)) continue;
    const cs = paletteOf(s).filter((c) => !isNeutral(c));
    // The first color of a look leads it, so it counts a little more.
    cs.forEach((c, i) => use.set(c, (use.get(c) ?? 0) + s.bars * (i === 0 ? 1.5 : 1)));
  }
  return [...use.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const NAMED = COLORS.filter((c) => !NEUTRAL.has(c.id));

/**
 * The song recolored around `color`: every color is turned round the color wheel by the
 * same amount, so the song's main color becomes `color` and the others keep their places
 * relative to it (a red and orange metal song in blue becomes blue and violet; its whites
 * stay white). Each turned color is the nearest named color the look doesn't already have,
 * or its own mix when no named color is close.
 */
export function recolorSong(sections: Section[], color: string): Section[] {
  const main = mainColorOf(sections);
  if (!main) return sections;
  const turn = hsv(colorById(color).rgb).h - hsv(colorById(main).rgb).h;
  return sections.map((s) => {
    if (isBlackout(s)) return s;
    const out: string[] = [];
    for (const c of paletteOf(s)) {
      if (isNeutral(c)) {
        out.push(c);
        continue;
      }
      if (c === main) {
        out.push(color);
        continue;
      }
      const from = hsv(colorById(c).rgb);
      const want = rgb({ ...from, h: (from.h + turn + 720) % 360 });
      // The nearest named color the look doesn't have yet, so its colors stay distinct.
      // Its own mix when no named color is close: dark and greyish colors have few named
      // neighbors, and snapping them to the nearest would leave them unturned (a plum stays plum).
      const free = NAMED.filter((n) => !out.includes(n.id) && n.id !== color);
      const near = free.length ? free.reduce((a, b) => (dist(b.rgb, want) < dist(a.rgb, want) ? b : a)) : undefined;
      out.push(near && dist(near.rgb, want) <= 50 ? near.id : rgbToHex(want));
    }
    return { ...s, colors: [...new Set(out)], colorLayout: undefined };
  });
}

const FASTER: ColorChange[] = ["4bars", "2bars", "bar", "2beats", "beat"];
const step = (c: ColorChange | "mood", by: number): ColorChange | "mood" => {
  if (c === "hold" || c === "mood") return c;
  const i = FASTER.indexOf(c);
  return FASTER[Math.max(0, Math.min(FASTER.length - 1, i + by))]!;
};

/** The song turned down (below 0) or up (above 0), -2 to 2. */
export function withIntensity(sections: Section[], k: number): Section[] {
  if (!k) return sections;
  const out = sections.map((s) => {
    if (isBlackout(s)) return s;
    const effects = { ...s.effects };
    if (k < 0) {
      effects.strobe = false;
      effects.blinder = false;
      if (k <= -2) {
        effects.lightning = false;
        effects.beatPulse = false;
        effects.sparkle = false;
      }
    }
    const big = s.type === "chorus" || s.type === "solo";
    if (k > 0 && big) effects.beatPulse = true;
    return {
      ...s,
      energy: Math.max(1, Math.min(5, s.energy + k)),
      colorChange: k < 0 ? step(s.colorChange, k) : big ? step(s.colorChange, 1) : s.colorChange,
      effects,
    };
  });
  if (k >= 2) {
    const lit = out.filter((s) => !isBlackout(s));
    const top = Math.max(...lit.map((s) => s.energy));
    const peak = [...lit].reverse().find((s) => s.energy === top);
    if (peak && !peak.effects.strobe) peak.effects = { ...peak.effects, strobe: true, strobeColor: peak.effects.strobeColor ?? "look" };
    const chorus = lit.find((s) => s.type === "chorus");
    if (chorus) chorus.effects = { ...chorus.effects, blinder: true };
  }
  return out;
}

/** How much of a song is in each part of the color wheel (twelve slices), by length; whites aside. */
export function colorShare(sections: Section[]): number[] {
  const share = new Array(12).fill(0) as number[];
  for (const s of sections) {
    if (isBlackout(s)) continue;
    const cs = paletteOf(s).filter((c) => !isNeutral(c));
    for (const c of cs) share[Math.floor(((hsv(colorById(c).rgb).h + 15) % 360) / 30)]! += s.bars / cs.length;
  }
  const all = share.reduce((a, b) => a + b, 0) || 1;
  return share.map((x) => x / all);
}

/** How alike two songs' colors are, 0 (nothing shared) to 1 (the same). */
export function colorOverlap(a: Section[], b: Section[]): number {
  const x = colorShare(a);
  const y = colorShare(b);
  return x.reduce((t, v, i) => t + Math.min(v, y[i]!), 0);
}

/**
 * The song color that makes a song stand out most from the rest of the set (undefined:
 * the style's own colors do), given how the song looks in each. `others` are the set's
 * other songs; `neighbors` (the songs either side of it) count double. The style's own
 * colors win a close call.
 */
export function standOutColor(build: (color?: string) => Section[], others: Section[][], neighbors: Section[][] = []): string | undefined {
  const against = [...others.map((o) => ({ o, w: 1 })), ...neighbors.map((o) => ({ o, w: 2 }))].filter((x) => x.o.some((s) => !isBlackout(s)));
  if (!against.length) return undefined;
  const total = against.reduce((t, x) => t + x.w, 0);
  const score = (song: Section[]) => against.reduce((t, x) => t + x.w * colorOverlap(song, x.o), 0) / total;
  let best: { color?: string; score: number } = { color: undefined, score: score(build()) - 0.1 };
  // Yellow and lime wash out beside white on stage; they're there to pick, not picked for you.
  for (const c of SONG_COLORS.filter((x) => x !== "yellow" && x !== "lime")) {
    const sc = score(build(c));
    if (sc < best.score - 1e-9) best = { color: c, score: sc };
  }
  return best.color;
}

/** The song's main colors (not whites), most used first, by length: its palette as it stands. */
export function songPalette(sections: Section[], most = 3): string[] {
  const use = new Map<string, number>();
  for (const s of sections) {
    if (isBlackout(s)) continue;
    paletteOf(s)
      .filter((c) => !isNeutral(c))
      .forEach((c, i) => use.set(c, (use.get(c) ?? 0) + s.bars * (i === 0 ? 1.5 : 1)));
  }
  const ranked = [...use.entries()].sort((a, b) => b[1] - a[1]);
  // Colors that only a short part uses (an outro's own contrast) aren't the song's palette.
  const top = ranked[0]?.[1] ?? 0;
  return ranked.filter(([, w]) => w >= top * 0.35).slice(0, most).map(([c]) => c);
}

/** Colors moved into a palette: each (not whites) becomes the palette color nearest its hue. */
export function intoPalette(colors: string[], palette: string[]): string[] {
  if (!palette.length) return colors;
  const hues = palette.map((c) => ({ c, h: hsv(colorById(c).rgb).h }));
  const gap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
  const out = colors.map((c) => {
    if (isNeutral(c)) return c;
    const h = hsv(colorById(c).rgb).h;
    return hues.reduce((a, b) => (gap(b.h, h) < gap(a.h, h) ? b : a)).c;
  });
  // Two colors that landed on the same one: the second takes the palette's next.
  return out.map((c, i) => (out.indexOf(c) < i && !isNeutral(c) ? (palette.find((p) => !out.includes(p)) ?? c) : c)).filter((c, i, a) => a.indexOf(c) === i);
}
