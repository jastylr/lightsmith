import { createContext, useContext, useState, type ReactNode } from "react";
import { Icon } from "./icons";

/**
 * How much of the app shows. Levels only hide controls; they never change
 * the show. Saved per browser.
 */
export type Level = "simple" | "full";
export const LEVELS: { value: Level; label: string; title: string }[] = [
  { value: "simple", label: "Simple", title: "The essentials for a good show: looks, patterns, movement, effects, a few kinds of event, and stepping through songs. Panels with more settings have a More options link; anything you've set stays in view." },
  { value: "full", label: "Full", title: "Every setting, on every page" },
];
const RANK: Record<Level, number> = { simple: 0, full: 1 };
export const atLeast = (level: Level, min: Level) => RANK[level] >= RANK[min];

const KEY = "lightsmith.level.v1";
const LevelContext = createContext<{ level: Level; setLevel: (l: Level) => void }>({ level: "full", setLevel: () => undefined });

/** New users start on Simple; anyone who already has songs starts on Full, so nothing disappears. */
function initialLevel(): Level {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "simple" || saved === "full") return saved;
    // There used to be three levels; Standard and Pro are both Full now.
    if (saved === "standard" || saved === "pro") return "full";
    const project = localStorage.getItem("lightsmith.project.v1");
    return project && /"sections":\s*\[\s*\{/.test(project) ? "full" : "simple";
  } catch {
    return "full";
  }
}

export function LevelProvider({ children }: { children: ReactNode }) {
  const [level, setLevelState] = useState<Level>(initialLevel);
  const setLevel = (l: Level) => {
    setLevelState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* not remembered; fine */
    }
  };
  return <LevelContext.Provider value={{ level, setLevel }}>{children}</LevelContext.Provider>;
}

export const useLevel = () => useContext(LevelContext);

/**
 * A panel's Full settings in Simple mode: hidden until "More options" opens them for this panel.
 * `on`: show them. A setting that's in use shows anyway; the caller checks that.
 */
export function useReveal(): { on: boolean; show: () => void } {
  const { level } = useLevel();
  const [peek, setPeek] = useState(false);
  return { on: atLeast(level, "full") || peek, show: () => setPeek(true) };
}

/** The link that opens a panel's hidden settings (nothing when there are none). */
export function MoreInFull({ hidden, onShow, what = "settings" }: { hidden: number; onShow: () => void; what?: string }) {
  if (hidden <= 0) return null;
  return (
    <div className="prow more-row">
      <button type="button" className="more-options" onClick={onShow} title="These are in Full view mode; show them here">
        <Icon name="chevronDown" size={14} /> More options ({hidden} more {hidden === 1 ? what.replace(/s$/, "") : what})
      </button>
    </div>
  );
}

/**
 * View mode: Simple or Full. Only changes how many settings show; the show is the same either
 * way. In the sidebar, on every page.
 */
export function ViewModeSwitch() {
  const { level, setLevel } = useLevel();
  return (
    <div className="level-switch" role="radiogroup" aria-label="View mode">
      <span className="level-label">View mode</span>
      <div className="level-options">
        {LEVELS.map((l) => (
          <button key={l.value} type="button" role="radio" aria-checked={level === l.value} className={level === l.value ? "on" : ""} title={l.title} onClick={() => setLevel(l.value)}>
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}
