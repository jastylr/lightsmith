/**
 * The band's gear, driven by the show: the devices (on Show control) and
 * what each section sends them as it starts (on a section's Timing tab).
 */
import { GEAR_KINDS, newId, sceneOf, withScene, type GearDevice, type GearKind, type GearMessage, type Section, type ShowControl, type WsFixture } from "../core";
import { Dropdown, Field, NumberInput, PageSection, Panel, Row } from "./controls";
import { Icon } from "./icons";

const KIND_OPTIONS = (Object.keys(GEAR_KINDS) as GearKind[]).map((k) => ({ value: k, label: GEAR_KINDS[k].label }));

/** The gear on the Show control page: each device, the QLC+ universe that sends to it, and its MIDI channel. */
export function GearCard({ control, onChange, fixtures, inputUniverses }: { control: ShowControl; onChange: (c: ShowControl) => void; fixtures: WsFixture[]; inputUniverses: number[] }) {
  const gear = control.gear ?? [];
  const save = (next: GearDevice[]) => onChange({ ...control, gear: next.length ? next : undefined });
  const update = (d: GearDevice) => save(gear.map((x) => (x.id === d.id ? d : x)));
  // A free universe: past the lights, the inputs and the other gear.
  const used = new Set([...fixtures.map((f) => f.universe + 1), ...inputUniverses, ...gear.map((d) => d.universe)]);
  const free = () => {
    let u = Math.max(1, ...used) + 1;
    while (used.has(u)) u++;
    return u;
  };
  const clash = (d: GearDevice) =>
    fixtures.some((f) => f.universe + 1 === d.universe) ? "Lights are on this universe: pick an empty one." : gear.some((x) => x.id !== d.id && x.universe === d.universe) ? `${gear.find((x) => x.id !== d.id && x.universe === d.universe)!.name} uses this universe too: give each its own.` : undefined;
  return (
    <PageSection className="no-print gear-card" title="Your gear" description="Gear the show switches for you: a section can change your amp modeler's scene as it starts, so one GO press (or the click track's timeline) changes the lights and your sound together. Choose the scenes on each section's Timing tab.">
      <Panel
        title="Devices"
        description="QLC+ sends to each from a universe of its own, patched in QLC+'s Inputs/Outputs to the MIDI port that reaches it."
        actions={
          <Dropdown
            label="Add gear"
            value={"" as GearKind}
            placeholder="Add gear…"
            options={KIND_OPTIONS}
            onChange={(kind: GearKind) => {
              const name = kind === "quad-cortex" ? "Quad Cortex" : kind === "ax8" ? "AX8" : `Gear ${gear.length + 1}`;
              save([...gear, { id: newId("gear"), name, kind, universe: free(), channel: GEAR_KINDS[kind].channel }]);
            }}
          />
        }
      >
        {gear.length === 0 ? (
          <Row hint="No gear yet. Add your amp modeler with Add gear." />
        ) : (
          gear.map((d) => (
            <Row key={d.id} className={`device-prow${clash(d) ? " prow-warn" : ""}`} label={<input className="text-input device-name" value={d.name} onChange={(e) => update({ ...d, name: e.target.value })} aria-label="Gear name" />} hint={clash(d)}>
              <Dropdown label="Kind of gear" value={d.kind} options={KIND_OPTIONS} onChange={(kind) => update({ ...d, kind })} />
              <span className="inline-label">Universe</span>
              <NumberInput label="QLC+ universe" value={d.universe} min={1} max={64} onChange={(u) => update({ ...d, universe: Math.round(u) })} />
              <span className="inline-label">Channel</span>
              <NumberInput label="MIDI channel it listens on" value={d.channel} min={1} max={16} onChange={(c) => update({ ...d, channel: Math.round(c) })} />
              <button type="button" className="ghost small icon-only danger" onClick={() => save(gear.filter((x) => x.id !== d.id))} aria-label={`Remove ${d.name}`} title="Remove this gear (sections forget what they sent it)">
                <Icon name="trash" size={15} />
              </button>
            </Row>
          ))
        )}
        {gear.length > 0 && (
          <Row stack>
            <details className="gear-help">
              <summary>Setting it up in QLC+ and on the gear</summary>
              <ol>
                <li>In QLC+'s Inputs/Outputs, select each gear's universe ({gear.map((d) => `${d.universe} for ${d.name}`).join(", ")}) and tick <strong>Output</strong> on a MIDI port of your interface. On the H4MIDI WC, use a different USB port for each (Port 2, Port 3…), then in HxMIDI Tools route that port to the output that reaches the device.</li>
                <li>Save the show, load it here again (Replace or add files on the Stage page), and export. Lightsmith sets each output to Control Change on the gear's channel.</li>
                <li>On the gear, set the MIDI channel it listens on to the one above. On the Quad Cortex, scenes answer CC 43; on the AX8, Scene Select is CC 34 by default (I/O → MIDI).</li>
                <li>Check it before a gig: with MIDI Monitor (free, for the Mac) watching the port, start sections in QLC+ and see the messages go out.</li>
              </ol>
              <p className="hint">QLC+ sends a value only when it changes. If you switch a scene by hand mid-song, a section asking for the scene QLC+ last sent won't send it again. The click track's timeline sends each song's first scene for sure.</p>
            </details>
          </Row>
        )}
      </Panel>
    </PageSection>
  );
}

/** What a section sends the gear as it starts: a scene per device, and any other control changes. */
export function SectionGear({ s, gear, onChange }: { s: Section; gear: GearDevice[]; onChange: (p: Partial<Section>) => void }) {
  if (!gear.length) return null;
  const messages = s.gear ?? [];
  const save = (next: GearMessage[]) => onChange({ gear: next.length ? next : undefined });
  const sceneCcs = new Set(gear.flatMap((d) => (GEAR_KINDS[d.kind].sceneCc === undefined ? [] : [`${d.id}/${GEAR_KINDS[d.kind].sceneCc}`])));
  const others = messages.map((m, i) => ({ m, i })).filter(({ m }) => !sceneCcs.has(`${m.device}/${m.cc}`));
  const editAt = (i: number, p: Partial<GearMessage>) => save(messages.map((m, k) => (k === i ? { ...m, ...p } : m)));
  return (
    <div className="section-gear">
      <h4 className="subhead">Your gear, as it starts</h4>
      <div className="gear-scenes">
        {gear
          .filter((d) => GEAR_KINDS[d.kind].scenes)
          .map((d) => {
            const scene = sceneOf(s, d);
            return (
              <Field key={d.id} label={d.name}>
                <Dropdown
                  label={`${d.name} scene`}
                  value={scene === undefined ? "" : String(scene)}
                  options={[{ value: "", label: "No change" }, ...GEAR_KINDS[d.kind].scenes!.map((n, k) => ({ value: String(k), label: `Scene ${n}` }))]}
                  onChange={(v) => onChange({ gear: withScene(s, d, v === "" ? undefined : Number(v)) })}
                />
              </Field>
            );
          })}
      </div>
      {others.map(({ m, i }) => (
        <div key={i} className="gear-message">
          <Dropdown label="Send to" value={m.device} options={gear.map((d) => ({ value: d.id, label: d.name }))} onChange={(device) => editAt(i, { device })} />
          <span className="gear-cc">
            <NumberInput label="Controller (CC) number" value={m.cc} min={0} max={127} suffix="CC" onChange={(cc) => editAt(i, { cc: Math.round(cc) })} />
            <NumberInput label="Value" value={m.value} min={0} max={127} suffix="value" onChange={(value) => editAt(i, { value: Math.round(value) })} />
          </span>
          <button type="button" className="icon-button danger" onClick={() => save(messages.filter((_, k) => k !== i))} aria-label="Remove this message" title="Remove this message">
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
      <button type="button" className="ghost small" onClick={() => save([...messages, { device: gear[0]!.id, cc: 80, value: 127 }])} title="Any MIDI control change, sent as the section starts: an effect on or off, the tuner, a looper">
        <Icon name="plus" size={14} /> Send another control change
      </button>
      <p className="hint">Sent the moment the section starts, by its button, the next cue or the timeline. “No change” leaves the gear where it is.</p>
    </div>
  );
}
