import assert from "node:assert/strict";
import { test } from "node:test";
import { buildChaser, QUICK_STARTS, quickStart, type ChaserSpec, type Rig } from "../src/core";

// Five lights left to right (as the audience sees them), listed out of order.
const rig = {
  fixtures: [
    { fixtureId: 3, role: "backdrop", side: "C", pos: { x: 0.5, y: 0 } },
    { fixtureId: 1, role: "backdrop", side: "SR", pos: { x: 0.1, y: 0 } },
    { fixtureId: 5, role: "backdrop", side: "SL", pos: { x: 0.9, y: 0 } },
    { fixtureId: 2, role: "backdrop", side: "SR", pos: { x: 0.3, y: 0 } },
    { fixtureId: 4, role: "backdrop", side: "SL", pos: { x: 0.7, y: 0 } },
  ],
} as unknown as Rig;
const base: ChaserSpec = { name: "T", lights: [1, 2, 3, 4, 5], shape: "across", colors: { mode: "one", color: "white" }, step: 1, feel: "snap", plays: "loop" };
const groups = (spec: Partial<ChaserSpec>) => buildChaser({ ...base, ...spec }, rig).steps.map((s) => s.lights);

test("the chaser builder's shapes light the lights in their order across the stage", () => {
  assert.deepEqual(groups({}), [[1], [2], [3], [4], [5]]);
  assert.deepEqual(groups({ from: "right" }), [[5], [4], [3], [2], [1]]);
  assert.deepEqual(groups({ shape: "middle" }), [[3], [2, 4], [1, 5]]);
  assert.deepEqual(groups({ shape: "inward" }), [[1, 5], [2, 4], [3]]);
  assert.deepEqual(groups({ shape: "build" }), [[1], [1, 2], [1, 2, 3], [1, 2, 3, 4], [1, 2, 3, 4, 5]]);
  assert.deepEqual(groups({ shape: "alternate" }), [[1, 3, 5], [2, 4]]);
  assert.deepEqual(groups({ shape: "sides" }), [[4, 5], [1, 2]]);
  assert.deepEqual(groups({ shape: "together" }), [[1, 2, 3, 4, 5], []]);
  assert.equal(groups({ shape: "random" }).length, 10);
  // An even number of lights: the middle is a pair.
  assert.deepEqual(groups({ lights: [1, 2, 4, 5], shape: "middle" }), [[2, 4], [1, 5]]);
});

test("the builder's colors, feel and timing", () => {
  const two = buildChaser({ ...base, colors: { mode: "two", a: "red", b: "blue" } }, rig).steps;
  assert.deepEqual(two.map((s) => s.color), ["red", "blue", "red", "blue", "red"]);
  const rainbow = buildChaser({ ...base, shape: "together", colors: { mode: "rainbow" } }, rig).steps[0]!;
  assert.equal(new Set(rainbow.lights.map((id) => rainbow.lightColors?.[String(id)] ?? rainbow.color)).size, 5, "every light its own color");
  const t = (feel: ChaserSpec["feel"]) => buildChaser({ ...base, feel, step: 0.5 }, rig).steps[0]!;
  assert.deepEqual([t("snap").fadeIn, t("snap").hold, t("snap").fadeOut], [0, 0.5, 0]);
  assert.deepEqual([t("smooth").fadeIn, t("smooth").hold, t("smooth").fadeOut], [0.25, 0.25, 0.25]);
  assert.deepEqual([t("trails").fadeIn, t("trails").hold, t("trails").fadeOut], [0, 0.5, 1]);
  const q = buildChaser({ ...base, plays: "bounce" }, rig);
  assert.deepEqual([q.units, q.order], ["beats", "bounce"]);
  // The dark half of a stutter doesn't fade.
  const stutter = buildChaser({ ...base, shape: "together", feel: "trails" }, rig).steps[1]!;
  assert.deepEqual([stutter.fadeIn, stutter.fadeOut], [0, 0]);
});

test("every ready-made chaser comes out with steps", () => {
  for (const q of QUICK_STARTS) {
    const seq = quickStart(q.id, rig, new Map(rig.fixtures.map((f) => [f.fixtureId, { heads: [{}] } as never])));
    assert.ok(seq.steps.length > 0, q.id);
    assert.equal(seq.name, q.label);
  }
});

test("a chaser step can point the moving heads: the builder takes the places in turn, and the show sets their pan and tilt", async () => {
  // The builder: one place for every step, or the places in turn.
  const at = buildChaser({ ...base, aim: { mode: "at", id: "drums" } }, rig).steps;
  assert.ok(at.every((s) => s.aim === "drums"));
  const cycle = buildChaser({ ...base, aim: { mode: "cycle", ids: ["a", "b"] } }, rig).steps;
  assert.deepEqual(cycle.map((s) => s.aim), ["a", "b", "a", "b", "a"]);
  const stay = buildChaser({ ...base, aim: { mode: "stay" } }, rig).steps;
  assert.ok(stay.every((s) => s.aim === undefined));

  // The show: a step aiming the heads sets their pan and tilt to the place's values.
  const core = await import("../src/core/index");
  const { BAR_QXF, MOVER_QXF, PAR_QXF, WORKSPACE_QXW } = await import("./fixtures");
  const defs = new Map<string, import("../src/core/index").FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = core.parseFixtureDef(x);
    defs.set(core.fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = core.parseWorkspace(WORKSPACE_QXW);
  const { profiles } = core.matchProfiles(ws.fixtures, defs);
  const real = core.guessRig(ws.fixtures, profiles);
  const mover = real.fixtures.find((f) => f.role === "mover")!;
  const p = profiles.get(mover.fixtureId)!;
  assert.ok(p.pan !== undefined && p.tilt !== undefined);
  real.positions = [{ id: "drums", name: "X over the drums", aims: { [String(mover.fixtureId)]: { pan: 42, tilt: 70 } } }];
  const q = { id: "q", name: "Aim", units: "beats" as const, order: "once" as const, steps: [core.newStep([mover.fixtureId], 1, { aim: "drums" })] };
  const sec = { ...core.newSection("verse", 120), movement: "static", sequences: [{ id: "q", delay: 0 }] };
  core.generateSong({ ws, profiles, rig: real, song: { id: "s", title: "Aim", bpm: 120, sections: [sec] }, sequences: [q] });
  const re = core.parseWorkspace(core.serializeWorkspace(ws));
  const scene = core.childElements(re.engine, "Function").find((f) => core.getAttr(f, "Name") === "Aim look 1")!;
  const vals = core.childElements(scene, "FixtureVal").find((v) => Number(core.getAttr(v, "ID")) === mover.fixtureId)!;
  const pairs = core.textOf(vals).split(",").map(Number);
  const val = (ch: number) => pairs[pairs.findIndex((x, i) => i % 2 === 0 && x === ch) + 1];
  assert.equal(val(p.pan!), 42);
  assert.equal(val(p.tilt!), 70);
});

test("beat pulse runs on the lights chosen for it, in the show", async () => {
  const core = await import("../src/core/index");
  const { BAR_QXF, MOVER_QXF, PAR_QXF, WORKSPACE_QXW } = await import("./fixtures");
  const defs = new Map<string, import("../src/core/index").FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = core.parseFixtureDef(x);
    defs.set(core.fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = core.parseWorkspace(WORKSPACE_QXW);
  const { profiles } = core.matchProfiles(ws.fixtures, defs);
  const real = core.guessRig(ws.fixtures, profiles);
  const bars = real.fixtures.filter((f) => f.role === "backdrop").map((f) => f.fixtureId);
  const sec = { ...core.newSection("chorus", 120), effects: { beatPulse: true }, effectTargets: { beatPulse: bars } };
  core.generateSong({ ws, profiles, rig: real, song: { id: "s", title: "Pulse", bpm: 120, sections: [sec] } });
  const re = core.parseWorkspace(core.serializeWorkspace(ws));
  const scene = core.childElements(re.engine, "Function").find((f) => core.getAttr(f, "Name")?.startsWith("Beat pulse") && core.getAttr(f, "Type") === "Scene")!;
  const lit = core.childElements(scene, "FixtureVal").map((v) => Number(core.getAttr(v, "ID"))).sort();
  assert.deepEqual(lit, [...bars].sort());
});
