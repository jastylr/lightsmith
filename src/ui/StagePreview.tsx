import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { focusLookOf, isBlackout, LIGHTNING_BURST, lightningMs, newSection, phaseLook, sectionPhases, COLOR_CHANGES, DEFAULT_PAN_RANGE, patternSpeedOf, sectionMs, beamDirection, calibrationOf, efxPoint, aimOf, moverTiming, moverShapeAt, COLOR_JOBS, colorRateOf, jobColorAt, jobPalette, ratePeriodMs, stepsFor, switchesColors, colorById, mountOf, toMs, type Sequence, type SequenceStep, stepLightColor, FOCUS_DIM, colorLayoutOf, lightLevels, lightSetting, effectTargets, strobeOnlyLights, strobeRateOf, LOOK_COLOR, energyOf, focusLights, moodById, MOVEMENTS, patternById, patternTargets, type ColorJob, type Rig, type Section } from "../core";

const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const W = 640;
const H = 250;
const css = (id: string) => {
  const [r, g, b] = colorById(id).rgb;
  return `rgb(${r},${g},${b})`;
};
/** Deterministic 0..1 "random" so the preview doesn't jump between renders. */
const rnd = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

type Family = "solid" | "wave" | "vertical" | "random" | "strobe" | "rain";
const FAMILY: Record<string, Family> = {
  solid: "solid",
  slowWaves: "wave",
  waves: "wave",
  circles: "wave",
  fillCenter: "wave",
  stripes: "vertical",
  fillUp: "vertical",
  sineWave: "vertical",
  alternate: "vertical",
  marquee: "vertical",
  rainfall: "rain",
  drizzle: "random",
  snow: "rain",
  bubbles: "vertical",
  strobe: "strobe",
};

/**
 * An impression of a section's look on the user's stage: backdrop, side
 * lights, moving-head beams and front light, animated at the song's tempo.
 * It's a sketch to judge color and energy, not a simulation.
 */
const cells = 9;

/** The song a preview belongs to, so a stop can borrow another part's look. */
export const SongSectionsContext = createContext<Section[]>([]);

/**
 * The song timeline's playhead (ms from the start of the song), and whether it's playing.
 * While it plays, a section with stops follows it, not a clock of its own, so a stop lands
 * where it is in the music however the playhead got there.
 */
export const PlayheadContext = createContext<{ current: number; playing: boolean }>({ current: 0, playing: false });

/** The props every stage preview takes. */
interface PreviewProps {
  section: Section;
  rig: Rig;
  compact?: boolean;
  sequences?: Sequence[];
  skipDelay?: boolean;
  startAt?: number;
  view?: "front" | "above";
  names?: Map<number, string>;
  loop?: boolean;
  /** The song's sections, for a stop that borrows another part's look. */
  song?: Section[];
}

/**
 * A section on the stage. A section with stops plays as its look, each stop
 * (dark, still, a flash or another look) and its look again, in time, like the
 * exported show; anything else is drawn directly.
 */
export function StagePreview(props: PreviewProps) {
  return props.section.stops?.length && !props.compact ? <StopsPreview {...props} /> : <SectionLook {...props} />;
}

/** A stretch's look with its chasers and lightning timed from the section's start, not the stretch's (`ms` in). */
function onSectionClock(look: Section, ms: number): Section {
  if (ms <= 0) return look;
  const sec = ms / 1000;
  const effects = { ...look.effects };
  if (effects.lightning && effects.lightningDelaySec !== undefined) effects.lightningDelaySec += sec;
  // A blinder still in the look here is an event's, hitting as the stretch starts.
  if (effects.blinder) effects.blinderDelaySec = (effects.blinderDelaySec ?? 0) + sec;
  return { ...look, effects, ...(look.sequences ? { sequences: look.sequences.map((u) => ({ ...u, delay: u.delay + sec })) } : {}) };
}

function StopsPreview({ section, startAt = 0, loop = true, song: songProp, ...rest }: PreviewProps) {
  const fromContext = useContext(SongSectionsContext);
  const song = songProp ?? fromContext;
  const playhead = useContext(PlayheadContext);
  const phases = useMemo(() => sectionPhases(section), [section]);
  const totalMs = phases.at(-1)!.endMs;
  const [now, setNow] = useState<{ cycle: number; ms: number }>({ cycle: 0, ms: startAt * 1000 });
  // Step from one part of the section to the next at the right moments (and round again when looping).
  // The section's clock starts when the preview mounts (it's remounted to restart), and keeps
  // running through re-renders, such as Loop switching off as playback starts.
  const clock = useRef<{ at: number; t0: number } | null>(null);
  if (!clock.current || clock.current.at !== startAt) clock.current = { at: startAt, t0: performance.now() - startAt * 1000 };
  useEffect(() => {
    const t0 = clock.current!.t0;
    let timer = 0;
    const tick = () => {
      // Following the timeline: where the playhead is in this section, read a few times a beat.
      const idx = song.findIndex((x) => x.id === section.id);
      if (playhead.playing && idx >= 0 && !loop) {
        const start = song.slice(0, idx).reduce((t, x) => t + sectionMs(x), 0);
        const ms = Math.max(0, Math.min(totalMs, playhead.current - start));
        setNow((prev) => (prev.ms === ms && prev.cycle === 0 ? prev : { cycle: 0, ms }));
        timer = window.setTimeout(tick, 25);
        return;
      }
      const elapsed = performance.now() - t0;
      const cycle = loop && totalMs > 0 ? Math.floor(elapsed / totalMs) : 0;
      const ms = loop && totalMs > 0 ? elapsed % totalMs : Math.min(elapsed, totalMs);
      setNow({ cycle, ms });
      // The next edge: where something changes (a hit going dark, or a fade ending, too).
      // (A timer can fire a hair early: a moment not yet reached is still next, never skipped.)
      const edges = phases.flatMap((p) => [p.startMs, p.endMs, ...(p.fadeInMs ? [p.startMs + p.fadeInMs] : [])]).filter((e) => e > ms);
      const nextEdge = edges.length ? Math.min(...edges) : loop ? totalMs : undefined;
      if (nextEdge !== undefined) timer = window.setTimeout(tick, Math.max(16, nextEdge - ms));
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [phases, totalMs, loop, startAt, song, section.id, playhead]);
  const k = Math.max(0, phases.findIndex((p) => now.ms < p.endMs));
  const ph = phases[k] ?? phases.at(-1)!;
  const into = now.ms - ph.startMs;
  const dark = { ...newSection("blackout", section.bpm), bars: section.bars, beatsPerBar: section.beatsPerBar };
  // The same look the show plays for this stretch (`phaseLook`).
  // Where no event takes over the whole look, the look carries on its own clock from the
  // section's start (a chaser picks up where it would be, a hit already past doesn't repeat).
  // `phaseLook` times chasers and lightning from the stretch's start, as the show plays each
  // stretch; on the section's clock they're that much later.
  const from = ph.stop ? Math.max(0, into) : ph.startMs + Math.max(0, into);
  const looked = phaseLook(section, ph, k, song, rest.rig);
  const shown = looked ? (ph.stop ? looked : onSectionClock(looked, ph.startMs)) : dark;
  const main = <SectionLook {...rest} key={`${now.cycle}-${k}-${shown === dark ? "dark" : "lit"}`} section={{ ...shown, stops: undefined }} startAt={from / 1000} loop={false} progressSpan={{ from: Math.max(ph.startMs, now.ms) / totalMs, to: ph.endMs / totalMs, ms: ph.endMs - Math.max(ph.startMs, now.ms) }} />;
  // A stretch that fades in (an event fading in, or out back to the look): the stretch
  // before it carries on underneath while this one comes up over it, as in the show.
  const fadeMs = ph.fadeInMs ?? 0;
  const prev = k > 0 && fadeMs > 0 && into < fadeMs ? phases[k - 1] : undefined;
  const underLook = prev ? phaseLook(section, prev, k - 1, song, rest.rig) : undefined;
  const under = prev ? (underLook ? (prev.stop ? underLook : onSectionClock(underLook, prev.startMs)) : dark) : undefined;
  return (
    <div className="preview-crossfade">
      {prev && under && (
        <div key="under" className="preview-under" aria-hidden="true">
          <SectionLook {...rest} key={`u-${now.cycle}-${k - 1}`} section={{ ...under, stops: undefined }} startAt={(prev.stop ? ph.startMs - prev.startMs : ph.startMs) / 1000} loop={false} />
        </div>
      )}
      <div key="over" className={prev ? "preview-over fading" : "preview-over"} style={prev ? ({ "--fade-ms": `${fadeMs}ms`, "--fade-delay": `${-Math.max(0, into)}ms` } as CSSProperties) : undefined}>
        {main}
      </div>
    </div>
  );
}

function SectionLook({
  section: given,
  rig,
  compact = false,
  sequences = [],
  skipDelay = false,
  startAt = 0,
  view: viewMode = "front",
  names,
  loop = true,
  progressSpan,
}: {
  section: Section;
  rig: Rig;
  compact?: boolean;
  sequences?: Sequence[];
  skipDelay?: boolean;
  /** Seconds into the section to start the animations at (when the song plays from the middle of it). */
  startAt?: number;
  /** From the audience (default), or from above: where each light sits and where the heads point. */
  view?: "front" | "above";
  /** Fixture names from the show file, for labels in the view from above. */
  names?: Map<number, string>;
  /** Start the section over when it reaches its end, so chasers and timed effects come round again. */
  loop?: boolean;
  song?: Section[];
  /** Part of a section with stops: the progress line covers just this stretch of it. */
  progressSpan?: { from: number; to: number; ms: number };
}) {
  // A blackout is every light off: the stage, dark. (Its mood, "Dark", is a dim blue
  // that only matters for its fade to black in QLC+; drawing it would light the stage.)
  const section = useMemo(() => (isBlackout(given) ? darkStage(given, rig) : given), [given, rig]);
  const svgRef = useRef<SVGSVGElement>(null);
  const lengthSec = sectionMs(section) / 1000;
  useEffect(() => {
    if (startAt > 0) svgRef.current?.setCurrentTime?.(startAt);
    // Only on mount: replaying remounts the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Looping: every time the section's length comes round, wind every animation
  // back to the start (the first time from wherever playback began).
  useEffect(() => {
    if (!loop || compact || lengthSec <= 0) return;
    let timer = 0;
    const svg = svgRef.current;
    const next = () => {
      const now = svg?.getCurrentTime?.() ?? 0;
      timer = window.setTimeout(
        () => {
          svg?.setCurrentTime?.(0);
          next();
        },
        Math.max(50, (lengthSec - (now % lengthSec)) * 1000),
      );
    };
    next();
    return () => window.clearTimeout(timer);
  }, [loop, compact, lengthSec]);
  // A thin line along the bottom shows how far through the section the preview is.
  const progress = !compact &&
    lengthSec > 0 &&
    (progressSpan ? (
      <rect x="0" y={H - 3} width={progressSpan.from * W} height="3" fill="rgba(255,255,255,0.35)" pointerEvents="none">
        <animate attributeName="width" to={progressSpan.to * W} dur={`${Math.max(0.01, progressSpan.ms / 1000)}s`} begin="0s" fill="freeze" />
      </rect>
    ) : (
      <rect x="0" y={H - 3} width="0" height="3" fill="rgba(255,255,255,0.35)" pointerEvents="none">
        <animate attributeName="width" from="0" to={W} dur={`${lengthSec}s`} begin="0s" fill="freeze" />
      </rect>
    ));
  const view = useMemo(() => {
    const mood = moodById(section.mood);
    const en = energyOf(section.energy);
    const ids = section.colors.length ? section.colors : mood.colors;
    const pal = ids.map(css);
    const pattern = patternById(section.pattern === "mood" ? mood.pattern : section.pattern);
    const changeId = section.colorChange === "mood" ? mood.colorChange : section.colorChange;
    const change = COLOR_CHANGES.find((c) => c.id === changeId)!;
    const beat = 60 / section.bpm;
    const period = change.beats === 0 ? 0 : change.beats > 0 ? change.beats * beat : -change.beats * beat * section.beatsPerBar;
    const moveId = section.movement === "mood" ? mood.movement : section.movement;
    const movement = MOVEMENTS.find((m) => m.id === moveId) ?? MOVEMENTS[0]!;
    const level = Math.max(0.2, Math.min(1, mood.intensity * en.level));
    return { mood, en, pal, ids, pattern, period, beat, movement, level };
  }, [section]);

  const { pal, pattern, period, beat, movement, level } = view;
  const beam = section.beam ?? {};
  // Each kind of light's brightness (the section's own, or automatic); vis()
  // keeps dim lights visible on screen while still showing the difference.
  const lv = lightLevels(section);
  const vis = (l: number) => 0.3 + 0.7 * l;
  const p0 = pal[0]!;
  // Color steps, as in the export: only the kinds of light that switch move on.
  // Each kind of light switches at its own rate (or the section's), as in the export.
  const rateOf = (job: ColorJob) => ratePeriodMs(colorRateOf(section, job), section.bpm, section.beatsPerBar) / 1000;
  const rotating = COLOR_JOBS.some((j) => rateOf(j) > 0 && stepsFor(section, view.ids, [j]) > 1);
  const animate = !reduceMotion;

  // Fixtures from the rig, placed by their stage-plan position (audience view).
  const byRole = (role: string) => rig.fixtures.filter((f) => f.role === role && f.pos).sort((a, b) => a.pos!.x - b.pos!.x);
  const backFx = byRole("backdrop");
  // Only the backdrop lights the rig really has: a rig without any shows a bare wall.
  const bars = backFx.map((f) => ({ x: f.pos!.x, id: f.fixtureId, upright: f.upright !== false, hung: mountOf(f) === "truss" }));
  const sides = byRole("side");
  const movers = byRole("mover");

  // Chasers: for each light, one layer per color it takes, lit only on its own
  // steps (so a white flash after a blue step really is white). Moving heads
  // also get the layers in their beams, so the beam changes color with the head.
  const chaserLights: { id: number; layers: { key: string; color: string; anim: ReactElement }[] }[] = [];
  for (const [k, use] of (section.sequences ?? []).entries()) {
    if (use.off) continue;
    const q = sequences.find((x) => x.id === use.id);
    if (!q || !q.steps.length) continue;
    const order = q.order === "bounce" && q.steps.length > 2 ? [...q.steps, ...q.steps.slice(1, -1).reverse()] : q.steps;
    const sec = (v: number) => toMs(v, q.units, section.bpm) / 1000;
    const total = order.reduce((t, st) => t + sec(st.fadeIn) + sec(st.hold), 0);
    if (total <= 0) continue;
    const begin = skipDelay ? 0 : use.delay;
    for (const id of [...new Set(order.flatMap((st) => st.lights))]) {
      const fillOf = (st: SequenceStep) => {
        const c = stepLightColor(st, id);
        return c === "white" ? "#ffffff" : css(c);
      };
      const colors = [...new Set(order.filter((st) => st.lights.includes(id)).map(fillOf))];
      const layers = colors.map((color) => {
        // Opacity over one pass: up over the fade in, held, then off as the step ends.
        const pts: [number, number][] = [[0, 0]];
        let t = 0;
        for (const st of order) {
          const fi = sec(st.fadeIn);
          const h = sec(st.hold);
          if (st.lights.includes(id) && fillOf(st) === color) {
            const lv = st.level ?? 1;
            const push = (time: number, v: number) => {
              const last = pts[pts.length - 1]!;
              pts.push([Math.max(time, last[0] + 0.0005), v]);
            };
            push(t, 0);
            push(t + fi, lv);
            push(t + fi + h - 0.001, lv);
            push(t + fi + h + Math.min(0.15, sec(st.fadeOut)), 0);
          }
          t += fi + h;
        }
        const end = Math.max(total, pts[pts.length - 1]![0]);
        if (pts[pts.length - 1]![0] < end) pts.push([end, 0]);
        const keyTimes = pts.map(([x]) => (x / end).toFixed(5)).join(";");
        const values = pts.map(([, v]) => v.toFixed(3)).join(";");
        const anim = <animate attributeName="opacity" values={values} keyTimes={keyTimes} dur={`${end}s`} begin={`${begin}s`} repeatCount={q.order === "once" ? 1 : "indefinite"} fill="freeze" />;
        return { key: `${use.id}-${k}-${id}-${color}`, color, anim };
      });
      chaserLights.push({ id, layers });
    }
  }
  // Strobe hits flash on their own lights, in the chosen color or each light's look color.
  const strobing = new Set(section.effects.strobe ? effectTargets(section, "strobe", rig) : []);
  const strobeLayer = (id: number) => {
    const fixed = section.effects.strobeColor === LOOK_COLOR ? undefined : colorById(section.effects.strobeColor ?? "white").rgb;
    const color = fixed ? `rgb(${fixed.join(",")})` : lookFillOf(id);
    return { key: `strobe-${id}`, color, anim: <animate attributeName="opacity" values="0;1;0;0" keyTimes="0;0.05;0.14;1" dur={`${beat / strobeRateOf(section.effects)}s`} repeatCount="indefinite" /> };
  };
  // Beat pulse, on the lights chosen for it, as the show plays it: warm white on each beat
  // for a fifth of it, fading out over the next half.
  const pulsing = new Set(section.effects.beatPulse ? effectTargets(section, "beatPulse", rig) : []);
  const pulseLayer = (id: number) => ({ key: `pulse-${id}`, color: "#ffd7a0", anim: <animate attributeName="opacity" values="0.9;0.9;0;0" keyTimes="0;0.2;0.7;1" dur={`${beat}s`} repeatCount="indefinite" /> });
  const chaserOf = (id: number) => (animate ? [...chaserLights.filter((c) => c.id === id).flatMap((c) => c.layers), ...(strobing.has(id) ? [strobeLayer(id)] : []), ...(pulsing.has(id) ? [pulseLayer(id)] : [])] : []);
  const fronts = byRole("front");
  // Colors are handed out stage left first, the same way the export does it.
  const stageIndex = (list: { pos?: { x: number } }[], i: number) =>
    [...list.keys()].sort((a, b) => (list[b]!.pos?.x ?? 0) - (list[a]!.pos?.x ?? 0)).indexOf(i);
  const sparkleOn = new Set(section.effects.sparkle ? effectTargets(section, "sparkle", rig) : []);
  const twinkles = (id: number) => sparkleOn.has(id);
  /** A light's own settings for this section (they win over everything else). */
  const strobeOnly = strobeOnlyLights(section, rig);
  const ownOf = (id: number) => {
    if (strobeOnly.has(id)) return { color: DARK_LENS, level: lightSetting(section, id)?.level, off: false };
    const l = lightSetting(section, id);
    const rgb = l?.color !== undefined ? colorById(l.color).rgb : undefined;
    return { color: rgb ? `rgb(${rgb.join(",")})` : undefined, level: l?.level, off: !!l?.off };
  };
  const DARK_LENS = "#2c2832";
  const WARM = "#ffd9a8";
  // What a Focus lights its lights with: warm white at full unless the section (or a focus event) picks.
  const SPOT = section.focusColor ? css(section.focusColor) : WARM;
  const spotLevel = focusLookOf(section).level;

  /** A fill that steps through a kind of light's colors at its rate. */
  const series = (job: ColorJob, at: (k: number) => string) => {
    const every = rateOf(job);
    const n = every > 0 ? stepsFor(section, view.ids, [job]) : 0;
    const values = n > 1 ? Array.from({ length: n }, (_, k) => at(k)) : [at(0)];
    const changes = animate && values.some((v) => v !== values[0]);
    return {
      fill: values[0]!,
      anim: changes ? <animate attributeName="fill" values={[...values, values[0]].join(";")} dur={`${every * values.length}s`} calcMode={section.colorFade ? "linear" : "discrete"} repeatCount="indefinite" /> : null,
    };
  };

  const family = FAMILY[pattern.id] ?? "random";
  // The pattern's pace: its own speed, or the one its energy sets (as in the export).
  const pSpeed = patternSpeedOf(section);
  const cycle = Math.max(0.6, (beat * 4) / pSpeed);
  const barW = 8;
  const topY = 52;
  const cellH = 10.5;
  const focusSet = new Set(section.focus === "all" ? [] : focusLights({ fixtures: rig.fixtures.filter((f) => f.role !== "ignore") }, section.focus));
  const focusing = focusSet.size > 0;
  const layout = colorLayoutOf(section);
  /** Same rules as the export: each kind of light spreads its own colors, moved on at each color step. */
  const colorAt = (job: ColorJob, k: number, step: number, offset: number) => (jobPalette(layout[job], view.ids) === "white" ? WARM : css(jobColorAt(section, layout, view.ids, job, k, step, offset)));
  const colorFor = (job: ColorJob, k: number, offset: number) => colorAt(job, k, 0, offset);
  const fillJob = (job: ColorJob, k: number, offset: number) => series(job, (step) => colorAt(job, k, step, offset));
  /** The color a light's look gives it at the start (for a strobe in the look's colors). */
  const lookFillOf = (id: number): string => {
    const f = rig.fixtures.find((x) => x.fixtureId === id);
    const own = lightSetting(section, id)?.color;
    if (own !== undefined) return `rgb(${colorById(own).rgb.join(",")})`;
    if (!f || f.role === "ignore") return WARM;
    const list = f.role === "backdrop" ? byRole("backdrop") : byRole(f.role);
    const k = Math.max(0, list.indexOf(f));
    return f.role === "backdrop" ? barColor(k, 0) : colorFor(f.role as ColorJob, stageIndex(list, k), f.role === "mover" ? 1 : 0);
  };
  // The backdrop's colors: the pattern runs in the second over the others, or
  // in the one color when there's only one (as in the export).
  const bset = (() => {
    const set = jobPalette(layout.backdrop, view.ids);
    return set === "white" ? [WARM] : set.map(css);
  })();
  const bpal = (step: number) => {
    const r = switchesColors(section, "backdrop") ? step : 0;
    return bset.map((_, i) => bset[(i + r) % bset.length]!);
  };
  const bMain = (step: number) => bpal(step)[0]!;
  const bAccent = (step: number) => bpal(step)[1] ?? bpal(step)[0]!;
  const bUnder = (step: number) => {
    const p = bpal(step);
    return p.length > 2 ? p.filter((_, j) => j !== 1) : [p[0]!];
  };
  const barColor = (i: number, step: number) => (pattern.id === "solid" ? bpal(step)[i % bset.length]! : bUnder(step)[i % bUnder(step).length]!);
  const main = bMain(0);
  const accent = bAccent(0);
  /** Rain and snow are lightened towards white, as in the export. */
  const whiten = (c: string) => (pattern.whiten ? `color-mix(in srgb, ${c} ${Math.round((1 - pattern.whiten) * 100)}%, white)` : c);
  // Rain: streaks run down each bar, each bar at its own moment.
  const stepT = ((pattern.stepMs ?? 90) / 1000) / pSpeed;
  const rainDur = Math.max(0.6, stepT * cells * 2.2);
  const patternOn = new Set(patternTargets(section, rig));

  // ---- moving heads: where each points, over one cycle of its movement
  /**
   * For each head: its color, level, cycle timing, and, once it's calibrated
   * on the Stage page, the beam's real direction at rest and around its
   * movement (sampled from the same EFX shape the export writes).
   */
  const SAMPLES = 24;
  const headInfo = movers.map((f, i) => {
    const moverFocused = focusSet.has(f.fixtureId);
    const o = ownOf(f.fixtureId);
    const c = moverFocused ? { fill: SPOT, anim: null } : o.color ? { fill: o.color, anim: null } : fillJob("mover", stageIndex(movers, i), 1);
    const moverLevel = o.off ? 0 : moverFocused ? spotLevel : (o.level ?? lv.mover.level) * (focusing ? FOCUS_DIM : 1);
    const dur = movement.bars ? moverTiming(section, movement, rig).beats * beat : 0;
    const shaped = moverShapeAt(section.moverShape, movement, aimOf(section, rig, f), f);
    const fan = section.moverSpread === "offset" && section.moverShape?.fan ? section.moverShape.fan : 0;
    const phase = section.moverSpread === "together" ? 0 : fan ? -((stageIndex(movers, i) * fan) % 360) / 360 * dur : -(stageIndex(movers, i) * dur) / Math.max(2, movers.length);
    const cal = calibrationOf(f);
    const rest = movement.id === "static" ? aimOf(section, rig, f) : { pan: shaped.x, tilt: shaped.y };
    const restDir = cal ? beamDirection(cal, rest.pan, rest.tilt) : undefined;
    // Around the shape: QLC+'s point, turned by the shape's rotation, scaled by width and height.
    const rot = (shaped.rotation * Math.PI) / 180;
    const path =
      cal && movement.algorithm && dur > 0
        ? Array.from({ length: SAMPLES + 1 }, (_, k) => {
            const t = ((f.reverse ? -1 : 1) * (k / SAMPLES)) * Math.PI * 2;
            const [px, py] = efxPoint(movement.algorithm!, t);
            const rx = px * Math.cos(rot) - py * Math.sin(rot);
            const ry = px * Math.sin(rot) + py * Math.cos(rot);
            return beamDirection(cal, shaped.x + rx * shaped.width, shaped.y + ry * shaped.height);
          })
        : undefined;
    return { f, i, o, c, moverLevel, dur, phase, shaped, cal, restDir, path, moverFocused };
  });
  const uncalibrated = headInfo.filter((h) => !h.cal).length;

  // ---- stage geometry (audience view, gentle perspective)
  const BACK = 168; // where the back wall meets the floor
  const HANG_Y = 22; // where lights hung from the truss are clamped
  const LIP = 236; // front edge of the stage
  const depthOf = (y: number) => Math.max(0, Math.min(1, y));
  const floorY = (d: number) => BACK + d * (LIP - BACK);
  const xAt = (px: number, d: number) => {
    const left = 50 * (1 - d);
    return left + (0.07 + 0.86 * px) * (W - 2 * left);
  };
  const scaleAt = (d: number) => 0.85 + 0.3 * d;
  const ids = useId().replace(/[^a-zA-Z0-9]/g, "");
  const u = (name: string) => `pv${ids}-${name}`;
  const url = (name: string) => `url(#${u(name)})`;
  // Soft edges and glows: each blurred shape gets its own filter, whose region is the
  // shape plus three standard deviations (as far as a blur visibly reaches). A shared
  // filter needs a region generous enough for the smallest shape, so it blurred mostly
  // empty space; on a Retina laptop that alone made the preview, and so the whole page,
  // drop to about 20 frames a second.
  const blurDefs: ReactElement[] = [];
  const blur = (sd: number, x0: number, y0: number, x1: number, y1: number) => {
    const id = u(`b${blurDefs.length}`);
    const pad = sd * 3;
    blurDefs.push(
      <filter key={id} id={id} filterUnits="userSpaceOnUse" x={x0 - pad} y={y0 - pad} width={x1 - x0 + 2 * pad} height={y1 - y0 + 2 * pad}>
        <feGaussianBlur stdDeviation={sd} />
      </filter>,
    );
    return `url(#${id})`;
  };
  const soft = (cx: number, cy: number, rx: number, ry: number) => blur(6, cx - rx, cy - ry, cx + rx, cy + ry);
  // A light's halo: the shape, grown to where a blur would reach and faded out to its
  // edge by a soft mask. It looks like a blurred shape, but a wide blur is costly at full
  // screen (its cost grows with the pixels it covers), and at full screen on a Retina
  // display the halos alone held the preview to about 20 frames a second, so stops and
  // changes showed late. A mask is a cheap multiply, whatever the size.
  const glowDefs: ReactElement[] = [];
  const glow = (rx: number, ry: number) => {
    const pad = 16 * 2.5;
    const R = Math.sqrt((rx + pad) * (ry + pad));
    const e = Math.sqrt(rx * ry) / R; // where the shape's own edge falls, from the center (0) to the halo's edge (1)
    // A blur spreads a thin shape out, so its middle is dimmer than the shape was.
    const peak = erf(rx / (16 * Math.SQRT2)) * erf(ry / (16 * Math.SQRT2));
    const id = u(`g${glowDefs.length}`);
    glowDefs.push(
      <radialGradient key={`${id}r`} id={`${id}r`}>
        <stop offset="0" stopColor="#fff" stopOpacity={peak} />
        <stop offset={e * 0.55} stopColor="#fff" stopOpacity={0.92 * peak} />
        <stop offset={e} stopColor="#fff" stopOpacity={0.5 * peak} />
        <stop offset={e + (1 - e) * 0.45} stopColor="#fff" stopOpacity={0.14 * peak} />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </radialGradient>,
      <mask key={id} id={id} maskContentUnits="objectBoundingBox" x="0" y="0" width="1" height="1">
        <rect width="1" height="1" fill={`url(#${id}r)`} />
      </mask>,
    );
    return { rx: rx + pad, ry: ry + pad, mask: `url(#${id})` };
  };

  if (viewMode === "above") {
    // ---- the view from above: every light where it sits, and where the heads point.
    const all = rig.fixtures.filter((f) => f.pos && f.role !== "ignore");
    // Leave the top clear for the preview's own buttons, and the bottom for the labels.
    const L = 54, R = W - 54, T = 56, B = H - 40;
    const sx = (x: number) => L + x * (R - L);
    const sy = (y: number) => T + Math.max(0, Math.min(1.08, y)) * (B - T);
    const label = all.length <= 32;
    const shortName = (name: string, id: number) => /\[(\d+)\]/.exec(name)?.[1] ?? String(id + 1);
    const reachPx = 120;
    /** The beam's footprint from above: a wedge from the head, as long as it leans. */
    const wedge = (x0: number, y0: number, d: { x: number; z: number }, spread: number) => {
      const tx = x0 + d.x * reachPx;
      const ty = y0 + d.z * reachPx;
      const len = Math.hypot(tx - x0, ty - y0) || 1;
      const nx = -(ty - y0) / len, ny = (tx - x0) / len;
      const w = 4 + 14 * spread * (len / reachPx);
      return `${x0},${y0} ${(tx + nx * w).toFixed(1)},${(ty + ny * w).toFixed(1)} ${(tx - nx * w).toFixed(1)},${(ty - ny * w).toFixed(1)}`;
    };
    const spread = beam.zoom === undefined ? 1 : 0.45 + 1.3 * beam.zoom;
    return (
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className={compact ? "preview compact above" : "preview above"} role="img" aria-label={`${section.name} from above: where each light sits and where the moving heads point`}>
        <rect x="0" y="0" width={W} height={H} fill="#121015" />
        <rect x={L - 14} y={T - 14} width={R - L + 28} height={B - T + 22} rx="6" fill="#1b1820" stroke="#2c2832" />
        <line x1={L - 14} y1={T - 14} x2={R + 14} y2={T - 14} stroke="#4a4452" strokeWidth="3" />
        <text x={W / 2} y={T - 20} textAnchor="middle" className="pv-label">Backdrop</text>
        <text x={W / 2} y={H - 6} textAnchor="middle" className="pv-label">Audience</text>
        <text x={L - 22} y={(T + B) / 2} textAnchor="middle" className="pv-label" transform={`rotate(-90 ${L - 22} ${(T + B) / 2})`}>Stage right</text>
        <text x={R + 22} y={(T + B) / 2} textAnchor="middle" className="pv-label" transform={`rotate(90 ${R + 22} ${(T + B) / 2})`}>Stage left</text>
        {/* Moving heads' beams first, so every light's glyph sits on top. */}
        {headInfo.map((h) => {
          if (!h.cal || !h.restDir) return null;
          const x0 = sx(h.f.pos!.x), y0 = sy(h.f.pos!.y);
          const pts = (d: { x: number; z: number }) => wedge(x0, y0, d, spread);
          const pointsAnim =
            animate && h.path && h.dur > 0 ? <animate attributeName="points" values={h.path.map(pts).join(";")} dur={`${h.dur}s`} begin={`${h.phase}s`} repeatCount="indefinite" /> : null;
          return (
            <g key={`beam-${h.f.fixtureId}`}>
              <polygon points={pts(h.restDir)} fill={h.c.fill} opacity={h.o.off ? 0 : 0.18 + 0.5 * h.moverLevel} style={{ mixBlendMode: "screen" }}>
                {h.c.anim}
                {pointsAnim}
              </polygon>
              {chaserOf(h.f.fixtureId).map(({ key, color, anim }) => (
                <g key={key} opacity="0">
                  {anim}
                  <polygon points={pts(h.restDir!)} fill={color} opacity="0.7">
                    {pointsAnim}
                  </polygon>
                </g>
              ))}
            </g>
          );
        })}
        {all.map((f) => {
          const x = sx(f.pos!.x), y = sy(f.pos!.y);
          const o = ownOf(f.fixtureId);
          const list = f.role === "backdrop" ? backFx : f.role === "side" ? sides : f.role === "front" ? fronts : movers;
          const k = list.indexOf(f);
          const job = f.role as ColorJob;
          const c = focusSet.has(f.fixtureId) ? { fill: SPOT, anim: null } : o.color ? { fill: o.color, anim: null } : f.role === "backdrop" ? { fill: barColor(k, 0), anim: null } : fillJob(job, stageIndex(list, k), 1);
          const head = f.role === "mover" ? headInfo.find((h) => h.f === f) : undefined;
          const name = names?.get(f.fixtureId) ?? "";
          return (
            <g key={f.fixtureId}>
              <title>{`${name || `Fixture ${f.fixtureId}`}${head && !head.cal ? ": set where it faces on the Stage page to see where it points" : ""}`}</title>
              {f.role === "backdrop" ? (
                <rect x={x - (f.upright !== false ? 5 : 16)} y={y - 4} width={f.upright !== false ? 10 : 32} height="8" rx="2" fill={o.off ? DARK_LENS : c.fill}>
                  {c.anim}
                </rect>
              ) : (
                <circle cx={x} cy={y} r={f.role === "mover" ? 8 : 7} fill={o.off ? DARK_LENS : c.fill} stroke={head && !head.cal ? "#9a93a3" : "#0e0c11"} strokeWidth={head && !head.cal ? 1.4 : 1.5} strokeDasharray={head && !head.cal ? "2.5 2" : undefined}>
                  {c.anim}
                </circle>
              )}
              {chaserOf(f.fixtureId).map(({ key, color, anim }) => (
                <g key={key} opacity="0">
                  {anim}
                  {f.role === "backdrop" ? <rect x={x - 5} y={y - 4} width="10" height="8" rx="2" fill={color} /> : <circle cx={x} cy={y} r="8" fill={color} />}
                </g>
              ))}
              {head && !head.cal && (
                <text x={x} y={y + 3.5} textAnchor="middle" className="pv-q">?</text>
              )}
              {label && (
                <text x={x} y={y + (f.role === "backdrop" ? 15 : 19)} textAnchor="middle" className="pv-num">{shortName(name, f.fixtureId)}</text>
              )}
            </g>
          );
        })}
        {progress}
        {uncalibrated > 0 && (
          <text x={W / 2} y={H - 20} textAnchor="middle" className="pv-hint">{`${uncalibrated} moving ${uncalibrated === 1 ? "head isn't" : "heads aren't"} set up yet: see "Where it faces" on the Stage page`}</text>
        )}
      </svg>
    );
  }

  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className={compact ? "preview compact" : "preview"} role="img" aria-label={`Preview of ${section.name}`}>
      <defs>
        <linearGradient id={u("wall")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0e0c11" />
          <stop offset="1" stopColor="#1a171e" />
        </linearGradient>
        <linearGradient id={u("floor")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1c1920" />
          <stop offset="1" stopColor="#25212a" />
        </linearGradient>
        <radialGradient id={u("haze")} cx="50%" cy="35%" r="65%">
          {/* Haze only glows where light hits it: with every light off, there's none. */}
          {/* With only the focus lights on, the haze takes their warm white, not the look's color. */}
          <stop offset="0" stopColor={focusing && rig.fixtures.every((f) => focusSet.has(f.fixtureId) || lightSetting(section, f.fixtureId)?.off) ? SPOT : p0} stopOpacity={rig.fixtures.some((f) => !lightSetting(section, f.fixtureId)?.off) ? 0.16 * level : 0} />
          <stop offset="1" stopColor={p0} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={u("fade")} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={u("beam")} maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill={url("fade")} />
        </mask>
        {/* For lights hung from the truss: bright at the top, fading towards the floor. */}
        <linearGradient id={u("fadeDown")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.3" />
        </linearGradient>
        <mask id={u("beamDown")} maskContentUnits="objectBoundingBox">
          <rect width="1" height="1" fill={url("fadeDown")} />
        </mask>
      </defs>

      {/* Everything but the lightning: what a fade-in fades (a strike isn't faded on stage). */}
      <g className="look-body">
      {/* The room: back wall, truss, floor and the front of the stage */}
      <rect width={W} height={BACK} fill={url("wall")} />
      <rect width={W} height={H} fill={url("haze")}>
        {animate && rotating && <animate attributeName="opacity" values="1;0.75;1" dur={`${period || 2}s`} repeatCount="indefinite" />}
      </rect>
      <g stroke="#2b2731" strokeWidth="1" fill="none">
        <line x1="0" y1="10" x2={W} y2="10" />
        <line x1="0" y1="20" x2={W} y2="20" />
        <path d={Array.from({ length: 32 }, (_, k) => `M${k * 20} 10 L${k * 20 + 10} 20 L${k * 20 + 20} 10`).join(" ")} strokeWidth="0.7" />
      </g>
      <rect y={BACK} width={W} height={LIP - BACK} fill={url("floor")} />
      <g stroke="#fff" strokeOpacity="0.035" strokeWidth="1">
        {Array.from({ length: 9 }, (_, k) => (
          <line key={k} x1={50 + (k * (W - 100)) / 8} y1={BACK} x2={(k * W) / 8} y2={LIP} />
        ))}
      </g>
      <line x1="0" y1={BACK} x2={W} y2={BACK} stroke="#2e2a33" strokeWidth="1" />
      <rect y={LIP} width={W} height={H - LIP} fill="#0b0a0d" />
      <line x1="0" y1={LIP + 0.5} x2={W} y2={LIP + 0.5} stroke="#3a3540" strokeWidth="1" />
      {/* Seen from the audience, so stage right is on the left. */}
      <text x="10" y={LIP + 10.5} fontSize="8.5" fill="#6f6875" letterSpacing="0.04em">
        STAGE RIGHT
      </text>
      <text x={W - 10} y={LIP + 10.5} fontSize="8.5" fill="#6f6875" letterSpacing="0.04em" textAnchor="end">
        STAGE LEFT
      </text>

      {/* Side and floor lights: soft washes up onto the wall */}
      {sides.map((f, i) => {
        const d = depthOf(f.pos!.y);
        const fx = xAt(f.pos!.x, d);
        const fy = floorY(d);
        const sc = scaleAt(d);
        const focused = focusSet.has(f.fixtureId);
        const o = ownOf(f.fixtureId);
        // The same rules as the export: the spotlight goes warm white at full,
        // everything else runs at half its level, and only "Off" wins over Focus.
        const color = focused ? SPOT : (o.color ?? colorFor("side", stageIndex(sides, i), 0));
        const steady = focused || !!o.color;
        const dir = fx < W / 2 ? 1 : -1;
        const tx = fx + dir * Math.min(110, Math.abs(W / 2 - fx) * 0.5 + 30);
        const c = fillJob("side", stageIndex(sides, i), 0);
        const paint = o.off ? DARK_LENS : steady ? color : c.fill;
        const anim = steady || o.off ? null : c.anim;
        const sideLevel = o.off ? 0 : focused ? spotLevel : (o.level ?? lv.side.level) * (focusing ? FOCUS_DIM : 1);
        // The pattern, when it runs on this light (rigs without a backdrop). (Beat pulse is a layer of its own, on the lights chosen for it.)
        const onPattern = !!pattern.algorithm && family !== "solid" && patternOn.has(f.fixtureId);
        // A side-to-side swap (from the mood): each side bright in turn, the other at about a third.
        const swapSec = view.mood.side === "swapBeat" ? beat : view.mood.side === "swapBar" ? beat * section.beatsPerBar : 0;
        const swapping = animate && swapSec > 0 && !focusing && !focused && f.side !== "C" && !o.off;
        const swap = swapping ? (
          <animate attributeName="opacity" values={f.side === "SL" ? "1;0.35" : "0.35;1"} keyTimes="0;0.5" calcMode="discrete" dur={`${2 * swapSec}s`} repeatCount="indefinite" />
        ) : null;
        const pulse =
          animate && onPattern ? (
            <animate attributeName="opacity" values="0.35;1;0.35" dur={`${cycle}s`} begin={`${-rnd(f.fixtureId * 7) * cycle}s`} repeatCount="indefinite" />
          ) : null;
        if (mountOf(f) === "truss") {
          // Hung from the truss: a cone down onto the stage and a pool where it lands.
          const hy = HANG_Y;
          return (
            <g key={f.fixtureId}>
              {swap}
              <g opacity={o.off ? 0 : 0.2 + 0.8 * sideLevel}>
                {pulse}
                <path d={`M${fx - 4} ${hy + 8} L${fx - 36 * sc} ${fy} L${fx + 36 * sc} ${fy} L${fx + 4} ${hy + 8} Z`} fill={paint} opacity="0.32" mask={url("beamDown")} filter={blur(6, fx - 36 * sc, hy + 8, fx + 36 * sc, fy)}>
                  {anim}
                </path>
                <ellipse cx={fx} cy={fy + 2} rx={42 * sc} ry={8 * sc} fill={paint} opacity="0.6" filter={soft(fx, fy + 2, 42 * sc, 8 * sc)}>
                  {anim}
                </ellipse>
              </g>
              <g transform={`translate(${fx} ${hy})`}>
                <path d="M0 -3 V0" stroke="#3d3844" strokeWidth="2" />
                <path d="M-5.5 0 L5.5 0 L7 7 L-7 7 Z" fill="#26222b" stroke="#3d3844" strokeWidth="0.6" />
                <ellipse cx="0" cy="7" rx="5.5" ry="1.8" fill={paint}>
                  {anim}
                </ellipse>
              </g>
              {twinkles(f.fixtureId) && animate && (
                <circle cx={fx} cy={hy + 7} r="6" fill="#fff" opacity="0">
                  <animate attributeName="opacity" values="0;0.9;0" keyTimes="0;0.1;1" dur={`${0.7 + rnd(f.fixtureId) * 0.9}s`} repeatCount="indefinite" />
                </circle>
              )}
            </g>
          );
        }
        return (
          <g key={f.fixtureId}>
            {swap}
            <g opacity={o.off ? 0 : 0.2 + 0.8 * sideLevel}>
              {pulse}
              <ellipse cx={tx} cy={BACK - 60} {...glow(80, 55)} fill={paint} opacity="0.35">
                {anim}
              </ellipse>
              <path d={`M${fx - 4 * sc} ${fy - 6 * sc} L${tx - 85} 30 L${tx + 85} 30 L${fx + 4 * sc} ${fy - 6 * sc} Z`} fill={paint} opacity="0.42" mask={url("beam")} filter={blur(6, Math.min(fx - 4 * sc, tx - 85), 30, Math.max(fx + 4 * sc, tx + 85), fy - 6 * sc)}>
                {anim}
              </path>
              <ellipse cx={fx} cy={fy + 1} rx={28 * sc} ry={6 * sc} fill={paint} opacity="0.45" filter={soft(fx, fy + 1, 28 * sc, 6 * sc)}>
                {anim}
              </ellipse>
            </g>
            <g transform={`translate(${fx} ${fy}) scale(${sc})`}>
              <path d="M-7 0 L-5.5 -7 L5.5 -7 L7 0 Z" fill="#26222b" stroke="#3d3844" strokeWidth="0.6" />
              <ellipse cx="0" cy="-7" rx="5.5" ry="1.8" fill={paint}>
                {anim}
              </ellipse>
            </g>
            {twinkles(f.fixtureId) && animate && (
              <circle cx={fx} cy={fy - 7 * sc} r="6" fill="#fff" opacity="0">
                <animate attributeName="opacity" values="0;0.9;0" keyTimes="0;0.1;1" dur={`${0.7 + rnd(f.fixtureId) * 0.9}s`} repeatCount="indefinite" />
              </circle>
            )}
          </g>
        );
      })}

      {/* Front lights: a broad wash over the front of the stage */}
      {fronts.map((f, i) => {
        const fx = xAt(f.pos!.x, 1);
        const focused = focusSet.has(f.fixtureId);
        const o = ownOf(f.fixtureId);
        const color = focused ? SPOT : (o.color ?? colorFor("front", stageIndex(fronts, i), 0));
        const frontLevel = o.off ? 0 : focused ? spotLevel : (o.level ?? lv.front.level) * (focusing ? FOCUS_DIM : 1);
        return (
          <g key={f.fixtureId}>
            {!o.off && <ellipse cx={fx} cy={LIP - 14} {...glow(110, 18)} fill={color} opacity={0.06 + 0.3 * frontLevel} />}
            <rect x={fx - 7} y={LIP + 3} width="14" height="7" rx="2" fill="#26222b" stroke="#3d3844" strokeWidth="0.6" />
            <rect x={fx - 4.5} y={LIP + 3} width="9" height="1.6" rx="0.8" fill={o.off ? DARK_LENS : color} />
          </g>
        );
      })}

      {/* Backdrop bars, with the glow they throw on the wall and floor */}
      <g>
        {bars.map((bar, i) => {
          const x = xAt(bar.x, 0) - barW / 2;
          const k = backFx.length ? stageIndex(backFx, i) : i;
          const runsPattern = !!pattern.algorithm && patternOn.has(bar.id);
          const o = ownOf(bar.id);
          const base = o.color ? { fill: o.color, anim: null } : series("backdrop", (step) => barColor(k, step));
          const backLevel = o.off ? 0 : (o.level ?? lv.backdrop.level);
          const floorLevel = o.off ? 0.04 : runsPattern ? Math.max(0.12, pattern.floor) * vis(backLevel) : vis(backLevel);
          // A bar lying flat is drawn turned on its side: along the truss when
          // it's hung, along the foot of the wall when it's on the floor.
          const midY = topY + (cells * cellH) / 2;
          const flat = bar.upright ? undefined : `translate(0 ${(bar.hung ? HANG_Y + 12 : BACK - 10) - midY}) rotate(90 ${x + barW / 2} ${midY})`;
          return (
            <g key={i} transform={flat}>
              <ellipse cx={x + barW / 2} cy={topY + (cells * cellH) / 2} {...glow(34, 62)} fill={base.fill} opacity={0.32 * floorLevel}>
                {base.anim}
              </ellipse>
              <ellipse cx={x + barW / 2} cy={BACK + 4} rx="20" ry="4" fill={base.fill} opacity={0.4 * floorLevel} filter={soft(x + barW / 2, BACK + 4, 20, 4)}>
                {base.anim}
              </ellipse>
              <rect x={x - 1.5} y={topY - 1.5} width={barW + 3} height={cells * cellH + 3} rx="2" fill="#141217" stroke="#34303a" strokeWidth="0.6" />
              {bar.upright && <rect x={x + barW / 2 - 4} y={topY + cells * cellH + 1.5} width="8" height={BACK - topY - cells * cellH - 1.5} fill="#141217" />}
              {Array.from({ length: cells }, (_, c) => {
                const y = topY + c * cellH;
                const over = family === "rain" ? { fill: whiten(pattern.floor > 0 ? accent : main), anim: null } : series("backdrop", (step) => (pattern.colors === 2 && c % 2 ? bMain(step) : bAccent(step)));
                let begin = 0;
                const phase = rnd(i * 17 + 3) * rainDur;
                if (family === "wave") begin = (Math.abs(c - (cells - 1) / 2) / cells) * cycle;
                else if (family === "vertical") begin = (c / cells) * cycle;
                else if (family === "random") begin = rnd(i * 31 + c * 7) * cycle;
                else if (family === "rain") begin = (((phase - c * stepT) % rainDur) + rainDur) % rainDur;
                const peak = vis(backLevel);
                const showOver = family !== "solid" && runsPattern;
                return (
                  <g key={c}>
                    <rect x={x} y={y + 0.6} width={barW} height={cellH - 1.2} rx="1" fill={base.fill} opacity={floorLevel}>
                      {base.anim}
                    </rect>
                    {showOver && (
                      <rect x={x} y={y + 0.6} width={barW} height={cellH - 1.2} rx="1" fill={pattern.id === "rainbow" ? `hsl(${(c * 40 + i * 25) % 360} 90% 55%)` : over.fill} opacity={animate ? 0 : 0.6 * vis(backLevel)}>
                        {pattern.id !== "rainbow" && over.anim}
                        {animate && (
                          <animate
                            attributeName="opacity"
                            values={family === "strobe" ? `0;${peak};0;0` : family === "rain" ? `${peak};${peak * 0.35};0;0` : `0;${peak};0`}
                            keyTimes={family === "strobe" ? "0;0.05;0.15;1" : family === "rain" ? "0;0.12;0.3;1" : "0;0.35;1"}
                            dur={`${family === "strobe" ? beat / pSpeed : family === "rain" ? rainDur : cycle}s`}
                            begin={`${-begin}s`}
                            repeatCount="indefinite"
                          />
                        )}
                      </rect>
                    )}
                    {twinkles(bar.id) && animate && (
                      <rect x={x} y={y + 0.6} width={barW} height={cellH - 1.2} rx="1" fill="#fff" opacity="0">
                        <animate attributeName="opacity" values="0;0.9;0" keyTimes="0;0.1;1" dur={`${0.9 + rnd(i * 13 + c) * 1.6}s`} begin={`${-rnd(i * 5 + c * 11) * 2}s`} repeatCount="indefinite" />
                      </rect>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>

      {/* Moving heads: crisp beams that follow the chosen movement */}
      {movers.map((f, i) => {
        const d = depthOf(f.pos!.y);
        const fx = xAt(f.pos!.x, d);
        const fy = floorY(d);
        const sc = scaleAt(d);
        const hy = fy - 12 * sc;
        const moverFocused = focusSet.has(f.fixtureId);
        const o = ownOf(f.fixtureId);
        const c = moverFocused ? { fill: SPOT, anim: null } : o.color ? { fill: o.color, anim: null } : fillJob("mover", stageIndex(movers, i), 1);
        const moverLevel = o.off ? 0 : moverFocused ? spotLevel : (o.level ?? lv.mover.level) * (focusing ? FOCUS_DIM : 1);
        // The same cycle as the export: slowed down when the heads couldn't keep up.
        const dur = movement.bars ? moverTiming(section, movement, rig).beats * beat : 0;
        // A head turned to face the back mirrors one facing the audience for the
        // same pan and tilt, so its sweep (and its lean) runs the other way.
        const mirror = (f.reverse ? -1 : 1) * (f.facesBack ? -1 : 1);
        // The shape's size scales the swing, as width does in the export.
        const shaped = moverShapeAt(section.moverShape, movement, aimOf(section, rig, f), f);
        const sizeScale = movement.width ? Math.min(2.4, shaped.width / (movement.width * (DEFAULT_PAN_RANGE / (f.panRange ?? DEFAULT_PAN_RANGE)))) : 1;
        // A head pointing straight up (tilt near 128) only turns its beam round
        // its own axis when it pans, so the movement shrinks to a small wobble,
        // as it does on the real rig. The further it tilts, the wider it reads.
        const tiltAway = Math.min(1, Math.max(0.12, Math.abs(shaped.y - 128) / 64));
        const swing = (movement.id === "sweep" ? 32 : movement.id === "ballyhoo" ? 40 : movement.id === "static" ? 0 : 24) * sizeScale * tiltAway;
        const values =
          movement.id === "figure8" || movement.id === "ballyhoo"
            ? `${-swing * mirror};${swing * mirror};${-swing * mirror * 0.4};${swing * mirror * 0.4};${-swing * mirror}`
            : `${-swing * mirror};${swing * mirror};${-swing * mirror}`;
        // Match the export: "Together" moves every head as one; the other spreads
        // stagger the heads across the shape, stage left first.
        const fan = section.moverSpread === "offset" && section.moverShape?.fan ? section.moverShape.fan : 0;
        const phase = section.moverSpread === "together" ? 0 : fan ? -((stageIndex(movers, i) * fan) % 360) / 360 * dur : -(stageIndex(movers, i) * dur) / Math.max(2, movers.length);
        // Where the head points at rest (its section position or home). Only a
        // sketch: pan swings the beam left or right, and tilt away from the
        // middle shortens it, as if leaning towards or away from the audience.
        // Pan below the middle swings a head that faces the audience towards
        // stage left (checked against a real pair: pan 42, tilt 70 on both, one
        // turned to face the back, makes an X). A head facing the back mirrors it.
        const home = movement.id === "static" ? aimOf(section, rig, f) : { pan: shaped.x, tilt: shaped.y };
        // Calibrated on the Stage page: the beam's real direction, seen from the
        // audience (sideways and up; a beam aimed at you looks short).
        const hi = headInfo[i]!;
        const toLean = (d: { x: number; up: number }) => (Math.atan2(d.x, mountOf(f) === "truss" ? -d.up : d.up) * 180) / Math.PI;
        const lean = hi.restDir ? toLean(hi.restDir) : Math.max(-70, Math.min(70, ((128 - home.pan) / 128) * 70)) * (f.facesBack ? -1 : 1);
        const reach = hi.restDir ? Math.max(0.15, Math.hypot(hi.restDir.x, hi.restDir.up)) : 1 - 0.45 * Math.min(1, Math.abs(home.tilt - 128) / 128);
        const swingValues = hi.path && hi.restDir ? hi.path.map((d) => (toLean(d) - lean).toFixed(2)) : values.split(";");
        const rotateAnim = (cx: number, cy: number) =>
          animate && dur > 0 && <animateTransform attributeName="transform" type="rotate" values={swingValues.map((v) => `${Number(v) * (mountOf(f) === "truss" && hi.restDir ? -1 : 1)} ${cx} ${cy}`).join(";")} dur={`${dur}s`} begin={`${phase}s`} repeatCount="indefinite" additive="sum" />;
        // A chaser step that points this head somewhere: the beam swings there for the step
        // (gliding over its fade in) and back to the section's position after, as in the show.
        // Only while the head is still: a movement keeps setting where it points.
        const leanFor = (pt: { pan: number; tilt: number }) =>
          hi.cal ? toLean(beamDirection(hi.cal, pt.pan, pt.tilt)) : Math.max(-70, Math.min(70, ((128 - pt.pan) / 128) * 70)) * (f.facesBack ? -1 : 1);
        const aimAnims = (cx: number, cy: number) => {
          if (!animate || movement.id !== "static") return null;
          const sign = mountOf(f) === "truss" ? -1 : 1;
          return (section.sequences ?? []).flatMap((use, u) => {
            if (use.off) return [];
            const q = sequences.find((x) => x.id === use.id);
            if (!q || !q.steps.some((st) => st.aim && st.lights.includes(f.fixtureId))) return [];
            const order = q.order === "bounce" && q.steps.length > 2 ? [...q.steps, ...q.steps.slice(1, -1).reverse()] : q.steps;
            const sec = (v: number) => toMs(v, q.units, section.bpm) / 1000;
            const total = order.reduce((t, st) => t + sec(st.fadeIn) + sec(st.hold), 0);
            if (total <= 0) return [];
            const pts: [number, number][] = [[0, 0]];
            let t = 0;
            let prev = 0;
            for (const st of order) {
              const fi = sec(st.fadeIn);
              const h = sec(st.hold);
              const to = st.aim && st.lights.includes(f.fixtureId) ? sign * (leanFor(aimOf({ aim: st.aim === "home" ? undefined : st.aim }, rig, f)) - lean) : 0;
              pts.push([t, prev], [t + Math.max(0.001, fi), to], [t + fi + h, to]);
              prev = to;
              t += fi + h;
            }
            const end = Math.max(total, pts[pts.length - 1]![0]);
            const clean = pts.map(([x, v], k) => [Math.min(end, Math.max(x, k ? pts[k - 1]![0] : 0)), v] as [number, number]);
            return [
              <animateTransform
                key={`aim-${u}`}
                attributeName="transform"
                type="rotate"
                additive="sum"
                values={clean.map(([, v]) => `${v.toFixed(2)} ${cx} ${cy}`).join(";")}
                keyTimes={clean.map(([x]) => (x / end).toFixed(5)).join(";")}
                dur={`${end}s`}
                begin={`${skipDelay ? 0 : use.delay}s`}
                repeatCount={q.order === "once" ? 1 : "indefinite"}
              />,
            ];
          });
        };
        // Zoom widens or narrows the beam; a strobe flickers it.
        const spread = beam.zoom === undefined ? 1 : 0.45 + 1.3 * beam.zoom;
        const flicker =
          animate && beam.strobe ? (
            <animate attributeName="opacity" values="1;0.04;0.04" keyTimes="0;0.3;1" dur={`${beam.strobe === "fast" ? 0.09 : beam.strobe === "medium" ? 0.22 : 0.5}s`} repeatCount="indefinite" />
          ) : null;
        if (mountOf(f) === "truss") {
          // Hung upside down: the beam points down at the stage and sweeps across it.
          const top = HANG_Y;
          const hh = top + 14 * sc;
          const len = fy - hh + 6;
          return (
            <g key={f.fixtureId}>
              <g transform={`rotate(${-lean} ${fx} ${hh})`}>
                {flicker}
                <path d={`M${fx - 2.5} ${hh} L${fx - 15 * spread} ${hh + len * reach} L${fx + 15 * spread} ${hh + len * reach} L${fx + 2.5} ${hh} Z`} fill={c.fill} opacity={o.off ? 0 : 0.2 + 0.75 * moverLevel} mask={url("beamDown")}>
                  {c.anim}
                </path>
                {chaserOf(f.fixtureId).map(({ key, color, anim }) => (
                  <g key={key} opacity="0">
                    {anim}
                    <path d={`M${fx - 2.5} ${hh} L${fx - 15 * spread} ${hh + len * reach} L${fx + 15 * spread} ${hh + len * reach} L${fx + 2.5} ${hh} Z`} fill={color} mask={url("beamDown")} />
                  </g>
                ))}
                <ellipse cx={fx} cy={hh + len * reach} rx={18 * sc * spread} ry={5 * sc} fill={c.fill} opacity={o.off ? 0 : 0.5 * vis(moverLevel)} filter={soft(fx, hh + len * reach, 18 * sc * spread, 5 * sc)}>
                  {c.anim}
                </ellipse>
                {rotateAnim(fx, hh)}
                {aimAnims(fx, hh)}
              </g>
              <g transform={`translate(${fx} ${top}) scale(${sc})`}>
                <rect x="-9" y="0" width="18" height="4" rx="1" fill="#26222b" stroke="#3d3844" strokeWidth="0.6" />
                <path d="M-7 4 L-7 14 M7 4 L7 14" stroke="#3d3844" strokeWidth="2" strokeLinecap="round" />
                <circle cx="0" cy="14" r="5.5" fill="#2c2832" stroke="#3d3844" strokeWidth="0.6" />
                <circle cx="0" cy="14" r="2.8" fill={o.off ? DARK_LENS : c.fill}>
                  {c.anim}
                </circle>
              </g>
            </g>
          );
        }
        return (
          <g key={f.fixtureId}>
            <ellipse cx={fx} cy={fy + 1} rx={18 * sc} ry={4 * sc} fill={c.fill} opacity={o.off ? 0 : 0.35 * vis(moverLevel)} filter={soft(fx, fy + 1, 18 * sc, 4 * sc)}>
              {c.anim}
            </ellipse>
            <g transform={`rotate(${lean} ${fx} ${hy})`}>
              {flicker}
              <path d={`M${fx - 2.5} ${hy} L${fx - 16 * spread} ${hy - 230 * reach} L${fx + 16 * spread} ${hy - 230 * reach} L${fx + 2.5} ${hy} Z`} fill={c.fill} opacity={o.off ? 0 : 0.2 + 0.75 * moverLevel} mask={url("beam")}>
                {c.anim}
              </path>
              {/* A chaser step colors the beam too, moving with the head. */}
              {chaserOf(f.fixtureId).map(({ key, color, anim }) => (
                <g key={key} opacity="0">
                  {anim}
                  <path d={`M${fx - 2.5} ${hy} L${fx - 16 * spread} ${hy - 230 * reach} L${fx + 16 * spread} ${hy - 230 * reach} L${fx + 2.5} ${hy} Z`} fill={color} mask={url("beam")} />
                </g>
              ))}
              {rotateAnim(fx, hy)}
              {aimAnims(fx, hy)}
            </g>
            <g transform={`translate(${fx} ${fy}) scale(${sc})`}>
              <rect x="-9" y="-4" width="18" height="4" rx="1" fill="#26222b" stroke="#3d3844" strokeWidth="0.6" />
              <path d="M-7 -4 L-7 -14 M7 -4 L7 -14" stroke="#3d3844" strokeWidth="2" strokeLinecap="round" />
              <circle cx="0" cy="-12" r="5.5" fill="#2c2832" stroke="#3d3844" strokeWidth="0.6" />
              <circle cx="0" cy="-12" r="2.8" fill={o.off ? DARK_LENS : c.fill}>
                {c.anim}
              </circle>
            </g>
          </g>
        );
      })}

      {/* Chasers: each step lights its lights, on top of the look */}
      {animate &&
        [...chaserLights, ...[...strobing].map((id) => ({ id, layers: [strobeLayer(id)] })), ...[...pulsing].map((id) => ({ id, layers: [pulseLayer(id)] }))].map(({ id, layers }) => {
          const f = rig.fixtures.find((x) => x.fixtureId === id);
          // Moving heads draw theirs in their beams.
          if (!f?.pos || f.role === "ignore" || (f.role === "mover" && pulsing.has(id) && layers.some((l) => l.key === `pulse-${id}`))) return null;
          return layers.map(({ color, anim, key }) => {
            if (f.role === "backdrop") {
              const x = xAt(f.pos!.x, 0) - barW / 2;
              return (
                <g key={key} opacity="0" pointerEvents="none">
                  {anim}
                  <ellipse cx={x + barW / 2} cy={topY + (cells * cellH) / 2} {...glow(44, 80)} fill={color} opacity="0.55" />
                  <rect x={x - 0.5} y={topY} width={barW + 1} height={cells * cellH} rx="1.5" fill={color} />
                </g>
              );
            }
            const d = f.role === "front" ? 1 : depthOf(f.pos!.y);
            const cx = xAt(f.pos!.x, d);
            const cy = f.role === "front" ? LIP - 6 : mountOf(f) === "truss" ? HANG_Y + 10 : floorY(d) - 8;
            return (
              <g key={key} opacity="0" pointerEvents="none">
                {anim}
                <ellipse cx={cx} cy={cy} {...glow(46, 30)} fill={color} opacity="0.5" />
                <circle cx={cx} cy={cy} r="6" fill={color} />
              </g>
            );
          });
        })}

      </g>

      {/* Lightning: the same burst of strikes the show plays, once as the section starts
          (after its delay), and again each time a looping section comes round. */}
      {animate && section.effects.lightning && (
        <rect width={W} height={H} fill="#fff" opacity="0" pointerEvents="none" className="flash">
          <animate attributeName="opacity" begin={`${Math.max(0, section.effects.lightningDelaySec ?? 0)}s`} dur={`${lightningMs()}ms`} fill="remove" {...burstFrames()} />
        </rect>
      )}
      {/* Blinder: one white hit as the section starts, for a beat, then fading, as in the show. */}
      {animate && section.effects.blinder && (
        <rect width={W} height={H} fill="#fff" opacity="0" pointerEvents="none" className="flash">
          {(() => {
            const beat = 60 / section.bpm;
            const all = section.effects.blinderMs ? section.effects.blinderMs / 1000 : undefined;
            const hold = all ? Math.min(beat, all / 2) : beat;
            const dur = all ?? beat + 1.5;
            return <animate attributeName="opacity" begin={`${section.effects.blinderDelaySec ?? 0}s`} dur={`${dur}s`} fill="remove" values="0.8;0.8;0" keyTimes={`0;${(hold / dur).toFixed(4)};1`} />;
          })()}
        </rect>
      )}
      {progress}
      <defs>
        {blurDefs}
        {glowDefs}
      </defs>
    </svg>
  );
}

/** The error function (Abramowitz and Stegun 7.1.26, to about 1e-7): how much of a blur's spread a shape's half-width covers. */
function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496735) * t + 0.254829592) * t * Math.exp(-x * x);
  return x < 0 ? -y : y;
}

/** A section with every light off and nothing running: how a blackout looks on stage. */
function darkStage(s: Section, rig: Rig): Section {
  const lights: NonNullable<Section["lights"]> = {};
  for (const f of rig.fixtures) lights[String(f.fixtureId)] = { off: true };
  return { ...s, lights, effects: {}, sequences: [] };
}

/**
 * The lightning burst as an opacity animation over the stage: every light striking is
 * a bright flash, one light or the moving heads a fainter one, none is dark; a step
 * that fades in ramps up, and the last strike fades out, as in the show.
 */
function burstFrames(): { values: string; keyTimes: string } {
  const total = lightningMs();
  const level = (x: (typeof LIGHTNING_BURST)[number]) => (x.strike === "all" ? 0.85 : x.strike === "off" ? 0 : 0.4);
  const frames: [number, number][] = [[0, 0]];
  let t = 0;
  let prev = 0;
  for (const x of LIGHTNING_BURST) {
    // A snap is a jump: the same moment twice, at the old level and then the new.
    if (x.fadeIn) {
      t += x.fadeIn;
      frames.push([t, level(x)]);
    } else frames.push([t, prev], [t, level(x)]);
    t += x.hold;
    frames.push([t, level(x)]);
    prev = level(x);
  }
  frames.push([Math.min(total, t + 1500), 0], [total, 0]);
  return { values: frames.map(([, v]) => v).join(";"), keyTimes: frames.map(([ms]) => Math.min(1, ms / total).toFixed(5)).join(";") };
}
