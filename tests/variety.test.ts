import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSong, colorOverlap, GENRES, mainColorOf, planFromTemplate, recolorSong, standOutColor, VIBES, withIntensity, type Section, type SongPlan } from "../src/core";

const plan = (x: Partial<SongPlan> = {}): SongPlan => ({ bpm: 140, beatsPerBar: 4, sections: planFromTemplate("short"), vibe: "rock", arc: "punch", moments: [], genre: "metal", ...x });
const colorsOf = (song: Section[]) => song.flatMap((s) => s.colors);

test("a song color recolors every genre and vibe around it, whites kept", () => {
  for (const g of GENRES) {
    const own = buildSong(plan({ genre: g.id }), { hasMovers: true });
    for (const c of ["green", "blue", "magenta"]) {
      const re = buildSong(plan({ genre: g.id, songColor: c }), { hasMovers: true });
      // Wherever the style's main color was, the song color is; and it leads the song.
      const main = mainColorOf(own)!;
      own.forEach((s, i) => assert.equal(s.colors.includes(main), re[i]!.colors.includes(c), `${g.id} ${s.name} in ${c}`));
      const share = (x: Section[]) => x.filter((s) => s.colors.includes(c)).length;
      assert.ok(share(re) >= own.filter((s) => s.colors.includes(main)).length);
      assert.equal(re.length, own.length);
      // Whites stay where they were.
      own.forEach((s, i) => assert.equal(s.colors.filter((x) => x === "white").length, re[i]!.colors.filter((x) => x === "white").length, `${g.id} ${s.name}`));
    }
  }
  for (const v of VIBES) {
    const re = buildSong(plan({ genre: undefined, vibe: v.id, songColor: "teal" }), { hasMovers: true });
    assert.ok(re.some((s) => s.colors.includes("teal")), v.id);
  }
});

test("recoloring turns the whole palette, so a red and orange song in blue keeps a second color", () => {
  const s: Section[] = [{ ...buildSong(plan(), { hasMovers: false })[1]!, colors: ["red", "orange", "white"], bars: 8 }];
  const re = recolorSong(s, "blue")[0]!;
  assert.equal(re.colors[0], "blue");
  assert.notEqual(re.colors[1], "blue");
  assert.equal(re.colors[2], "white");
});

test("intensity turns a style down or up", () => {
  const base = buildSong(plan(), { hasMovers: true });
  const down = withIntensity(base, -2);
  const up = withIntensity(base, 2);
  base.forEach((s, i) => {
    assert.ok(down[i]!.energy <= s.energy && up[i]!.energy >= s.energy);
  });
  assert.ok(down.every((s) => !s.effects.strobe && !s.effects.blinder && !s.effects.lightning), "no flashing when holding back");
  assert.ok(up.some((s) => s.effects.strobe) && up.find((s) => s.type === "chorus")!.effects.blinder);
  assert.deepEqual(withIntensity(base, 0), base);
  // Through the builder too.
  const built = buildSong(plan({ intensity: -1 }), { hasMovers: true });
  assert.ok(built.every((s) => !s.effects.strobe && !s.effects.blinder));
});

test("stand out picks a song color the rest of the set doesn't use", () => {
  const make = (c?: string) => buildSong(plan({ songColor: c }), { hasMovers: true });
  // Two metal songs already in the set, both in the style's own reds.
  const set = [make(), make()];
  const pick = standOutColor(make, set, [set[1]!]);
  assert.ok(pick, "the style's own colors match the set, so it recolors");
  assert.ok(colorOverlap(make(pick), set[0]!) < colorOverlap(make(), set[0]!) - 0.3);
  // Nothing to stand out from: the style's own colors.
  assert.equal(standOutColor(make, []), undefined);
  // A set in other colors: the style's own already stands out.
  assert.equal(standOutColor(make, [make("cyan"), make("green")]), undefined);
  assert.ok(colorsOf(make(pick)).length > 0);
});
