// The click track: a click on every beat, a count-in, and spoken cues before
// sections, anywhere in a section, and before events; and the "With click"
// timeline in QLC+ that plays it with the lights.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkWorkspace, wordOnset, clickSettings, childElements, clickFileName, clickPlan, fixtureKey, generateSet, generateSong, getAttr, guessRig, keyFromFileName, macVoiceCommand, matchProfiles, newSection, newStop, parseFixtureDef, parseWorkspace, phrasesFor, renderClick, sayKey, sectionCueText, cuePreview, clickSounds, clickSample, clickBeats, offGrid, serializeWorkspace, trimSilence, wavBytes, type FixtureDef, type Section, type Song } from "../src/core/index";
import { BAR_QXF, MOVER_QXF, PAR_QXF, WORKSPACE_QXW } from "./fixtures";

// These tests are about what they name (and count "3, 2, 1" unless they say otherwise); the song's name, announced before the count-in, is tested on its own.
const planOf = (s: Parameters<typeof clickPlan>[0], set: Parameters<typeof clickPlan>[1] = {}, f?: Parameters<typeof clickPlan>[2]) => clickPlan(s, { announceSong: false, countStyle: "numbers", ...set }, f);
const phrasesOf = (s: Parameters<typeof phrasesFor>[0], set: Parameters<typeof phrasesFor>[1] = {}) => phrasesFor(s, { announceSong: false, countStyle: "numbers", ...set });

const sec = (type: string, name: string, bars: number, more: Partial<Section> = {}): Section => ({ ...newSection(type, 120), name, bars, beatsPerBar: 4, ...more });
// 120 BPM, 4/4: a beat is 500 ms, a bar 2 s.
const song = (sections: Section[]): Song => ({ id: "s", title: "First Time", bpm: 120, sections });

test("a click on every beat, the first of each bar accented, after a bar of count-in", () => {
  const p = planOf(song([sec("intro", "Intro", 2), sec("verse", "Verse", 1)]), { countIn: 1 });
  assert.equal(p.countInMs, 2000);
  assert.equal(p.ticks.length, 4 + 8 + 4);
  assert.deepEqual(p.ticks.slice(0, 6).map((t) => [t.ms, t.kind]), [[0, "accent"], [500, "beat"], [1000, "beat"], [1500, "beat"], [2000, "accent"], [2500, "beat"]]);
  // Eighths add a soft click between the beats.
  assert.equal(planOf(song([sec("intro", "Intro", 1)]), { countIn: 0, eighths: true }).ticks.filter((t) => t.kind === "half").length, 4);
});

test("the count-in is said; a section is announced just before its countdown, which ends on the last beat", () => {
  const p = planOf(song([sec("intro", "Intro", 2), sec("chorus", "Chorus", 2)]), { countIn: 2 });
  const said = p.voice.map((v) => [v.ms, v.text]);
  // Two bars of count-in: "1 … 2 …", then "1, 2, 3, 4".
  assert.deepEqual(said.slice(0, 6), [[0, "1"], [1000, "2"], [2000, "1"], [2500, "2"], [3000, "3"], [3500, "4"]]);
  // The chorus starts at 4 s (count-in) + 4 s (intro): 3, 2, 1 on the last three beats; "Chorus"
  // (about 0.4 s to say) ends a quarter of a beat before the "3".
  assert.deepEqual(said.slice(6), [[5975, "Chorus"], [6500, "3"], [7000, "2"], [7500, "1"]]);
});

test("a long announcement starts earlier, so the count stays whole; without a count it's on the beat a bar ahead", () => {
  const s = song([sec("intro", "Intro", 4), sec("chorus", "Chorus", 2, { cue: { text: "Big last chorus, everybody" } })]);
  const p = planOf(s, { countIn: 0 }, (k) => (k === "big last chorus, everybody" ? 1400 : 400));
  assert.deepEqual(p.voice.map((v) => [v.ms, v.text]), [[4975, "Big last chorus, everybody"], [6500, "3"], [7000, "2"], [7500, "1"]]);
  // No countdown: said a bar before the section.
  const q = planOf(song([sec("intro", "Intro", 4), sec("chorus", "Chorus", 2, { cue: { countdown: false } })]), { countIn: 0 });
  assert.deepEqual(q.voice.map((v) => [v.ms, v.text]), [[6000, "Chorus"]]);
  // Empty words: nothing said.
  assert.deepEqual(planOf(song([sec("intro", "Intro", 4), sec("chorus", "Chorus", 2, { cue: { text: "" } })]), { countIn: 0 }).voice, []);
});

test("count styles: “Chorus in 3, 2, 1”, “Chorus, ready, go”, and just the name", () => {
  const s = song([sec("intro", "Intro", 4), sec("chorus", "Chorus", 2)]);
  const lengths = (k: string) => ({ chorus: 400, in: 150 })[k];
  // "in" ends 40 ms before the "3"; the name ends 40 ms before "in".
  assert.deepEqual(planOf(s, { countIn: 0, countStyle: "in" }, lengths).voice.map((v) => [v.ms, v.text]), [[5870, "Chorus"], [6310, "in"], [6500, "3"], [7000, "2"], [7500, "1"]]);
  // Ready two beats before go; go on the last beat before the change.
  assert.deepEqual(planOf(s, { countIn: 0, countStyle: "ready-go" }, lengths).voice.map((v) => [v.ms, v.text]), [[5975, "Chorus"], [6500, "ready"], [7500, "go"]]);
  assert.deepEqual(planOf(s, { countIn: 0, countStyle: "off" }).voice.map((v) => [v.ms, v.text]), [[6000, "Chorus"]]);
  // Older projects that switched countdowns off keep that.
  assert.deepEqual(clickPlan(s, { countIn: 0, countdowns: false, announceSong: false }).voice.map((v) => v.text), ["Chorus"]);
  assert.equal(cuePreview("Chorus", "in"), "Chorus in 3, 2, 1");
  assert.equal(cuePreview("Verse", "numbers", 3), "Verse, 2, 1");
  assert.equal(cuePreview("Stop", "ready-go"), "Stop, ready, go");
  assert.deepEqual(phrasesOf([s], { countStyle: "ready-go", countInVoice: false }).map((p) => p.key), ["chorus", "go", "ready"]);
});

test("click sounds: each style is its own sound, the one louder or different from the other beats", () => {
  const seen = new Set<string>();
  for (const id of ["beep", "wood", "stick", "cowbell", "hihat", "classic"] as const) {
    const s = clickSounds(id, 0.8);
    const peak = (a: Float32Array) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(peak(s.accent) > 0.79 && peak(s.accent) <= 0.8 + 1e-6, id);
    assert.ok(peak(s.beat) < peak(s.accent) + 1e-6 && peak(s.half) < peak(s.beat), id);
    seen.add(Array.from(s.accent.slice(0, 400)).map((v) => v.toFixed(3)).join());
  }
  assert.equal(seen.size, 6);
  // A bar to try a sound: four clicks at 120 BPM.
  const bar = clickSample({ sound: "wood" });
  assert.equal(bar.length, Math.ceil(2.3 * 44100));
  assert.ok(Math.abs(bar[22050 + 200]!) > 0);
});

test("callouts anywhere in a section, events counted in, and a different time signature", () => {
  const verse = sec("verse", "Verse", 4, {
    callouts: [
      { id: "a", at: 2, text: "Watch Jason" },
      { id: "b", at: 8, text: "Last time", countdown: true },
    ],
    stops: [{ ...newStop(14, 1), id: "x", say: "Stop" }, { ...newStop(15, 1), id: "y", say: "Ignored", off: true }],
  });
  const p = planOf(song([verse]), { countIn: 0 });
  // Each counted cue is announced just before its "3", however long its words.
  assert.deepEqual(
    p.voice.map((v) => [v.ms, v.text]),
    [[1000, "Watch Jason"], [1755, "Last time"], [2500, "3"], [3000, "2"], [3500, "1"], [4975, "Stop"], [5500, "3"], [6000, "2"], [6500, "1"]],
  );
  // 3/4: a countdown of "2, 1".
  const waltz = planOf(song([sec("intro", "Intro", 2, { beatsPerBar: 3 }), sec("verse", "Verse", 2, { beatsPerBar: 3 })]), { countIn: 0 });
  assert.deepEqual(waltz.voice.map((v) => [v.ms, v.text]), [[1475, "Verse"], [2000, "2"], [2500, "1"]]);
  // Voice off: click only.
  assert.deepEqual(planOf(song([verse]), { voice: false }).voice, []);
});

test("the phrases to record: numbers first, then words, each once", () => {
  const songs = [song([sec("intro", "Intro", 2), sec("chorus", "Chorus", 2)]), song([sec("intro", "Intro", 2), sec("chorus", "chorus.", 2)])];
  assert.deepEqual(phrasesOf(songs).map((p) => [p.key, p.uses]), [["1", 4], ["2", 4], ["3", 4], ["4", 2], ["chorus", 2]]);
  assert.equal(sayKey("  Last   Chorus! "), "last chorus");
  // A section's number, or a note in brackets, isn't said.
  assert.equal(sectionCueText({ name: "Verse 2" }), "Verse");
  assert.equal(sectionCueText({ name: "Chorus (1 of 2)" }), "Chorus");
  assert.equal(sectionCueText({ name: "Verse 2", cue: { text: "Second verse" } }), "Second verse");
  // A blackout that ends the song says nothing, unless it's given words; one mid-song is announced.
  assert.equal(sectionCueText({ name: "Blackout", type: "blackout" }, true), "");
  assert.equal(sectionCueText({ name: "Blackout", type: "blackout" }, false), "Blackout");
  assert.equal(sectionCueText({ name: "Blackout", type: "blackout", cue: { text: "Lights out" } }, true), "Lights out");
  const ending = song([sec("chorus", "Chorus", 2), sec("blackout", "Blackout", 1, { type: "blackout" })]);
  assert.equal(planOf(ending, { countIn: 0 }).voice.length, 0);
  assert.equal(keyFromFileName("Last Chorus.wav"), "last chorus");
});

test("rendering: clicks and words land where planned, a missing word chimes, and the WAV is well formed", () => {
  const p = planOf(song([sec("intro", "Intro", 1), sec("chorus", "Chorus", 1)]), { countIn: 1 });
  const word = new Float32Array(4410).fill(0.5);
  const { pcm, missing } = renderClick(p, (k) => (k === "chorus" ? { pcm: word, sampleRate: 44100 } : undefined), { clickLevel: 0 });
  assert.equal(pcm.length, Math.ceil((p.lengthMs / 1000) * 44100));
  // "Chorus", just before the countdown in the intro (the bar before the chorus).
  const at = Math.round((p.voice.find((v) => v.text === "Chorus")!.ms / 1000) * 44100);
  assert.equal(pcm[at - 10], 0);
  assert.ok(Math.abs(pcm[at + 100]! - 0.45) < 1e-6);
  assert.deepEqual(missing.sort(), ["1", "2", "3", "4"]);
  // A clip at another rate is resampled to fit.
  const slow = renderClick(p, (k) => (k === "chorus" ? { pcm: new Float32Array(2205).fill(0.5), sampleRate: 22050 } : undefined), { clickLevel: 0, countInVoice: false });
  assert.ok(Math.abs(slow.pcm[at + 4000]! - 0.45) < 1e-6);
  const wav = wavBytes(new Float32Array([0, 1, -1]), 44100);
  assert.equal(new TextDecoder().decode(wav.slice(0, 4)), "RIFF");
  assert.equal(wav.length, 44 + 6);
  assert.equal(new DataView(wav.buffer).getInt16(46, true), 32767);
});

test("a recorded phrase loses the silence around it", () => {
  const rate = 44100;
  const raw = new Float32Array(rate);
  for (let i = 22050; i < 26460; i++) raw[i] = Math.sin(i / 5) * 0.3;
  const out = trimSilence(raw, rate);
  assert.ok(out.length > 4000 && out.length < 4410 + rate * 0.06, String(out.length));
  assert.ok(Math.max(...out.map(Math.abs)) > 0.8);
  assert.equal(trimSilence(new Float32Array(100), rate).length, 0);
});

test("the Mac command makes one file per phrase, quoted safely", () => {
  const cmd = macVoiceCommand(["Chorus", "Jason's solo"]);
  assert.match(cmd, /^mkdir -p ~\/'Desktop\/Lightsmith voice' && cd ~\/'Desktop\/Lightsmith voice'/);
  assert.match(cmd, /say -v 'Samantha' -r 210 -o 'Chorus\.wav' --file-format=WAVE --data-format=LEI16@44100 'Chorus'/);
  assert.match(cmd, /'Jason'\\''s solo'/);
});

const setup = () => {
  const defs = new Map<string, FixtureDef>();
  for (const x of [PAR_QXF, BAR_QXF, MOVER_QXF]) {
    const d = parseFixtureDef(x);
    defs.set(fixtureKey(d.manufacturer, d.model), d);
  }
  const ws = parseWorkspace(WORKSPACE_QXW);
  const { profiles } = matchProfiles(ws.fixtures, defs);
  return { ws, profiles, rig: guessRig(ws.fixtures, profiles) };
};

test("export: a timeline plays the click file from the top and the lights after its count-in, from a “With click” button", () => {
  const { ws, profiles, rig } = setup();
  const s = song([sec("intro", "Intro", 2), sec("chorus", "Chorus", 2)]);
  const r = generateSong({ ws, profiles, rig, song: s, click: { on: true, announceSong: false, countIn: 2 } });
  assert.equal(r.clickFile, "First Time - click.wav");
  const xml = serializeWorkspace(ws);
  const fns = childElements(parseWorkspace(xml).engine, "Function");
  const show = fns.find((f) => getAttr(f, "Type") === "Show" && getAttr(f, "Name")!.includes("with the click"))!;
  const [clickTrack, lights] = childElements(show, "Track").map((t) => childElements(t, "ShowFunction").map((x) => [Number(getAttr(x, "ID")), Number(getAttr(x, "StartTime"))]));
  const audio = fns.find((f) => getAttr(f, "Type") === "Audio")!;
  assert.deepEqual(clickTrack, [[Number(getAttr(audio, "ID")), 0]]);
  assert.deepEqual(lights, [[r.sectionIds[0], 4000], [r.sectionIds[1], 8000]]);
  assert.match(xml, /<Source>First Time - click\.wav<\/Source>/);
  assert.match(xml, new RegExp(`Caption="▶ With click"[^]*?<Function ID="${r.clickShowId}"`));
  assert.deepEqual(checkWorkspace(parseWorkspace(xml), profiles), []);
  // Off: no click.
  const again = setup();
  assert.equal(generateSong({ ...again, song: s }).clickFile, undefined);
  assert.equal(clickFileName("AC/DC: Live?"), "AC-DC- Live- - click.wav");
});

test("export, the set: each page gets “With click” under “With recording”, and the click files are listed", () => {
  const { ws, profiles, rig } = setup();
  const a = { ...song([sec("intro", "Intro", 2)]), id: "a", title: "One", audio: { key: "k", name: "one.mp3", durationMs: 9000, offsetMs: 0 } };
  const b = { ...song([sec("intro", "Intro", 2)]), id: "b", title: "Two" };
  const r = generateSet({ ws, profiles, rig, songs: [a, b], click: { on: true, announceSong: false } });
  assert.deepEqual(r.clickFiles, ["One - click.wav", "Two - click.wav"]);
  const xml = serializeWorkspace(ws);
  const buttons = [...xml.matchAll(/<Button Caption="▶ With (recording|click)"[^>]*>\s*<WindowState [^>]*Y="(\d+)"/g)].map((m) => [m[1], Number(m[2])]);
  assert.deepEqual(buttons, [["recording", 124], ["click", 249], ["click", 249]]);
  assert.deepEqual(checkWorkspace(parseWorkspace(xml), profiles), []);
});

test("a section that isn't whole beats (marked on a live recording) keeps the click on one grid, so “1” is the beat before the change", () => {
  // 120 BPM: an intro of 4.3 bars (17.2 beats) is clicked as 17 beats; the chorus starts on beat 18.
  const s = song([sec("intro", "Intro", 4.3), sec("chorus", "Chorus", 2)]);
  const p = planOf(s, { countIn: 0 });
  const ticks = p.ticks.map((t) => t.ms);
  assert.ok(ticks.every((ms, i) => i === 0 || Math.abs(ms - ticks[i - 1]! - 500) < 1e-6), "evenly spaced");
  assert.deepEqual(p.voice.filter((v) => v.kind === "count").map((v) => [v.ms, v.text]), [[7000, "3"], [7500, "2"], [8000, "1"]]);
  assert.equal(p.ticks.find((t) => t.ms === 8500)!.kind, "accent");
  assert.equal(clickBeats({ bars: 4.3, beatsPerBar: 4 }), 17);
  assert.equal(offGrid({ bars: 4.3 }), true);
  assert.equal(offGrid({ bars: 4 }), false);
});

test("the metronome (exact lengths): a section a little over whole beats doesn't count “1” onto the change", () => {
  // 120 BPM: a guitar intro of 4.025 bars (16.1 beats) ends 50 ms after a beat. That beat is the
  // verse's downbeat in all but name: no click of its own, and the countdown ends a beat before it.
  const s = song([sec("intro", "Intro", 2), sec("verse", "Guitar Intro", 4.025), sec("verse", "Verse 1", 2)]);
  const p = clickPlan(s, { countIn: 0, announceSong: false, countStyle: "numbers" }, undefined, { exact: true });
  const verse = 4000 + 8050;
  const counts = p.voice.filter((v) => v.kind === "count" && v.ms > 4000).map((v) => v.ms);
  assert.deepEqual(counts, [10500, 11000, 11500]);
  assert.ok(counts.every((ms) => verse - ms >= 500), "the 1 is a beat before the change");
  assert.ok(!p.ticks.some((t) => t.ms > 11500 && t.ms < verse), "no click 50 ms before the verse");
  assert.equal(p.ticks.find((t) => t.ms === verse)!.kind, "accent");
  // And one a little short of whole beats (15.9) keeps its last beat, counting into the change as usual.
  const q = clickPlan(song([sec("intro", "Intro", 2), sec("verse", "Guitar Intro", 3.975), sec("verse", "Verse 1", 2)]), { countIn: 0, announceSong: false, countStyle: "numbers" }, undefined, { exact: true });
  assert.deepEqual(q.voice.filter((v) => v.kind === "count" && v.ms > 4000).map((v) => v.ms), [10500, 11000, 11500]);
});

test("beats after the count: the countdown ends that many beats early, leaving clicks before the change", () => {
  // 120 BPM: the chorus starts at 8 s (after a 4-bar intro, no count-in); beats every 500 ms.
  const s = song([sec("intro", "Intro", 4), sec("chorus", "Chorus", 2)]);
  const counts = (set: Parameters<typeof clickPlan>[1]) => planOf(s, { countIn: 0, ...set }).voice.filter((v) => v.kind === "count").map((v) => [v.ms, v.text]);
  assert.deepEqual(counts({}), [[6500, "3"], [7000, "2"], [7500, "1"]]);
  assert.deepEqual(counts({ countGap: 2 }), [[5500, "3"], [6000, "2"], [6500, "1"]]);
  assert.deepEqual(counts({ countStyle: "ready-go", countGap: 3 }), [[5000, "ready"], [6000, "go"]]);
  // The guide-track style counts the bar's own beats, so it isn't moved.
  assert.deepEqual(counts({ countStyle: "bar", countGap: 2 }), [[6500, "2"], [7000, "3"], [7500, "4"]]);
  assert.equal(clickSettings({ countGap: 9 }).countGap, 3);
});

test("a recording with a breath before the word: the word lands on the beat, and words never overlap", () => {
  const sr = 8000;
  // 150 ms of quiet breath, then 600 ms of word (longer than a beat at 120 BPM).
  const clip = new Float32Array(Math.round(sr * 0.75));
  for (let i = 0; i < clip.length; i++) clip[i] = i < sr * 0.15 ? 0.05 * Math.sin(i * 0.7) : 0.8 * Math.sin(i * 0.3);
  assert.ok(Math.abs(wordOnset(clip, sr) / sr - 0.14) < 0.011, "the word starts at about 150 ms (less 10)");
  const plan = { countInMs: 0, lengthMs: 2000, ticks: [], voice: [{ ms: 500, text: "2", key: "2", kind: "count" as const }, { ms: 1000, text: "1", key: "1", kind: "count" as const }] };
  const { pcm } = renderClick(plan, () => ({ pcm: clip, sampleRate: sr }), { clickLevel: 0, voiceLevel: 1 }, sr);
  const peakIn = (a: number, b: number) => { let m = 0; for (let i = Math.round(a * sr); i < b * sr; i++) m = Math.max(m, Math.abs(pcm[i]!)); return m; };
  assert.ok(peakIn(0.515, 0.55) > 0.5, "the word is sounding just after its beat");
  assert.ok(peakIn(0.996, 1.0) < 0.2, "the first word has faded out before the next is due");
  assert.ok(peakIn(1.015, 1.05) > 0.5);
});

test("the “With click” timeline starts each section where the click does", () => {
  const { ws, profiles, rig } = setup();
  const r = generateSong({ ws, profiles, rig, song: song([sec("intro", "Intro", 4.3), sec("chorus", "Chorus", 2)]), click: { on: true, announceSong: false, countIn: 1 } });
  const out = parseWorkspace(serializeWorkspace(ws));
  const show = childElements(out.engine, "Function").find((f) => getAttr(f, "ID") === String(r.clickShowId))!;
  const lights = childElements(childElements(show, "Track").at(-1)!, "ShowFunction").map((x) => Number(getAttr(x, "StartTime")));
  assert.deepEqual(lights, [2000, 2000 + 8500]);
});

test("the song's name is announced over the click before the count-in, which can count up or down", () => {
  // 120 BPM, 4/4. "First Time" takes about 0.62 s to say: after one click, it needs a bar of lead-in.
  const s = song([sec("intro", "Intro", 2)]);
  const p = clickPlan(s, { countIn: 1 });
  assert.equal(p.countInMs, 4000);
  assert.deepEqual(p.voice.map((v) => [v.ms, v.text, v.kind]), [[500, "First Time", "song"], [2000, "1", "count"], [2500, "2", "count"], [3000, "3", "count"], [3500, "4", "count"]]);
  // Clicks run through the lead-in, so the tempo is there before anyone speaks.
  assert.deepEqual(p.ticks.slice(0, 5).map((t) => [t.ms, t.kind]), [[0, "accent"], [500, "beat"], [1000, "beat"], [1500, "beat"], [2000, "accent"]]);
  // A long name gets more bars; click chosen before it comes first, the name on the next downbeat.
  assert.equal(clickPlan(s, { countIn: 1 }, () => 2600).countInMs, 6000);
  const before = clickPlan(s, { countIn: 1, leadIn: 2 });
  assert.equal(before.countInMs, 8000);
  assert.deepEqual(before.voice[0]!.ms, 4000);
  // And click after it, before the count-in.
  const after = clickPlan(s, { countIn: 1, leadIn: 2, afterName: 1 });
  assert.equal(after.countInMs, 10000);
  assert.deepEqual(after.voice.map((v) => [v.ms, v.text]), [[4000, "First Time"], [8000, "1"], [8500, "2"], [9000, "3"], [9500, "4"]]);
  // Counting down: "4, 3, 2, 1", the 1 on the beat before the song.
  assert.deepEqual(clickPlan(s, { countIn: 1, countInWords: "down", announceSong: false }).voice.map((v) => [v.ms, v.text]), [[0, "4"], [500, "3"], [1000, "2"], [1500, "1"]]);
  // Off: no lead-in.
  assert.equal(clickPlan(s, { countIn: 1, announceSong: false }).countInMs, 2000);
  assert.deepEqual(phrasesFor([s]).map((x) => x.key), ["1", "2", "3", "4", "first time"]);
});

test("the guide-track style (the default): the name on the one of the bar before, then “2, 3, 4” into the change", () => {
  // 4/4 at 120: the chorus starts at 8 s; the bar before starts at 6 s.
  const s = song([sec("intro", "Intro", 4), sec("chorus", "Chorus", 2)]);
  const p = clickPlan(s, { countIn: 0, announceSong: false });
  assert.deepEqual(p.voice.map((v) => [v.ms, v.text]), [[6000, "Chorus"], [6500, "2"], [7000, "3"], [7500, "4"]]);
  // A name longer than a beat starts early, to be done before the "2".
  const long = clickPlan(s, { countIn: 0, announceSong: false }, () => 900);
  assert.equal(long.voice[0]!.ms, 6500 - 75 - 900);
  // 3/4: "Verse, 2, 3".
  const waltz = clickPlan(song([sec("intro", "Intro", 2, { beatsPerBar: 3 }), sec("verse", "Verse", 2, { beatsPerBar: 3 })]), { countIn: 0, announceSong: false });
  assert.deepEqual(waltz.voice.map((v) => [v.ms, v.text]), [[1500, "Verse"], [2000, "2"], [2500, "3"]]);
  assert.equal(cuePreview("Chorus", "bar"), "Chorus, 2, 3, 4");
  assert.equal(cuePreview("Verse", "bar", 3), "Verse, 2, 3");
});

test("the song count-in: “First Time in 3, 2, 1, go”, a relaxed pace at a fast tempo, and a gap before the song", () => {
  // 120 BPM (500 ms beats); words take 300 ms, the name 800 ms.
  const lengths = (k: string) => (k === sayKey("First Time") ? 800 : 300);
  const s = song([sec("intro", "Intro", 2)]);
  const p = clickPlan(s, { countIn: 1, countInWords: "song", countInGap: 1 }, lengths);
  const said = p.voice.map((v) => [v.ms, v.text]);
  // The count, "in" on the beat before it, the gap beat, room for the name and a pause, and a
  // first beat of plain click: three bars, so the song starts at 6 s. "Go" on the beat before the
  // gap beat, the numbers on the beats before it, every beat at this tempo.
  assert.equal(p.countInMs, 6000);
  assert.deepEqual(said.slice(-4), [[3500, "3"], [4000, "2"], [4500, "1"], [5000, "go"]]);
  // "in" on the beat before the "3"; the name ends half a beat (250 ms) before "in", said once.
  assert.deepEqual(said.slice(0, 2), [[1950, "First Time"], [3000, "in"]]);
  assert.equal(p.voice.filter((v) => v.text === "First Time").length, 1);
  // At 200 BPM (300 ms beats) a 300 ms word won't fit a beat: one every other beat, and more bars.
  const fast = { ...s, bpm: 200, sections: [{ ...sec("intro", "Intro", 2), bpm: 200 }] };
  const f = clickPlan(fast, { countIn: 1, countInWords: "song", countInGap: 0 }, lengths);
  const nums = f.voice.filter((v) => ["3", "2", "1", "go"].includes(v.text)).map((v) => Math.round(v.ms / 300));
  assert.deepEqual(nums.map((b, i) => (i ? b - nums[i - 1]! : 0)), [0, 2, 2, 2], "every other beat");
  const inBeat = Math.round(f.voice.find((v) => v.text === "in")!.ms / 300);
  assert.equal(nums[0]! - inBeat, 2, "“in” two beats before the “3”, at the count's pace");
  assert.equal(Math.round(f.countInMs / 300) - nums.at(-1)!, 1, "go on the last beat before the song with no gap");
  // Asked for every beat, it counts every beat whatever the tempo.
  const every = clickPlan(fast, { countIn: 1, countInWords: "song", countInGap: 0, countPace: "beat" }, lengths).voice.filter((v) => ["3", "2", "1", "go"].includes(v.text)).map((v) => Math.round(v.ms / 300));
  assert.deepEqual(every.map((b, i) => (i ? b - every[i - 1]! : 0)), [0, 1, 1, 1]);
});

test("a section's countdown goes every other beat when a number won't fit in a beat", () => {
  const fast = (sections: Section[]): Song => ({ id: "f", title: "Fast", bpm: 200, sections: sections.map((x) => ({ ...x, bpm: 200 })) });
  const p = planOf(fast([sec("intro", "Intro", 4), sec("chorus", "Chorus", 2)]), { countIn: 0 }, () => 300);
  const nums = p.voice.filter((v) => /^[123]$/.test(v.text)).map((v) => Math.round(v.ms / 300));
  // The chorus at beat 16: "1" on beat 15, "2" on 13, "3" on 11.
  assert.deepEqual(nums, [11, 13, 15]);
});

test("the song count-in with click after the name: the name on its own, then “3, 2, 1, go”", () => {
  // 120 BPM: two bars of click, the name on the third bar's downbeat, two bars of click, then the count.
  const lengths = (k: string) => (k === sayKey("First Time") ? 800 : 300);
  const s = song([sec("intro", "Intro", 2)]);
  const p = clickPlan(s, { countIn: 1, countInWords: "song", countInGap: 1, leadIn: 2, afterName: 2 }, lengths);
  // 2 + 1 (the name) + 2 + the count: "3, 2, 1, go" and the gap beat need 5 beats, so 2 bars;
  // 7 bars, the song at 14 s.
  assert.equal(p.countInMs, 14000);
  const said = p.voice.map((v) => v.text);
  assert.deepEqual(said, ["First Time", "3", "2", "1", "go"], "no “in” on its own");
  assert.equal(p.voice[0]!.ms, 4000);
  assert.deepEqual(p.voice.slice(1).map((v) => v.ms), [11500, 12000, 12500, 13000], "“go” on the beat before the gap beat (13.5 s)");
});
