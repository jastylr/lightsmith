import { aimOf, efxPoint, moverShapeAt, moverTiming, type PanTilt, type Rig, type RigFixture, type Section } from "./model";
import { SPREADS } from "./presets";

/** A movement as Lightsmith writes it to QLC+: one EFX for the heads that share a place to point. */
export interface MoverEfx {
  movers: RigFixture[];
  algorithm: string;
  width: number;
  height: number;
  x: number;
  y: number;
  rotation: number;
  /** Degrees between heads round the shape (Offset with a fan), else 0. */
  fan: number;
  durationMs: number;
  propagation: string;
}

type Movement = { algorithm?: string; bars: number; width: number; height: number };

/**
 * The EFX a section's movement becomes, one per group of heads pointing at the same place
 * (and with the same ranges). The export writes exactly these; the movement trace draws them.
 */
export function moverEfx(s: Section, rig: Pick<Rig, "fixtures" | "positions">, mv: Movement, movers: RigFixture[]): MoverEfx[] {
  if (!mv.algorithm || !movers.length) return [];
  const spread = SPREADS.find((x) => x.id === s.moverSpread) ?? SPREADS[0]!;
  const byHome = new Map<string, RigFixture[]>();
  for (const r of movers) {
    const h = aimOf(s, rig, r);
    // Heads with different ranges need different sizes for the same sweep.
    const k = `${h.pan},${h.tilt},${r.panRange ?? ""},${r.tiltRange ?? ""}`;
    byHome.set(k, [...(byHome.get(k) ?? []), r]);
  }
  // A fan in degrees (Pro) replaces QLC+'s own even spread.
  const fan = s.moverSpread === "offset" && s.moverShape?.fan ? s.moverShape.fan : 0;
  const beat = 60000 / s.bpm;
  const durationMs = moverTiming(s, mv, rig).beats * beat;
  return [...byHome.entries()].map(([k, rs]) => {
    const [pan, tilt] = k.split(",").map(Number) as [number, number];
    const at = moverShapeAt(s.moverShape, mv, { pan, tilt }, rs[0]);
    return { movers: rs, algorithm: mv.algorithm!, ...at, fan, durationMs, propagation: fan ? "Parallel" : spread.propagation };
  });
}

/** One head's part in an EFX, as QLC+ runs it (engine/src/efx.cpp and efxfixture.cpp). */
export interface HeadPath {
  fixtureId: number;
  efx: MoverEfx;
  /** Where in the cycle this head is ahead of the cycle's start, 0 to 1. */
  lead: number;
  /** Degrees further round the shape it starts. */
  startDeg: number;
  backward: boolean;
}

export function headPaths(groups: MoverEfx[]): HeadPath[] {
  return groups.flatMap((efx) =>
    efx.movers.map((m, i) => ({
      fixtureId: m.fixtureId,
      efx,
      // Serial and Asymmetric: each head runs loop / (heads + 1) later than the last.
      lead: efx.propagation === "Serial" || efx.propagation === "Asymmetric" ? i / (efx.movers.length + 1) : 0,
      startDeg: efx.fan ? Math.round((i * efx.fan) % 360) : 0,
      backward: !!m.reverse,
    })),
  );
}

/**
 * Where a head points `ms` into the movement, in DMX pan and tilt, as QLC+ works it out:
 * the shape's point (run backward for a reversed head, started further round for a fan),
 * rotated, scaled by width and height round the place it points, and kept to 0–255.
 */
export function headPoint(h: HeadPath, ms: number): PanTilt {
  const { efx } = h;
  const TAU = Math.PI * 2;
  const pos = (((ms / efx.durationMs + h.lead) % 1) + 1) % 1;
  let t = pos * TAU;
  if (h.backward) t = efx.algorithm === "Line" ? (t > Math.PI ? t - Math.PI : t + Math.PI) : TAU - t;
  t += (h.startDeg * Math.PI) / 180;
  if (t >= TAU) t -= TAU;
  const [px, py] = efxPoint(efx.algorithm, t);
  const r = (efx.rotation * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const x = efx.x + px * cos * efx.width + py * sin * efx.height;
  const y = efx.y - px * sin * efx.width + py * cos * efx.height;
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  return { pan: clamp(x), tilt: clamp(y) };
}
