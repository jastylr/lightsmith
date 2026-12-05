import { COLORS, SAFE_LOOK_DEFAULT_LEVEL, emptyShowControl, safeLookSong, setlistsOf, setOrder, stepCuesFor, triggerFor, newId, type ControlDevice, type Rig, type SafeLookStyle, type ShowControl, type Trigger } from "../core";
import { useState } from "react";
import { cssColor } from "./ColorPicker";
import { GearCard } from "./Gear";
import { StagePreview } from "./StagePreview";
import { ChoiceCards, Dropdown, NumberInput, PageJump, PageSection, Panel, Row, Segmented } from "./controls";
import { Icon } from "./icons";
import { MoreInFull, useReveal } from "./level";
import { useLastHeard, useMidi } from "./midi";
import type { Store } from "./store";
import { TriggerField, triggerText } from "./TriggerField";

/**
 * Show control: the MIDI devices on stage, and what each message starts.
 * Section triggers go by place in the song (pad 1 starts section 1 of
 * whichever song is showing), so one setup covers the whole set; a section
 * can have its own on the Songs page. Lightsmith writes them all into the
 * buttons it makes in QLC+.
 */
export function ShowControlPage({ store, onNext }: { store: Store; onNext: () => void }) {
  const control = store.project.control ?? emptyShowControl();
  // Simple shows what a band needs to step through its songs; jumps, whole-song playback, gear,
  // the safe look's style and QLC+'s channel filter are Full (or shown once set). One "More
  // options" on the page opens them all.
  const more = useReveal();
  const [cheatOpen, setCheatOpen] = useState(false);
  const showListen = more.on || control.listen === "own";
  const showPlay = more.on || !!control.playWithClick || !!control.playWithRecording;
  const showJump = more.on || store.project.songs.some((x) => !!x.trigger);
  const showSafeStyle = more.on || !!control.safeLookStyle;
  const showGear = more.on || (control.gear ?? []).length > 0;
  const inputs = store.showFile?.inputs ?? [];
  const midi = useMidi();
  const heard = useLastHeard();
  const set = (patch: Partial<ShowControl>) => store.setControl({ ...control, ...patch });
  // A learned trigger may bring a new device with it (`withDevices`).
  const setTrigger = (key: "nextSong" | "previousSong" | "safeLook" | "blackout" | "nextSection" | "previousSection" | "playWithClick" | "playWithRecording") => (t: Trigger | undefined, withDevices?: ShowControl) => {
    const base = { ...(withDevices ?? control) };
    if (t) base[key] = t;
    else delete base[key];
    store.setControl(base);
  };
  // Step cueing: the list of messages that move a song on. Learning into the
  // empty field at the end adds one; clearing one removes it.
  const setCue = (i: number) => (t: Trigger | undefined, withDevices?: ShowControl) => {
    const base = withDevices ?? control;
    const cues = [...(base.cues ?? [])];
    if (t) cues[i] = t;
    else cues.splice(i, 1);
    store.setControl({ ...base, cues });
  };
  const step = control.cueing === "step";
  const setSlot = (i: number) => (t: Trigger | undefined, withDevices?: ShowControl) => {
    const base = withDevices ?? control;
    const slots = [...base.slots];
    while (slots.length <= i) slots.push(null);
    slots[i] = t ?? null;
    while (slots.length && slots[slots.length - 1] === null) slots.pop();
    store.setControl({ ...base, slots });
  };

  const { sets, current: currentSet } = setlistsOf(store.project);
  const order = setOrder(store.project, currentSet).filter((o) => o.included);
  const songs = order.map((o) => o.song);
  const slotCount = Math.max(8, ...songs.map((s) => s.sections.length), control.slots.length);
  const universeOptions = [
    ...inputs.map((i) => ({ value: String(i.universe), label: `Universe ${i.universe}`, description: `${i.device} (${i.plugin})` })),
    ...[1, 2, 3, 4, 5, 6, 7, 8].filter((u) => !inputs.some((i) => i.universe === u)).map((u) => ({ value: String(u), label: `Universe ${u}`, description: "Nothing patched here in the show file" })),
  ];
  const updateDevice = (d: ControlDevice) => set({ devices: control.devices.map((x) => (x.id === d.id ? d : x)) });
  const removeDevice = (d: ControlDevice) => {
    const keep = (t?: Trigger | null) => (t && t.device === d.id ? undefined : t);
    store.setControl({
      ...control,
      devices: control.devices.filter((x) => x.id !== d.id),
      slots: control.slots.map((t) => keep(t) ?? null),
      nextSong: keep(control.nextSong) ?? undefined,
      previousSong: keep(control.previousSong) ?? undefined,
      playWithClick: keep(control.playWithClick) ?? undefined,
      playWithRecording: keep(control.playWithRecording) ?? undefined,
      nextSection: keep(control.nextSection) ?? undefined,
      previousSection: keep(control.previousSection) ?? undefined,
      cues: (control.cues ?? []).filter((t) => t.device !== d.id),
      safeLook: keep(control.safeLook) ?? undefined,
      blackout: keep(control.blackout) ?? undefined,
    });
  };

  return (
    <section className="page show-control">
      <header className="page-head no-print">
        <h1>Show control</h1>
        <p className="lead">Run the lights from the stage, with nobody at the laptop: a drum pad, a footswitch or an amp preset moves the show along. Lightsmith writes all of this into the show file it makes for QLC+, so export again after you change anything here.</p>
      </header>
      <PageJump />

      {midi.status === "unsupported" ? (
        <div className="notice no-print">
          <Icon name="info" />
          <span>This browser can't hear MIDI, so triggers are typed in. To set them by playing your pads and switches, open Lightsmith in Chrome or Edge.</span>
        </div>
      ) : midi.status !== "on" ? (
        <div className="notice no-print midi-start">
          <Icon name="midi" />
          <span>Plug in your devices, then let Lightsmith listen. Your browser will ask first. Nothing is sent to your devices.</span>
          <button type="button" className="primary" onClick={() => void midi.start()} disabled={midi.status === "asking"}>
            Listen for MIDI
          </button>
        </div>
      ) : (
        <div className="notice good no-print">
          <Icon name="midi" />
          <span>
            {midi.ports.length ? (
              <>
                Lightsmith can hear every MIDI input on this computer, for Learn: {midi.ports.join(", ")}. (QLC+ listens only to the one patched to its universe.){" "}
              </>
            ) : (
              "Listening, but no MIDI devices are plugged in yet. "
            )}
            {heard ? (
              <>
                Last heard: <strong>{heard.port}</strong>, channel {heard.channel}, {heard.kind === "note" ? `note ${heard.number}` : heard.kind === "cc" ? `CC ${heard.number}` : `program change ${heard.number}`}.
              </>
            ) : (
              "Play something to check it's coming through."
            )}
          </span>
        </div>
      )}

      <PageSection className="no-print" title="Devices" description="Each thing on stage that sends MIDI: the QLC+ universe its input is patched to (QLC+'s Inputs/Outputs tab), and the MIDI channel it sends on. Learn adds a device by itself the first time it hears one.">
        <Panel
          title="On stage"
          actions={
            <button type="button" className="ghost small" onClick={() => set({ devices: [...control.devices, { id: newId("dev"), name: `Device ${control.devices.length + 1}`, universe: inputs.find((i) => i.plugin === "MIDI")?.universe ?? 3, channel: 1 }] })}>
              <Icon name="plus" size={14} /> Add a device
            </button>
          }
        >
          {control.devices.length === 0 ? (
            <Row hint="No devices yet. Use Learn on any trigger below, or add one by hand." />
          ) : (
            control.devices.map((d) => (
              <Row key={d.id} className="device-prow" label={<input className="text-input device-name" value={d.name} onChange={(e) => updateDevice({ ...d, name: e.target.value })} aria-label="Device name" />} hint={d.port ? `Heard as “${d.port}”` : undefined}>
                <span className="inline-label">QLC+ input</span>
                <Dropdown label="QLC+ input universe" value={String(d.universe)} options={universeOptions} onChange={(u) => updateDevice({ ...d, universe: Number(u) })} />
                <span className="inline-label">Channel</span>
                <NumberInput label="MIDI channel" value={d.channel} min={1} max={16} onChange={(c) => updateDevice({ ...d, channel: Math.round(c) })} />
                <button type="button" className="ghost small icon-only danger" onClick={() => removeDevice(d)} aria-label={`Remove ${d.name}`} title="Remove this device and its triggers">
                  <Icon name="trash" size={15} />
                </button>
              </Row>
            ))
          )}
        </Panel>
        {showListen ? (
        <Panel title="In QLC+">
          <Row label="QLC+ listens to" hint={control.listen === "own" ? "Each input only hears its device's channel. Use this if you've mapped QLC+ buttons yourself that would stop working otherwise." : "Every MIDI channel, so devices sharing one input (through a MIDI hub) still tell apart. Lightsmith sets this on each input it uses."}>
            <Segmented
              label="QLC+ listens to"
              value={control.listen ?? "any"}
              options={[
                { value: "any", label: "Any channel" },
                { value: "own", label: "Each device's channel" },
              ]}
              onChange={(listen: "any" | "own") => set({ listen })}
            />
          </Row>
        </Panel>
        ) : (
          <MoreInFull hidden={1} what="settings" onShow={more.show} />
        )}
      </PageSection>

      <PageSection className="no-print" title="Sections" description="How a song moves from one section to the next. A section can also have a trigger of its own, on its Timing tab on the Songs page.">
        <Panel title="How sections are cued">
          <Row stack>
            <ChoiceCards
              label="How sections are cued"
              value={control.cueing ?? "jump"}
              onChange={(cueing: "jump" | "step") => set({ cueing })}
              options={[
                { value: "step", title: "Step through each song", text: "Each cue moves the song on to its next section, in order. Best when the cues come from what the band already does, like a guitarist's scene switches, which repeat through a song." },
                { value: "jump", title: "A trigger per section", text: "Each section has its own trigger that starts it straight away. Best with a pad or button per section, or someone at the laptop." },
              ]}
            />
          </Row>
        </Panel>
        {step ? (
          <>
            <Panel
              title="Cues"
              description="Any of these moves whichever song is showing on to its next section. Add every switch that marks a section change, such as each scene switch on a guitar modeler. Linked sections move on by themselves."
              footer="QLC+ 5 answers every message in this list. QLC+ 4 answers only one message per control, so with QLC+ 4 have each device also send one shared message (many modelers can send two per switch) and make that your only cue."
            >
              {(control.cues ?? []).map((t, i) => (
                <Row key={`${t.device}/${t.kind}/${t.number}/${i}`} label={`Cue ${i + 1}`} hint="Moves the song on">
                  <TriggerField label={`cue ${i + 1}`} value={t} control={control} inputs={inputs} onChange={setCue(i)} />
                </Row>
              ))}
              <Row label="Add a cue" hint="Learn, then press the switch">
                <TriggerField key={`add-${(control.cues ?? []).length}`} label="a new cue" value={undefined} inherited="Not set" control={control} inputs={inputs} onChange={setCue((control.cues ?? []).length)} />
              </Row>
            </Panel>
            <Panel title="When a cue is missed or doubled">
              <Row label="Previous section">
                <TriggerField label="Previous section" value={control.previousSection} control={control} inputs={inputs} onChange={setTrigger("previousSection")} />
              </Row>
              <Row label="Next section">
                <TriggerField label="Next section" value={control.nextSection} control={control} inputs={inputs} onChange={setTrigger("nextSection")} />
              </Row>
            </Panel>
          </>
        ) : (
          <Panel title="A trigger per place in the song" description="The first starts section 1 of whichever song is showing, the second section 2, and so on: set it up once for the whole set.">
            {Array.from({ length: slotCount }, (_, i) => {
              const names = songs.flatMap((s) => (s.sections[i] ? [s.sections[i]!.name] : []));
              const unique = [...new Set(names)];
              return (
                <Row key={i} className="slot-prow" label={`Section ${i + 1}`} hint={unique.length ? unique.slice(0, 4).join(", ") + (unique.length > 4 ? " …" : "") : "No song has this many sections yet"}>
                  <TriggerField label={`section ${i + 1}`} value={control.slots[i] ?? undefined} control={control} inputs={inputs} onChange={setSlot(i)} />
                </Row>
              );
            })}
          </Panel>
        )}
      </PageSection>

      <PageSection
        className="no-print"
        title="Songs"
        description={
          <>
            Moving through the set{sets.length > 1 ? <> (now <strong>{currentSet.name}</strong>; choose another set on the Export page)</> : null}, in order or straight to a song.
          </>
        }
      >
        <Panel title="Previous and next">
          <Row label="Previous song">
            <TriggerField label="Previous song" value={control.previousSong} control={control} inputs={inputs} onChange={setTrigger("previousSong")} />
          </Row>
          <Row label="Next song">
            <TriggerField label="Next song" value={control.nextSong} control={control} inputs={inputs} onChange={setTrigger("nextSong")} />
          </Row>
        </Panel>
        {showPlay && (
        <Panel
          title="Play a whole song"
          description="For a song played start to finish against its click track or recording: every section and event runs in time by itself, so nobody cues anything. The message starts the song that's showing from the top; the same message again stops it. Each song gets these when its click track or recording goes into the show."
        >
          <Row label="With its click track">
            <TriggerField label="Play the song with its click track" value={control.playWithClick} control={control} inputs={inputs} onChange={setTrigger("playWithClick")} />
          </Row>
          <Row label="With its recording">
            <TriggerField label="Play the song with its recording" value={control.playWithRecording} control={control} inputs={inputs} onChange={setTrigger("playWithRecording")} />
          </Row>
        </Panel>
        )}
        {showJump && (
        <Panel title="Jump to a song" description="Optional: a trigger that goes straight to a song, such as a different preset on your amp modeler for each one.">
          {order.map(({ song }, i) => (
            <Row key={song.id} label={`${i + 1}. ${song.title || "Untitled song"}`}>
              <TriggerField
                label={`jump to ${song.title}`}
                value={song.trigger}
                control={control}
                inputs={inputs}
                onChange={(t, withDevices) => {
                  if (withDevices) store.setControl(withDevices);
                  store.updateSong({ ...song, trigger: t });
                }}
              />
            </Row>
          ))}
        </Panel>
        )}
        <MoreInFull hidden={(showPlay ? 0 : 1) + (showJump ? 0 : 1)} what="groups of settings" onShow={more.show} />
      </PageSection>

      <PageSection className="no-print" title="Safe look and blackout" description="One of each for the whole set, beside the song pages in QLC+.">
        <Panel title="Triggers">
          <Row label="Safe look" hint="Stops whatever is running and brings up a steady wash, the moving heads at home: for talking between songs, or getting out of trouble. The next cue carries on from where the song was.">
            <TriggerField label="Safe look" value={control.safeLook} control={control} inputs={inputs} onChange={setTrigger("safeLook")} />
          </Row>
          <Row label="Blackout" hint="Switches QLC+'s blackout on, and off again.">
            <TriggerField label="Blackout" value={control.blackout} control={control} inputs={inputs} onChange={setTrigger("blackout")} />
          </Row>
        </Panel>
        {!showSafeStyle && <MoreInFull hidden={1} what="settings" onShow={more.show} />}
        {showSafeStyle && <SafeLookEditor style={control.safeLookStyle ?? {}} rig={store.project.rig} onChange={(safeLookStyle) => set({ safeLookStyle: Object.keys(safeLookStyle).length ? safeLookStyle : undefined })} />}
      </PageSection>

      {showGear && <GearCard control={control} onChange={store.setControl} fixtures={store.fixtures} inputUniverses={inputs.map((i) => i.universe)} />}

      <PageSection
        className="cheat-sheet"
        title={`Cheat sheet${sets.length > 1 ? `: ${currentSet.name}` : ""}`}
        description={<span className="no-print">What each pad, switch and preset does, song by song. Print it and tape it to the floor or the laptop.</span>}
        control={
          <span className="cheat-controls no-print">
            <button type="button" className="ghost" onClick={() => setCheatOpen(!cheatOpen)} aria-expanded={cheatOpen}>
              <Icon name={cheatOpen ? "chevronUp" : "chevronDown"} size={16} /> {cheatOpen ? "Hide it" : "Show it"}
            </button>
            <button type="button" className="ghost" onClick={() => window.print()} title="Print the cheat sheet (it prints whether it's shown here or not)">
              <Icon name="printer" size={16} /> Print
            </button>
          </span>
        }
      >
        {/* Folded on screen (it repeats every trigger, song by song); always printed. */}
        <div className={cheatOpen ? "cheat-body" : "cheat-body folded"}>
        <Panel title="The whole set">
        <table className="cheat-table cheat-global">
          <tbody>
            {(
              [
                ["Previous song", control.previousSong],
                ["Next song", control.nextSong],
                ...(control.playWithClick ? ([["Play the song with its click track", control.playWithClick]] as const) : []),
                ...(control.playWithRecording ? ([["Play the song with its recording", control.playWithRecording]] as const) : []),
                ["Safe look", control.safeLook],
                ["Blackout", control.blackout],
                ...(step
                  ? ([
                      ["Previous section", control.previousSection],
                      ["Next section", control.nextSection],
                      ...(control.cues ?? []).map((t, i) => [`Cue ${i + 1}: next section`, t] as const),
                    ] as const)
                  : []),
              ] as const
            ).map(([what, t]) => (
              <tr key={what}>
                <th scope="row">{what}</th>
                <td>{triggerText(t, control)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </Panel>
        {order.map(({ song }, n) => (
          <Panel key={song.id} className="cheat-song" title={`${n + 1}. ${song.title || "Untitled song"}`} description={song.trigger ? `Jump here with ${triggerText(song.trigger, control)}` : undefined}>
            <table className="cheat-table">
              <tbody>
                {song.sections.map((s, i) => {
                  if (step) {
                    const prev = song.sections[i - 1];
                    return (
                      <tr key={s.id}>
                        <th scope="row">
                          {i + 1}. {s.name}
                        </th>
                        <td>
                          {prev?.autoAdvance ? `Straight after ${prev.name}` : s.trigger ? triggerText(s.trigger, control) : stepCuesFor(control, song).length ? "Next cue" : <span className="missing">No cues set up</span>}
                        </td>
                      </tr>
                    );
                  }
                  const t = triggerFor(control, s, i);
                  return (
                    <tr key={s.id}>
                      <th scope="row">
                        {i + 1}. {s.name}
                      </th>
                      <td className={t ? "" : "missing"}>
                        {t ? triggerText(t, control) : "No trigger"}
                        {s.trigger && <small> (its own)</small>}
                        {s.autoAdvance && i < song.sections.length - 1 && <small> · goes straight into {song.sections[i + 1]!.name}</small>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
        ))}
        </div>
      </PageSection>

      <div className="page-actions no-print">
        <button className="primary" onClick={onNext}>
          Continue to export
        </button>
      </div>
    </section>
  );
}

const SAFE_LEVELS = [
  { level: 0.15, label: "Very dim" },
  { level: 0.3, label: "Dim" },
  { level: SAFE_LOOK_DEFAULT_LEVEL, label: "Medium" },
  { level: 0.8, label: "Bright" },
];
const SAFE_SWATCHES = ["warmWhite", "white", "amber", "lavender", "steelBlue", "midnight", "deepTeal", "plum"];

/** The safe look's color, brightness and moving heads, with a preview. Left alone it's a medium warm-white wash. */
function SafeLookEditor({ style, rig, onChange }: { style: SafeLookStyle; rig: Rig; onChange: (s: SafeLookStyle) => void }) {
  const color = style.color ?? "warmWhite";
  const level = style.level ?? SAFE_LOOK_DEFAULT_LEVEL;
  const put = (patch: Partial<SafeLookStyle>) => {
    const next: SafeLookStyle = { ...style, ...patch };
    if (next.color === undefined || next.color === "warmWhite") delete next.color;
    if (next.level === undefined || next.level === SAFE_LOOK_DEFAULT_LEVEL) delete next.level;
    if (next.heads !== "off") delete next.heads;
    onChange(next);
  };
  const section = safeLookSong(style).sections[0]!;
  const named = (c: string) => (c.startsWith("#") ? c : (COLORS.find((x) => x.id === c)?.label ?? c));
  return (
    <Panel title="The safe look" className="safe-look">
      <Row stack className="safe-look-preview-row">
        <div className="safe-look-preview" aria-hidden="true">
          {rig.fixtures.length ? <StagePreview section={section} rig={rig} compact /> : <p className="hint">Set up your stage to see a preview.</p>}
        </div>
      </Row>
      <Row label="Color" hint={`${named(color)}. A color you choose goes on every light, the front lights too.`}>
        <div className="safe-swatches" role="radiogroup" aria-label="Safe look color">
          {[...SAFE_SWATCHES, ...(SAFE_SWATCHES.includes(color) || color.startsWith("#") ? [] : [color])].map((c) => (
            <button key={c} type="button" role="radio" aria-checked={color === c} className={color === c ? "lo on" : "lo"} onClick={() => put({ color: c })} title={named(c)} aria-label={named(c)}>
              <i style={{ background: cssColor(c) }} />
            </button>
          ))}
          <label className={color.startsWith("#") ? "safe-custom on" : "safe-custom"} title="Any color">
            <input type="color" value={color.startsWith("#") ? color : "#ffbe78"} onChange={(e) => put({ color: e.target.value })} aria-label="Custom safe look color" />
            Other
          </label>
        </div>
      </Row>
      <Row label="Brightness">
        <Segmented label="Safe look brightness" value={String(SAFE_LEVELS.find((x) => x.level === level)?.level ?? SAFE_LOOK_DEFAULT_LEVEL)} onChange={(v) => put({ level: Number(v) })} options={SAFE_LEVELS.map((x) => ({ value: String(x.level), label: x.label, title: `${Math.round(x.level * 100)}%` }))} />
      </Row>
      <Row label="Moving heads" hint="Either way they go to their home position, ready for the next song.">
        <Segmented label="Moving heads in the safe look" value={style.heads ?? "home"} onChange={(v) => put({ heads: v as SafeLookStyle["heads"] })} options={[{ value: "home", label: "Lit" }, { value: "off", label: "Dark" }]} />
      </Row>
    </Panel>
  );
}
