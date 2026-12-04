/**
 * Recordings kept in the browser (IndexedDB), and a hook that gets a song's
 * recording ready to draw and play.
 *
 * localStorage holds only a few megabytes of text, so the sound goes in
 * IndexedDB, which stores files (Blobs) and is meant for this. Each file is
 * kept under its fingerprint, with its waveform worked out once.
 */
import { useEffect, useState } from "react";
import { computePeaks, fingerprint, PEAKS_PER_SECOND, type SongAudio } from "../core";

export interface StoredAudio {
  key: string;
  name: string;
  durationMs: number;
  blob: Blob;
  peaks: Uint8Array;
  /** The waveform's resolution when it was worked out: an older, coarser one is worked out again. */
  perSecond?: number;
}

const DB = "lightsmith-audio";
const STORE = "recordings";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = work(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export const getAudio = (key: string) => run<StoredAudio | undefined>("readonly", (s) => s.get(key));
const putAudio = (a: StoredAudio) => run("readwrite", (s) => s.put(a));

/**
 * Read a sound file the user picked: fingerprint it, decode it once to draw
 * its waveform, keep it in the browser, and return the note for the project.
 * The decoded sound (about 20 MB a minute) is let go as soon as the waveform
 * is worked out; playing uses the compressed file.
 */
export async function loadAudioFile(file: File): Promise<StoredAudio> {
  const bytes = await file.arrayBuffer();
  const key = await fingerprint(bytes);
  const known = await getAudio(key).catch(() => undefined);
  if (known && known.perSecond === PEAKS_PER_SECOND) return { ...known, name: file.name };
  const stored = await analyse(key, file.name, new Blob([bytes], { type: file.type || "audio/mpeg" }));
  await putAudio(stored);
  return stored;
}

/** Decode a recording once to work out its length and waveform. */
async function analyse(key: string, name: string, blob: Blob): Promise<StoredAudio> {
  const Ctx = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  let decoded: AudioBuffer;
  try {
    decoded = await new Ctx(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
  } catch {
    throw new Error(`"${name}" isn't a sound file this browser can play. Try an MP3, WAV, M4A or OGG file.`);
  }
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
  return { key, name, durationMs: Math.round(decoded.duration * 1000), blob, peaks: computePeaks(channels, decoded.sampleRate), perSecond: PEAKS_PER_SECOND };
}

/** A recording from the store, its waveform worked out again if it was saved at an older, coarser resolution. */
async function getCurrent(key: string): Promise<StoredAudio | undefined> {
  const a = await getAudio(key);
  if (!a || a.perSecond === PEAKS_PER_SECOND) return a;
  const fresh = await analyse(a.key, a.name, a.blob).catch(() => a);
  if (fresh !== a) await putAudio(fresh).catch(() => undefined);
  return fresh;
}

/**
 * Plays a recording from its decoded sound, through the Web Audio API.
 *
 * An <audio> element seeks a compressed file by estimating, and in a
 * variable-bitrate MP3 (a very common kind) it lands up to a third of a second
 * from where it was asked to, while still reporting the time it was asked for.
 * The playhead follows that number, so stops placed on the music hit early or
 * late, by a different amount at each spot you jump to. Decoded sound has every
 * sample in place: starting from any point is exact, and the clock is the
 * sound card's, corrected for the delay before you hear it.
 *
 * It answers to the parts of an audio element the app uses (paused, ended,
 * currentTime, play, pause, muted, src), so the timeline can treat it as one.
 */
export class SongPlayer {
  readonly src: string;
  paused = true;
  muted = false;
  /** How loud it plays, 0–1, on top of the computer's own volume. */
  volume = 1;
  private buffer: AudioBuffer | null = null;
  private decoding: Promise<void>;
  private node: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  /** Where in the recording (seconds) the sound starts, and when (on the context's clock) it does. */
  private from = 0;
  private startedAt = 0;
  /** The buffer offset playing at `startedAtClock` on the context's clock. */
  private offset = 0;
  private startedAtClock = 0;
  private dead = false;

  /** A sound file (decoded here), or samples ready to play (the metronome). */
  constructor(blob: Blob | Promise<Blob> | { pcm: Float32Array; sampleRate: number }, src: string) {
    this.src = src;
    const ready =
      "pcm" in blob
        ? Promise.resolve().then(() => {
            const b = context().createBuffer(1, Math.max(1, blob.pcm.length), blob.sampleRate);
            b.copyToChannel(blob.pcm as Float32Array<ArrayBuffer>, 0);
            return b;
          })
        : Promise.resolve(blob)
            .then((b) => b.arrayBuffer())
            .then((bytes) => context().decodeAudioData(bytes));
    this.decoding = ready
      .then((b) => {
        if (this.dead) return;
        this.buffer = b;
        if (!this.paused) this.begin();
      })
      .catch(() => undefined);
  }

  get currentSrc() {
    return this.src;
  }
  get duration() {
    return this.buffer?.duration ?? NaN;
  }
  get ended() {
    return !!this.buffer && this.position() >= this.buffer.duration;
  }

  /** Where you are in the recording (seconds), as heard. */
  get currentTime() {
    return this.position();
  }
  /**
   * Where it is on the audio clock itself (seconds), with no output delay taken off. Every player
   * shares that clock exactly, where the time as heard is an estimate that jitters by tens of
   * milliseconds, so this is what two players are kept together by.
   */
  get clockTime() {
    if (this.paused || !this.node) return this.from;
    return this.offset + (context().currentTime - this.startedAtClock);
  }
  /** Carry on from `t` on the audio clock, seamlessly: the sound that starts is the one due then. */
  set clockTime(t: number) {
    if (this.paused || !this.buffer) {
      this.from = Math.max(0, t);
      return;
    }
    const ctx = context();
    const at = ctx.currentTime + 0.02;
    const off = Math.max(0, t + 0.02);
    this.from = off - Math.max(0, at - heardTime());
    this.begin(false, { at, off });
  }
  set currentTime(t: number) {
    this.from = Math.max(0, t);
    // A jump while it plays carries straight on from here: the sound starts later than now (by
    // the output delay), so it starts that much further in, and the position doesn't stall.
    if (!this.paused) this.begin(true);
  }

  play(): Promise<void> {
    if (!this.paused) return Promise.resolve();
    this.paused = false;
    const ctx = context();
    const resumed = ctx.state === "suspended" ? ctx.resume().catch(() => undefined) : Promise.resolve();
    if (this.buffer) this.begin();
    return resumed.then(() => this.decoding);
  }

  pause() {
    if (this.paused) return;
    this.from = this.position();
    this.paused = true;
    this.halt();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.gain) this.gain.gain.value = m ? 0 : this.volume;
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.gain) this.gain.gain.value = this.muted ? 0 : this.volume;
  }

  dispose() {
    this.dead = true;
    this.pause();
    this.buffer = null;
  }

  private position(): number {
    if (this.paused || !this.node) return this.from;
    // Until the first sound comes out of the speakers, it stays where it started.
    const t = this.from + Math.max(0, heardTime() - this.startedAt);
    return this.buffer ? Math.min(t, this.buffer.duration) : t;
  }

  private begin(jump = false, exact?: { at: number; off: number }) {
    this.halt();
    const b = this.buffer;
    if (!b) return;
    const ctx = context();
    if (this.from >= b.duration) {
      this.from = b.duration;
      return;
    }
    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : this.volume;
    gain.connect(ctx.destination);
    const node = ctx.createBufferSource();
    node.buffer = b;
    node.connect(gain);
    // Start a moment ahead, on the context's clock, so the time it starts is known exactly.
    const at = exact?.at ?? ctx.currentTime + 0.02;
    const ahead = exact ? exact.off - this.from : jump ? Math.max(0, at - heardTime()) : 0;
    const off = Math.min(this.from + ahead, b.duration);
    node.start(at, off);
    this.node = node;
    this.gain = gain;
    this.startedAt = at - ahead;
    this.offset = off;
    this.startedAtClock = at;
  }

  private halt() {
    try {
      this.node?.stop();
    } catch {
      /* not started */
    }
    this.node?.disconnect();
    this.gain?.disconnect();
    this.node = null;
    this.gain = null;
  }
}

/** A player for a recording the page already has a URL for (a file just picked, or the song's own). */
export function playerFor(url: string): SongPlayer {
  const p = new SongPlayer(fetch(url).then((r) => r.blob()), url);
  p.setVolume(savedRecordingVolume());
  return p;
}

const VOLUME_KEY = "lightsmith.recordingVolume.v1";
/** The recording volume set on the Songs page, remembered in this browser: 0–1, full when unset. */
export function savedRecordingVolume(): number {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY) ?? "1");
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  } catch {
    return 1;
  }
}
export function saveRecordingVolume(v: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(v));
  } catch {
    /* not remembered; fine */
  }
}

let shared: AudioContext | null = null;
function context(): AudioContext {
  if (!shared) shared = new AudioContext({ latencyHint: "interactive" });
  return shared;
}

/**
 * The context time of the sound coming out of the speakers right now: the
 * context's clock runs ahead of what you hear by the output delay (large on
 * Bluetooth headphones), and the output timestamp accounts for it.
 */
function heardTime(): number {
  const ctx = context();
  const ts = ctx.getOutputTimestamp?.();
  if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0) {
    return ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
  }
  return ctx.currentTime - (ctx.baseLatency ?? 0) - (ctx.outputLatency ?? 0);
}

export type AudioTrack =
  | { status: "none" }
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; peaks: Uint8Array; el: SongPlayer };

/** A song's recording from the browser's store: its waveform, and an audio element to play it. */
/**
 * `version` reloads the same recording: loading the file a project names on a new
 * computer keeps the same key (it's the same file), so the key alone wouldn't notice.
 */
export function useSongAudio(audio: SongAudio | undefined, muted: boolean, version = 0, volume = 1): AudioTrack {
  const key = audio?.key;
  const [track, setTrack] = useState<AudioTrack>({ status: key ? "loading" : "none" });
  useEffect(() => {
    if (!key) {
      setTrack({ status: "none" });
      return;
    }
    let live = true;
    let url = "";
    let el: SongPlayer | null = null;
    setTrack({ status: "loading" });
    getCurrent(key)
      .then((a) => {
        if (!live) return;
        if (!a) return setTrack({ status: "missing" });
        url = URL.createObjectURL(a.blob);
        el = new SongPlayer(a.blob, url);
        setTrack({ status: "ready", peaks: a.peaks, el });
      })
      .catch(() => live && setTrack({ status: "missing" }));
    return () => {
      live = false;
      el?.dispose();
      if (url) URL.revokeObjectURL(url);
    };
  }, [key, version]);
  useEffect(() => {
    if (track.status === "ready") track.el.setMuted(muted);
  }, [track, muted]);
  useEffect(() => {
    if (track.status === "ready") track.el.setVolume(volume);
  }, [track, volume]);
  return track;
}
