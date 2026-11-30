import { useEffect, useMemo, useRef, useState } from "react";
import { buildChaser, CHASER_FEELS, CHASER_SHAPES, COLORS, colorById, darkStage, type ChaserColors, type ChaserFeel, type ChaserShape, type ChaserSpec, type Rig, type Section, type Sequence } from "../core";
import { ChoiceCards, Dropdown, Field, Segmented } from "./controls";
import { Icon } from "./icons";
import { cssColor } from "./ColorPicker";
import { LightPicker, type Light } from "./LightPicker";
import { StagePreview } from "./StagePreview";

/**
 * The chaser builder: a chaser from a few plain questions (which lights, how it moves,
 * its colors, how fast, how it feels, how it plays), with the result running on the
 * stage as you choose. It makes an ordinary chaser, to change step by step afterwards.
 */
export function ChaserBuilderDialog({
  s,
  rig,
  lights,
  palette,
  taken,
  onCreate,
  onClose,
}: {
  s: Section;
  rig: Rig;
  lights: Light[];
  /** The section's own colors. */
  palette: string[];
  /** Names already used, so the new one's is its own. */
  taken: string[];
  onCreate: (q: Sequence) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const backdrop = lights.filter((l) => l.role === "backdrop").map((l) => l.id);
  const [chosen, setChosen] = useState<number[]>(backdrop.length >= 2 ? backdrop : lights.map((l) => l.id));
  const [shape, setShape] = useState<ChaserShape>("across");
  const [from, setFrom] = useState<"left" | "right">("left");
  const [colorMode, setColorMode] = useState<ChaserColors["mode"]>("one");
  const [one, setOne] = useState("white");
  const [two, setTwo] = useState<[string, string]>(["red", "blue"]);
  const [step, setStep] = useState(1);
  const [feel, setFeel] = useState<ChaserFeel>("snap");
  const [plays, setPlays] = useState<ChaserSpec["plays"]>("loop");
  const [over, setOver] = useState<"dark" | "look">("dark");
  // The moving heads among the chosen lights: stay where the section points them, one place, or the places in turn.
  const positions = rig.positions ?? [];
  const [aimMode, setAimMode] = useState<"stay" | "at" | "cycle">("stay");
  const [aimAt, setAimAt] = useState(positions[0]?.id ?? "home");
  const hasMovers = chosen.some((id) => lights.find((l) => l.id === id)?.role === "mover");
  const shapeLabel = CHASER_SHAPES.find((x) => x.id === shape)!.label;
  const [name, setName] = useState("");
  const uniqueName = (base: string) => {
    let n = base;
    for (let k = 2; taken.includes(n); k++) n = `${base} (${k})`;
    return n;
  };
  const colors: ChaserColors = colorMode === "one" ? { mode: "one", color: one } : colorMode === "two" ? { mode: "two", a: two[0], b: two[1] } : colorMode === "palette" ? { mode: "palette", colors: palette.length ? palette : ["white"] } : { mode: "rainbow" };
  const aim: ChaserSpec["aim"] = !hasMovers || aimMode === "stay" ? undefined : aimMode === "at" ? { mode: "at", id: aimAt } : { mode: "cycle", ids: positions.map((p) => p.id) };
  const spec: ChaserSpec = { name: name.trim() || uniqueName(shapeLabel), lights: chosen, shape, from, colors, step, feel, plays, aim };
  const draft = useMemo(() => buildChaser(spec, rig), [JSON.stringify(spec), rig]); // eslint-disable-line react-hooks/exhaustive-deps
  // On a dark stage the chaser shows on its own; over the section's look, as it will in the show.
  const stage: Section = { ...(over === "dark" ? darkStage(s, rig) : s), sequences: [{ id: draft.id, delay: 0 }], stops: undefined, transition: "snap" };
  const bpb = s.beatsPerBar;
  const speeds = [
    { value: "0.25", label: "16th" },
    { value: "0.5", label: "8th" },
    { value: "1", label: "Beat" },
    { value: "2", label: "2 beats" },
    { value: String(bpb), label: "Bar" },
  ];
  const ms = Math.round((step * 60000) / s.bpm);
  const create = () => {
    onCreate({ ...draft, name: spec.name });
    ref.current?.close();
  };
  const swatches = (value: string, onPick: (c: string) => void, label: string) => (
    <span className="event-colors" role="radiogroup" aria-label={label}>
      {COLORS.map((c) => (
        <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.label} title={c.label} className={value === c.id ? "event-swatch on" : "event-swatch"} style={{ background: cssColor(c.id) }} onClick={() => onPick(c.id)} />
      ))}
    </span>
  );
  return (
    <dialog ref={ref} className="library chaser-builder" aria-labelledby="builder-title" onClose={onClose} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
      <div className="library-box">
        <header className="variations-head">
          <div>
            <h2 id="builder-title">Build a chaser</h2>
            <p className="hint">A chaser is a run of steps, each lighting some lights in a color for a moment; lights not in a step carry on with the section's look. Answer a few questions and watch it on your stage; you can change any step afterwards.</p>
          </div>
          <button type="button" className="icon-button" onClick={() => ref.current?.close()} aria-label="Close">
            <Icon name="x" size={16} />
          </button>
        </header>
        <div />
        <div className="library-body">
          <div className="builder-questions">
            <Field label="1. Which lights" hint={`${chosen.length} ${chosen.length === 1 ? "light" : "lights"}, played in their order across the stage`}>
              <LightPicker title="The chaser's lights" chosen={chosen} custom={false} lights={lights} needsRgb={false} onChange={(ids) => setChosen(ids ?? [])} />
            </Field>
            <Field label="2. How it moves">
              <ChoiceCards label="How it moves" value={shape} onChange={setShape} options={CHASER_SHAPES.map((x) => ({ value: x.id, title: x.label, text: x.description }))} />
            </Field>
            {(shape === "across" || shape === "build") && (
              <Field label="Starting from" hint="As the audience sees it">
                <Segmented label="Starting from" value={from} onChange={setFrom} options={[{ value: "left", label: "The left" }, { value: "right", label: "The right" }]} />
              </Field>
            )}
            <Field label="3. Colors">
              <Segmented
                label="Colors"
                value={colorMode}
                onChange={setColorMode}
                options={[
                  { value: "one", label: "One color" },
                  { value: "two", label: "Two, taking turns" },
                  { value: "palette", label: `${s.name}'s colors` },
                  { value: "rainbow", label: "Rainbow" },
                ]}
              />
            </Field>
            {colorMode === "one" && <Field label="The color" hint={colorById(one).label}>{swatches(one, setOne, "The color")}</Field>}
            {colorMode === "two" && (
              <>
                <Field label="First" hint={colorById(two[0]).label}>{swatches(two[0], (c) => setTwo([c, two[1]]), "First color")}</Field>
                <Field label="Then" hint={colorById(two[1]).label}>{swatches(two[1], (c) => setTwo([two[0], c]), "Second color")}</Field>
              </>
            )}
            {colorMode === "palette" && (
              <p className="hint">
                <span className="builder-palette" aria-hidden="true">
                  {(palette.length ? palette : ["white"]).map((c, i) => (
                    <i key={i} style={{ background: cssColor(c) }} />
                  ))}
                </span>{" "}
                Each step takes the next of the section's colors.
              </p>
            )}
            <Field label="4. How fast" hint={`Each step lasts ${step === bpb ? "a bar" : step === 1 ? "a beat" : step < 1 ? `a ${step === 0.25 ? "16th" : "8th"} note` : `${step} beats`}: ${ms} ms at ${Math.round(s.bpm)} BPM, and it follows the song's tempo`}>
              <Segmented label="How fast" value={String(step)} onChange={(v) => setStep(Number(v))} options={speeds} />
            </Field>
            <Field label="5. How it feels">
              <ChoiceCards label="How it feels" value={feel} onChange={setFeel} options={CHASER_FEELS.map((x) => ({ value: x.id, title: x.label, text: x.description }))} />
            </Field>
            <Field label="6. How it plays">
              <Segmented
                label="How it plays"
                value={plays}
                onChange={setPlays}
                options={[
                  { value: "once", label: "Once" },
                  { value: "loop", label: "Round and round" },
                  { value: "bounce", label: "There and back" },
                ]}
              />
            </Field>
            {hasMovers && (
              <>
                <Field
                  label="7. The moving heads"
                  hint={
                    !positions.length
                      ? "Name places for them on the Stage step (under Positions) to point them somewhere here."
                      : aimMode !== "stay" && s.movement !== "static"
                        ? `${s.name}'s moving heads follow a movement, which keeps setting where they point: choose Still on its Motion tab for the chaser to point them.`
                        : aimMode === "cycle"
                          ? `Each step points them at the next of your ${positions.length} places: ${positions.map((p) => p.name).join(", ")}`
                          : undefined
                  }
                >
                  <Segmented
                    label="The moving heads"
                    value={aimMode}
                    onChange={setAimMode}
                    options={[
                      { value: "stay", label: "Stay where the section points them" },
                      ...(positions.length ? [{ value: "at" as const, label: "Point at one place" }] : []),
                      ...(positions.length > 1 ? [{ value: "cycle" as const, label: "Move through the places" }] : []),
                    ]}
                  />
                </Field>
                {aimMode === "at" && positions.length > 0 && (
                  <Field label="Point at">
                    <Dropdown label="Where the moving heads point" value={aimAt} options={[{ value: "home", label: "Their home position" }, ...positions.map((p) => ({ value: p.id, label: p.name }))]} onChange={setAimAt} />
                  </Field>
                )}
              </>
            )}
          </div>
          <div className="library-side">
            <div className="builder-stage">
              <StagePreview key={`${JSON.stringify(spec)}-${over}`} section={stage} rig={rig} sequences={[draft]} loop />
            </div>
            <Field label="Show it over">
              <Segmented
                label="Show it over"
                value={over}
                onChange={setOver}
                options={[
                  { value: "dark", label: "A dark stage" },
                  { value: "look", label: `${s.name}'s look` },
                ]}
              />
            </Field>
            <p className="hint">
              {draft.steps.length} {draft.steps.length === 1 ? "step" : "steps"}
              {plays === "once" ? ", once through" : plays === "bounce" ? ", there and back" : ", round and round"}.
            </p>
            <Field label="Name">
              <input type="text" value={name} placeholder={uniqueName(shapeLabel)} onChange={(e) => setName(e.target.value)} aria-label="The chaser's name" />
            </Field>
            <button type="button" className="primary" disabled={!chosen.length} onClick={create}>
              <Icon name="plus" size={15} /> Add it to {s.name}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
