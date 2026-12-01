// The band's gear: a section switches an amp modeler's scene (or sends any
// control change) as it starts, through a QLC+ universe patched to MIDI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkWorkspace, childElements, childText, clickPlan, fixtureKey, generateSet, generateSong, getAttr, guessRig, matchProfiles, newSection, parseFixtureDef, parseWorkspace, sceneOf, serializeWorkspace, textOf, withScene, type FixtureDef, type GearDevice, type Section, type ShowControl, type Song } from "../src/core/index";
import { BAR_QXF, MOVER_QXF, PAR_QXF, WORKSPACE_QXW } from "./fixtures";

// These tests are about what they name; the song's name, announced before the count-in, is tested on its own.
const planOf = (s: Parameters<typeof clickPlan>[0], set: Parameters<typeof clickPlan>[1] = {}, f?: Parameters<typeof clickPlan>[2]) => clickPlan(s, { announceSong: false, ...set }, f);

const setup = (xml = WORKSPACE_QXW) => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(xml);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  return { ws, profiles, rig: guessRig(ws.fixtures, profiles) };
};
const qc: GearDevice = { id: "qc", name: "Quad Cortex", kind: "quad-cortex", universe: 4, channel: 1 };
const ax: GearDevice = { id: "ax", name: "AX8", kind: "ax8", universe: 5, channel: 3 };
const control: ShowControl = { devices: [], slots: [], gear: [qc, ax] };
const sec = (name: string, more: Partial<Section> = {}): Section => ({ ...newSection("verse", 120), name, bars: 2, beatsPerBar: 4, ...more });

test("scenes: a section's Quad Cortex scene is CC 43, the AX8's CC 34", () => {
  const s = { gear: withScene({}, qc, 2) };
  assert.deepEqual(s.gear, [{ device: "qc", cc: 43, value: 2 }]);
  assert.equal(sceneOf(s, qc), 2);
  const both = { gear: withScene(s, ax, 0) };
  assert.equal(sceneOf(both, ax), 0);
  assert.equal(withScene({ gear: withScene({}, qc, 1) }, qc, undefined), undefined);
});

test("export: the gear's fixture holds its values (LTP, no fades), and a section plays its lights with the gear scene", () => {
  const { ws, profiles, rig } = setup();
  const song: Song = { id: "s", title: "First Time", bpm: 120, sections: [sec("Intro", { gear: [{ device: "qc", cc: 43, value: 0 }] }), sec("Verse"), sec("Chorus", { gear: [{ device: "qc", cc: 43, value: 2 }, { device: "ax", cc: 34, value: 7 }, { device: "qc", cc: 46, value: 127 }] })] };
  const r = generateSong({ ws, profiles, rig, song, control });
  const xml = serializeWorkspace(ws);
  const out = parseWorkspace(xml);
  // The gear fixtures aren't lights.
  assert.equal(out.fixtures.length, 6);
  const fx = childElements(out.engine, "Fixture").filter((f) => childText(f, "Name")!.startsWith("Lightsmith gear: "));
  assert.deepEqual(fx.map((f) => [childText(f, "Name"), childText(f, "Universe"), childText(f, "Channels"), childText(f, "Model")]), [["Lightsmith gear: Quad Cortex", "3", "128", "Generic"], ["Lightsmith gear: AX8", "4", "128", "Generic"]]);
  assert.equal(childText(fx[0]!, "ForcedLTP")!.split(",").length, 128);
  assert.equal(childText(fx[0]!, "ExcludeFade")!.split(",").length, 128);
  // Universes 2–5 are made, in order, named for the gear where it's theirs.
  const io = childElements(firstOf(out.engine, "InputOutputMap"), "Universe").map((u) => [getAttr(u, "ID"), getAttr(u, "Name")]);
  assert.deepEqual(io, [["0", "Universe 1"], ["1", "Universe 2"], ["2", "Universe 3"], ["3", "Quad Cortex"], ["4", "AX8"]]);
  // The chorus: a collection of its lights and a scene setting CC 43 → 2, CC 46 → 127 (values doubled for QLC+).
  const fns = childElements(out.engine, "Function");
  const chorus = fns.find((f) => getAttr(f, "ID") === String(r.sectionIds[2]))!;
  assert.equal(getAttr(chorus, "Name"), "3. Chorus with gear");
  const scene = fns.find((f) => getAttr(f, "ID") === textOf(childElements(chorus, "Step")[1]!))!;
  const vals = Object.fromEntries(childElements(scene, "FixtureVal").map((v) => [getAttr(v, "ID"), textOf(v)]));
  assert.deepEqual(vals, { [childText(fx[0]!, "ID")!]: "43,4,46,254", [childText(fx[1]!, "ID")!]: "34,14" });
  // The verse sends nothing: the gear stays where it is.
  assert.notEqual(getAttr(fns.find((f) => getAttr(f, "ID") === String(r.sectionIds[1]))!, "Name"), "2. Verse with gear");
  // No output patched yet: a note says where.
  assert.match(r.gearNotes.join(" "), /Universe 4, tick Output/);
  assert.deepEqual(checkWorkspace(out, profiles).filter((i) => i.level === "error"), []);
});

const firstOf = (e: ReturnType<typeof parseWorkspace>["engine"], name: string) => childElements(e, name)[0]!;

test("a patched MIDI output is set to Control Change on the device's channel; a universe with lights is refused", () => {
  const patched = WORKSPACE_QXW.replace('<InputOutputMap><Universe Name="Universe 1" ID="0"/></InputOutputMap>', '<InputOutputMap><Universe Name="Universe 1" ID="0"/><Universe Name="U2" ID="1"/><Universe Name="U3" ID="2"/><Universe Name="Amp" ID="3"><Output Plugin="MIDI" UID="H4MIDI-WC Port 2" Line="1"/></Universe></InputOutputMap>');
  const { ws, profiles, rig } = setup(patched);
  const song: Song = { id: "s", title: "One", bpm: 120, sections: [sec("Intro", { gear: [{ device: "qc", cc: 43, value: 1 }] })] };
  const r = generateSong({ ws, profiles, rig, song, control: { ...control, gear: [qc] } });
  assert.deepEqual(r.gearNotes, []);
  assert.match(serializeWorkspace(ws), /<Output Plugin="MIDI" UID="H4MIDI-WC Port 2" Line="1">\s*<PluginParameters midichannel="0" mode="Control Change"\/>/);
  // Exporting again keeps one fixture, with the same ID.
  generateSong({ ws, profiles, rig, song, control: { ...control, gear: [qc] } });
  assert.equal(childElements(ws.engine, "Fixture").filter((f) => childText(f, "Name") === "Lightsmith gear: Quad Cortex").length, 1);
  const again = setup();
  const bad = generateSong({ ...again, song, control: { ...control, gear: [{ ...qc, universe: 1 }] } });
  assert.match(bad.gearNotes[0]!, /Universe 1 has lights on it/);
});

test("the click timeline nudges the first section's gear during the count-in, so its scene is sent even if unchanged", () => {
  const { ws, profiles, rig } = setup();
  const song: Song = { id: "s", title: "One", bpm: 120, sections: [sec("Intro", { gear: [{ device: "qc", cc: 43, value: 0 }] }), sec("Verse")] };
  const r = generateSong({ ws, profiles, rig, song, control, click: { on: true, announceSong: false, countIn: 1 } });
  const out = parseWorkspace(serializeWorkspace(ws));
  const fns = childElements(out.engine, "Function");
  const show = fns.find((f) => getAttr(f, "ID") === String(r.clickShowId))!;
  const tracks = childElements(show, "Track").map((t) => getAttr(t, "Name"));
  assert.deepEqual(tracks, ["Click", "Gear", "Lights"]);
  const ready = childElements(childElements(show, "Track")[1]!, "ShowFunction")[0]!;
  assert.deepEqual([getAttr(ready, "StartTime"), getAttr(ready, "Duration")], ["0", "150"]);
  const scene = fns.find((f) => getAttr(f, "ID") === getAttr(ready, "ID"))!;
  // Scene A is 0: the nudge goes to B (1, sent as 2) first.
  assert.equal(textOf(childElements(scene, "FixtureVal")[0]!), "43,2");
  // The set collects the notes once.
  const set = setup();
  const s = generateSet({ ...set, songs: [song, { ...song, id: "t", title: "Two" }], control });
  assert.equal(s.gearNotes.length, 1);
});

test("countdowns can be switched off for the whole click track", () => {
  const p = planOf({ bpm: 120, sections: [sec("Intro"), sec("Chorus")] }, { countIn: 0, countdowns: false });
  assert.deepEqual(p.voice.map((v) => [v.ms, v.text]), [[2000, "Chorus"]]);
});
