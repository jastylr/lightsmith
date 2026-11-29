// Stops inside a section: a moment of dark (or still, or a flash, or another
// look) with no cue of its own, then the section's look straight back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { childElements, copiedStops, fixtureKey, moodById, scaleToFit, sequenceMs, generateSong, getAttr, guessRig, INFINITE, matchProfiles, newSection, newStop, parseFixtureDef, parseWorkspace, sectionPhases, serializeWorkspace, focusLights, FOCUS_DIM, quickStart, resumeAt, toMs, lightLevels, STOP_FOCUS_DIM, stopLook, stopsOf, textOf, type FixtureDef, type Section } from "../src/core/index";
import { BAR_QXF, MOVER_QXF, PAR_QXF, WORKSPACE_QXW } from "./fixtures";

const intro = (stops: Section["stops"]): Section => ({ ...newSection("intro", 120), name: "Intro", bars: 4, beatsPerBar: 4, stops });

test("stops sit inside the section, in order; each keeps its start, an overlapping one is cut short", () => {
  const s = intro([{ ...newStop(14, 4), id: "b" }, { ...newStop(6, 1), id: "a" }, { ...newStop(15, 2), id: "c" }]);
  // b (beat 14, 4 long) runs into c (beat 15): b keeps its start and stops where c starts; c runs to the section's end.
  assert.deepEqual(stopsOf(s).map((x) => [x.id, x.at, x.length, x.cut ?? 0]), [["a", 6, 1, 0], ["b", 14, 1, 3], ["c", 15, 1, 1]]);
  // 120 BPM: a beat is 500 ms. Look 0–3 s, stop 3–3.5 s, look, stop 7–7.5 s, stop 7.5–8 s.
  assert.deepEqual(sectionPhases(s).map((p) => [p.startMs, p.endMs, !!p.stop]), [[0, 3000, false], [3000, 3500, true], [3500, 7000, false], [7000, 7500, true], [7500, 8000, true]]);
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
