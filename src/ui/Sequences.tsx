import { useContext, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  colorName,
  stepLightColor,
  tidyStepColors,
  chasersIn,
  formatDuration,
  importChaser,
  isPause,
  newId,
  newStep,
  QUICK_STARTS,
  quickStart,
  sequenceMs,
  chaserFit,
  scaleToFit,
  sectionMs,
  toMs,
  type FixtureProfile,
  type QuickStartId,
  type AimPosition,
  type Rig,
  type Section,
  type Sequence,
  type SequenceOrder,
  type SequenceStep,
  type SequenceUnits,
  type Workspace,
} from "../core";
import { AddColor, cssColor } from "./ColorPicker";
import { Dropdown, DurationInput, Field, NumberInput, OnOff, Segmented, type Option } from "./controls";
import { ChaserBuilderDialog } from "./ChaserBuilder";
import { Icon } from "./icons";
import { PlayheadContext, SongSectionsContext } from "./StagePreview";
import { toast } from "./Toast";
import { MiniStage, type Light } from "./LightPicker";

const secs = (ms: number) => (ms >= 10000 ? `${Math.round(ms / 100) / 10} s` : ms >= 1000 ? `${(ms / 1000).toFixed(2).replace(/0$/, "")} s` : `${Math.round(ms)} ms`);

/**
 * The Sequences card: step-by-step chasers that run on top of the section's
 * look. Sequences belong to the project, so one can be used in any section;
 * each use has its own delay.
 */
export function SequencesCard({
  s,
  sequences,
  rig,
  profiles,
  lights,
  showFile,
  palette,
  onSection,
  onSequences,
  onPlay,
  usedIn,
  peekOf,
}: {
  /** A small preview of a chaser in "Add a chaser", beside the list. */
  peekOf?: (q: Sequence) => ReactNode;
  /** Every section that uses each chaser, across all songs. */
  usedIn: Map<string, { song: string; section: string; sectionId: string }[]>;
  s: Section;
  sequences: Sequence[];
  rig: Rig;
  profiles: Map<number, FixtureProfile>;
  lights: Light[];
  showFile: Workspace | null;
  /** The section's colors, as color IDs or "#hex". */
  palette: string[];
  onSection: (p: Partial<Section>) => void;
  onSequences: (next: Sequence[]) => void;
  /** Replay the preview; `skipDelay` starts sequences at once. */
  onPlay: (skipDelay: boolean) => void;
}) {
  const uses = (s.sequences ?? []).filter((u) => sequences.some((q) => q.id === u.id));
  const [open, setOpen] = useState<string | null>(uses[0]?.id ?? null);
  const [notes, setNotes] = useState<string[]>([]);
  const chasers = useMemo(() => (showFile ? chasersIn(showFile) : []), [showFile]);

  /** The other sections using a chaser, besides this one. */
  const elsewhere = (id: string) => (usedIn.get(id) ?? []).filter((x) => x.sectionId !== s.id);
  const where = (x: { song: string; section: string }) => `${x.song} › ${x.section}`;
  const uniqueName = (base: string) => {
    let name = base;
    for (let n = 2; sequences.some((q) => q.name === name); n++) name = `${base} (${n})`;
    return name;
  };
  const attach = (q: Sequence, delay = 0, also: Sequence[] = []) => {
    if (also.length) onSequences([...sequences, ...also]);
    onSection({ sequences: [...(s.sequences ?? []), { id: q.id, delay }] });
    setOpen(q.id);
  };
  const [building, setBuilding] = useState(false);
  // "At the playhead": how far into this section the playhead is (read at the click).
  const playhead = useContext(PlayheadContext);
  const songSections = useContext(SongSectionsContext);
  const delayAtPlayhead = (id: string) => {
    const i = songSections.findIndex((x) => x.id === s.id);
    const start = songSections.slice(0, i).reduce((t, x) => t + sectionMs(x), 0);
    const ms = playhead.current - start;
    if (i < 0 || ms < 0 || ms >= sectionMs(s)) {
      toast(`Put the playhead inside ${s.name}, where the chaser should start.`);
      return;
    }
    setDelay(id, Math.round(ms) / 1000);
  };
  const addOptions: Option<string>[] = [
    // Making a new one first; then the quick starts, your show file's chasers and other sections' chasers.
    { value: "build", label: "Build a new one…", description: "Answer a few questions (which lights, how it moves, colors, speed) and watch it on your stage as you go", group: "Make a new chaser" },
    { value: "blank", label: "Empty chaser", description: "Add steps yourself", group: "Make a new chaser" },
    ...QUICK_STARTS.map((q) => ({ value: `quick:${q.id}`, label: q.label, description: q.description, group: "Start a new one from" })),
    ...chasers.map((c) => ({ value: `import:${c.id}`, label: c.name, description: `${c.path ? `${c.path} · ` : ""}${c.steps} steps · a fresh copy`, group: "Import from your QLC+ show file" })),
    // One another section uses: the same chaser (edits change both), or a copy of it.
    ...sequences
      .filter((q) => !uses.some((u) => u.id === q.id) && elsewhere(q.id).length)
      .flatMap((q) => [
        { value: `use:${q.id}`, label: `${q.name}: the same one`, description: `Used in ${elsewhere(q.id).map(where).join(", ")}. Editing it changes it there too.`, group: "Use one from another section" },
        { value: `copy:${q.id}`, label: `${q.name}: a copy`, description: "A separate copy for this section; changes stay here.", group: "Use one from another section" },
      ]),
  ];

  const add = (v: string) => {
    setNotes([]);
    if (v === "build") {
      setBuilding(true);
    } else if (v.startsWith("use:")) {
      const q = sequences.find((x) => x.id === v.slice(4));
      if (q) attach(q);
    } else if (v.startsWith("copy:")) {
      const q = sequences.find((x) => x.id === v.slice(5));
      if (q) {
        const copy: Sequence = { ...structuredClone(q), id: newId("seq"), name: uniqueName(`${q.name} (copy)`) };
        attach(copy, 0, [copy]);
      }
    } else if (v.startsWith("quick:")) {
      const q = quickStart(v.slice(6) as QuickStartId, rig, profiles);
      attach(q, 0, [q]);
    } else if (v === "blank") {
      const q: Sequence = { id: newId("seq"), name: `Chaser ${sequences.length + 1}`, units: "beats", order: "loop", steps: [newStep([], 1)] };
      attach(q, 0, [q]);
    } else if (v.startsWith("import:") && showFile) {
      try {
        const r = importChaser(showFile, Number(v.slice(7)), profiles);
        // A fresh copy of one imported before gets its own name, so the two can be told apart.
        r.sequence.name = uniqueName(r.sequence.name);
        attach(r.sequence, r.delay, [r.sequence]);
        setNotes([`Imported "${r.sequence.name}": ${r.sequence.steps.length} steps${r.delay ? `, starting ${r.delay} s into the section` : ""}.`, ...r.notes]);
      } catch (e) {
        setNotes([(e as Error).message]);
      }
    }
  };
  /** Take a chaser out of this section; if no other section uses it, it's gone from the project (Undo brings it back). */
  const remove = (id: string) => {
    onSection({ sequences: (s.sequences ?? []).filter((u) => u.id !== id) });
    if (!elsewhere(id).length) onSequences(sequences.filter((q) => q.id !== id));
  };
  /** Give this section its own copy of a shared chaser. */
  const separate = (q: Sequence) => {
    const copy: Sequence = { ...structuredClone(q), id: newId("seq"), name: uniqueName(`${q.name} (copy)`) };
    onSequences([...sequences, copy]);
    onSection({ sequences: (s.sequences ?? []).map((u) => (u.id === q.id ? { ...u, id: copy.id } : u)) });
    setOpen(copy.id);
  };
  const setDelay = (id: string, delay: number) => onSection({ sequences: (s.sequences ?? []).map((u) => (u.id === id ? { ...u, delay } : u)) });
  const replace = (q: Sequence) => onSequences(sequences.map((x) => (x.id === q.id ? q : x)));

  return (
    <div className="sequences">
      {building && <ChaserBuilderDialog s={s} rig={rig} lights={lights} palette={palette} taken={sequences.map((q) => q.name)} onCreate={(q) => attach(q, 0, [q])} onClose={() => setBuilding(false)} />}
      {uses.length === 0 && <p className="hint">Build a chaser step by step: a lightning storm, a chase across the bars, sides taking turns. It runs on top of this section's look, and lights not in a step keep that look.</p>}
      {uses.map((u) => {
        const q = sequences.find((x) => x.id === u.id)!;
        const isOpen = open === q.id;
        return (
          <div key={u.id} className={`seq-use${isOpen ? " open" : ""}${u.off ? " off" : ""}`}>
            <div className="seq-use-row">
              <button type="button" className="seq-use-name" onClick={() => setOpen(isOpen ? null : q.id)} aria-expanded={isOpen}>
                <Icon name={isOpen ? "chevronUp" : "chevronDown"} size={16} />
                <strong>{q.name}</strong>
                <small>
                  {q.steps.length} steps · {secs(sequenceMs(q, s.bpm))}
                  {q.order === "loop" ? " · loops" : q.order === "bounce" ? " · back and forth" : ""}
                </small>
              </button>
              <OnOff label={q.name} on={!u.off} onChange={(on) => onSection({ sequences: (s.sequences ?? []).map((x) => (x.id === u.id ? { ...x, off: on ? undefined : true } : x)) })} />
              <label className="seq-delay">
                <span>Starts after</span>
                <DurationInput label={`${q.name} starts after`} valueMs={u.delay * 1000} maxMs={600_000} stepMs={100} onChange={(ms) => setDelay(u.id, ms / 1000)} />
              </label>
              <button type="button" className="cue-action" onClick={() => delayAtPlayhead(u.id)} title="Start the chaser where the timeline's playhead is: put the playhead where it should start, then click this" aria-label={`Start ${q.name} at the playhead`}>
                <Icon name="focus" size={15} />
              </button>
              <button type="button" className="cue-action" onClick={() => onPlay(false)} title="Play this section in the preview from the start, delay included" aria-label="Play from the start">
                <Icon name="play" size={15} />
              </button>
              <button type="button" className="cue-action danger" onClick={() => remove(u.id)} title={elsewhere(q.id).length ? `Remove from this section (it stays in ${elsewhere(q.id).map(where).join(", ")})` : "Remove this chaser (Undo brings it back)"} aria-label={`Remove ${q.name}`}>
                <Icon name="x" size={15} />
              </button>
            </div>
            {!u.off && <ChaserTiming
              q={q}
              delay={u.delay}
              s={s}
              fit={!!u.fit}
              onFitMode={(fit) => onSection({ sequences: (s.sequences ?? []).map((x) => (x.id === u.id ? { ...x, fit: fit || undefined } : x)) })}
              onFit={(bars) => onSection({ bars })}
              onSqueeze={(ms) => replace(scaleToFit(q, ms, s.bpm))}
            />}
            {elsewhere(q.id).length > 0 && (
              <div className="seq-shared">
                <Icon name="link" size={14} />
                <span>
                  Shared with {elsewhere(q.id).map(where).join(", ")}. Editing it here changes it there too.
                </span>
                <button type="button" className="ghost small" onClick={() => separate(q)}>
                  Make a separate copy
                </button>
              </div>
            )}
            {isOpen && <SequenceEditor q={q} delay={u.delay} bpm={s.bpm} budgetMs={u.fit ? sectionMs(s) - u.delay * 1000 : undefined} lights={lights} palette={palette} positions={rig.positions ?? []} still={s.movement === "static"} onChange={replace} onPlay={() => onPlay(true)} />}
          </div>
        );
      })}
      {notes.length > 0 && (
        <div className="notice" role="status">
          <Icon name="info" />
          <div>
            {notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
          </div>
          <button type="button" className="ghost small" onClick={() => setNotes([])}>
            OK
          </button>
        </div>
      )}
      <Field label={uses.length ? "Add another chaser" : "Add a chaser"} hint={showFile ? undefined : "Load your show file on the Stage page to import its chasers."}>
        <Dropdown
          label="Add a chaser"
          value=""
          placeholder="Choose…"
          options={addOptions}
          onChange={add}
          className="wide"
          peek={(v) => {
            const q = peekOf && peekable(v.replace(/^(use|copy):/, "").replace(/^quick:/, "new:quick:"), sequences, rig, profiles);
            return q ? peekOf!(q) : null;
          }}
        />
      </Field>
    </div>
  );
}

/** Edit one sequence: its timing units and run order, and each step. */
function SequenceEditor({ q, delay, bpm, budgetMs, lights, palette, positions, still, onChange, onPlay }: { q: Sequence; delay: number; bpm: number; budgetMs?: number; lights: Light[]; palette: string[]; positions: AimPosition[]; still: boolean; onChange: (q: Sequence) => void; onPlay: () => void }) {
  const [sel, setSel] = useState(0);
  const i = Math.min(sel, q.steps.length - 1);
  const st = q.steps[i];
  const setSteps = (steps: SequenceStep[], select?: number) => {
    onChange({ ...q, steps });
    if (select !== undefined) setSel(select);
  };
  const patch = (p: Partial<SequenceStep>) => st && setSteps(q.steps.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const setUnits = (units: SequenceUnits) => {
    if (units === q.units) return;
    // Keep the timing the same at this section's tempo.
    const conv = (v: number) => (units === "beats" ? Math.round(((v * bpm) / 60000) * 100) / 100 : Math.round((v * 60000) / bpm));
    onChange({ ...q, units, steps: q.steps.map((x) => ({ ...x, fadeIn: conv(x.fadeIn), hold: conv(x.hold), fadeOut: conv(x.fadeOut) })) });
  };
  const insert = (step: SequenceStep) => setSteps([...q.steps.slice(0, i + 1), step, ...q.steps.slice(i + 1)], i + 1);
  const move = (dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= q.steps.length) return;
    const next = [...q.steps];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setSteps(next, j);
  };
  const lightSet = new Set(st?.lights ?? []);
  // Select lights on the plan, then pick a color: like a lighting desk.
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const stepId = st?.id;
  useEffect(() => setSelected(new Set()), [stepId]);
  const mixed = !!st?.lightColors && Object.keys(st.lightColors).length > 0;
  /** Set the step's lights and their colors, keeping its data tidy. */
  const paint = (ids: number[], colorOf: (id: number) => string) => st && patch(tidyStepColors({ ...st, lights: ids }, colorOf));
  const toggle = (l: Light) => {
    const next = new Set(selected);
    if (next.has(l.id)) next.delete(l.id);
    else next.add(l.id);
    setSelected(next);
  };
  const pickColor = (c: string) => {
    if (!st) return;
    const now = (id: number) => stepLightColor(st, id);
    // Selected lights come on in this color; with nothing selected, the whole step changes color.
    if (selected.size) paint([...new Set([...st.lights, ...selected])], (id) => (selected.has(id) ? c : now(id)));
    else paint(st.lights, () => c);
  };
  const turnOff = () => st && paint(st.lights.filter((id) => !selected.has(id)), (id) => stepLightColor(st, id));
  // The ringed swatch: the selected lights' color when they share one, otherwise the step's.
  const selColors = st ? [...new Set([...selected].filter((id) => lightSet.has(id)).map((id) => stepLightColor(st, id)))] : [];
  const shown = selected.size ? (selColors.length === 1 && [...selected].every((id) => lightSet.has(id)) ? selColors[0] : undefined) : mixed ? undefined : (st?.color ?? "white");
  const byRole = (role: string) => lights.filter((l) => l.role === role).map((l) => l.id);
  const lensColors = new Map((st?.lights ?? []).map((id) => [id, ((c) => (c === "white" ? "#ffffff" : cssColor(c)))(stepLightColor(st!, id))]));
  // The section's colors, plus any this step already uses (an imported chaser brings its own).
  // White, the colors this chaser already uses (in any step), then the section's colors.
  const chaserColors = q.steps.flatMap((x) => x.lights.map((id) => stepLightColor(x, id)));
  const colorChoices = [...new Set(["white", ...chaserColors, ...palette])];
  // This step's colors, with the lights in each: shown as a key under the plan.
  const stepKey = st ? [...new Set(st.lights.map((id) => stepLightColor(st, id)))].map((c) => ({ c, ids: st.lights.filter((id) => stepLightColor(st, id) === c) })) : [];
  const nameOfLight = (id: number) => lights.find((l) => l.id === id)?.name ?? `Fixture ${id}`;
  const defaultHold = q.units === "ms" ? 100 : 1;

  return (
    <div className="seq-editor">
      <div className="seq-top">
        <input className="position-name" value={q.name} aria-label="Chaser name" onChange={(e) => onChange({ ...q, name: e.target.value })} />
      </div>
      <div className="seq-settings">
        <Field label="Runs">
          <Segmented
            label="Runs"
            value={q.order}
            onChange={(order: SequenceOrder) => onChange({ ...q, order })}
            options={[
              { value: "once", label: "Once" },
              { value: "loop", label: "On a loop" },
              { value: "bounce", label: "Back and forth" },
            ]}
          />
        </Field>
        <Field label="Times in">
          <Segmented
            label="Times in"
            value={q.units}
            onChange={setUnits}
            options={[
              { value: "ms", label: "Milliseconds" },
              { value: "beats", label: "Beats" },
            ]}
          />
        </Field>
      </div>

      <div className="seq-tools">
        <button type="button" className="ghost small" onClick={() => insert(newStep(st?.lights ?? [], defaultHold, { color: st?.color }))} title="Add a step after the selected one, with the same lights">
          <Icon name="plus" size={14} /> Step
        </button>
        <button type="button" className="ghost small" onClick={() => insert(newStep([], defaultHold))} title="Add a step with no lights: the look shows through">
          <Icon name="plus" size={14} /> Pause
        </button>
        <button type="button" className="ghost small" disabled={!st} onClick={() => st && insert({ ...st, id: newId("st"), lights: [...st.lights] })}>
          <Icon name="copy" size={14} /> Duplicate
        </button>
        <button type="button" className="ghost small" disabled={i <= 0} onClick={() => move(-1)} aria-label="Move step up" title="Move up">
          <Icon name="chevronUp" size={15} />
        </button>
        <button type="button" className="ghost small" disabled={i >= q.steps.length - 1} onClick={() => move(1)} aria-label="Move step down" title="Move down">
          <Icon name="chevronDown" size={15} />
        </button>
        <button type="button" className="ghost small danger" disabled={q.steps.length <= 1} onClick={() => setSteps(q.steps.filter((_, k) => k !== i), Math.max(0, i - 1))}>
          <Icon name="trash" size={14} /> Delete
        </button>
        <button type="button" className="ghost small seq-play" onClick={onPlay} title="Play the preview with this section's chasers starting right away">
          <Icon name="play" size={14} /> Play now
        </button>
      </div>

      {/* The steps, one row each as in QLC+'s chaser editor: times are edited right in the row. */}
      <div className="seq-table-wrap">
        <table className="seq-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Lights</th>
              <th scope="col">Fade in</th>
              <th scope="col">Hold</th>
              <th scope="col">Fade out</th>
              <th scope="col" title="When the step ends, from the start of the chaser">Ends at</th>
            </tr>
          </thead>
          <tbody
            onKeyDown={(e) => {
              if ((e.target as HTMLElement).tagName === "INPUT") return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setSel(Math.max(0, Math.min(q.steps.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
              }
            }}
          >
            {delay > 0 && (
              <tr className="seq-wait-row">
                <td>–</td>
                <td colSpan={5}>In this section it waits {formatDuration(delay * 1000)} first (Starts after, above)</td>
              </tr>
            )}
            {q.steps.map((x, k) => {
              const ends = q.steps.slice(0, k + 1).reduce((t, y) => t + y.fadeIn + y.hold, 0);
              // Fitting inside the section: a step that ends past it is flagged, with how far over.
              const overMs = budgetMs !== undefined ? toMs(ends, q.units, bpm) - budgetMs : 0;
              const time = (field: "fadeIn" | "hold" | "fadeOut", label: string) =>
                q.units === "ms" ? (
                  <DurationInput label={`Step ${k + 1} ${label}`} valueMs={x[field]} minMs={field === "hold" ? 1 : 0} maxMs={field === "hold" ? 600000 : 60000} stepMs={10} bare="ms" onChange={(v) => setSteps(q.steps.map((y, j) => (j === k ? { ...y, [field]: v } : y)))} />
                ) : (
                  <NumberInput label={`Step ${k + 1} ${label}`} value={x[field]} min={field === "hold" ? 0.05 : 0} max={field === "hold" ? 256 : 64} step={0.25} suffix="beats" onChange={(v) => setSteps(q.steps.map((y, j) => (j === k ? { ...y, [field]: v } : y)))} />
                );
              return (
                <tr
                  key={x.id}
                  className={`${k === i ? "on" : ""}${isPause(x) ? " pause" : ""}${overMs > 5 ? " over" : ""}`}
                  title={overMs > 5 ? `Ends ${formatDuration(Math.round(overMs))} past the end of the section` : undefined}
                  aria-selected={k === i}
                  tabIndex={k === i ? 0 : -1}
                  onClick={() => setSel(k)}
                  onFocusCapture={() => k !== i && setSel(k)}
                >
                  <td className="seq-n">{k + 1}</td>
                  <td className="seq-lights">
                    <span>
                      {[...new Set(x.lights.map((id) => stepLightColor(x, id)))].slice(0, 3).map((c) => (
                        <i key={c} className="seq-swatch" style={{ "--c": c === "white" ? "#ffffff" : cssColor(c) } as CSSProperties} aria-hidden="true" />
                      ))}
                      {isPause(x) && <i className="seq-swatch" aria-hidden="true" />}
                      {isPause(x) ? "Pause" : `${x.lights.length} light${x.lights.length === 1 ? "" : "s"}`}
                    </span>
                  </td>
                  <td>{time("fadeIn", "fade in")}</td>
                  <td>{time("hold", "hold")}</td>
                  <td>{time("fadeOut", "fade out")}</td>
                  <td className="seq-ends">
                    {q.units === "ms" ? formatDuration(ends) : `${Math.round(ends * 100) / 100} b`}
                    {overMs > 5 && <small className="seq-over">+{formatDuration(Math.round(overMs))} over</small>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {st && (
        <div className="seq-step-editor">
          <h4 className="subhead">
            Step {i + 1}: {isPause(st) ? "pause" : `${st.lights.length} light${st.lights.length === 1 ? "" : "s"}`}, color and brightness
          </h4>
          <div className="seq-step-grid">
            <div>
              <MiniStage
                lights={lights}
                set={lightSet}
                usable={(l) => l.role !== "ignore"}
                onToggle={(l) => toggle(l)}
                onHover={() => undefined}
                lensColors={lensColors}
                selected={selected}
                describe={(l) => (st.lights.includes(l.id) ? `${colorName(stepLightColor(st, l.id))}${(st.level ?? 1) < 1 ? ` at ${Math.round((st.level ?? 1) * 100)}%` : ""}` : "off in this step")}
              />
              {stepKey.length > 0 && (
                <ul className="seq-key" aria-label="Colors in this step">
                  {stepKey.map(({ c, ids }) => (
                    <li key={c}>
                      <button type="button" className="seq-key-item" onClick={() => setSelected(new Set(ids))} title={`Select the lights in ${colorName(c)}: ${ids.map(nameOfLight).join(", ")}`}>
                        <i style={{ background: c === "white" ? "#ffffff" : cssColor(c) }} aria-hidden="true" />
                        <span>{colorName(c)}</span>
                        <small>
                          {ids.length} {ids.length === 1 ? "light" : "lights"}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="seq-quick">
                <span>Select</span>
                <button type="button" className="chip" onClick={() => setSelected(new Set(lights.map((l) => l.id)))}>
                  All
                </button>
                {byRole("backdrop").length > 0 && (
                  <button type="button" className="chip" onClick={() => setSelected(new Set(byRole("backdrop")))}>
                    Backdrop
                  </button>
                )}
                {byRole("side").length > 0 && (
                  <button type="button" className="chip" onClick={() => setSelected(new Set(byRole("side")))}>
                    Wash lights
                  </button>
                )}
                {byRole("mover").length > 0 && (
                  <button type="button" className="chip" onClick={() => setSelected(new Set(byRole("mover")))}>
                    Moving heads
                  </button>
                )}
                <button type="button" className="chip" onClick={() => setSelected(new Set(st?.lights ?? []))}>
                  Lit ones
                </button>
                {selected.size > 0 && (
                  <button type="button" className="chip" onClick={() => setSelected(new Set())}>
                    Clear
                  </button>
                )}
              </div>
              <div className="seq-quick">
                <span>{selected.size ? `${selected.size} selected` : "Nothing selected"}</span>
                <button type="button" className="chip" disabled={!selected.size || ![...selected].some((id) => lightSet.has(id))} onClick={turnOff}>
                  Turn off
                </button>
                <button type="button" className="chip" disabled={!st?.lights.length} onClick={() => st && paint([], () => "white")} title="Turn every light in this step off: the look shows through">
                  Make it a pause
                </button>
              </div>
            </div>
            <div className="seq-step-fields">
              <Field label={selected.size ? `Color for the ${selected.size} selected` : "Color for the whole step"} hint="Click lights on the plan to select them (lit or not), then pick a color: they come on in it. With nothing selected, a color changes every light in the step.">
                <div className="seq-colors" role="radiogroup" aria-label="Step color">
                  {colorChoices.map((c) => {
                    const on = shown === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className={on ? "seq-color on" : "seq-color"}
                        style={{ background: c === "white" ? "#ffffff" : cssColor(c) }}
                        title={colorName(c)}
                        aria-label={colorName(c)}
                        onClick={() => pickColor(c)}
                      />
                    );
                  })}
                  <AddColor compact label="More colors: gels or any color" title="More colors: gels or any color" chosen={colorChoices} full={false} onAdd={(c) => pickColor(c)} />
                </div>
              </Field>
              <Field label={`Brightness ${Math.round((st.level ?? 1) * 100)}%`}>
                <input type="range" min={5} max={100} value={Math.round((st.level ?? 1) * 100)} aria-label="Step brightness" onChange={(e) => patch({ level: +e.target.value >= 100 ? undefined : +e.target.value / 100 })} />
              </Field>
              {st.lights.some((id) => lights.find((l) => l.id === id)?.role === "mover") && (
                <Field
                  label="Moving heads point at"
                  hint={
                    !positions.length
                      ? "Name places for the moving heads on the Stage step (under Positions) to point them at one here."
                      : st.aim && !still
                        ? "This section's moving heads follow a movement, which keeps setting where they point: choose Still on its Motion tab for this step to point them."
                        : "Where the moving heads lit in this step point; after it, they go back to where the section points them. A step that fades in glides them there."
                  }
                >
                  <Dropdown
                    label="Where this step's moving heads point"
                    value={st.aim ?? ""}
                    options={[{ value: "", label: "Where the section points them" }, { value: "home", label: "Their home position" }, ...positions.map((p) => ({ value: p.id, label: p.name }))]}
                    onChange={(v: string) => patch({ aim: v || undefined })}
                  />
                </Field>
              )}
              <p className="hint">
                {q.units === "beats" ? `At this section's ${bpm} BPM, a beat is ${Math.round(60000 / bpm)} ms. ` : ""}Changes apply everywhere this chaser is used. Times are set in the table above. Pop out the preview to keep it beside you while you edit.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * When a chaser starts and ends against the section's length, in words, with
 * a button to fit the section to it (rounded up to whole bars).
 */
function ChaserTiming({ q, delay, s, fit: fitMode, onFitMode, onFit, onSqueeze }: { q: Sequence; delay: number; s: Section; fit: boolean; onFitMode: (on: boolean) => void; onFit: (bars: number) => void; onSqueeze: (ms: number) => void }) {
  const fit = chaserFit(q, delay, s);
  const t = (ms: number) => formatDuration(Math.round(ms));
  const fitMs = (fit.fitBars * 60000 * s.beatsPerBar) / s.bpm;
  const budget = Math.max(0, fit.sectionMs - fit.startMs);
  const mode = (
    <Segmented
      label="How the chaser and the section fit together"
      value={fitMode ? "inside" : "free"}
      onChange={(v: string) => onFitMode(v === "inside")}
      options={[
        { value: "free", label: "As long as it needs" },
        { value: "inside", label: "Fit inside the section" },
      ]}
    />
  );
  if (fitMode) {
    const used = fit.runMs;
    const pct = budget > 0 ? Math.min(100, (used / budget) * 100) : 100;
    const over = used - budget;
    return (
      <div className={over > 5 ? "seq-timing seq-budget warn" : "seq-timing seq-budget"}>
        {mode}
        <div className="seq-budget-bar" role="meter" aria-valuemin={0} aria-valuemax={Math.round(budget)} aria-valuenow={Math.round(used)} aria-label="Time used in the section">
          <i style={{ width: `${pct}%` }} />
        </div>
        <span>
          {t(used)} of {t(budget)} used{delay > 0 ? ` (the section's ${t(fit.sectionMs)}, less the ${t(fit.startMs)} it waits)` : ""}.{" "}
          {over > 5 ? `${t(over)} too long: the steps marked in the list run past the end.` : budget - used > 50 ? `${t(budget - used)} to spare${fit.repeats ? "; it repeats until the section ends" : ""}.` : "A perfect fit."}
        </span>
        {Math.abs(over) > 5 && used > 0 && (
          <button type="button" className="ghost small" onClick={() => onSqueeze(budget)} title="Scale every step's timing evenly so one run fills the section exactly">
            <Icon name="fit" size={14} /> {over > 0 ? "Squeeze to fit" : "Stretch to fill"}
          </button>
        )}
      </div>
    );
  }
  const bad = fit.overMs > 0 || fit.earlyMs > 2000;
  return (
    <div className={bad ? "seq-timing warn" : "seq-timing"}>
      {mode}
      <span>
        Starts at {t(fit.startMs)}, {fit.repeats ? "first run ends" : "ends"} at {t(fit.endMs)} · the section is {t(fit.sectionMs)}.{" "}
        {fit.overMs > 0
          ? fit.repeats
            ? `Its first run is ${t(fit.overMs)} longer than the section.`
            : `It runs ${t(fit.overMs)} past the end of the section, so the end is cut off.`
          : fit.earlyMs > 2000
            ? `It finishes ${t(fit.earlyMs)} before the section ends; the look shows after that.`
            : fit.repeats
              ? "It repeats until the section ends."
              : ""}
      </span>
      {fit.fitBars !== s.bars && (
        <button type="button" className="ghost small" onClick={() => onFit(fit.fitBars)} title={`Set the section to ${fit.fitBars} bars (${t(fitMs)}), ${t(fitMs - fit.endMs)} longer than the chaser: sections are whole bars`}>
          <Icon name="fit" size={14} /> Fit the section to it ({fit.fitBars} bars)
        </button>
      )}
    </div>
  );
}

/**
 * The chaser a chaser event runs: pick one of the project's, or make a new one right here
 * (built, from a quick start, or empty), and edit it in place. A chaser made here belongs to
 * the project like any other, so it's in every section's list, but it isn't added to this
 * section's own chasers (it runs only when the event does).
 */
export function EventChaser({
  value,
  s,
  sequences,
  rig,
  profiles,
  lights,
  palette,
  lengthBeats,
  onSequences,
  onPick,
  onPlay,
  peekOf,
  atBeats,
  onLength,
  onSectionBars,
}: {
  /** Where the event starts in the section, in beats, to say whether the chaser fits. */
  atBeats: number;
  /** Change the event's length (beats). */
  onLength: (beats: number) => void;
  /** Change the section's length (bars) and the event's (beats) together, when the chaser needs more room than the section has left. */
  onSectionBars: (bars: number, beats: number) => void;
  /** A small preview of a chaser in the list, beside it (a quick start as it would be made). */
  peekOf?: (q: Sequence) => ReactNode;
  value?: string;
  s: Section;
  sequences: Sequence[];
  rig: Rig;
  profiles: Map<number, FixtureProfile>;
  lights: Light[];
  palette: string[];
  /** The event's length, so the editor can show whether the chaser fits in it. */
  lengthBeats: number;
  onSequences: (next: Sequence[]) => void;
  /** Choose the event's chaser; with a length (beats) when the event should grow to fit it. */
  onPick: (id: string, lengthBeats?: number) => void;
  onPlay: () => void;
}) {
  const [building, setBuilding] = useState(false);
  // A chaser chosen for a shorter event stretches the event to play it through once (as far as
  // the section has room for; the notice below says when it can't). A longer event is left alone.
  const choose = (n: Sequence) => {
    const need = chaserBeats(n, s.bpm);
    const room = s.bars * s.beatsPerBar - atBeats;
    const fit = Math.min(need, room);
    onPick(n.id, fit > lengthBeats + 1e-6 ? fit : undefined);
  };
  const [editing, setEditing] = useState(false);
  const q = sequences.find((x) => x.id === value);
  const make = (n: Sequence) => {
    onSequences([...sequences, n]);
    choose(n);
    setEditing(true);
  };
  const pick = (v: string) => {
    if (v === "new:build") setBuilding(true);
    else if (v === "new:blank") make({ id: newId("seq"), name: `Chaser ${sequences.length + 1}`, units: "beats", order: "loop", steps: [newStep([], 1)] });
    else if (v.startsWith("new:quick:")) make(quickStart(v.slice(10) as QuickStartId, rig, profiles));
    else {
      const n = sequences.find((x) => x.id === v);
      if (n) choose(n);
      else onPick(v);
    }
  };
  // Making a new one first, so it isn't buried under a long list of chasers; then yours; then the quick starts.
  const options: Option<string>[] = [
    { value: "new:build", label: "Build a new one…", description: "Answer a few questions (which lights, how it moves, colors, speed) and watch it on your stage as you go", group: "Make a new chaser" },
    { value: "new:blank", label: "Empty chaser", description: "Add steps yourself", group: "Make a new chaser" },
    ...sequences.map((x) => ({ value: x.id, label: x.name, description: `${x.steps.length} steps · ${secs(sequenceMs(x, s.bpm))}`, group: "Your chasers" })),
    ...QUICK_STARTS.map((x) => ({ value: `new:quick:${x.id}`, label: x.label, description: x.description, group: "Start a new one from" })),
  ];
  return (
    <div className="event-chaser">
      {building && <ChaserBuilderDialog s={s} rig={rig} lights={lights} palette={palette} taken={sequences.map((x) => x.name)} onCreate={make} onClose={() => setBuilding(false)} />}
      <div className="event-chaser-row">
        <Dropdown label="Which chaser the event runs" value={q ? q.id : ""} placeholder="None: choose or make one…" options={options} onChange={pick} className="wide" peek={(v) => {
            const p = peekOf && peekable(v, sequences, rig, profiles);
            return p ? peekOf!(p) : null;
          }} />
        {q && (
          <button type="button" className="ghost small" onClick={() => setEditing(!editing)} aria-expanded={editing}>
            <Icon name="edit" size={14} /> {editing ? "Done" : "Edit it"}
          </button>
        )}
      </div>
      {q && <ChaserFit q={q} s={s} atBeats={atBeats} lengthBeats={lengthBeats} onLength={onLength} onSectionBars={onSectionBars} />}
      {!q && <p className="hint small event-chaser-none">No chaser yet, so the event does nothing until you choose one of yours or make a new one.</p>}
      {q && editing && <SequenceEditor q={q} delay={0} bpm={s.bpm} budgetMs={(lengthBeats * 60000) / s.bpm} lights={lights} palette={palette} positions={rig.positions ?? []} still={s.movement === "static"} onChange={(n) => onSequences(sequences.map((x) => (x.id === n.id ? n : x)))} onPlay={onPlay} />}
    </div>
  );
}

/** How long one time through a chaser takes, in beats, rounded up to a 16th. */
function chaserBeats(q: Sequence, bpm: number): number {
  return Math.ceil(((sequenceMs(q, bpm) * bpm) / 60000) * 4 - 1e-6) / 4;
}

/** The chaser a list choice would give, for previewing it: one of yours, or a quick start as it would be made. */
function peekable(v: string, sequences: Sequence[], rig: Rig, profiles: Map<number, FixtureProfile>): Sequence | null {
  if (v.startsWith("new:quick:")) {
    const q = quickStart(v.slice(10) as QuickStartId, rig, profiles);
    return { ...q, id: `peek-${q.id}` };
  }
  return sequences.find((x) => x.id === v) ?? null;
}

/**
 * Whether a chaser fits its event: one that runs longer than the event is cut off where the
 * event ends, and the event can only be as long as the section has room for. Offers the fix:
 * the event as long as the chaser, or the section longer.
 */
function ChaserFit({ q, s, atBeats, lengthBeats, onLength, onSectionBars }: { q: Sequence; s: Section; atBeats: number; lengthBeats: number; onLength: (beats: number) => void; onSectionBars: (bars: number, beats: number) => void }) {
  const need = chaserBeats(q, s.bpm);
  const room = s.bars * s.beatsPerBar - atBeats;
  const loops = q.order !== "once";
  if (need <= lengthBeats + 1e-6) return null;
  const beats = (b: number) => (b === 1 ? "1 beat" : `${Math.round(b * 100) / 100} beats`);
  const what = loops ? `One time through ${q.name} takes ${beats(need)}` : `${q.name} runs ${beats(need)}`;
  if (need <= room + 1e-6)
    return (
      <div className="notice warn small stacked">
        <span>
          {what}; this event lasts {beats(lengthBeats)}, so it's cut off where the event ends.
        </span>
        <button type="button" className="link" onClick={() => onLength(need)}>
          Make the event {beats(need)} long
        </button>
      </div>
    );
  const moreBars = Math.ceil((need - room) / s.beatsPerBar);
  return (
    <div className="notice warn small stacked">
      <span>
        {what}, but only {beats(room)} are left in {s.name} from where the event starts, so it can't play to the end here.
      </span>
      <span className="notice-actions">
        {room > lengthBeats + 1e-6 && (
          <button type="button" className="link" onClick={() => onLength(room)}>
            Run it to the end of the section
          </button>
        )}
        <button type="button" className="link" onClick={() => {
          onSectionBars(s.bars + moreBars, need);
        }}>
          Make {s.name} {moreBars} {moreBars === 1 ? "bar" : "bars"} longer
        </button>
      </span>
    </div>
  );
}
