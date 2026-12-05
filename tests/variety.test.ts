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

test("interlude and post-chorus: their own kinds, borrowing looks from a bridge and a chorus", async () => {
  const { genreLooksFor, kindOf, sectionTypeById, ARCS } = await import("../src/core");
  assert.equal(sectionTypeById("interlude").label, "Interlude");
  assert.equal(kindOf("interlude"), "bridge");
  assert.equal(kindOf("postchorus"), "chorus");
  for (const g of GENRES) {
    assert.ok(genreLooksFor(g.id, "interlude").length > 0, `${g.id} has looks for an interlude`);
    assert.ok(genreLooksFor(g.id, "postchorus").every((l) => l.roles.includes("chorus") || l.roles.includes("postchorus")));
  }
  const sections = [
    { type: "verse", name: "Verse", bars: 16 },
    { type: "chorus", name: "Chorus", bars: 16 },
    { type: "postchorus", name: "Post-Chorus", bars: 8 },
    { type: "interlude", name: "Interlude", bars: 8 },
    { type: "solo", name: "Solo", bars: 16 },
  ];
  const song = buildSong(plan({ sections }), { hasMovers: true });
  assert.deepEqual(song.map((s) => s.type), sections.map((s) => s.type));
  // A post-chorus is as big as the chorus; an interlude sits between the verse and the chorus.
  const e = ARCS.find((a) => a.id === "punch")!.energies(sections);
  assert.equal(e[2], e[1]);
  assert.ok(e[3]! > e[0]! && e[3]! < e[1]!);
  // By vibe, an interlude takes the vibe's bridge mood.
  const byVibe = buildSong(plan({ genre: undefined, vibe: "rock", sections }), { hasMovers: false });
  assert.equal(byVibe[3]!.mood, VIBES.find((v) => v.id === "rock")!.moods.bridge);
});

test("a new section matches the song: its kind's look in the song, else the song's style, else its neighbor's colors", async () => {
  const { matchingLook, newSection, mainColorOf: main } = await import("../src/core");
  const style = { route: "genre" as const, genre: "metal", vibe: "rock", arc: "punch", moments: [], songColor: "auto", colorUsed: "blue" };
  const sections = buildSong(plan({ songColor: "blue" }), { hasMovers: true });
  const song = { bpm: 140, sections, build: style };
  // Another chorus: the same look as the nearest chorus.
  const chorus = matchingLook(song, "chorus", 3, { hasMovers: true })!;
  const nearest = sections.filter((s) => s.type === "chorus")[0]!;
  assert.match(chorus.from, /same look as/);
  assert.deepEqual(chorus.look.colors, nearest.colors);
  // An interlude (none in the song): the style's look for it, in the song's blue.
  const inter = matchingLook(song, "interlude", 3, { hasMovers: true })!;
  assert.equal(inter.from, "the song's style, in its colors");
  const pal = new Set(sections.flatMap((s) => s.colors));
  assert.ok(inter.look.colors!.every((c) => pal.has(c)), "only colors the song already has");
  const withIt = [...sections.slice(0, 3), { ...newSection("interlude", 140), ...inter.look }, ...sections.slice(3)];
  assert.ok(inter.look.colors!.length > 0);
  assert.equal(main(withIt), main(sections), "the song keeps its main color");
  // A hand-made song: the stock look in the colors of the section before it.
  const hand = { bpm: 120, sections: [{ ...newSection("verse", 120), colors: ["teal", "white"], name: "Verse" }] };
  const solo = matchingLook(hand, "solo", 1, { hasMovers: false })!;
  assert.deepEqual(solo.look.colors, ["teal", "white"]);
  assert.equal(solo.look.energy, newSection("solo", 120).energy);
  assert.equal(matchingLook(hand, "blackout", 1, { hasMovers: false }), null);
});

test("an interlude added to a yellow and lime song takes those colors, not the outro's or the style's contrast", async () => {
  const { matchingLook, newSection, recolorSong } = await import("../src/core");
  // "Understand": Metal recolored around yellow, mostly yellow and lime, a cool outro.
  const mk = (type: string, name: string, bars: number, colors: string[]) => ({ ...newSection(type, 127), name, bars, colors });
  const sections = [mk("verse", "Verse 1", 16, ["white", "yellow"]), mk("chorus", "Chorus 1", 16, ["yellow", "lime"]), mk("verse", "Verse 2", 16, ["white", "yellow"]), mk("chorus", "Chorus 2", 16, ["yellow", "lime"]), mk("solo", "Solo", 16, ["yellow", "lime", "white"]), mk("chorus", "Chorus 3", 16, ["yellow", "lime"]), mk("outro", "Outro", 8, ["steelBlue", "plum"]), { ...newSection("blackout", 127), bars: 1 }];
  const song = { bpm: 127, sections, build: { route: "genre" as const, genre: "metal", vibe: "rock", arc: "steady", moments: [], songColor: "yellow", intensity: -1 } };
  const m = matchingLook(song, "interlude", 4, { hasMovers: true })!;
  assert.ok(m.look.colors!.every((c) => ["white", "yellow", "lime"].includes(c)), String(m.look.colors));
  // Recoloring turns dark colors too: a plum in a red song turned to yellow isn't left plum.
  const turned = recolorSong([mk("verse", "A", 16, ["red", "white"]), mk("outro", "B", 8, ["plum", "white"])], "yellow");
  assert.notEqual(turned[1]!.colors[0], "plum");
});

test("heads that would point straight up are aimed from the rig's saved positions, by kind", async () => {
  const { aimSections, headsUpright, coachSong: coachTips, newSection } = await import("../src/core");
  // The band's rig: two heads whose home points straight up, and their saved positions.
  const head = (fixtureId: number) => ({ fixtureId, role: "mover", home: { pan: 128, tilt: 128 } }) as any;
  const rig = {
    fixtures: [head(6), head(7)],
    positions: [
      { id: "x", name: "X over the drums", aims: { "6": { pan: 42, tilt: 70 }, "7": { pan: 42, tilt: 70 } } },
      { id: "aud", name: "Audience sweep", aims: { "6": { pan: 77, tilt: 78 }, "7": { pan: 77, tilt: 78 } } },
      { id: "up", name: "Straight up", aims: { "6": { pan: 128, tilt: 128 }, "7": { pan: 128, tilt: 128 } } },
      { id: "lead", name: "On the lead", aims: { "6": { pan: 47, tilt: 74 }, "7": { pan: 47, tilt: 74 } } },
      { id: "sing", name: "On the singer", aims: { "6": { pan: 47, tilt: 74 }, "7": { pan: 47, tilt: 74 } } },
    ],
  };
  const song = buildSong(plan({ sections: [
    { type: "verse", name: "Verse 1", bars: 16 }, { type: "chorus", name: "Chorus 1", bars: 16 }, { type: "interlude", name: "Interlude", bars: 8 },
    { type: "solo", name: "Solo", bars: 16 }, { type: "outro", name: "Outro", bars: 8 },
  ] }), { hasMovers: true });
  assert.ok(song.every((s) => headsUpright(s, rig)), "built at home, every section points up");
  const aimed = aimSections(song, rig);
  assert.deepEqual(aimed.map((s) => s.aim), ["sing", "aud", "x", "lead", "x"]);
  assert.ok(aimed.every((s) => !headsUpright(s, rig)));
  // A section with its own position keeps it.
  assert.equal(aimSections([{ ...song[0]!, aim: "up" }], rig)[0]!.aim, "up");
  // The coach's warning comes with a fix that does the same.
  const tip = coachTips({ id: "u", title: "U", bpm: 140, sections: song } as any, { hasMovers: true, rig }).find((t) => t.id === "upright")!;
  assert.ok(tip.fix);
  assert.ok(tip.fix!.apply({ id: "u", title: "U", bpm: 140, sections: song } as any).sections.every((s) => !headsUpright(s, rig)));
  // No positions that point anywhere else: nothing to aim with.
  assert.deepEqual(aimSections(song, { ...rig, positions: [rig.positions[2]!] }), song);
  void newSection;
});

test("the coach notices two positions that point the heads at the same place", async () => {
  const { coachSong, newSection } = await import("../src/core");
  const head = (fixtureId: number) => ({ fixtureId, role: "mover", home: { pan: 128, tilt: 128 } }) as any;
  const same = { "6": { pan: 47, tilt: 74 }, "7": { pan: 47, tilt: 74 } };
  const rig = { fixtures: [head(6), head(7)], positions: [{ id: "lead", name: "On the lead", aims: same }, { id: "sing", name: "On the singer", aims: { ...same } }, { id: "aud", name: "Audience sweep", aims: { "6": { pan: 77, tilt: 78 }, "7": { pan: 77, tilt: 78 } } }] };
  const song = { id: "s", title: "S", bpm: 120, sections: [{ ...newSection("verse", 120), aim: "sing" }, { ...newSection("chorus", 120), aim: "aud" }] } as any;
  const tip = coachSong(song, { hasMovers: true, rig }).find((t) => t.id.startsWith("same-aim"));
  assert.ok(tip, "warned");
  assert.match(tip!.title, /On the lead and On the singer/);
  // Unused by the song: not this song's business.
  assert.ok(!coachSong({ ...song, sections: [song.sections[1]] }, { hasMovers: true, rig }).some((t) => t.id.startsWith("same-aim")));
});
