// Stops inside a section: a moment of dark (or still, or a flash, or another
// look) with no cue of its own, then the section's look straight back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { childElements, copiedStops, entryFadeMs, fixtureKey, moodById, scaleToFit, sequenceMs, generateSong, getAttr, guessRig, INFINITE, matchProfiles, newSection, newStop, parseFixtureDef, parseWorkspace, sectionPhases, serializeWorkspace, focusLights, FOCUS_DIM, splitStops, isWhole, phaseLook, touchedLights, quickStart, resumeAt, toMs, lightLevels, STOP_FOCUS_DIM, stopLook, stopsOf, stopLabel, textOf, type FixtureDef, type Section } from "../src/core/index";
import { BAR_QXF, MOVER_QXF, PAR_QXF, WORKSPACE_QXW } from "./fixtures";

const intro = (stops: Section["stops"]): Section => ({ ...newSection("intro", 120), name: "Intro", bars: 4, beatsPerBar: 4, stops });

test("events sit inside the section, in order; where they overlap, the later one wins and the earlier carries on", () => {
  const s = intro([{ ...newStop(14, 4), id: "b" }, { ...newStop(6, 1), id: "a" }, { ...newStop(15, 2), id: "c" }]);
  // b (beat 14, 4 long) would run past the section's end (16 beats): it stops there. c overlaps it.
  assert.deepEqual(stopsOf(s).map((x) => [x.id, x.at, x.length]), [["a", 6, 1], ["b", 14, 2], ["c", 15, 1]]);
  // 120 BPM: a beat is 500 ms. Look 0–3 s, a 3–3.5 s, look, b 7–7.5 s, then c over b 7.5–8 s.
  assert.deepEqual(sectionPhases(s).map((p) => [p.startMs, p.endMs, p.stop?.id ?? null]), [[0, 3000, null], [3000, 3500, "a"], [3500, 7000, null], [7000, 7500, "b"], [7500, 8000, "c"]]);
  // A short event inside a long one: the long one carries on after it.
  const t = intro([{ ...newStop(4, 8), id: "long" }, { ...newStop(6, 1), id: "short" }]);
  assert.deepEqual(sectionPhases(t).map((p) => [p.startMs, p.endMs, p.stop?.id ?? null]), [[0, 2000, null], [2000, 3000, "long"], [3000, 3500, "short"], [3500, 6000, "long"], [6000, 8000, null]]);
});

test("each kind of stop has the look it says", () => {
  const verse = { ...newSection("verse", 120), id: "v", colors: ["violet"], mood: "dreamy" };
  const s = { ...intro([]), colors: ["red"], pattern: "waves", movement: "circle" };
  assert.equal(stopLook(s, { ...newStop(0), style: "blackout" }), undefined);
  const still = stopLook(s, { ...newStop(0), style: "freeze" })!;
  assert.deepEqual([still.colors, still.pattern, still.movement, still.colorChange], [["red"], "solid", "static", "hold"]);
  assert.deepEqual(stopLook(s, { ...newStop(0), style: "hit" })!.colors, ["white"]);
  assert.deepEqual(stopLook(s, { ...newStop(0), style: "look", look: { section: "v" } }, [verse])!.colors, ["violet"]);
  assert.equal(stopLook(s, { ...newStop(0), style: "look", look: { section: "gone" } }, [verse]), undefined);
});

test("the section's cue plays its look, the stop and its look again, in time", () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const s = intro([{ ...newStop(6, 1), style: "hit" }]);
  const r = generateSong({ ws, profiles, rig, song: { id: "x", title: "First Time", bpm: 120, sections: [s, newSection("verse", 120)] } });
  const re = parseWorkspace(serializeWorkspace(ws));
  const ch = childElements(re.engine, "Function").find((f) => Number(getAttr(f, "ID")) === r.sectionIds[0])!;
  assert.equal(getAttr(ch, "Type"), "Chaser");
  const holds = childElements(ch, "Step").map((x) => Number(getAttr(x, "Hold")));
  // Look 3 s, flash, dark for the rest of the beat, then the look until the next cue.
  assert.deepEqual(holds, [3000, 180, 320, INFINITE]);
  assert.ok(textOf(childElements(ch, "RunOrder")[0]!) === "SingleShot");
});

test("squeezing a chaser to fit keeps its rhythm and lands on the length asked", () => {
  const q = { units: "ms" as const, steps: [{ id: "a", lights: [1], fadeIn: 0, hold: 1000, fadeOut: 0 }, { id: "b", lights: [], fadeIn: 500, hold: 2500, fadeOut: 0 }] };
  const out = scaleToFit(q, 2000, 120);
  assert.equal(sequenceMs(out, 120), 2000);
  assert.deepEqual(out.steps.map((s) => [s.fadeIn, s.hold]), [[0, 500], [250, 1250]]);
  const beats = scaleToFit({ units: "beats" as const, steps: [{ id: "a", lights: [1], fadeIn: 0, hold: 8, fadeOut: 0 }] }, 2000, 120);
  assert.equal(beats.steps[0]!.hold, 4);
});

test("a flash is full white for the stop's length, then the look comes back (no dark)", () => {
  const s = { ...intro([]), colors: ["red"] };
  assert.deepEqual(stopLook(s, { ...newStop(0), style: "flash" })!.colors, ["white"]);
  assert.deepEqual(stopLook(s, { ...newStop(0), style: "flash", flashColor: "look" })!.colors, ["red"]);
  // No colors of its own: the mood's main color.
  assert.equal(stopLook({ ...s, colors: [] }, { ...newStop(0), style: "flash", flashColor: "look" })!.colors[0], moodById(s.mood).colors[0]);
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const r = generateSong({ ws, profiles, rig, song: { id: "x", title: "Flash", bpm: 120, sections: [intro([{ ...newStop(6, 0.5), style: "flash" }])] } });
  const ch = childElements(parseWorkspace(serializeWorkspace(ws)).engine, "Function").find((f) => Number(getAttr(f, "ID")) === r.sectionIds[0])!;
  // Look 3 s, flash a quarter second, then the look until the next cue.
  assert.deepEqual(childElements(ch, "Step").map((x) => Number(getAttr(x, "Hold"))), [3000, 250, INFINITE]);
});

test("copying stops to another section: fresh ids, and only what fits", () => {
  const from = { stops: [{ id: "a", at: 4, length: 2, style: "blackout" as const }, { id: "b", at: 30, length: 4, style: "flash" as const, flashColor: "look" as const }, { id: "c", at: 40, length: 1, style: "hit" as const }] };
  const out = copiedStops(from, { bars: 8, beatsPerBar: 4 });
  assert.equal(out.length, 2);
  assert.notEqual(out[0]!.id, "a");
  assert.deepEqual(out.map((s) => [s.at, s.length, s.style]), [[4, 2, "blackout"], [30, 2, "flash"]]);
  assert.equal(out[1]!.flashColor, "look");
  out[0]!.length = 9;
  assert.equal(from.stops[0]!.length, 2);
});

test("a focus stop: the focus lights alone, held still (or the rest dimmed, if asked)", () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const s = { ...intro([]), mood: "energetic", pattern: "stripes" };
  const st = { ...newStop(4, 4), style: "focus" as const };
  const side = (["SR", "SL", "C"] as const).find((x) => focusLights({ fixtures: rig.fixtures.filter((f) => f.role !== "ignore") }, x).length)!;
  const spot = new Set(focusLights({ fixtures: rig.fixtures.filter((f) => f.role !== "ignore") }, side));
  const look = stopLook(s, { ...st, focus: side }, [], rig)!;
  assert.equal(look.focus, side);
  assert.equal(look.pattern, "solid");
  assert.equal(look.movement, "static");
  for (const f of rig.fixtures) assert.equal(!!look.lights?.[String(f.fixtureId)]?.off, !spot.has(f.fixtureId), `fixture ${f.fixtureId}`);
  // Dimmed: the section's own Focus, held still, no lights switched off.
  const dim = stopLook(s, { ...st, focus: side, focusRest: "dim" }, [], rig)!;
  assert.equal(dim.focus, side);
  assert.ok(!Object.values(dim.lights ?? {}).some((l) => l.off));
  // and the backdrop dimmed too, as much as a Focus dims the rest.
  assert.equal(STOP_FOCUS_DIM, FOCUS_DIM);
  assert.equal(dim.brightness?.backdrop, lightLevels(s).backdrop.level * FOCUS_DIM);
  // In the show: the look, the focus look, then the look.
  const r = generateSong({ ws, profiles, rig, song: { id: "x", title: "Solo", bpm: 120, sections: [{ ...s, stops: [{ ...st, focus: side }] }] } });
  const re = parseWorkspace(serializeWorkspace(ws));
  const ch = childElements(re.engine, "Function").find((f) => Number(getAttr(f, "ID")) === r.sectionIds[0])!;
  assert.deepEqual(childElements(ch, "Step").map((x) => Number(getAttr(x, "Hold"))), [2000, 2000, INFINITE]);
});

test("a stop switched off is kept but plays no part, and doesn't cut short the one before it", () => {
  const s = intro([{ ...newStop(4, 4), id: "a" }, { ...newStop(6, 2), id: "b", off: true }]);
  assert.equal(s.stops!.length, 2);
  // a runs its full 4 beats: b, switched off, doesn't cut it short.
  assert.deepEqual(stopsOf(s).map((x) => [x.id, x.length, x.cut]), [["a", 4, undefined]]);
  assert.equal(sectionPhases(s).filter((p) => p.stop).length, 1);
  // Every stop off: the section plays as if it had none.
  const none = intro([{ ...newStop(4, 4), off: true }]);
  assert.equal(sectionPhases(none).length, 1);
  // Copied with a look, it stays off.
  assert.equal(copiedStops(s, s)[1]!.off, true);
});

test("after an event, the look picks up where it would be: chasers carry on, one-off hits don't repeat", () => {
  const s: Section = { ...intro([]), effects: { lightning: true, lightningDelaySec: 6, blinder: true }, sequences: [{ id: "a", delay: 2 }, { id: "b", delay: 10 }] };
  const r = resumeAt(s, 4000);
  assert.equal(r.transition, "snap");
  assert.equal(r.effects.blinder, undefined, "the blinder hit was at the start");
  assert.equal(r.effects.lightningDelaySec, 2, "lightning still to come waits the rest of its delay");
  assert.deepEqual(r.sequences!.map((u) => u.delay), [-2, 6], "one 2 s into its run, one still waiting");
  assert.equal(resumeAt(s, 7000).effects.lightning, undefined, "lightning already past doesn't strike again");

  // In the show: a looping chaser 2 s into its run picks up partway through, then loops as usual.
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const chase = quickStart("chase", rig, profiles);
  const stepMs = toMs(chase.steps[0]!.hold, chase.units, 120) + toMs(chase.steps[0]!.fadeIn, chase.units, 120);
  const sec = { ...intro([{ ...newStop(4, 2) }]), sequences: [{ id: chase.id, delay: 0 }] };
  generateSong({ ws, profiles, rig, song: { id: "x", title: "Carry on", bpm: 120, sections: [sec] }, sequences: [chase] });
  const xml = serializeWorkspace(ws);
  // The event ends 3 s in (beat 6 at 120 BPM): the chase is 3 s into its run.
  const runMs = chase.steps.length * stepMs;
  const into = 3000 % runMs;
  const left = chase.steps.length - Math.floor(into / stepMs);
  const tail = xml.match(/Name="Sequence: Chase across \(picking up\)"[\s\S]*?<\/Function>/)?.[0] ?? "";
  assert.equal((tail.match(/<Step /g) ?? []).length, left, "the rest of the run from where it was");
  assert.match(xml, /Name="Sequence: Chase across \(carrying on\)"/);
});

test("events on chosen lights: over a Focus, flashes on others; the rest of the rig untouched", () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const used = rig.fixtures.filter((f) => f.role !== "ignore");
  const side = (["SR", "SL", "C"] as const).find((x) => focusLights({ fixtures: used }, x).length)!;
  const spot = new Set(focusLights({ fixtures: used }, side));
  const bars = used.filter((f) => f.role === "backdrop").map((f) => f.fixtureId);
  assert.ok(bars.length >= 2);
  // Chorus 3: a Focus (dark) for 8 beats, flashes on two bars inside it, one bar off for a beat.
  const s: Section = {
    ...intro([
      { ...newStop(4, 8), id: "focus", style: "focus", focus: side },
      { ...newStop(5, 0.5), id: "flash", style: "flash", lights: [bars[0]!, bars[1]!] },
      { ...newStop(7, 1), id: "off", style: "blackout", lights: [bars[0]!] },
    ]),
    mood: "energetic",
  };
  const ph = sectionPhases(s);
  const at = (ms: number) => ph.findIndex((p) => p.startMs <= ms && ms < p.endMs);
  const look = (ms: number) => phaseLook(s, ph[at(ms)]!, at(ms), [], rig)!;
  // During the flash: the spot on, the two bars flashing white, everything else off.
  const during = look(2600);
  for (const f of used) {
    const l = during.lights?.[String(f.fixtureId)];
    if (spot.has(f.fixtureId)) assert.ok(!l?.off, `spot ${f.fixtureId} on`);
    else if (f.fixtureId === bars[0] || f.fixtureId === bars[1]) assert.deepEqual([l?.color, l?.level], ["white", 1]);
    else assert.equal(l?.off, true, `${f.fixtureId} dark`);
  }
  // After the flash, still in the Focus: the bars dark again, the spot still on.
  const after = look(3200);
  assert.equal(after.lights?.[String(bars[0]!)]?.off, true);
  assert.equal(after.focus, side);
  // And after it all, the section's own look.
  assert.equal(ph.at(-1)!.active.length, 0);
});

test("an event on one light: the other lights' look runs straight through, only that light is cut", () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const bar = rig.fixtures.find((f) => f.role === "backdrop")!.fixtureId;
  const s: Section = { ...intro([{ ...newStop(4, 2), style: "color", color: "red", lights: [bar] }]), mood: "dreamy", pattern: "waves" };
  assert.deepEqual([...(touchedLights(s) as Set<number>)], [bar]);
  const r = generateSong({ ws, profiles, rig, song: { id: "x", title: "One light", bpm: 120, sections: [s] } });
  const re = parseWorkspace(serializeWorkspace(ws));
  const fn = (id: number) => childElements(re.engine, "Function").find((f) => Number(getAttr(f, "ID")) === id)!;
  const cue = fn(r.sectionIds[0]!);
  assert.equal(getAttr(cue, "Type"), "Collection");
  const kids = childElements(cue, "Step").map((x) => fn(Number(textOf(x))));
  assert.deepEqual(kids.map((k) => getAttr(k, "Type")), ["Collection", "Chaser"]);
  // The straight-through look never sets the cut light; the events' steps set only it.
  const fixturesIn = (f: ReturnType<typeof fn>, seen = new Set<number>()): Set<number> => {
    for (const v of childElements(f, "FixtureVal")) seen.add(Number(getAttr(v, "ID")));
    for (const st of childElements(f, "Step")) {
      const c = fn(Number(textOf(st)));
      if (c) fixturesIn(c, seen);
    }
    return seen;
  };
  assert.ok(!fixturesIn(kids[0]!).has(bar), "the straight-through look leaves the cut light alone");
  assert.deepEqual([...fixturesIn(kids[1]!)].filter((id) => id !== bar), [], "the events' steps touch only that light");
  assert.deepEqual(childElements(kids[1]!, "Step").map((x) => Number(getAttr(x, "Hold"))), [2000, 1000, INFINITE]);
});

test("a chaser event runs the chaser for the event's length, from its start", () => {
  const s: Section = { ...intro([{ ...newStop(4, 4), id: "ch", style: "chaser", chaser: "q1" }]) };
  const ph = sectionPhases(s);
  assert.deepEqual(ph.map((p) => [p.startMs, p.endMs]), [[0, 2000], [2000, 4000], [4000, 8000]]);
  assert.deepEqual(phaseLook(s, ph[1]!, 1)!.sequences, [{ id: "q1", delay: 0 }]);
  assert.equal(touchedLights(s) instanceof Set && (touchedLights(s) as Set<number>).size, 0, "a chaser changes no light's look");
});

test("an event can fade in and out: the show's steps fade, keeping time", () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const bar = rig.fixtures.find((f) => f.role === "backdrop")!.fixtureId;
  // 120 BPM: a light dims to nothing over 2 beats from beat 4, holds, and comes back over 1 beat at beat 8.
  const s: Section = { ...intro([{ ...newStop(4, 4), style: "level", level: 0, lights: [bar], fadeIn: 2, fadeOut: 1 }]) };
  assert.deepEqual(sectionPhases(s).map((p) => [p.startMs, p.endMs, p.fadeInMs ?? 0]), [[0, 2000, 0], [2000, 4000, 1000], [4000, 8000, 500]]);
  const r = generateSong({ ws, profiles, rig, song: { id: "x", title: "Fade", bpm: 120, sections: [s] } });
  const re = parseWorkspace(serializeWorkspace(ws));
  const fn = (id: number) => childElements(re.engine, "Function").find((f) => Number(getAttr(f, "ID")) === id)!;
  const events = childElements(fn(r.sectionIds[0]!), "Step").map((x) => fn(Number(textOf(x)))).find((f) => getAttr(f, "Type") === "Chaser")!;
  const steps = childElements(events, "Step").map((x) => [Number(getAttr(x, "FadeIn")), Number(getAttr(x, "Hold")), Number(getAttr(x, "FadeOut"))]);
  // Each step's fade plus hold is its stretch (2 s, 2 s, then holding); the one before a fade fades out with it.
  assert.deepEqual(steps, [[0, 2000, 1000], [1000, 1000, 500], [500, INFINITE, 0]]);
  // A fade is never longer than its event; a hit never fades.
  const t = intro([{ ...newStop(4, 1), style: "flash", fadeIn: 8 }, { ...newStop(10, 1), style: "hit", fadeIn: 2 }]);
  assert.deepEqual(sectionPhases(t).map((p) => p.fadeInMs ?? 0), [0, 500, 0, 0, 0, 0]);
});

test("a focus on chosen lights, or leaving everything else as it is", () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const wash = rig.fixtures.find((f) => f.role === "side")!.fixtureId;
  const look = (ev: Partial<import("../src/core").SectionStop>) => {
    const s = intro([{ ...newStop(4, 4), style: "focus", ...ev }]);
    const ph = sectionPhases(s);
    return { s, l: phaseLook(s, ph[1]!, 1, [], rig)! };
  };
  // Chosen lights, everything else as it is (the default when you choose): only that light changes.
  const one = look({ lights: [wash] });
  assert.equal(isWhole(one.s.stops![0]!), false);
  assert.deepEqual([...(touchedLights(one.s, rig) as Set<number>)], [wash]);
  assert.deepEqual(one.l.lights?.[String(wash)], { color: "warmWhite", level: 1 });
  assert.equal(Object.keys(one.l.lights ?? {}).length, 1, "no other light touched");
  assert.equal(one.l.pattern, one.s.pattern, "the look carries on");
  // By place, as it is: the lights there go warm white, the rest carry on.
  const place = look({ focus: "SR", focusRest: "as-is" });
  const there = focusLights({ fixtures: rig.fixtures.filter((f) => f.role !== "ignore") }, "SR");
  assert.equal(isWhole(place.s.stops![0]!), false);
  assert.deepEqual([...(touchedLights(place.s, rig) as Set<number>)].sort(), [...there].sort());
  for (const id of there) assert.equal(place.l.lights?.[String(id)]?.color, "warmWhite");
  // Chosen lights, everything else dark: the whole stage, only that light on.
  const dark = look({ lights: [wash], focusRest: "dark" });
  assert.equal(isWhole(dark.s.stops![0]!), true);
  for (const f of rig.fixtures) assert.equal(!!dark.l.lights?.[String(f.fixtureId)]?.off, f.fixtureId !== wash);
  assert.deepEqual(dark.l.lights?.[String(wash)], { color: "warmWhite", level: 1 });
  // An older focus (by place, no choice made) still darkens the rest.
  assert.equal(isWhole({ style: "focus" }), true);
});

test("a focus with everything else dimmed but still moving", () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const wash = rig.fixtures.find((f) => f.role === "side")!.fixtureId;
  const s: Section = { ...intro([{ ...newStop(4, 4), style: "focus", lights: [wash], focusRest: "dim-moving" }]), mood: "energetic", pattern: "waves", movement: "sweep", effects: { beatPulse: true } };
  assert.equal(isWhole(s.stops![0]!), true, "dimming the rest takes the whole stage");
  const ph = sectionPhases(s);
  const l = phaseLook(s, ph[1]!, 1, [], rig)!;
  assert.deepEqual([l.pattern, l.movement], ["waves", "sweep"], "still moving");
  assert.deepEqual(l.lights?.[String(wash)], { color: "warmWhite", level: 1 });
  const lv = lightLevels(s);
  assert.deepEqual(l.brightness, { backdrop: lv.backdrop.level * FOCUS_DIM, side: lv.side.level * FOCUS_DIM, mover: lv.mover.level * FOCUS_DIM, front: lv.front.level * FOCUS_DIM });
  assert.deepEqual(l.effects, {}, "effects wait");
  assert.ok(!Object.values(l.lights ?? {}).some((x) => x.off), "nothing switched off");
});

test("splitting a section shares its events between the halves", () => {
  const evs = [{ ...newStop(2, 1), id: "a" }, { ...newStop(6, 4), id: "b", fadeIn: 1 }, { ...newStop(12, 2), id: "c" }];
  const [first, second] = splitStops(evs, 8);
  assert.deepEqual(first!.map((x) => [x.id, x.at, x.length]), [["a", 2, 1], ["b", 6, 2]]);
  // b ran across the cut: its last 2 beats carry on at the start of the second half (no fade again).
  assert.deepEqual(second!.map((x) => [x.at, x.length]), [[0, 2], [4, 2]]);
  assert.equal(second![0]!.fadeIn, undefined);
  assert.notEqual(second![0]!.id, "b");
  assert.equal(second![1]!.id, "c");
  assert.deepEqual(splitStops(undefined, 4), [undefined, undefined]);
});

test("events are kept in the order they happen, so their numbers read left to right", async () => {
  const { stopsInTimeOrder, normalizeSection } = await import("../src/core/index");
  const a = { ...newStop(8), id: "a" };
  const b = { ...newStop(2), id: "b" };
  const c = { ...newStop(8), id: "c" };
  assert.deepEqual(stopsInTimeOrder([a, b, c]).map((x) => x.id), ["b", "a", "c"], "by start; events starting together keep the order they were added");
  const s = normalizeSection({ ...newSection("verse", 120), stops: [a, b, c] });
  assert.deepEqual(s.stops!.map((x) => x.id), ["b", "a", "c"], "an older project's events are put in order as it loads");
  // Which event wins where they overlap is unchanged: the later start, then the later added.
  const before = sectionPhases({ ...newSection("verse", 120), stops: [a, b, c] }).map((p) => p.active.map((x) => x.ev.id).join(","));
  const after = sectionPhases(s).map((p) => p.active.map((x) => x.ev.id).join(","));
  assert.deepEqual(after, before);
});

test("events past a shortened section's end are found, and brought in on the same beat of the phrase", async () => {
  const { stopsPastEnd, bringStopsIn } = await import("../src/core/index");
  // Bridge cut from 32 bars to 16: events at bar 28 beat 1 and bar 30 beat 3, plus one at bar 4.
  const s = { ...newSection("bridge", 120), bars: 16, beatsPerBar: 4, stops: [{ ...newStop(108, 2), id: "a" }, { ...newStop(118, 6), id: "b" }, { ...newStop(12, 1), id: "c" }] };
  assert.deepEqual(stopsPastEnd(s).map((x) => x.id), ["a", "b"]);
  const fixed = bringStopsIn(s)!;
  assert.deepEqual(fixed.map((x) => [x.id, x.at, x.length]), [["a", 44, 2], ["b", 54, 6], ["c", 12, 1]], "bar 28 → bar 12, bar 30 beat 3 → bar 14 beat 3");
  assert.equal(stopsPastEnd({ ...s, stops: fixed }).length, 0);
  // Cut to fit where the end comes first.
  const tight = bringStopsIn({ ...s, stops: [{ ...newStop(126, 8), id: "d" }] })!;
  assert.deepEqual([tight[0]!.at, tight[0]!.length], [62, 2]);
});

test("a Fade out fades to dark over its length and stays dark; a Fade in is dark until it, then fades up", () => {
  // 120 BPM, 4 bars of 4: 16 beats, 8 s; a beat is 500 ms.
  const base = { ...newSection("verse", 120), bars: 4, beatsPerBar: 4 };
  const out = sectionPhases({ ...base, stops: [{ ...newStop(8, 4), id: "o", style: "fadeout" }] });
  assert.deepEqual(out.map((p) => [p.startMs, p.endMs, p.active.map((x) => x.ev.style).join(), p.fadeInMs ?? 0]), [[0, 4000, "", 0], [4000, 8000, "blackout", 2000]], "dark from beat 8 to the end, faded into over 4 beats");
  const fin = sectionPhases({ ...base, stops: [{ ...newStop(4, 8), id: "i", style: "fadein" }] });
  assert.deepEqual(fin.map((p) => [p.startMs, p.endMs, p.active.map((x) => x.ev.style).join(), p.fadeInMs ?? 0]), [[0, 2000, "blackout", 0], [2000, 8000, "", 4000]], "dark until beat 4, then up over 8 beats");
  // Named as what they are.
  assert.equal(stopLabel(stopsOf({ ...base, stops: [{ ...newStop(8, 4), id: "o", style: "fadeout" }] })[0]!), "Fade out");
});

test("a pattern event runs another pattern on the backdrop for its length, then the section's own comes back", () => {
  const ws = parseWorkspace(WORKSPACE_QXW);
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const s: Section = { ...newSection("verse", 120), bars: 4, beatsPerBar: 4, pattern: "drift", stops: [{ ...newStop(4, 4), id: "p", style: "pattern", pattern: "stripes", patternSpeed: 2 }] };
  // It changes only the backdrop: everything else runs straight through.
  const touched = touchedLights(s, rig);
  const backdrop = rig.fixtures.filter((f) => f.role === "backdrop").map((f) => f.fixtureId);
  assert.ok(touched !== "all" && backdrop.every((id) => touched.has(id)) && touched.size === backdrop.length);
  const phases = sectionPhases(s);
  assert.equal(phases.length, 3);
  const during = phaseLook(s, phases[1]!, 1, [s], rig)!;
  assert.equal(during.pattern, "stripes");
  assert.equal(during.patternSpeed, 2);
  assert.equal(phaseLook(s, phases[2]!, 2, [s], rig)!.pattern, "drift", "the section's own pattern after it");
  // In the show: the stretch with the event has a Stripes matrix, the rest the section's Noise.
  generateSong({ ws, profiles, rig, song: { id: "x", title: "X", bpm: 120, sections: [s] } });
  const xml = serializeWorkspace(ws);
  const algs = [...xml.matchAll(/Type="RGBMatrix" Name="([^"]*)"[\s\S]*?<Algorithm Type="Script">([^<]*)</g)].map((m) => m[2]);
  assert.ok(algs.includes("Stripes") && algs.includes("Noise"), algs.join());
});

test("an effect event runs strobe hits or a blinder hit for its length on its lights, leaving the heads alone", () => {
  const ws = parseWorkspace(WORKSPACE_QXW);
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const movers = rig.fixtures.filter((f) => f.role === "mover").map((f) => f.fixtureId);
  assert.ok(movers.length > 0, "the test rig has heads");
  const s: Section = {
    ...newSection("verse", 120),
    bars: 4,
    beatsPerBar: 4,
    stops: [
      { ...newStop(4, 4), id: "s", style: "effect", effect: "strobe", color: "red", rate: 4 },
      { ...newStop(10, 2), id: "b", style: "effect", effect: "blinder" },
    ],
  };
  assert.equal(isWhole(s.stops![0]!), false);
  assert.equal(stopLabel(s.stops![1]!), "Blinder hit");
  // A blinder by default uses every light but the heads; the strobe, the backdrop.
  const touched = touchedLights(s, rig);
  assert.ok(touched !== "all" && movers.every((id) => !touched.has(id)), "the heads run straight through");
  const phases = sectionPhases(s);
  const strobe = phaseLook(s, phases[1]!, 1, [s], rig)!;
  assert.ok(strobe.effects.strobe && strobe.effects.strobeColor === "red" && strobe.effects.strobeRate === 4);
  const blind = phaseLook(s, phases[3]!, 3, [s], rig)!;
  assert.ok(blind.effects.blinder && blind.effects.blinderMs === 1000 && !blind.effects.strobe);
  assert.ok(!phaseLook(s, phases[2]!, 2, [s], rig)!.effects.strobe, "nothing between them");
  generateSong({ ws, profiles, rig, song: { id: "x", title: "X", bpm: 120, sections: [s] } });
  const xml = serializeWorkspace(ws);
  assert.ok(xml.includes('Name="Strobe hits"') && xml.includes('Name="Blinder hit"'));
  // The blinder: a 2-beat event at 120 BPM is a beat full on (500 ms), then a 500 ms fade.
  const chaser = xml.match(/Type="Chaser" Name="Blinder hit"[\s\S]*?<\/Function>/)![0];
  assert.match(chaser, /FadeOut="500"/);
});

test("an event at the section's very start that fades in fades the section in", () => {
  const ws = parseWorkspace(WORKSPACE_QXW);
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const { profiles } = matchProfiles(ws.fixtures, defs);
  const rig = guessRig(ws.fixtures, profiles);
  const side = rig.fixtures.find((f) => f.role === "side")!.fixtureId;
  // 120 BPM: a beat is 500 ms. A spotlight from the first beat to the end, fading in over 12 beats.
  const s: Section = { ...newSection("intro", 120), name: "Intro", transition: "snap", bars: 8, beatsPerBar: 4, stops: [{ ...newStop(0, 32), id: "f", style: "focus", lights: [side], focusRest: "dim-moving", fadeIn: 12 }] };
  const phases = sectionPhases(s);
  assert.equal(phases[0]!.startMs, 0);
  assert.equal(phases[0]!.fadeInMs, 6000);
  assert.equal(entryFadeMs(s), 6000, "the preview fades the section in over it too");
  assert.equal(entryFadeMs({ ...s, stops: [] }), 0);
  generateSong({ ws, profiles, rig, song: { id: "x", title: "X", bpm: 120, sections: [s] } });
  const xml = serializeWorkspace(ws);
  const chaser = xml.match(/Type="Chaser" Name="1\. Intro with events"[\s\S]*?<\/Function>/)![0];
  assert.match(chaser, /<Step Number="0" FadeIn="6000"/);
});
