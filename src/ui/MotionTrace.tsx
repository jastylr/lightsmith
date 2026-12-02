import { useEffect, useMemo, useRef } from "react";
import { headPaths, headPoint, moverEfx, type HeadPath, type Rig, type RigFixture, type Section } from "../core";

type Movement = { algorithm?: string; bars: number; width: number; height: number; label: string };

const SIZE = 150;
const SAMPLES = 240;

/**
 * Each moving head's path, exactly as QLC+ will run it: the shape, its size and rotation in DMX
 * pan and tilt (tilt 0 at the top, as QLC+'s EFX editor draws it), with a dot going round at
 * the real speed. Built from the same EFX the export writes, so what you see here is what the
 * heads do, where the stage preview only sketches it.
 */
export function MotionTrace({ s, rig, movement, names }: { s: Section; rig: Rig; movement: Movement; names: (f: RigFixture) => string }) {
  const heads = useMemo(() => rig.fixtures.filter((f) => f.role === "mover"), [rig]);
  const paths = useMemo(() => headPaths(moverEfx(s, rig, movement, heads)), [s, rig, movement, heads]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);

  useEffect(() => {
    if (!paths.length) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      paths.forEach((p, i) => {
        const el = dots.current[i];
        if (!el) return;
        const { pan, tilt } = headPoint(p, now - t0);
        const f = frameOf(p);
        el.setAttribute("cx", String(f.x(pan)));
        el.setAttribute("cy", String(f.y(tilt)));
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paths]);

  if (!paths.length) return null;
  const seconds = paths[0]!.efx.durationMs / 1000;
  return (
    <div className="motion-trace">
      <div className="motion-trace-heads">
        {paths.map((p, i) => {
          const f = frameOf(p);
          const pts = Array.from({ length: SAMPLES + 1 }, (_, k) => headPoint(p, (k / SAMPLES) * p.efx.durationMs));
          const d = pts.map((q, k) => `${k ? "L" : "M"}${f.x(q.pan).toFixed(1)},${f.y(q.tilt).toFixed(1)}`).join("");
          const pans = pts.map((q) => q.pan);
          const tilts = pts.map((q) => q.tilt);
          const range = (v: number[]) => `${Math.round(Math.min(...v))}–${Math.round(Math.max(...v))}`;
          const fixture = heads.find((h) => h.fixtureId === p.fixtureId)!;
          const clipped = pans.some((v) => v <= 0 || v >= 255) || tilts.some((v) => v <= 0 || v >= 255);
          const start = pts[0]!;
          return (
            <figure key={p.fixtureId} className="motion-trace-head">
              <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="img" aria-label={`${names(fixture)}: ${movement.label.toLowerCase()}, pan ${range(pans)}, tilt ${range(tilts)}`}>
                <rect className="mt-bg" x={0} y={0} width={SIZE} height={SIZE} rx={6} />
                {/* The ends of the head's range, where the frame reaches them. */}
                {f.x(0) > 0 && <line className="mt-edge" x1={f.x(0)} x2={f.x(0)} y1={0} y2={SIZE} />}
                {f.x(255) < SIZE && <line className="mt-edge" x1={f.x(255)} x2={f.x(255)} y1={0} y2={SIZE} />}
                {f.y(0) > 0 && <line className="mt-edge" x1={0} x2={SIZE} y1={f.y(0)} y2={f.y(0)} />}
                {f.y(255) < SIZE && <line className="mt-edge" x1={0} x2={SIZE} y1={f.y(255)} y2={f.y(255)} />}
                <line className="mt-axis" x1={f.x(p.efx.x)} x2={f.x(p.efx.x)} y1={0} y2={SIZE} />
                <line className="mt-axis" x1={0} x2={SIZE} y1={f.y(p.efx.y)} y2={f.y(p.efx.y)} />
                <path className="mt-path" d={d} />
                <circle className="mt-start" cx={f.x(start.pan)} cy={f.y(start.tilt)} r={2.5} />
                <circle className="mt-dot" ref={(el) => void (dots.current[i] = el)} cx={f.x(start.pan)} cy={f.y(start.tilt)} r={5} />
              </svg>
              <figcaption>
                <strong>{names(fixture)}</strong>
                <span>
                  Pan {range(pans)}, tilt {range(tilts)}
                  {p.backward ? ", reversed" : ""}
                  {p.lead ? `, ${Math.round(p.lead * 100)}% of a loop ahead` : ""}
                  {p.startDeg ? `, starts ${p.startDeg}° round` : ""}
                </span>
                {clipped && <span className="mt-warn">Reaches the end of its range, so part of the shape is cut off.</span>}
              </figcaption>
            </figure>
          );
        })}
      </div>
      <p className="hint">
        What each head really does, at the real speed: one loop every {seconds.toFixed(1)} s. The middle lines cross where it points; the small dot is where each loop starts. In QLC+, the <strong>Movers {movement.label.toLowerCase()}</strong> effect in this section's folder (Function Manager) draws the same shape, on the whole 0–255 range.
      </p>
    </div>
  );
}

/** A square frame round a head's shape, the same scale both ways so the shape keeps its proportions. */
function frameOf(p: HeadPath) {
  const half = Math.max(p.efx.width, p.efx.height, 8) * 1.3 + 4;
  const scale = SIZE / (half * 2);
  return {
    x: (pan: number) => SIZE / 2 + (pan - p.efx.x) * scale,
    y: (tilt: number) => SIZE / 2 + (tilt - p.efx.y) * scale,
  };
}
