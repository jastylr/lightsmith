// Duplicating a song: a copy to rework (to line it up to a click) while the original stays.
import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateSong, newSection, newStop, type Song } from "../src/core/index";

test("a copy has everything, with ids of its own; events borrowing a look point at the copy's sections", () => {
  const verse = { ...newSection("verse", 156), name: "Verse", colors: ["red"], callouts: [{ id: "c1", at: 4, text: "Watch Jason" }] };
  const chorus = { ...newSection("chorus", 156), name: "Chorus", bars: 14.53, stops: [{ ...newStop(8, 1), id: "e1", style: "look" as const, look: { section: verse.id } }] };
  const song: Song = { id: "s1", title: "First Time", bpm: 156, sections: [verse, chorus], trigger: { device: "d", kind: "cc", number: 20 }, audio: { key: "k", name: "ft.mp3", durationMs: 1000, offsetMs: 0 } };
  const copy = duplicateSong(song, ["First Time"]);
  assert.equal(copy.title, "First Time (copy)");
  assert.notEqual(copy.id, song.id);
  assert.equal(copy.trigger, undefined);
  assert.deepEqual(copy.audio, song.audio);
  assert.deepEqual(copy.sections.map((s) => [s.name, s.bars, s.colors]), [["Verse", verse.bars, ["red"]], ["Chorus", 14.53, chorus.colors]]);
  assert.ok(copy.sections.every((s, i) => s.id !== song.sections[i]!.id));
  const ev = copy.sections[1]!.stops![0]!;
  assert.notEqual(ev.id, "e1");
  assert.deepEqual(ev.look, { section: copy.sections[0]!.id });
  assert.notEqual(copy.sections[0]!.callouts![0]!.id, "c1");
  // The original is untouched by changes to the copy.
  copy.sections[0]!.colors.push("blue");
  assert.deepEqual(verse.colors, ["red"]);
  // Titles stay unique.
  assert.equal(duplicateSong(song, ["First Time", "First Time (copy)"]).title, "First Time (copy 2)");
  assert.equal(duplicateSong(copy, ["First Time", "First Time (copy)"]).title, "First Time (copy 2)");
});
