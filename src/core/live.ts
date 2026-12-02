/**
 * Live aiming: the DMX values that point a moving head and light its beam, for QLC+'s web
 * access to put on the real head while you set a position.
 *
 * QLC+'s web server (started with -w, port 9999) takes "CH|<address>|<value>" over its WebSocket
 * (/qlcplusWS) and sets that channel in its Simple Desk (webaccess.cpp: setAbsoluteChannelValue),
 * where <address> counts from 1 across universes: universe × 512 + channel + 1.
 */
import type { FixtureProfile, ShutterInfo } from "./fixture";
import { shutterValueMeaning } from "./fixture";

export interface LiveValue {
  /** QLC+'s absolute channel number, from 1. */
  address: number;
  value: number;
}

/** The value that opens a shutter (its "open" capability), if the definition says. */
function openValue(sh: ShutterInfo): number | undefined {
  const cap = sh.capabilities.find((c) => shutterValueMeaning(sh, c.min) === "open");
  return cap ? Math.round((cap.min + cap.max) / 2) : undefined;
}

/**
 * The values for one head: pan and tilt (fine channels centred on the coarse value), and the
 * beam on in white (master dimmer and dimmers full, the shutter open, white or red+green+blue
 * full), so you can see where it lands.
 */
export function aimValues(p: FixtureProfile, fixture: { universe: number; address: number }, pan: number, tilt: number): LiveValue[] {
  const at = (ch: number) => fixture.universe * 512 + fixture.address + ch + 1;
  const out: LiveValue[] = [];
  const put = (ch: number | undefined, v: number) => {
    if (ch !== undefined) out.push({ address: at(ch), value: Math.max(0, Math.min(255, Math.round(v))) });
  };
  put(p.pan, pan);
  put(p.panFine, 0);
  put(p.tilt, tilt);
  put(p.tiltFine, 0);
  put(p.masterDimmer, 255);
  for (const h of p.heads) {
    put(h.dimmer, 255);
    if (h.white !== undefined) put(h.white, 255);
    else for (const c of [h.red, h.green, h.blue]) put(c, 255);
  }
  for (const sh of p.shutters) {
    const v = openValue(sh);
    if (v !== undefined) put(sh.channel, v);
  }
  return out;
}

/** The message QLC+'s web access takes to set one channel. */
export const liveMessage = (v: LiveValue) => `CH|${v.address}|${v.value}`;
