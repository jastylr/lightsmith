/**
 * The band's gear, driven by the show: a section can switch an amp
 * modeler's scene (or send any MIDI control change) as it starts, so a
 * GO press, or the click track's timeline, changes the lights and the
 * guitar sound together.
 *
 * How QLC+ does it: a universe can send MIDI instead of DMX. Patched to a
 * MIDI port in "Control Change" mode, channel N of the universe goes out as
 * CC N-1, its value halved (0–255 → 0–127), on the port's MIDI channel, and
 * only when it changes. Lightsmith puts a QLC+ generic fixture of 128
 * channels on that universe and sets its channels from the sections' scenes.
 * Its channels are made LTP (they keep their last value when a scene stops,
 * so the amp stays on its scene instead of falling back to scene A) and
 * excluded from fades (so a fade never sends the values in between).
 *
 * Program changes (presets, kits) can't be sent this way: in its Program
 * Change mode QLC+ writes three bytes, which a device reads as two program
 * changes. So this covers control changes only.
 */
import type { Section } from "./model";
import { childElements, childText, el, firstChild, getAttr, textEl, type XmlElement } from "./xml";
import type { Workspace } from "./workspace";

export type GearKind = "quad-cortex" | "ax8" | "other";

/** A piece of gear the show sends MIDI to. */
export interface GearDevice {
  id: string;
  name: string;
  kind: GearKind;
  /** The QLC+ universe whose output goes to it, as QLC+ numbers them (4 = "Universe 4"). */
  universe: number;
  /** The MIDI channel it listens on, 1–16. */
  channel: number;
}

/** One control change, sent as a section starts. */
export interface GearMessage {
  device: string;
  /** Controller number, 0–127. */
  cc: number;
  /** 0–127. */
  value: number;
}

/** What each kind of gear understands, as Lightsmith offers it. */
export const GEAR_KINDS: Record<GearKind, { label: string; sceneCc?: number; scenes?: string[]; channel: number }> = {
  "quad-cortex": { label: "Neural DSP Quad Cortex", sceneCc: 43, scenes: ["A", "B", "C", "D", "E", "F", "G", "H"], channel: 1 },
  ax8: { label: "Fractal Audio AX8", sceneCc: 34, scenes: ["1", "2", "3", "4", "5", "6", "7", "8"], channel: 1 },
  other: { label: "Other MIDI gear", channel: 1 },
};

/** The scene a section switches a device to (its index), if it does. */
export function sceneOf(s: Pick<Section, "gear">, d: GearDevice): number | undefined {
  const cc = GEAR_KINDS[d.kind].sceneCc;
  return cc === undefined ? undefined : s.gear?.find((m) => m.device === d.id && m.cc === cc)?.value;
}

/** A section's messages with one device's scene set (or cleared, with undefined). */
export function withScene(s: Pick<Section, "gear">, d: GearDevice, scene: number | undefined): GearMessage[] | undefined {
  const cc = GEAR_KINDS[d.kind].sceneCc!;
  const rest = (s.gear ?? []).filter((m) => !(m.device === d.id && m.cc === cc));
  const next = scene === undefined ? rest : [...rest, { device: d.id, cc, value: scene }];
  return next.length ? next : undefined;
}

/** The fixture name Lightsmith gives a device's MIDI channels in QLC+. */
export const GEAR_PREFIX = "Lightsmith gear: ";
export const gearFixtureName = (d: Pick<GearDevice, "name">) => `${GEAR_PREFIX}${d.name.trim() || "Gear"}`;
export const isGearFixture = (name: string) => name.startsWith(GEAR_PREFIX);

const CHANNELS = 128;

/**
 * Make sure each device has its fixture in the show (on its universe, with
 * LTP channels that don't fade) and its universe exists; set the MIDI
 * output's mode and channel where an output is patched. Returns each
 * device's fixture ID, and notes for the user (a universe with lights on
 * it, an output still to patch).
 */
export function ensureGear(ws: Workspace, devices: GearDevice[]): { fixtures: Map<string, number>; notes: string[] } {
  const engine = ws.engine;
  const notes: string[] = [];
  const fixtures = new Map<string, number>();
  const all = childElements(engine, "Fixture");
  const io = firstChild(engine, "InputOutputMap");
  for (const d of devices) {
    const uni = Math.max(1, Math.round(d.universe)) - 1;
    const name = gearFixtureName(d);
    const lights = all.filter((f) => Number(childText(f, "Universe")) === uni && !isGearFixture(childText(f, "Name") ?? ""));
    if (lights.length) {
      notes.push(`${d.name}: Universe ${uni + 1} has lights on it. Give ${d.name} an empty universe on the Show control page, so its MIDI doesn't mix with them.`);
      continue;
    }
    let f = all.find((x) => childText(x, "Name") === name);
    const list = Array.from({ length: CHANNELS }, (_, i) => i).join(",");
    const id = f ? Number(childText(f, "ID")) : Math.max(-1, ...childElements(engine, "Fixture").map((x) => Number(childText(x, "ID")))) + 1;
    const fresh = el("Fixture", {}, [
      textEl("Manufacturer", "Generic"),
      textEl("Model", "Generic"),
      textEl("Mode", `${CHANNELS} Channel`),
      textEl("ID", id),
      textEl("Name", name),
      textEl("Universe", uni),
      textEl("Address", 0),
      textEl("Channels", CHANNELS),
      textEl("ExcludeFade", list),
      textEl("ForcedLTP", list),
    ]);
    if (f) engine.children[engine.children.indexOf(f)] = fresh;
    else {
      // After the last fixture, so QLC+ reads it with the others.
      const last = childElements(engine, "Fixture").at(-1);
      engine.children.splice(last ? engine.children.indexOf(last) + 1 : 0, 0, fresh);
    }
    f = fresh;
    fixtures.set(d.id, id);

    // The universe, named for the device if Lightsmith makes it.
    if (io) {
      let u = childElements(io, "Universe").find((x) => Number(getAttr(x, "ID") ?? -1) === uni);
      if (!u) {
        // QLC+ expects universes in order, with none missing.
        for (let k = 0; k <= uni; k++) {
          if (childElements(io, "Universe").some((x) => Number(getAttr(x, "ID") ?? -1) === k)) continue;
          const made = el("Universe", { Name: k === uni ? d.name : `Universe ${k + 1}`, ID: k }, []);
          const after = childElements(io, "Universe").filter((x) => Number(getAttr(x, "ID")) < k).at(-1);
          io.children.splice(after ? io.children.indexOf(after) + 1 : 0, 0, made);
        }
        u = childElements(io, "Universe").find((x) => Number(getAttr(x, "ID") ?? -1) === uni)!;
      }
      const out = firstChild(u, "Output");
      if (out && getAttr(out, "Plugin") === "MIDI") setOutputParams(out, d.channel);
      else notes.push(`${d.name}: in QLC+'s Inputs/Outputs, on Universe ${uni + 1}, tick Output on the MIDI port that goes to it, then save and load the show here again (or set that output to Control Change on channel ${d.channel} in its settings).`);
    } else notes.push(`${d.name}: patch Universe ${uni + 1}'s Output to its MIDI port in QLC+'s Inputs/Outputs.`);
  }
  return { fixtures, notes };
}

/** A MIDI output's mode (Control Change) and channel, as QLC+ reads them when it opens the show. */
function setOutputParams(out: XmlElement, channel: number) {
  let params = firstChild(out, "PluginParameters");
  if (!params) {
    params = el("PluginParameters", {}, []);
    out.children.push(params);
  }
  const ch = String(Math.max(1, Math.min(16, Math.round(channel))) - 1);
  params.attrs = [...params.attrs.filter(([k]) => k !== "midichannel" && k !== "mode"), ["midichannel", ch], ["mode", "Control Change"]];
}

/** A MIDI value (0–127) as the channel value that sends it (QLC+ halves it). */
export const dmxFor = (midi: number) => Math.max(0, Math.min(127, Math.round(midi))) * 2;

/** The values a section's messages set: fixture ID → channel → value. */
export function gearValues(messages: GearMessage[] | undefined, fixtures: Map<string, number>): Map<number, Map<number, number>> {
  const out = new Map<number, Map<number, number>>();
  for (const m of messages ?? []) {
    const fid = fixtures.get(m.device);
    if (fid === undefined || m.cc < 0 || m.cc > 127) continue;
    if (!out.has(fid)) out.set(fid, new Map());
    out.get(fid)!.set(Math.round(m.cc), dmxFor(m.value));
  }
  return out;
}

/**
 * QLC+ sends only values that change, so the first scene of a song might not
 * go out (the device was left on it, or changed by hand since). Before a
 * count-in, the click timeline sets each of the first section's messages to
 * a neighbouring value for a moment, then the section sets it for real.
 */
export function primeValues(messages: GearMessage[] | undefined, fixtures: Map<string, number>): Map<number, Map<number, number>> {
  return gearValues(
    (messages ?? []).map((m) => ({ ...m, value: m.value > 0 ? m.value - 1 : m.value + 1 })),
    fixtures,
  );
}
