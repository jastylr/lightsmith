/**
 * The live link to QLC+: its web access (QLC+ started with -w, or Web access ticked in its
 * settings) on this computer, port 9999. Lightsmith sends channel values to it, so a moving head
 * points where you set it while you set it. Leaving puts every channel it touched back to QLC+
 * (Simple Desk "reset", which hands them back to the show).
 */
import { useSyncExternalStore } from "react";
import { aimValues, liveMessage, type FixtureProfile, type LiveValue, type PanTilt, type WsFixture } from "../core";

export type LiveState = "off" | "connecting" | "on" | "failed";

let ws: WebSocket | null = null;
let state: LiveState = "off";
const listeners = new Set<() => void>();
const touched = new Set<number>();
let pending = new Map<number, number>();
let timer = 0;

function set(s: LiveState) {
  state = s;
  listeners.forEach((l) => l());
}

export function useLive(): LiveState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function connectLive(port = 9999) {
  if (ws && (state === "on" || state === "connecting")) return;
  set("connecting");
  try {
    ws = new WebSocket(`ws://127.0.0.1:${port}/qlcplusWS`);
  } catch {
    set("failed");
    return;
  }
  ws.onopen = () => set("on");
  ws.onerror = () => set("failed");
  ws.onclose = () => {
    if (state !== "failed") set("off");
    ws = null;
  };
}

/** Put the touched channels back to QLC+, then close. */
export function disconnectLive() {
  if (ws && state === "on") {
    flush();
    for (const a of touched) ws.send(`QLC+API|sdResetChannel|${a}`);
  }
  touched.clear();
  pending.clear();
  ws?.close();
  ws = null;
  set("off");
}

function flush() {
  timer = 0;
  if (!ws || state !== "on") return;
  for (const [address, value] of pending) ws.send(liveMessage({ address, value }));
  pending = new Map();
}

/** Send values (the latest of each channel, at most 25 times a second, as a slider moves). */
export function sendLive(values: LiveValue[]) {
  if (state !== "on") return;
  for (const v of values) {
    pending.set(v.address, v.value);
    touched.add(v.address);
  }
  if (!timer) timer = window.setTimeout(flush, 40);
}

/** Hand some channels back to QLC+ (a head you've stopped aiming). */
export function releaseLive(addresses: number[]) {
  if (!ws || state !== "on") return;
  flush();
  for (const a of addresses) {
    ws.send(`QLC+API|sdResetChannel|${a}`);
    touched.delete(a);
  }
}

// The rig, to turn "this head, this pan and tilt" into channels (set by the store as it loads).
let rigFixtures: WsFixture[] = [];
let rigProfiles: Map<number, FixtureProfile> = new Map();
export function setLiveRig(fixtures: WsFixture[], profiles: Map<number, FixtureProfile>) {
  rigFixtures = fixtures;
  rigProfiles = profiles;
}

/** Point one head (by its QLC+ fixture id) on the real rig, with its beam on. */
export function liveAimHead(fixtureId: number, aim: PanTilt) {
  if (state !== "on") return;
  const f = rigFixtures.find((x) => x.id === fixtureId);
  const p = rigProfiles.get(fixtureId);
  if (f && p) sendLive(aimValues(p, f, aim.pan, aim.tilt));
}

export type SendResult = "loaded" | "sent" | "unreachable";

/**
 * Send a show to the QLC+ running on this computer (web access on): QLC+ replaces what it has
 * open with it, as its web page's "Load project" does. QLC+ sends no CORS headers, so the post
 * goes as a plain form (its answer can't be read); loading is then confirmed over the web socket.
 */
export async function sendShowToQlc(xml: string, fileName: string, port = 9999): Promise<SendResult> {
  const form = new FormData();
  form.append("qlcprj", new Blob([xml], { type: "application/xml" }), fileName);
  try {
    await fetch(`http://127.0.0.1:${port}/loadProject`, { method: "POST", mode: "no-cors", body: form });
  } catch {
    return "unreachable";
  }
  return (await waitLoaded(port)) ? "loaded" : "sent";
}

/** Ask QLC+ whether the show it was sent has loaded, for up to `ms`. */
function waitLoaded(port: number, ms = 10000): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false;
    let poll = 0;
    let sock: WebSocket;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      window.clearInterval(poll);
      window.clearTimeout(limit);
      try {
        sock.close();
      } catch {
        /* already closed */
      }
      resolve(ok);
    };
    const limit = window.setTimeout(() => finish(false), ms);
    try {
      sock = new WebSocket(`ws://127.0.0.1:${port}/qlcplusWS`);
    } catch {
      finish(false);
      return;
    }
    sock.onopen = () => {
      const ask = () => sock.readyState === WebSocket.OPEN && sock.send("QLC+API|isProjectLoaded");
      ask();
      poll = window.setInterval(ask, 400);
    };
    sock.onmessage = (e) => {
      if (String(e.data).startsWith("QLC+API|isProjectLoaded|true")) finish(true);
    };
    sock.onerror = () => finish(false);
  });
}
