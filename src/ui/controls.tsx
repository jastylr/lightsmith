import { formatDuration, formatSignedDuration, parseDuration, parseSignedDuration } from "../core";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/** Close something when the user clicks outside `ref` or presses Escape. */
export function useDismiss(open: boolean, close: () => void, ref: { current: HTMLElement | null }) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close, ref]);
}

export interface Option<T extends string> {
  value: T;
  label: string;
  description?: string;
  swatches?: string[];
  icon?: ReactNode;
  group?: string;
}

function Swatches({ colors }: { colors: string[] }) {
  return (
    <span className="swatch-row" aria-hidden="true">
      {colors.map((c, i) => (
        <i key={i} style={{ background: c }} />
      ))}
    </span>
  );
}

/** A select that can show color swatches, icons and a description per option. */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
  placeholder,
  arrowOnly,
  onHighlight,
  peek,
}: {
  /** The option the pointer or arrow keys are on while the list is open (null when it closes), to preview it. */
  onHighlight?: (v: T | null) => void;
  /** A small preview of the option the pointer or arrow keys are on, shown beside the list (nothing for null). */
  peek?: (v: T) => ReactNode | null;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
  /** Shown when the value isn't one of the options (an action menu). */
  placeholder?: string;
  /** Show only the arrow, next to something that already shows the value (the song title). */
  arrowOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const current = options.find((o) => o.value === value) ?? (placeholder !== undefined ? undefined : options[0]);
  useDismiss(open, () => setOpen(false), root);

  useEffect(() => {
    if (!open) return;
    const i = Math.max(0, options.findIndex((o) => o.value === value));
    setActive(i);
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" }));
    // Only when it opens: the options are often a new array on every render
    // (a preview of the highlighted one re-renders the page), which mustn't
    // throw the highlight back to the current value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const choose = (i: number) => {
    const o = options[i];
    if (!o) return;
    onChange(o.value);
    setOpen(false);
  };
  const onKey = (e: ReactKeyboardEvent) => {
    if (!open && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(options.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Tab") setOpen(false);
  };
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);
  const highlight = useRef(onHighlight);
  highlight.current = onHighlight;
  const lit = open ? (options[active]?.value ?? null) : null;
  useEffect(() => {
    highlight.current?.(lit);
  }, [lit]);
  // Closing for good (unmounting) ends any preview too.
  useEffect(() => () => highlight.current?.(null), []);

  let lastGroup: string | undefined;
  return (
    <div className={`dropdown ${arrowOnly ? "arrow-only " : ""}${className ?? ""}`} ref={root}>
      <button
        type="button"
        className="dropdown-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${label}: ${current?.label ?? ""}`}
        title={arrowOnly ? label : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKey}
      >
        {!arrowOnly && current?.icon}
        {!arrowOnly && current?.swatches && <Swatches colors={current.swatches} />}
        {!arrowOnly && <span className={current ? "dropdown-value" : "dropdown-value placeholder"}>{current?.label ?? placeholder}</span>}
        <Icon name="chevronDown" size={16} className="dropdown-chevron" />
      </button>
      {open && (
        <ul className="dropdown-list" role="listbox" id={id} ref={list} aria-label={label} aria-activedescendant={`${id}-${active}`} tabIndex={-1}>
          {options.map((o, i) => {
            const heading = o.group && o.group !== lastGroup ? o.group : null;
            lastGroup = o.group;
            return (
              <li key={o.value} role="presentation">
                {heading && <div className="dropdown-group">{heading}</div>}
                <div
                  role="option"
                  id={`${id}-${i}`}
                  data-i={i}
                  aria-selected={o.value === value}
                  className={`dropdown-option${i === active ? " active" : ""}${o.value === value ? " selected" : ""}`}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                >
                  {o.icon}
                  {o.swatches && <Swatches colors={o.swatches} />}
                  <span className="dropdown-text">
                    <span>{o.label}</span>
                    {o.description && <small>{o.description}</small>}
                  </span>
                  {o.value === value && <Icon name="check" size={16} className="dropdown-check" />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {open && peek && lit !== null && <PeekPop at={list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`) ?? null} list={list.current}>{peek(lit)}</PeekPop>}
    </div>
  );
}

/**
 * A preview floating beside an open list, level with the option it's about: to its right
 * where there's room, else to its left. Fixed to the window, so a scrolling panel can't clip it.
 */
export function PeekPop({ at, list, children }: { at: HTMLElement | null; list: HTMLElement | null; children: ReactNode }) {
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!at || !list) return setPos(null);
    const o = at.getBoundingClientRect();
    const l = list.getBoundingClientRect();
    const w = 320;
    const h = 230;
    const left = l.right + 10 + w <= window.innerWidth ? l.right + 10 : Math.max(8, l.left - 10 - w);
    const top = Math.max(8, Math.min(window.innerHeight - h - 8, o.top + o.height / 2 - h / 2));
    setPos({ left, top });
  }, [at, list]);
  if (!children || !pos) return null;
  return (
    <div className="peek-pop" style={{ left: pos.left, top: pos.top }} aria-hidden="true">
      {children}
    </div>
  );
}

/** A row of mutually exclusive buttons. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode; disabled?: boolean; title?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? "on" : ""}
          disabled={o.disabled}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.icon}
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
      <span className="toggle-text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
    </label>
  );
}

/**
 * A small on/off switch for a row's header (a stop, a chaser): switched off, the
 * thing is kept as it is but plays no part, so you can try a show with and without it.
 */
export function OnOff({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <label className="toggle on-off" title={on ? `${label}: on. Switch off to try the show without it (it's kept)` : `${label}: off. Switch on to play it again`}>
      <input type="checkbox" role="switch" aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
      <span className="toggle-text" aria-hidden="true">{on ? "On" : "Off"}</span>
    </label>
  );
}

/** Energy 1-5 as a lit meter, like the level LEDs on a console. */
export function EnergyMeter({ value, onChange, labels }: { value: number; onChange: (v: number) => void; labels: readonly { label: string }[] }) {
  return (
    <div className="meter" role="radiogroup" aria-label="Energy">
      {labels.map((l, i) => (
        <button
          key={i}
          type="button"
          role="radio"
          aria-checked={value === i + 1}
          aria-label={`${i + 1}: ${l.label}`}
          title={l.label}
          className={i < value ? `lit lvl${i + 1}` : ""}
          onClick={() => onChange(i + 1)}
        />
      ))}
      <span className="meter-label">{labels[value - 1]?.label}</span>
    </div>
  );
}

/**
 * A group of settings, the way a native app's settings window lays them out: a bold title (and
 * a line on what the group is for) over a box of rows, one setting a row.
 */
export function Panel({ title, description, actions, children, footer, className, id, collapsible, defaultOpen = true }: { title?: string; description?: ReactNode; actions?: ReactNode; children: ReactNode; footer?: ReactNode; className?: string; id?: string; collapsible?: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = !collapsible || open;
  return (
    <section className={`panel${collapsible ? " collapsible" : ""}${shown ? "" : " closed"} ${className ?? ""}`} aria-label={title} id={id}>
      {(title || actions) && (
        <header className="panel-head">
          <div className="panel-title">
            {title &&
              (collapsible ? (
                <h3>
                  <button type="button" className="panel-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
                    <Icon name="chevronRight" size={15} className="panel-chevron" />
                    {title}
                  </button>
                </h3>
              ) : (
                <h3>{title}</h3>
              ))}
            {description && <p>{description}</p>}
          </div>
          {actions && shown && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      {shown && <div className="panel-box">{children}</div>}
      {shown && footer && <div className="panel-foot">{footer}</div>}
    </section>
  );
}

/**
 * A top-level part of a page (the click track, say): a strong heading, an optional switch or
 * buttons beside it, and the groups that belong to it inside one container, so it's plain where
 * it starts and ends. With a switch that's off, only the heading shows.
 */
export function PageSection({ title, description, control, children, className }: { title: string; description?: ReactNode; control?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={`psection ${className ?? ""}`} aria-label={title}>
      <header className="psection-head">
        <div className="psection-title">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {control && <div className="psection-control">{control}</div>}
      </header>
      {children && <div className="psection-body">{children}</div>}
    </section>
  );
}

/** A bare on/off switch, named for screen readers (beside a heading, say). */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="toggle" title={label}>
      <input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track" aria-hidden="true">
        <span className="toggle-thumb" />
      </span>
    </label>
  );
}

/**
 * One setting in a Panel: its name (and a short explanation) on the left, the control on the
 * right. `stack` puts the control under the name, for wide things (a list, a player).
 */
export function Row({ label, hint, children, stack, className }: { label?: ReactNode; hint?: ReactNode; children?: ReactNode; stack?: boolean; className?: string }) {
  return (
    <div className={`prow${stack ? " stack" : ""} ${className ?? ""}`}>
      {(label || hint) && (
        <div className="prow-label">
          {label && <span className="prow-name">{label}</span>}
          {hint && <small>{hint}</small>}
        </div>
      )}
      {children !== undefined && <div className="prow-control">{children}</div>}
    </div>
  );
}

/** A Row that's an on/off switch: the whole row's text is its label. */
export function SwitchRow({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className={`prow prow-switch${disabled ? " disabled" : ""}`}>
      <div className="prow-label">
        <span className="prow-name">{label}</span>
        {hint && <small>{hint}</small>}
      </div>
      <div className="prow-control">
        <span className="toggle">
          <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
          <span className="toggle-track" aria-hidden="true">
            <span className="toggle-thumb" />
          </span>
        </span>
      </div>
    </label>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <div className={`field ${className ?? ""}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function NumberInput({ value, onChange, min, max, step = 1, label, suffix }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; label: string; suffix?: string }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = Number(draft);
    if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)));
    else setDraft(String(value));
  };
  return (
    <span className="number">
      <input
        type="number"
        inputMode="decimal"
        aria-label={label}
        value={draft}
        min={min}
        max={max}
        step={step}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
      />
      {suffix && <span className="number-suffix">{suffix}</span>}
    </span>
  );
}

/**
 * A time, typed the way QLC+ writes it: "10s200ms", "1m30s", "800ms". Also
 * takes "10.2s", "1:30" and a bare number (in `bare` units). Shows the value
 * back in QLC+'s style. Up and down arrows step it by `stepMs`.
 */
export function DurationInput({
  valueMs,
  onChange,
  minMs = 0,
  maxMs = 3_600_000,
  stepMs = 100,
  bare = "s",
  label,
  signed = false,
}: {
  /** Allows a minus sign (minMs below 0). */
  signed?: boolean;
  valueMs: number;
  onChange: (ms: number) => void;
  minMs?: number;
  maxMs?: number;
  stepMs?: number;
  bare?: "s" | "ms";
  label: string;
}) {
  const fmtD = signed ? formatSignedDuration : formatDuration;
  const [draft, setDraft] = useState(fmtD(valueMs));
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setDraft(fmtD(valueMs));
    setBad(false);
  }, [valueMs]);
  const clamp = (ms: number) => Math.max(minMs, Math.min(maxMs, ms));
  const commit = () => {
    const ms = signed ? parseSignedDuration(draft, bare) : parseDuration(draft, bare);
    if (ms === null) {
      setBad(true);
      return;
    }
    setBad(false);
    const next = clamp(ms);
    setDraft(fmtD(next));
    if (next !== valueMs) onChange(next);
  };
  return (
    <span className={bad ? "number duration bad" : "number duration"}>
      <input
        type="text"
        inputMode="text"
        spellCheck={false}
        autoComplete="off"
        aria-label={label}
        aria-invalid={bad || undefined}
        title={`Type it like QLC+: 10s200ms, 1m30s or 800ms. A plain number is in ${bare === "s" ? "seconds" : "milliseconds"}.`}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          if (bad) setBad(false);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          else if (e.key === "Escape") {
            setDraft(fmtD(valueMs));
            setBad(false);
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const base = (signed ? parseSignedDuration(draft, bare) : parseDuration(draft, bare)) ?? valueMs;
            const next = clamp(base + (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? stepMs * 10 : stepMs));
            setDraft(fmtD(next));
            onChange(next);
          }
        }}
      />
      {bad && <span className="duration-error" role="alert">Try 10s200ms</span>}
    </span>
  );
}

/**
 * Tap along with the beat to find a tempo. Each tap after the first gives a
 * reading from the average gap of the last eight taps; a pause of more than
 * two seconds starts again.
 */
export function TapTempo({ onTempo, label = "Tap tempo" }: { onTempo: (bpm: number) => void; label?: string }) {
  const taps = useRef<number[]>([]);
  const [reading, setReading] = useState<number | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(idle.current), []);
  const tap = () => {
    const now = performance.now();
    const last = taps.current[taps.current.length - 1];
    if (last !== undefined && now - last > 2000) taps.current = [];
    taps.current = [...taps.current, now].slice(-8);
    clearTimeout(idle.current);
    idle.current = setTimeout(() => {
      taps.current = [];
      setReading(null);
    }, 2500);
    const t = taps.current;
    if (t.length < 2) return setReading(0);
    const gap = (t[t.length - 1]! - t[0]!) / (t.length - 1);
    const bpm = Math.max(30, Math.min(300, Math.round(60000 / gap)));
    setReading(bpm);
    onTempo(bpm);
  };
  return (
    <button
      type="button"
      className={reading !== null ? "tap-tempo on" : "tap-tempo"}
      onPointerDown={(e) => {
        // On press, not release, so taps land on the beat.
        if (e.button !== 0) return;
        e.preventDefault();
        tap();
      }}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          if (!e.repeat) tap();
        }
      }}
      aria-label={`${label}: tap along with the beat`}
      title="Tap along with the beat, four or more times"
    >
      {reading === null ? "Tap" : reading === 0 ? "Keep tapping" : `${reading} BPM`}
    </button>
  );
}

/** Large radio choices with a title and a sentence each. */
export function ChoiceCards<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; title: string; text: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? "choice on" : "choice"} onClick={() => onChange(o.value)}>
          <span className="choice-dot" aria-hidden="true" />
          <span>
            <strong>{o.title}</strong>
            <small>{o.text}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * A button that opens a short menu of actions, each with an icon and a line saying what
 * it does (a section's Split, Duplicate, Delete; lining a recording up with the playhead).
 */
export function ActionMenu({ label, title, menuLabel, items, icon, small }: { label: string; title: string; menuLabel: string; icon?: IconName; small?: boolean; items: { label: string; hint: string; icon: IconName; danger?: boolean; onPick: () => void }[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector<HTMLButtonElement>(".section-menu-btn")?.focus();
      }
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", esc);
    // Focus the first item, as menus do.
    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus());
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="section-menu" ref={root}>
      <button type="button" className={small ? "ghost small section-menu-btn" : "tool-btn section-menu-btn"} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} title={title}>
        {icon && <Icon name={icon} size={14} />}
        {label} <Icon name={open ? "chevronUp" : "chevronDown"} size={15} />
      </button>
      {open && (
        <div
          className="section-menu-pop"
          role="menu"
          aria-label={menuLabel}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const list = [...(root.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
            const at = list.indexOf(document.activeElement as HTMLButtonElement);
            list[(at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
          }}
        >
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              className={it.danger ? "section-menu-item danger" : "section-menu-item"}
              onClick={() => {
                setOpen(false);
                it.onPick();
              }}
            >
              <Icon name={it.icon} size={16} />
              <span>
                <strong>{it.label}</strong>
                <small>{it.hint}</small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Jump links to a long page's sections (its PageSections, by their titles), for pages too
 * long to scroll through looking for one. Sticks to the top as the page scrolls.
 */
export function PageJump() {
  const ref = useRef<HTMLElement>(null);
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    const page = ref.current?.closest(".page");
    if (!page) return;
    const read = () => {
      const next = [...page.querySelectorAll<HTMLElement>("section.psection[aria-label]")].map((x) => x.getAttribute("aria-label")!);
      setItems((was) => (was.join("|") === next.join("|") ? was : next));
    };
    read();
    // Sections come and go (gear shows once there's some); keep the links in step.
    const watch = new MutationObserver(read);
    watch.observe(page, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  const go = (label: string) => {
    const page = ref.current?.closest(".page");
    const el = [...(page?.querySelectorAll<HTMLElement>("section.psection[aria-label]") ?? [])].find((x) => x.getAttribute("aria-label") === label);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <nav className="page-jump no-print" aria-label="On this page" ref={ref}>
      <span>On this page</span>
      {items.map((x) => (
        <button key={x} type="button" className="chip" onClick={() => go(x)}>
          {x}
        </button>
      ))}
    </nav>
  );
}
