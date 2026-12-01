// Opening a show from its folder: which show, and which definitions it uses.
import test from "node:test";
import assert from "node:assert/strict";
import { definitionsFor, parseWorkspace, showsInFolder } from "../src/core";
import { BAR_QXF, MOVER_QXF, PAR_QXF, WORKSPACE_QXW } from "./fixtures";

test("a folder's shows: newest first, skipping files that aren't shows, with Lightsmith's exports marked", () => {
  const exported = WORKSPACE_QXW.replace("</Engine>", '<Function ID="900" Type="Scene" Name="Look" Path="Lightsmith/Song"/></Engine>');
  const shows = showsInFolder([
    { name: "Old show.qxw", text: WORKSPACE_QXW, lastModified: 100 },
    { name: "Notes.txt", text: "hello", lastModified: 999 },
    { name: "Broken.qxw", text: "<nope>", lastModified: 500 },
    { name: "Show - Full set.qxw", text: exported, lastModified: 300 },
    { name: "Bar.qxf", text: BAR_QXF, lastModified: 400 },
    { name: "Old show.autosave.qxw", text: WORKSPACE_QXW, lastModified: 50 },
  ]);
  assert.deepEqual(
    shows.map((s) => [s.file.name, s.madeByLightsmith]),
    [
      ["Show - Full set.qxw", true],
      ["Old show.qxw", false],
      ["Old show.autosave.qxw", false],
    ],
  );
  assert.deepEqual(shows.map((s) => s.autosave), [false, false, true]);
  assert.equal(shows[1]!.lights, parseWorkspace(WORKSPACE_QXW).fixtures.length);
});

test("a folder's definitions: only the ones the show's lights use, matched by what's inside, the newer of two", () => {
  const fixtures = parseWorkspace(WORKSPACE_QXW).fixtures;
  const older = BAR_QXF;
  const newer = BAR_QXF.replace("</FixtureDefinition>", "<!-- newer --></FixtureDefinition>");
  const { found, missing } = definitionsFor(fixtures, [
    { name: "some-name-qlc-made-up.qxf", text: older, lastModified: 1 },
    { name: "Fixtures/bar copy.qxf", text: newer, lastModified: 2 },
    { name: "broken.qxf", text: "<FixtureDefinition>", lastModified: 3 },
    { name: "show.qxw", text: WORKSPACE_QXW },
  ]);
  assert.equal(found.length, 1);
  assert.equal(found[0]!.file.name, "Fixtures/bar copy.qxf");
  const keys = new Set(fixtures.map((f) => `${f.manufacturer}|${f.model}`.toLowerCase()));
  assert.equal(missing.length, keys.size - 1, "the rest are reported missing");
  // A definition for a light the show doesn't have is left out.
  const none = definitionsFor([{ manufacturer: "Nobody", model: "Nothing" }], [{ name: "par.qxf", text: PAR_QXF }, { name: "m.qxf", text: MOVER_QXF }]);
  assert.deepEqual([none.found.length, none.missing], [0, ["nobody|nothing"]]);
});
