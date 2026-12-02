/**
 * The click track's voice: one short recording per phrase ("Chorus", "3"),
 * kept in this browser (IndexedDB) and shared by every song and project.
 * Recorded with the microphone, or added from sound files named for their
 * phrase ("Chorus.wav"), such as the ones a Mac's voice makes.
 *
 * Each recording is kept as samples at 44.1 kHz, its silence trimmed, so a
 * word starts exactly on its beat.
 */
import { useEffect, useState } from "react";
import { clickPlan, keyFromFileName, renderClick, sayKey, trimSilence, wavBytes, wordOnset, type ClickSettings, type Clip, type Song } from "../core";

export const VOICE_RATE = 44100;

export interface StoredClip {
  key: string;
  /** The words as first written, for showing. */
  text: string;
  pcm: Float32Array;
  sampleRate: number;
}

const DB = "lightsmith-voice";
const STORE = "clips";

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

// Everything in the store, in memory too: they're small (a second of sound is about 170 KB).
let cache: Map<string, StoredClip> | null = null;
let loading: Promise<Map<string, StoredClip>> | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

export function allClips(): Promise<Map<string, StoredClip>> {
  if (cache) return Promise.resolve(cache);
  loading ??= run<StoredClip[]>("readonly", (s) => s.getAll() as IDBRequest<StoredClip[]>)
    .catch(() => [] as StoredClip[])
    .then((list) => (cache = new Map(list.map((c) => [c.key, c]))));
  return loading;
}

export async function saveClip(text: string, pcm: Float32Array, sampleRate = VOICE_RATE): Promise<void> {
  const clip: StoredClip = { key: sayKey(text), text: text.trim(), pcm, sampleRate };
  await run("readwrite", (s) => s.put(clip));
  (await allClips()).set(clip.key, clip);
  changed();
}

export async function deleteClip(key: string): Promise<void> {
  await run("readwrite", (s) => s.delete(key));
  (await allClips()).delete(key);
  changed();
}

/** The recordings there are, by key, with how long each is (ms). Updates as they change. */
export function useVoiceClips(): Map<string, StoredClip> {
  const [clips, setClips] = useState<Map<string, StoredClip>>(cache ?? new Map());
  useEffect(() => {
    let live = true;
    const update = () => void allClips().then((m) => live && setClips(new Map(m)));
    listeners.add(update);
    update();
    return () => {
      live = false;
      listeners.delete(update);
    };
  }, []);
  return clips;
}

// How long the word itself is (from its start, as it's played), worked out once per recording.
const spoken = new WeakMap<Float32Array, number>();
export const clipMs = (c: StoredClip) => {
  let ms = spoken.get(c.pcm);
  if (ms === undefined) spoken.set(c.pcm, (ms = ((c.pcm.length - wordOnset(c.pcm, c.sampleRate)) / c.sampleRate) * 1000));
  return ms;
};

/** Decode a sound (a file, or a microphone take) to one channel at 44.1 kHz, its silence trimmed. */
export async function decodeVoice(bytes: ArrayBuffer): Promise<Float32Array> {
  const Ctx = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const decoded = await new Ctx(1, 1, VOICE_RATE).decodeAudioData(bytes);
  const n = decoded.length;
  const mono = new Float32Array(n);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const ch = decoded.getChannelData(c);
    for (let i = 0; i < n; i++) mono[i]! += ch[i]! / decoded.numberOfChannels;
  }
  return trimSilence(mono, decoded.sampleRate);
}

/**
 * Sound files named for their phrases ("Chorus.wav", "3.aiff"), each kept as
 * that phrase's recording. Returns the phrases added and the files that
 * couldn't be read.
 */
export async function addVoiceFiles(files: File[]): Promise<{ added: string[]; failed: string[] }> {
  const added: string[] = [];
  const failed: string[] = [];
  for (const f of files) {
    if (!/\.(wav|aiff?|mp3|m4a|caf|ogg|flac|webm)$/i.test(f.name)) continue;
    try {
      const pcm = await decodeVoice(await f.arrayBuffer());
      if (!pcm.length) throw new Error("silent");
      const text = f.name.replace(/\.[a-z0-9]+$/i, "");
      await saveClip(text, pcm);
      added.push(keyFromFileName(f.name));
    } catch {
      failed.push(f.name);
    }
  }
  return { added, failed };
}

/** A take from the microphone: start it, then `stop()` gives the trimmed recording. */
export async function startTake(): Promise<{ stop: () => Promise<Float32Array>; cancel: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  const rec = new MediaRecorder(stream);
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const done = new Promise<Blob>((resolve) => (rec.onstop = () => resolve(new Blob(parts, { type: rec.mimeType }))));
  rec.start();
  const end = () => stream.getTracks().forEach((t) => t.stop());
  return {
    stop: async () => {
      rec.stop();
      const blob = await done;
      end();
      return decodeVoice(await blob.arrayBuffer());
    },
    cancel: () => {
      if (rec.state !== "inactive") rec.stop();
      end();
    },
  };
}

let playing: AudioBufferSourceNode | null = null;
let ctx: AudioContext | null = null;
/** Play some samples (a phrase), stopping whatever this played before. */
export function playSamples(pcm: Float32Array, sampleRate = VOICE_RATE) {
  ctx ??= new AudioContext();
  try {
    playing?.stop();
  } catch {
    /* already ended */
  }
  if (!pcm.length) return;
  const buf = ctx.createBuffer(1, pcm.length, sampleRate);
  buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
  const node = ctx.createBufferSource();
  node.buffer = buf;
  node.connect(ctx.destination);
  node.start();
  playing = node;
}

/** A song's click track as a WAV file, with the recordings there are; `missing` lists phrases still to record. */
export async function songClickFile(song: Pick<Song, "sections" | "bpm">, settings: Partial<ClickSettings>, opts: { countIn?: boolean } = {}): Promise<{ wav: Blob; missing: string[]; countInMs: number }> {
  const clips = await allClips();
  const set = opts.countIn === false ? { ...settings, countIn: 0 } : settings;
  const plan = clickPlan(song, set, (k) => {
    const c = clips.get(k);
    return c ? clipMs(c) : undefined;
  });
  const { pcm, missing } = renderClick(plan, (k): Clip | undefined => clips.get(k), set, VOICE_RATE);
  return { wav: new Blob([wavBytes(pcm, VOICE_RATE) as BlobPart], { type: "audio/wav" }), missing, countInMs: plan.countInMs };
}

/**
 * The metronome for the timeline: a song's click, each section at its exact length, so it lines
 * up with the timeline. With the click track on, the spoken cues come too, and so does what plays
 * before the song (the announcement, the lead-in and the count-in): `preMs` long, played before
 * the first beat when the timeline starts from the top.
 */
export async function metronomeSamples(song: Pick<Song, "sections" | "bpm"> & { title?: string }, settings: Partial<ClickSettings>): Promise<{ pcm: Float32Array; preMs: number }> {
  const clips = await allClips();
  const on = !!settings.on;
  const set = on
    ? { ...settings, voice: settings.voice !== false }
    : { ...settings, countIn: 0, leadIn: 0, announceSong: false, voice: false };
  const plan = clickPlan(song, set, (k) => {
    const c = clips.get(k);
    return c ? clipMs(c) : undefined;
  }, { exact: true });
  return { pcm: renderClick(plan, (k): Clip | undefined => clips.get(k), set, VOICE_RATE).pcm, preMs: plan.countInMs };
}
