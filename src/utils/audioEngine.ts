import {
  AMHARIC_DIGIT_PHRASING,
  AMHARIC_NUMBERS,
  ARADA_NICKNAMES,
  DRUM_SHUFFLE_SFX_URL,
  ENGLISH_LETTER_PHONETIC,
  RecordedVoicePackId,
  getLetterForNumber,
  getVoiceClipUrl,
  isRecordedVoicePack,
} from '../data/constants';
import {
  buildComedyBallCallout,
  COMEDY_PERSONAS,
  isComedyPack,
} from '../data/comedyCallouts';
import { AmbienceStyle, AppSettings, VoicePackId } from '../types/bingo';

/**
 * Studio Offline Bingo Audio & Voice Engine:
 * 1. Four real sliced Amharic male MP3 voice packs: nigus, bereket, arada_formal, aradaa
 * 2. Real recorded mechanical bingo drum shuffle SFX (/assets/audio/sfx/drum-shuffle.mp3)
 * 3. Optional server-side Gemini 3.8 HD TTS (/api/tts) cached permanently in IndexedDB for offline play
 * 4. Smart linguist-ranked Web Speech API fallback (prefers Neural/Natural/Online voices)
 * 5. Independent 3-channel Web Audio mixer: Voice Callouts, SFX/Coin Jingles, Hall Ambience
 */

const DB_NAME = 'happy_bingo_audio_v1';
const STORE_NAME = 'voice_clips';

let audioCtx: AudioContext | null = null;
let currentClipAudio: HTMLAudioElement | null = null;
let currentShuffleAudio: HTMLAudioElement | null = null;
let activeVoiceToken = 0;
const voiceClipCache = new Map<string, HTMLAudioElement>();
const ARADAA_MISSING_BALLS = new Set(['N38', 'G57']);

type ClipPlayResult = 'played' | 'aborted' | 'failed';

function isAmharicPack(pack: VoicePackId): boolean {
  return isRecordedVoicePack(pack) || pack === 'custom_clips';
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name;
  return name === 'AbortError';
}

// Ambience engine nodes
let ambienceGain: GainNode | null = null;
let ambienceStopFns: Array<() => void> = [];
let activeAmbienceStyle: AmbienceStyle = 'off';

// Live audio activity pub-sub for Caller Board waveform visualizer
export interface AudioActivityState {
  voiceActive: boolean;
  ambienceActive: boolean;
}

let voiceActivityActive = false;
let voiceSafetyTimer: number | null = null;
const activityListeners = new Set<(state: AudioActivityState) => void>();

function emitAudioActivity() {
  const snap: AudioActivityState = {
    voiceActive: voiceActivityActive,
    ambienceActive: activeAmbienceStyle !== 'off' && ambienceGain !== null,
  };
  for (const fn of activityListeners) fn(snap);
}

function setVoiceActive(active: boolean, maxDurationMs = 7000) {
  if (voiceSafetyTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(voiceSafetyTimer);
    voiceSafetyTimer = null;
  }
  voiceActivityActive = active;
  emitAudioActivity();
  if (active && typeof window !== 'undefined') {
    voiceSafetyTimer = window.setTimeout(() => {
      voiceActivityActive = false;
      voiceSafetyTimer = null;
      emitAudioActivity();
    }, maxDurationMs);
  }
}

export function getAudioActivitySnapshot(): AudioActivityState {
  return {
    voiceActive: voiceActivityActive,
    ambienceActive: activeAmbienceStyle !== 'off' && ambienceGain !== null,
  };
}

export function subscribeAudioActivity(listener: (state: AudioActivityState) => void): () => void {
  activityListeners.add(listener);
  listener(getAudioActivitySnapshot());
  return () => {
    activityListeners.delete(listener);
  };
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function openAudioDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

/** Save a custom or AI-cached audio clip keyed by name e.g. 'B1', 'START', 'TTS_AM_F_B1' */
export async function saveCustomClip(key: string, file: Blob): Promise<boolean> {
  const db = await openAudioDB();
  if (!db) return false;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(file, key.toUpperCase());
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
  });
}

export async function getCustomClip(key: string): Promise<Blob | null> {
  const db = await openAudioDB();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key.toUpperCase());
    req.onsuccess = () => resolve((req.result as Blob) || null);
    req.onerror = () => resolve(null);
  });
}

export async function listCustomClipKeys(): Promise<string[]> {
  const db = await openAudioDB();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAllKeys();
    req.onsuccess = () => {
      const all = (req.result as string[]) || [];
      // Filter out internal TTS cache keys when counting user custom uploads
      resolve(all.filter((k) => !k.startsWith('TTS_')));
    };
    req.onerror = () => resolve([]);
  });
}

export async function countCachedTtsClips(): Promise<number> {
  const db = await openAudioDB();
  if (!db) return 0;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAllKeys();
    req.onsuccess = () => {
      const all = (req.result as string[]) || [];
      resolve(all.filter((k) => k.startsWith('TTS_')).length);
    };
    req.onerror = () => resolve(0);
  });
}

export async function clearCustomClips(): Promise<void> {
  const db = await openAudioDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/** Map uploaded filename (e.g. "B1.mp3", "b_12.wav", "o-75.ogg", "start.mp3", "win.mp3") to clip key */
export function normalizeClipKey(filename: string): string | null {
  const base = filename.replace(/\.[^.]+$/, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (base === 'START' || base === 'BEGIN' || base === 'GAMESTART') return 'START';
  if (base === 'WIN' || base === 'WINNER' || base === 'BINGO') return 'WIN';
  if (base === 'NOWIN' || base === 'NOTWINNER' || base === 'LOSE') return 'NOWIN';
  const ballMatch = /^([BINGO])0?(\d{1,2})$/.exec(base);
  if (ballMatch) {
    const num = Number(ballMatch[2]);
    if (num >= 1 && num <= 75) return `${ballMatch[1]}${num}`;
  }
  const numOnly = /^0?(\d{1,2})$/.exec(base);
  if (numOnly) {
    const num = Number(numOnly[1]);
    if (num >= 1 && num <= 75) return `${getLetterForNumber(num)}${num}`;
  }
  return null;
}

function stopCurrentClip() {
  if (currentClipAudio) {
    try {
      currentClipAudio.pause();
      currentClipAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentClipAudio = null;
  }
}

function stopCurrentVoiceForToken() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  stopCurrentClip();
  setVoiceActive(false);
}

export function stopAllVoice() {
  activeVoiceToken += 1;
  stopCurrentVoiceForToken();
}

function beginVoiceTurn(): number {
  activeVoiceToken += 1;
  stopCurrentVoiceForToken();
  return activeVoiceToken;
}

async function tryPlayBlob(blob: Blob, volume: number, token: number): Promise<ClipPlayResult> {
  if (token !== activeVoiceToken) return 'aborted';
  stopCurrentVoiceForToken();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.volume = Math.max(0, Math.min(1, volume));
  currentClipAudio = audio;
  const finish = () => {
    URL.revokeObjectURL(url);
    if (currentClipAudio === audio) {
      currentClipAudio = null;
      setVoiceActive(false);
    }
  };
  audio.onended = finish;
  audio.onerror = finish;
  try {
    await audio.play();
    if (token !== activeVoiceToken) {
      finish();
      return 'aborted';
    }
    setVoiceActive(true, 10000);
    return 'played';
  } catch (err) {
    finish();
    if (token !== activeVoiceToken || isAbortError(err)) return 'aborted';
    return 'failed';
  }
}

async function tryPlayCustomClip(key: string, volume: number, token: number): Promise<ClipPlayResult> {
  const blob = await getCustomClip(key);
  if (token !== activeVoiceToken) return 'aborted';
  if (!blob) return 'failed';
  return tryPlayBlob(blob, volume, token);
}

/** Resolve fallback pack/url order so Amharic packs stay in Amharic recorded MP3s */
function getCandidateClipUrls(packId: RecordedVoicePackId, normKey: string): string[] {
  const fallbackOrder: RecordedVoicePackId[] =
    packId === 'aradaa'
      ? ['arada_formal', 'bereket', 'nigus']
      : packId === 'nigus'
        ? ['bereket', 'arada_formal']
        : packId === 'bereket'
          ? ['arada_formal', 'nigus']
          : ['bereket', 'nigus'];

  const urls: string[] = [];
  if (!(packId === 'aradaa' && (ARADAA_MISSING_BALLS.has(normKey) || normKey === 'WIN' || normKey === 'NOWIN' || normKey === 'UNREG'))) {
    if (!(packId === 'nigus' && (normKey === 'WIN' || normKey === 'NOWIN'))) {
      urls.push(getVoiceClipUrl(packId, normKey));
    }
  }
  for (const fb of fallbackOrder) {
    if (fb === 'nigus' && (normKey === 'WIN' || normKey === 'NOWIN')) continue;
    if (fb === 'aradaa' && (ARADAA_MISSING_BALLS.has(normKey) || normKey === 'WIN' || normKey === 'NOWIN' || normKey === 'UNREG')) continue;
    const candidate = getVoiceClipUrl(fb, normKey);
    if (!urls.includes(candidate)) urls.push(candidate);
  }
  return urls;
}

/** Play a real sliced & loudness-normalized MP3 clip from one of the 4 bundled voice packs */
async function tryPlayRecordedClip(
  packId: RecordedVoicePackId,
  key: string,
  volume: number,
  token: number,
): Promise<ClipPlayResult> {
  if (typeof window === 'undefined') return 'failed';
  if (token !== activeVoiceToken) return 'aborted';
  const norm = key.toUpperCase();
  const candidates = getCandidateClipUrls(packId, norm);
  for (const url of candidates) {
    if (token !== activeVoiceToken) return 'aborted';
    try {
      stopCurrentVoiceForToken();
      let audio = voiceClipCache.get(url);
      if (!audio) {
        audio = new Audio(url);
        audio.preload = 'auto';
        voiceClipCache.set(url, audio);
      }
      audio.onended = () => {
        if (currentClipAudio === audio) {
          currentClipAudio = null;
          setVoiceActive(false);
        }
      };
      audio.onerror = () => {
        if (currentClipAudio === audio) {
          currentClipAudio = null;
          setVoiceActive(false);
        }
      };
      audio.currentTime = 0;
      audio.volume = Math.max(0, Math.min(1, volume));
      currentClipAudio = audio;
      await audio.play();
      if (token !== activeVoiceToken) {
        if (currentClipAudio === audio) {
          try {
            audio.pause();
            audio.currentTime = 0;
          } catch {
            // ignore
          }
          currentClipAudio = null;
        }
        return 'aborted';
      }
      setVoiceActive(true, 6000);
      return 'played';
    } catch (err) {
      if (token !== activeVoiceToken || isAbortError(err)) {
        return 'aborted';
      }
      setVoiceActive(false);
    }
  }
  return 'failed';
}

/** Pre-warm key voice clips and the real drum shuffle SFX for instant zero-latency playback */
export function warmVoiceClips(
  packId: VoicePackId = 'nigus',
  keys: string[] = ['START', 'WIN', 'NOWIN', 'B1', 'I24', 'N37', 'G46', 'O75'],
) {
  if (typeof window === 'undefined') return;
  if (!voiceClipCache.has(DRUM_SHUFFLE_SFX_URL)) {
    const sfx = new Audio(DRUM_SHUFFLE_SFX_URL);
    sfx.preload = 'auto';
    voiceClipCache.set(DRUM_SHUFFLE_SFX_URL, sfx);
  }
  const targetPack: RecordedVoicePackId = isRecordedVoicePack(packId) ? packId : 'nigus';
  for (const k of keys) {
    const norm = k.toUpperCase();
    for (const url of getCandidateClipUrls(targetPack, norm)) {
      if (!voiceClipCache.has(url)) {
        const a = new Audio(url);
        a.preload = 'auto';
        voiceClipCache.set(url, a);
      }
    }
  }
}

/** Backwards-compatible alias */
export const warmAradaClips = warmVoiceClips;

/** Rank browser speech synthesis voices so neural/natural voices always beat robotic fallbacks */
export function getRankedVoices(langPrefix: 'en' | 'am'): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  const filtered = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    let score = 0;
    if (name.includes('natural')) score += 40;
    if (name.includes('neural')) score += 38;
    if (name.includes('online')) score += 26;
    if (name.includes('google')) score += 22;
    if (name.includes('samantha') || name.includes('aria') || name.includes('jenny') || name.includes('guy')) score += 20;
    if (name.includes('mekdes') || name.includes('ameha')) score += 35; // High-quality Ethiopian neural voices
    if (name.includes('enhanced') || name.includes('premium')) score += 24;
    if (name.includes('en-us') || v.lang.toLowerCase() === 'en-us') score += 8;
    if (v.lang.toLowerCase() === 'am-et') score += 12;
    if (name.includes('espeak') || name.includes('compact')) score -= 20;
    return score;
  };
  return [...filtered].sort((a, b) => scoreVoice(b) - scoreVoice(a));
}

export async function checkAiTtsStatus(): Promise<boolean> {
  try {
    const res = await fetch('/api/tts/status');
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

/** Fetch HD realistic speech from server Gemini 3.8 TTS & cache permanently in IndexedDB */
async function tryPlayAiTts(params: {
  cacheKey: string;
  text: string;
  lang: 'en' | 'am';
  gender: 'male' | 'female';
  voice?: 'Kore' | 'Charon' | 'Puck' | 'Fenrir';
  style: string;
  volume: number;
  token: number;
}): Promise<ClipPlayResult> {
  if (params.token !== activeVoiceToken) return 'aborted';
  // 1. Check permanent offline IndexedDB cache first
  const cached = await getCustomClip(params.cacheKey);
  if (params.token !== activeVoiceToken) return 'aborted';
  if (cached) {
    return tryPlayBlob(cached, params.volume, params.token);
  }
  // 2. Fetch from server-side /api/tts if online
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: params.text,
        language: params.lang === 'am' ? 'am-ET' : 'en-US',
        gender: params.gender,
        voice: params.voice,
        style: params.style,
      }),
    });
    if (params.token !== activeVoiceToken) return 'aborted';
    if (!res.ok) return 'failed';
    const blob = await res.blob();
    if (params.token !== activeVoiceToken) return 'aborted';
    if (!blob || blob.size < 200) return 'failed';
    await saveCustomClip(params.cacheKey, blob);
    if (params.token !== activeVoiceToken) return 'aborted';
    return tryPlayBlob(blob, params.volume, params.token);
  } catch {
    if (params.token !== activeVoiceToken) return 'aborted';
    return 'failed';
  }
}

function speakText(
  text: string,
  opts: {
    volume: number;
    pack: VoicePackId;
    preferredEnVoiceName?: string;
    preferredAmVoiceName?: string;
    gender?: 'male' | 'female';
  },
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.volume = Math.max(0, Math.min(1, opts.volume));
    const allVoices = window.speechSynthesis.getVoices();

    if (opts.pack === 'custom_clips' || isRecordedVoicePack(opts.pack)) {
      const picked =
        (opts.preferredAmVoiceName && allVoices.find((v) => v.name === opts.preferredAmVoiceName)) ||
        getRankedVoices('am')[0];
      if (picked) utter.voice = picked;
    } else if (opts.pack === 'hindi_accent') {
      const indianVoice =
        allVoices.find((v) => v.lang.toLowerCase() === 'en-in') ||
        allVoices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
        allVoices.find((v) => v.lang.toLowerCase().startsWith('hi-')) ||
        allVoices.find((v) => v.name.toLowerCase().includes('india')) ||
        getRankedVoices('en')[0];
      if (indianVoice) {
        utter.voice = indianVoice;
        utter.lang = indianVoice.lang || 'en-IN';
      } else {
        utter.lang = 'en-IN';
      }
    } else {
      const picked =
        (opts.preferredEnVoiceName && allVoices.find((v) => v.name === opts.preferredEnVoiceName)) ||
        getRankedVoices('en')[0];
      if (picked) utter.voice = picked;
    }

    if (isComedyPack(opts.pack)) {
      utter.pitch = COMEDY_PERSONAS[opts.pack].pitch;
      utter.rate = COMEDY_PERSONAS[opts.pack].rate;
    } else if (isRecordedVoicePack(opts.pack)) {
      utter.pitch = 0.92;
      utter.rate = 0.95;
    } else if (opts.pack === 'custom_clips') {
      utter.pitch = opts.gender === 'male' ? 0.92 : 1.06;
      utter.rate = 0.92;
    } else {
      utter.pitch = 1.0;
      utter.rate = 0.96;
    }

    utter.onstart = () => setVoiceActive(true, 9000);
    utter.onend = () => setVoiceActive(false);
    utter.onerror = () => setVoiceActive(false);

    setVoiceActive(true, 9000);
    window.speechSynthesis.speak(utter);
  } catch {
    setVoiceActive(false);
  }
}

/** Synthesized hall sound effects (controlled independently via sfxVolume / sfxEnabled) */
export function playTone(
  effect: 'draw' | 'shuffle' | 'win' | 'nowin' | 'click' | 'coin',
  enabled: boolean,
  volume: number,
) {
  if (!enabled || volume <= 0.005) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const gainScale = Math.max(0.01, Math.min(1, volume)) * 0.28;

  const beep = (freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 1) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + start);
    gain.gain.setValueAtTime(0.0001, now + start);
    gain.gain.linearRampToValueAtTime(gainScale * vol, now + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + start);
    osc.stop(now + start + dur + 0.02);
  };

  if (effect === 'click') {
    beep(720, 0, 0.04, 'triangle', 0.35);
  } else if (effect === 'draw') {
    beep(523.25, 0, 0.1, 'sine', 0.65);
    beep(659.25, 0.06, 0.15, 'triangle', 0.45);
  } else if (effect === 'shuffle') {
    playShuffleDrum(enabled, volume, 1650);
  } else if (effect === 'coin') {
    beep(987.77, 0, 0.09, 'sine', 0.65);
    beep(1318.51, 0.065, 0.22, 'sine', 0.8);
    beep(1975.53, 0.13, 0.28, 'sine', 0.4);
  } else if (effect === 'win') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => beep(f, i * 0.1, 0.38, 'triangle', 0.9));
    beep(1318.51, 0.42, 0.6, 'sine', 0.85);
    beep(1567.98, 0.52, 0.65, 'sine', 0.65);
  } else if (effect === 'nowin') {
    beep(240, 0, 0.16, 'sawtooth', 0.32);
    beep(185, 0.16, 0.26, 'sawtooth', 0.32);
  }
}

let currentShuffleStopTimer: number | null = null;
let currentShuffleStopFns: Array<() => void> = [];

function stopShuffleAudio() {
  if (currentShuffleStopTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(currentShuffleStopTimer);
    currentShuffleStopTimer = null;
  }
  if (currentShuffleAudio) {
    try {
      currentShuffleAudio.pause();
      currentShuffleAudio.currentTime = 0;
    } catch {
      // ignore
    }
    currentShuffleAudio = null;
  }
  for (const fn of currentShuffleStopFns) {
    try {
      fn();
    } catch {
      // ignore
    }
  }
  currentShuffleStopFns = [];
}

/**
 * Play the REAL recorded mechanical bingo drum shuffle SFX layered with realistic
 * synchronized plastic/wooden ball clatter, subtle blower air whoosh, and brass settle clink.
 */
export function playShuffleDrum(enabled: boolean, volume: number, durationMs = 2800) {
  if (!enabled || volume <= 0.005) return;
  stopShuffleAudio();

  const safeVol = Math.max(0, Math.min(1, volume));
  let mp3Started = false;

  if (typeof window !== 'undefined') {
    try {
      let audio = voiceClipCache.get(DRUM_SHUFFLE_SFX_URL);
      if (!audio) {
        audio = new Audio(DRUM_SHUFFLE_SFX_URL);
        audio.preload = 'auto';
        voiceClipCache.set(DRUM_SHUFFLE_SFX_URL, audio);
      }
      audio.currentTime = 0;
      audio.volume = safeVol;
      currentShuffleAudio = audio;
      mp3Started = true;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If MP3 couldn't play, boost synth layer volume naturally
          playSynthShuffleLayers(safeVol, durationMs, true);
        });
      }
      if (durationMs > 0) {
        currentShuffleStopTimer = window.setTimeout(() => {
          if (currentShuffleAudio === audio && !audio.paused) {
            try {
              audio.pause();
              audio.currentTime = 0;
            } catch {
              // ignore
            }
          }
          currentShuffleStopTimer = null;
        }, durationMs);
      }
    } catch {
      mp3Started = false;
    }
  }

  // Always layer crisp physical ball clatter & brass settle clink (subtle when MP3 plays, full if fallback)
  playSynthShuffleLayers(safeVol, durationMs, !mp3Started);
}

/** Layered physical bingo cage tumbler sound: air blower whoosh + bouncing plastic balls + tray settle */
function playSynthShuffleLayers(volume: number, durationMs = 2800, isSoloFallback = false) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const scale = Math.max(0.01, Math.min(1, volume)) * (isSoloFallback ? 1.0 : 0.62);
  const totalSec = Math.max(0.9, durationMs / 1000);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.linearRampToValueAtTime(1, now + 0.08);
  master.gain.setValueAtTime(1, Math.max(now + 0.12, now + totalSec - 0.14));
  master.gain.exponentialRampToValueAtTime(0.0001, now + totalSec + 0.18);
  master.connect(ctx.destination);
  currentShuffleStopFns.push(() => {
    try {
      master.disconnect();
    } catch {
      // ignore
    }
  });

  // 1. Soft air-blower / turning wire cage swoosh bed
  const airLen = Math.floor(ctx.sampleRate * totalSec);
  const airBuf = ctx.createBuffer(1, airLen, ctx.sampleRate);
  const airData = airBuf.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < airLen; i++) {
    const white = Math.random() * 2 - 1;
    // Slight warm filtered noise modulated like a spinning fan drum
    lastOut = (lastOut + 0.06 * white) / 1.06;
    airData[i] = lastOut * 2.1;
  }
  const airSrc = ctx.createBufferSource();
  airSrc.buffer = airBuf;
  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'bandpass';
  airFilter.frequency.setValueAtTime(260, now);
  airFilter.frequency.linearRampToValueAtTime(620, now + totalSec * 0.45);
  airFilter.frequency.linearRampToValueAtTime(340, now + totalSec);
  airFilter.Q.value = 0.85;
  const airGain = ctx.createGain();
  airGain.gain.setValueAtTime(0.11 * scale, now);
  airSrc.connect(airFilter);
  airFilter.connect(airGain);
  airGain.connect(master);
  airSrc.start(now);
  airSrc.stop(now + totalSec + 0.02);

  // 2. Crisp short impact noise buffer for ceramic/plastic bingo balls colliding
  const bufSize = Math.floor(ctx.sampleRate * 0.036);
  const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.24));
  }

  // Schedule realistic tumbling acceleration → rapid peak → natural slowing down
  let t = 0.03;
  while (t < totalSec - 0.14) {
    const progress = t / totalSec;
    const step =
      progress < 0.22
        ? 0.075 - progress * 0.14 + Math.random() * 0.025
        : progress < 0.76
          ? 0.034 + Math.random() * 0.038
          : 0.06 + (progress - 0.76) * 0.32 + Math.random() * 0.025;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1550 + Math.random() * 2100;
    filter.Q.value = 3.8;

    const g = ctx.createGain();
    const peakEnvelope = progress < 0.75 ? 1 : Math.max(0.45, 1 - (progress - 0.75) * 1.4);
    const clickVol = (0.14 + Math.random() * 0.16) * scale * peakEnvelope;
    g.gain.setValueAtTime(clickVol, now + t);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.032);

    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(now + t);

    // Hollow phenolic ball knock resonance
    if (Math.random() > 0.35) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      const baseF = 480 + Math.random() * 520;
      osc.frequency.setValueAtTime(baseF, now + t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 0.56, now + t + 0.028);
      og.gain.setValueAtTime(0.075 * scale * peakEnvelope, now + t);
      og.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.032);
      osc.connect(og);
      og.connect(master);
      osc.start(now + t);
      osc.stop(now + t + 0.038);
    }

    // Occasional brass wire cage metallic tick
    if (Math.random() > 0.78) {
      const ring = ctx.createOscillator();
      const rg = ctx.createGain();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(2200 + Math.random() * 900, now + t);
      rg.gain.setValueAtTime(0.028 * scale, now + t);
      rg.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.045);
      ring.connect(rg);
      rg.connect(master);
      ring.start(now + t);
      ring.stop(now + t + 0.05);
    }

    t += step;
  }

  // 3. Realistic brass chute drop "clink" when shuffling settles
  const clinkAt = now + Math.max(0.25, totalSec - 0.12);
  const settle = ctx.createOscillator();
  const settle2 = ctx.createOscillator();
  const sg = ctx.createGain();
  settle.type = 'triangle';
  settle2.type = 'sine';
  settle.frequency.setValueAtTime(680, clinkAt);
  settle.frequency.exponentialRampToValueAtTime(420, clinkAt + 0.11);
  settle2.frequency.setValueAtTime(1360, clinkAt);
  settle2.frequency.exponentialRampToValueAtTime(980, clinkAt + 0.09);
  sg.gain.setValueAtTime(0.22 * scale, clinkAt);
  sg.gain.exponentialRampToValueAtTime(0.0001, clinkAt + 0.18);
  settle.connect(sg);
  settle2.connect(sg);
  sg.connect(master);
  settle.start(clinkAt);
  settle2.start(clinkAt);
  settle.stop(clinkAt + 0.19);
  settle2.stop(clinkAt + 0.19);
}

/** Stop active background hall ambience cleanly */
export function stopAmbience() {
  for (const fn of ambienceStopFns) {
    try {
      fn();
    } catch {
      // ignore
    }
  }
  ambienceStopFns = [];
  if (ambienceGain) {
    try {
      ambienceGain.disconnect();
    } catch {
      // ignore
    }
    ambienceGain = null;
  }
  activeAmbienceStyle = 'off';
  emitAudioActivity();
}

/** Start or update continuous offline Web Audio Hall Atmosphere bed */
export function updateAmbience(enabled: boolean, style: AmbienceStyle, volume: number) {
  if (typeof window === 'undefined') return;
  if (!enabled || style === 'off' || volume <= 0.005) {
    stopAmbience();
    return;
  }

  const ctx = getCtx();
  if (!ctx) return;

  const targetGain = Math.max(0, Math.min(1, volume)) * 0.14;

  // If style is already running, smoothly ramp gain
  if (ambienceGain && activeAmbienceStyle === style) {
    ambienceGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.2);
    return;
  }

  stopAmbience();
  activeAmbienceStyle = style;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 0.6);
  master.connect(ctx.destination);
  ambienceGain = master;
  emitAudioActivity();

  // Create loopable pink-ish warm noise buffer (3 seconds)
  const makeNoise = () => {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      ch[i] = (b0 + b1 + b2 + white * 0.02) * 0.8;
    }
    return buf;
  };

  if (style === 'hall_hum') {
    const src = ctx.createBufferSource();
    src.buffer = makeNoise();
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 280;
    src.connect(lp);
    lp.connect(master);
    src.start();
    ambienceStopFns.push(() => src.stop());

    // Gentle warm room drone
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = 110;
    og.gain.value = 0.12;
    o.connect(og);
    og.connect(master);
    o.start();
    ambienceStopFns.push(() => o.stop());
  } else if (style === 'warm_crowd') {
    const src = ctx.createBufferSource();
    src.buffer = makeNoise();
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 520;
    bp.Q.value = 0.8;

    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 0.18;
    lg.gain.value = 140;
    lfo.connect(lg);
    lg.connect(bp.frequency);

    src.connect(bp);
    bp.connect(master);
    src.start();
    lfo.start();
    ambienceStopFns.push(() => {
      src.stop();
      lfo.stop();
    });
  } else if (style === 'lounge_pulse') {
    // Soft warm chord pad (Fmaj7 feel) with gentle slow breathing pulse
    const freqs = [174.61, 220.0, 261.63, 329.63];
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 620;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.25;
    padFilter.connect(padGain);
    padGain.connect(master);

    const oscs = freqs.map((f) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(padFilter);
      o.start();
      return o;
    });

    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 0.5;
    lg.gain.value = 0.1;
    lfo.connect(lg);
    lg.connect(padGain.gain);
    lfo.start();

    ambienceStopFns.push(() => {
      oscs.forEach((o) => o.stop());
      lfo.stop();
    });
  }
}

export interface AnnounceConfig {
  soundEnabled: boolean;
  voiceVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  drumVolume?: number;
  ballPopVolume?: number;
  voicePack: VoicePackId;
  aiVoiceEnabled?: boolean;
  amharicVoiceGender?: 'male' | 'female';
  preferredEnVoiceName?: string;
  preferredAmVoiceName?: string;
}

export function extractAnnounceConfig(s: AppSettings): AnnounceConfig {
  const rawPack = s.voicePack as string;
  const pack: VoicePackId =
    rawPack === 'female_am'
      ? 'custom_clips'
      : rawPack === 'arada_male'
        ? 'arada_formal'
        : s.voicePack;
  const masterSfx = s.sfxVolume ?? s.volume ?? 0.75;
  return {
    soundEnabled: s.soundEnabled,
    voiceVolume: s.voiceVolume ?? s.volume ?? 0.9,
    sfxEnabled: s.sfxEnabled ?? s.soundEnabled,
    sfxVolume: masterSfx,
    drumVolume: s.drumVolume ?? masterSfx,
    ballPopVolume: s.ballPopVolume ?? masterSfx,
    voicePack: pack,
    aiVoiceEnabled: s.aiVoiceEnabled ?? true,
    amharicVoiceGender: s.amharicVoiceGender ?? 'female',
    preferredEnVoiceName: s.preferredEnVoiceName,
    preferredAmVoiceName: s.preferredAmVoiceName,
  };
}

/** Build linguist-natural English callout phrasing */
function buildEnglishBallPhrase(num: number): string {
  const letter = getLetterForNumber(num);
  const spokenLetter = ENGLISH_LETTER_PHONETIC[letter];
  return `${spokenLetter}, ${num}.`;
}

/** Build linguist-accurate Amharic callout phrasing */
function buildAmharicBallPhrase(num: number, withArada: boolean): string {
  const letter = getLetterForNumber(num);
  const nick = ARADA_NICKNAMES[num];
  const digits = AMHARIC_DIGIT_PHRASING[num];
  const fullWord = AMHARIC_NUMBERS[num];
  if (withArada && nick) {
    return `${letter}፣ ${digits} — ${nick.am}!`;
  }
  return `${letter}፣ ${fullWord}.`;
}

export async function announceGameStart(cfg: AnnounceConfig) {
  if (!cfg.soundEnabled && !cfg.sfxEnabled) return;
  if (cfg.sfxEnabled) playShuffleDrum(true, cfg.drumVolume ?? cfg.sfxVolume, 2600);
  if (!cfg.soundEnabled || cfg.voiceVolume <= 0.005) return;

  const token = beginVoiceTurn();

  if (cfg.voicePack === 'custom_clips') {
    const res = await tryPlayCustomClip('START', cfg.voiceVolume, token);
    if (res !== 'failed' || token !== activeVoiceToken) return;
    // Fall back to recorded Amharic START if user hasn't uploaded a custom START clip
    const fbRes = await tryPlayRecordedClip('nigus', 'START', cfg.voiceVolume, token);
    if (fbRes !== 'failed' || token !== activeVoiceToken) return;
  }

  if (isRecordedVoicePack(cfg.voicePack)) {
    const res = await tryPlayRecordedClip(cfg.voicePack, 'START', cfg.voiceVolume, token);
    if (res !== 'failed' || token !== activeVoiceToken) return;
  }

  if (isComedyPack(cfg.voicePack)) {
    const persona = COMEDY_PERSONAS[cfg.voicePack];
    if (cfg.aiVoiceEnabled) {
      const res = await tryPlayAiTts({
        cacheKey: `TTS_V2_${cfg.voicePack.toUpperCase()}_START`,
        text: persona.startLine,
        lang: 'en',
        gender: 'male',
        voice: persona.geminiVoice,
        style: persona.style,
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    }
    if (token !== activeVoiceToken) return;
    speakText(persona.startLine, {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
    return;
  }

  if (cfg.aiVoiceEnabled) {
    if (cfg.voicePack === 'english_studio') {
      const res = await tryPlayAiTts({
        cacheKey: 'TTS_EN_F_START',
        text: 'Welcome to the game! Shuffling all seventy-five balls now. Good luck everyone!',
        lang: 'en',
        gender: 'female',
        voice: 'Kore',
        style: 'Warm, energetic professional female bingo hall host',
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    } else {
      const res = await tryPlayAiTts({
        cacheKey: 'TTS_AM_F_START',
        text: 'ጨዋታው ተጀምሯል! ለሁላችሁም መልካም ዕድል።',
        lang: 'am',
        gender: 'female',
        voice: 'Kore',
        style: 'Clear, warm Ethiopian female bingo host',
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    }
  }

  if (token !== activeVoiceToken) return;
  if (cfg.voicePack === 'english_studio') {
    speakText('Game started. Good luck everyone!', {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
  } else if (getRankedVoices('am').length > 0) {
    speakText('ጨዋታው ተጀምሯል', {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredAmVoiceName: cfg.preferredAmVoiceName,
      gender: 'female',
    });
  }
}

export async function announceBallCall(num: number, cfg: AnnounceConfig) {
  if (!cfg.soundEnabled && !cfg.sfxEnabled) return;
  const letter = getLetterForNumber(num);
  const clipKey = `${letter}${num}`;

  if (cfg.sfxEnabled) playTone('draw', true, cfg.ballPopVolume ?? cfg.sfxVolume);
  if (!cfg.soundEnabled || cfg.voiceVolume <= 0.005) return;

  const token = beginVoiceTurn();

  // 1. Amharic Female Host (Custom user sliced/uploaded MP3 clips)
  if (cfg.voicePack === 'custom_clips') {
    const res = await tryPlayCustomClip(clipKey, cfg.voiceVolume, token);
    if (res !== 'failed' || token !== activeVoiceToken) return;
    // Stay strictly Amharic if a custom clip is missing
    const fbRes = await tryPlayRecordedClip('nigus', clipKey, cfg.voiceVolume, token);
    if (fbRes !== 'failed' || token !== activeVoiceToken) return;
  }

  // 2. Real sliced Amharic male recordings (nigus, bereket, arada_formal, aradaa)
  if (isRecordedVoicePack(cfg.voicePack)) {
    const res = await tryPlayRecordedClip(cfg.voicePack, clipKey, cfg.voiceVolume, token);
    if (res !== 'failed' || token !== activeVoiceToken) return;
  }

  // 3. Comedy accent callers (African Male, Russian Accent, Chinese Accent, Hindi Accent)
  if (isComedyPack(cfg.voicePack)) {
    const persona = COMEDY_PERSONAS[cfg.voicePack];
    const line = buildComedyBallCallout(cfg.voicePack, num);
    if (cfg.aiVoiceEnabled) {
      const res = await tryPlayAiTts({
        cacheKey: `TTS_V2_${cfg.voicePack.toUpperCase()}_${clipKey}`,
        text: line,
        lang: 'en',
        gender: 'male',
        voice: persona.geminiVoice,
        style: persona.style,
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    }
    if (token !== activeVoiceToken) return;
    speakText(line, {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
    return;
  }

  // 4. HD Natural AI Voice (cached permanently in IndexedDB after first call)
  if (cfg.aiVoiceEnabled) {
    if (cfg.voicePack === 'english_studio') {
      const res = await tryPlayAiTts({
        cacheKey: `TTS_EN_F_${clipKey}`,
        text: buildEnglishBallPhrase(num),
        lang: 'en',
        gender: 'female',
        voice: 'Kore',
        style: 'Crisp, upbeat, unmistakable female bingo hall caller',
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    } else {
      const res = await tryPlayAiTts({
        cacheKey: `TTS_AM_F_${clipKey}`,
        text: buildAmharicBallPhrase(num, false),
        lang: 'am',
        gender: 'female',
        voice: 'Kore',
        style: 'Clear, polished Amharic female bingo dealer',
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    }
  }

  if (token !== activeVoiceToken) return;

  // 5. Smart neural-ranked browser Web Speech fallback — NEVER use English for Amharic packs!
  if (cfg.voicePack === 'english_studio') {
    speakText(buildEnglishBallPhrase(num), {
      volume: cfg.voiceVolume,
      pack: 'english_studio',
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
  } else if (isAmharicPack(cfg.voicePack)) {
    const hasAm = getRankedVoices('am').length > 0;
    const isAradaStyle = cfg.voicePack === 'arada_formal' || cfg.voicePack === 'aradaa';
    if (hasAm) {
      speakText(buildAmharicBallPhrase(num, isAradaStyle), {
        volume: cfg.voiceVolume,
        pack: cfg.voicePack,
        preferredAmVoiceName: cfg.preferredAmVoiceName,
        gender: isRecordedVoicePack(cfg.voicePack) ? 'male' : 'female',
      });
    }
    // Otherwise stay silent rather than blurting out a jarring English voice over Amharic calls
  }
}

export async function announceWinnerResult(isWinner: boolean, cardId: number, cfg: AnnounceConfig) {
  if (!cfg.soundEnabled && !cfg.sfxEnabled) return;
  if (cfg.sfxEnabled) playTone(isWinner ? 'win' : 'nowin', true, cfg.sfxVolume);
  if (!cfg.soundEnabled || cfg.voiceVolume <= 0.005) return;

  const token = beginVoiceTurn();
  const clipKey = isWinner ? 'WIN' : 'NOWIN';

  if (cfg.voicePack === 'custom_clips') {
    const res = await tryPlayCustomClip(clipKey, cfg.voiceVolume, token);
    if (res !== 'failed' || token !== activeVoiceToken) return;
    // Fallback to recorded Amharic winner/nowin clip
    const fbRes = await tryPlayRecordedClip('bereket', clipKey, cfg.voiceVolume, token);
    if (fbRes !== 'failed' || token !== activeVoiceToken) return;
  }

  if (isRecordedVoicePack(cfg.voicePack)) {
    const res = await tryPlayRecordedClip(cfg.voicePack, clipKey, cfg.voiceVolume, token);
    if (res !== 'failed' || token !== activeVoiceToken) return;
  }

  if (isComedyPack(cfg.voicePack)) {
    const persona = COMEDY_PERSONAS[cfg.voicePack];
    const line = isWinner ? persona.winLine : persona.nowinLine;
    if (cfg.aiVoiceEnabled) {
      const res = await tryPlayAiTts({
        cacheKey: `TTS_V2_${cfg.voicePack.toUpperCase()}_${clipKey}`,
        text: line,
        lang: 'en',
        gender: 'male',
        voice: persona.geminiVoice,
        style: persona.style,
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    }
    if (token !== activeVoiceToken) return;
    speakText(line, {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
    return;
  }

  if (cfg.aiVoiceEnabled) {
    if (cfg.voicePack === 'english_studio') {
      const res = await tryPlayAiTts({
        cacheKey: `TTS_EN_F_${clipKey}`,
        text: isWinner ? 'Bingo! We have a verified winner!' : 'Sorry, this cartela has not won yet.',
        lang: 'en',
        gender: 'female',
        voice: 'Kore',
        style: isWinner ? 'Celebratory, joyful female bingo host' : 'Polite, clear female bingo announcer',
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    } else {
      const res = await tryPlayAiTts({
        cacheKey: `TTS_AM_F_${clipKey}`,
        text: isWinner ? 'ቢንጎ! ይህ ካርቴላ አሸንፏል!' : 'ይቅርታ፣ ይህ ካርቴላ ገና አላሸነፈም።',
        lang: 'am',
        gender: 'female',
        voice: 'Kore',
        style: isWinner ? 'Excited celebratory Ethiopian female bingo host' : 'Calm clear Amharic female announcer',
        volume: cfg.voiceVolume,
        token,
      });
      if (res !== 'failed' || token !== activeVoiceToken) return;
    }
  }

  if (token !== activeVoiceToken) return;

  if (cfg.voicePack === 'english_studio') {
    speakText(
      isWinner ? `Bingo! Cartela number ${cardId} is a winner!` : `Cartela number ${cardId} has not won yet.`,
      {
        volume: cfg.voiceVolume,
        pack: 'english_studio',
        preferredEnVoiceName: cfg.preferredEnVoiceName,
      },
    );
  } else if (getRankedVoices('am').length > 0) {
    speakText(isWinner ? 'ቢንጎ! ይህ ካርቴላ አሸንፏል' : 'ይህ ካርቴላ አላሸነፈም', {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredAmVoiceName: cfg.preferredAmVoiceName,
      gender: isRecordedVoicePack(cfg.voicePack) ? 'male' : 'female',
    });
  }
}

export async function announceUnregistered(cfg: AnnounceConfig) {
  if (!cfg.soundEnabled || cfg.voiceVolume <= 0.005) return;
  const token = beginVoiceTurn();
  if (isRecordedVoicePack(cfg.voicePack) || cfg.voicePack === 'custom_clips') {
    const pack: RecordedVoicePackId = isRecordedVoicePack(cfg.voicePack) ? cfg.voicePack : 'nigus';
    const res = await tryPlayRecordedClip(pack, 'UNREG', cfg.voiceVolume, token);
    if (res !== 'failed' || token !== activeVoiceToken) return;
  }
  if (token !== activeVoiceToken) return;
  if (getRankedVoices('am').length > 0) {
    speakText('ይህ ካርቴላ አልተመዘገበም', {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredAmVoiceName: cfg.preferredAmVoiceName,
      gender: isRecordedVoicePack(cfg.voicePack) ? 'male' : 'female',
    });
  }
}
