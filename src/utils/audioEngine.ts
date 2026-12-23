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
const voiceClipCache = new Map<string, HTMLAudioElement>();
const ARADAA_MISSING_BALLS = new Set(['N38', 'G57']);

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

export function stopAllVoice() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  stopCurrentClip();
  setVoiceActive(false);
}

async function tryPlayBlob(blob: Blob, volume: number): Promise<boolean> {
  stopAllVoice();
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
    setVoiceActive(true, 10000);
    return true;
  } catch {
    finish();
    return false;
  }
}

async function tryPlayCustomClip(key: string, volume: number): Promise<boolean> {
  const blob = await getCustomClip(key);
  if (!blob) return false;
  return tryPlayBlob(blob, volume);
}

/** Resolve fallback pack/url when a specific recorded pack omits an optional clip */
function getCandidateClipUrls(packId: RecordedVoicePackId, normKey: string): string[] {
  if (packId === 'aradaa') {
    if (ARADAA_MISSING_BALLS.has(normKey) || normKey === 'WIN' || normKey === 'NOWIN' || normKey === 'UNREG') {
      return [getVoiceClipUrl('arada_formal', normKey)];
    }
  }
  if (packId === 'nigus' && (normKey === 'WIN' || normKey === 'NOWIN')) {
    return [getVoiceClipUrl('bereket', normKey), getVoiceClipUrl('arada_formal', normKey)];
  }
  return [getVoiceClipUrl(packId, normKey)];
}

/** Play a real sliced & loudness-normalized MP3 clip from one of the 4 bundled voice packs */
async function tryPlayRecordedClip(
  packId: RecordedVoicePackId,
  key: string,
  volume: number,
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const norm = key.toUpperCase();
  const candidates = getCandidateClipUrls(packId, norm);
  for (const url of candidates) {
    try {
      stopAllVoice();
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
      setVoiceActive(true, 6000);
      return true;
    } catch {
      setVoiceActive(false);
    }
  }
  return false;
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
}): Promise<boolean> {
  // 1. Check permanent offline IndexedDB cache first
  const cached = await getCustomClip(params.cacheKey);
  if (cached) {
    return tryPlayBlob(cached, params.volume);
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
    if (!res.ok) return false;
    const blob = await res.blob();
    if (!blob || blob.size < 200) return false;
    await saveCustomClip(params.cacheKey, blob);
    return tryPlayBlob(blob, params.volume);
  } catch {
    return false;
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

/** Play the REAL recorded mechanical bingo drum shuffle SFX (with Web Audio fallback) */
export function playShuffleDrum(enabled: boolean, volume: number, durationMs = 2600) {
  if (!enabled || volume <= 0.005) return;
  if (typeof window !== 'undefined') {
    try {
      if (currentShuffleAudio) {
        currentShuffleAudio.pause();
        currentShuffleAudio.currentTime = 0;
      }
      let audio = voiceClipCache.get(DRUM_SHUFFLE_SFX_URL);
      if (!audio) {
        audio = new Audio(DRUM_SHUFFLE_SFX_URL);
        audio.preload = 'auto';
        voiceClipCache.set(DRUM_SHUFFLE_SFX_URL, audio);
      }
      audio.currentTime = 0;
      audio.volume = Math.max(0, Math.min(1, volume));
      currentShuffleAudio = audio;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => playSynthShuffleFallback(volume, durationMs));
      }
      if (durationMs > 0 && durationMs < 3600) {
        window.setTimeout(() => {
          if (currentShuffleAudio === audio && !audio.paused) {
            try {
              audio.pause();
              audio.currentTime = 0;
            } catch {
              // ignore
            }
          }
        }, durationMs);
      }
      return;
    } catch {
      // fall through to Web Audio synthesis
    }
  }
  playSynthShuffleFallback(volume, durationMs);
}

/** Lightweight fallback tumbler clack synthesis if the MP3 asset cannot play */
function playSynthShuffleFallback(volume: number, durationMs = 1750) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const scale = Math.max(0.01, Math.min(1, volume));
  const totalSec = durationMs / 1000;

  // Create short noise burst buffer for crisp ceramic/plastic ball clicks
  const bufSize = Math.floor(ctx.sampleRate * 0.04);
  const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.28));
  }

  // Schedule accelerating/decelerating ball collisions
  let t = 0.02;
  let step = 0.09;
  while (t < totalSec - 0.12) {
    const progress = t / totalSec;
    // Speed up in the middle, slow down at the end as the drawn ball drops
    const density = progress < 0.7 ? 0.055 + Math.random() * 0.05 : 0.09 + (progress - 0.7) * 0.28;
    step = density;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1400 + Math.random() * 1900;
    filter.Q.value = 3.2;

    const g = ctx.createGain();
    const clickVol = (0.14 + Math.random() * 0.16) * scale * (1 - progress * 0.25);
    g.gain.setValueAtTime(clickVol, now + t);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.038);

    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now + t);

    // Subtle hollow wooden/plastic knock resonance
    if (Math.random() > 0.45) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520 + Math.random() * 380, now + t);
      osc.frequency.exponentialRampToValueAtTime(280 + Math.random() * 140, now + t + 0.03);
      og.gain.setValueAtTime(0.06 * scale, now + t);
      og.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.032);
      osc.connect(og);
      og.connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + 0.04);
    }

    t += step;
  }

  // Final tray drop "clink" when shuffling settles
  const settle = ctx.createOscillator();
  const sg = ctx.createGain();
  settle.type = 'triangle';
  settle.frequency.setValueAtTime(660, now + totalSec - 0.08);
  settle.frequency.exponentialRampToValueAtTime(440, now + totalSec + 0.04);
  sg.gain.setValueAtTime(0.18 * scale, now + totalSec - 0.08);
  sg.gain.exponentialRampToValueAtTime(0.0001, now + totalSec + 0.06);
  settle.connect(sg);
  sg.connect(ctx.destination);
  settle.start(now + totalSec - 0.08);
  settle.stop(now + totalSec + 0.07);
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
  return {
    soundEnabled: s.soundEnabled,
    voiceVolume: s.voiceVolume ?? s.volume ?? 0.9,
    sfxEnabled: s.sfxEnabled ?? s.soundEnabled,
    sfxVolume: s.sfxVolume ?? s.volume ?? 0.75,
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
  if (cfg.sfxEnabled) playShuffleDrum(true, cfg.sfxVolume, 1850);
  if (!cfg.soundEnabled || cfg.voiceVolume <= 0.005) return;

  if (cfg.voicePack === 'custom_clips') {
    const played = await tryPlayCustomClip('START', cfg.voiceVolume);
    if (played) return;
  }

  if (isRecordedVoicePack(cfg.voicePack)) {
    const played = await tryPlayRecordedClip(cfg.voicePack, 'START', cfg.voiceVolume);
    if (played) return;
  }

  if (isComedyPack(cfg.voicePack)) {
    const persona = COMEDY_PERSONAS[cfg.voicePack];
    if (cfg.aiVoiceEnabled) {
      const ok = await tryPlayAiTts({
        cacheKey: `TTS_V2_${cfg.voicePack.toUpperCase()}_START`,
        text: persona.startLine,
        lang: 'en',
        gender: 'male',
        voice: persona.geminiVoice,
        style: persona.style,
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    }
    speakText(persona.startLine, {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
    return;
  }

  if (cfg.aiVoiceEnabled) {
    if (cfg.voicePack === 'english_studio') {
      const ok = await tryPlayAiTts({
        cacheKey: 'TTS_EN_F_START',
        text: 'Welcome to the game! Shuffling all seventy-five balls now. Good luck everyone!',
        lang: 'en',
        gender: 'female',
        voice: 'Kore',
        style: 'Warm, energetic professional female bingo hall host',
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    } else {
      const ok = await tryPlayAiTts({
        cacheKey: 'TTS_AM_F_START',
        text: 'ጨዋታው ተጀምሯል! ለሁላችሁም መልካም ዕድል።',
        lang: 'am',
        gender: 'female',
        voice: 'Kore',
        style: 'Clear, warm Ethiopian female bingo host',
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    }
  }

  if (cfg.voicePack === 'english_studio') {
    speakText('Game started. Good luck everyone!', {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
  } else {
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

  if (cfg.sfxEnabled) playTone('draw', true, cfg.sfxVolume);
  if (!cfg.soundEnabled || cfg.voiceVolume <= 0.005) return;

  // 1. Amharic Female Host (Custom user sliced/uploaded MP3 clips)
  if (cfg.voicePack === 'custom_clips') {
    const played = await tryPlayCustomClip(clipKey, cfg.voiceVolume);
    if (played) return;
  }

  // 2. Real sliced Amharic male recordings (nigus, bereket, arada_formal, aradaa)
  if (isRecordedVoicePack(cfg.voicePack)) {
    const played = await tryPlayRecordedClip(cfg.voicePack, clipKey, cfg.voiceVolume);
    if (played) return;
  }

  // 3. Comedy accent callers (African Male, Russian Accent, Chinese Accent)
  if (isComedyPack(cfg.voicePack)) {
    const persona = COMEDY_PERSONAS[cfg.voicePack];
    const line = buildComedyBallCallout(cfg.voicePack, num);
    if (cfg.aiVoiceEnabled) {
      const ok = await tryPlayAiTts({
        cacheKey: `TTS_V2_${cfg.voicePack.toUpperCase()}_${clipKey}`,
        text: line,
        lang: 'en',
        gender: 'male',
        voice: persona.geminiVoice,
        style: persona.style,
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    }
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
      const ok = await tryPlayAiTts({
        cacheKey: `TTS_EN_F_${clipKey}`,
        text: buildEnglishBallPhrase(num),
        lang: 'en',
        gender: 'female',
        voice: 'Kore',
        style: 'Crisp, upbeat, unmistakable female bingo hall caller',
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    } else {
      const ok = await tryPlayAiTts({
        cacheKey: `TTS_AM_F_${clipKey}`,
        text: buildAmharicBallPhrase(num, false),
        lang: 'am',
        gender: 'female',
        voice: 'Kore',
        style: 'Clear, polished Amharic female bingo dealer',
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    }
  }

  // 5. Smart neural-ranked browser Web Speech fallback
  if (cfg.voicePack === 'english_studio') {
    speakText(buildEnglishBallPhrase(num), {
      volume: cfg.voiceVolume,
      pack: 'english_studio',
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
  } else {
    const hasAm = getRankedVoices('am').length > 0;
    const isAradaStyle = cfg.voicePack === 'arada_formal' || cfg.voicePack === 'aradaa';
    if (hasAm) {
      speakText(buildAmharicBallPhrase(num, isAradaStyle), {
        volume: cfg.voiceVolume,
        pack: cfg.voicePack,
        preferredAmVoiceName: cfg.preferredAmVoiceName,
        gender: isRecordedVoicePack(cfg.voicePack) ? 'male' : 'female',
      });
    } else {
      const nick = ARADA_NICKNAMES[num];
      const fallback =
        isAradaStyle && nick
          ? `${ENGLISH_LETTER_PHONETIC[letter]}, ${num}. ${nick.translit}.`
          : buildEnglishBallPhrase(num);
      speakText(fallback, {
        volume: cfg.voiceVolume,
        pack: 'english_studio',
        preferredEnVoiceName: cfg.preferredEnVoiceName,
      });
    }
  }
}

export async function announceWinnerResult(isWinner: boolean, cardId: number, cfg: AnnounceConfig) {
  if (!cfg.soundEnabled && !cfg.sfxEnabled) return;
  if (cfg.sfxEnabled) playTone(isWinner ? 'win' : 'nowin', true, cfg.sfxVolume);
  if (!cfg.soundEnabled || cfg.voiceVolume <= 0.005) return;

  if (cfg.voicePack === 'custom_clips') {
    const played = await tryPlayCustomClip(isWinner ? 'WIN' : 'NOWIN', cfg.voiceVolume);
    if (played) return;
  }

  if (isRecordedVoicePack(cfg.voicePack)) {
    const played = await tryPlayRecordedClip(cfg.voicePack, isWinner ? 'WIN' : 'NOWIN', cfg.voiceVolume);
    if (played) return;
  }

  if (isComedyPack(cfg.voicePack)) {
    const persona = COMEDY_PERSONAS[cfg.voicePack];
    const line = isWinner ? persona.winLine : persona.nowinLine;
    if (cfg.aiVoiceEnabled) {
      const ok = await tryPlayAiTts({
        cacheKey: `TTS_V2_${cfg.voicePack.toUpperCase()}_${isWinner ? 'WIN' : 'NOWIN'}`,
        text: line,
        lang: 'en',
        gender: 'male',
        voice: persona.geminiVoice,
        style: persona.style,
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    }
    speakText(line, {
      volume: cfg.voiceVolume,
      pack: cfg.voicePack,
      preferredEnVoiceName: cfg.preferredEnVoiceName,
    });
    return;
  }

  if (cfg.aiVoiceEnabled) {
    if (cfg.voicePack === 'english_studio') {
      const ok = await tryPlayAiTts({
        cacheKey: `TTS_EN_F_${isWinner ? 'WIN' : 'NOWIN'}`,
        text: isWinner ? 'Bingo! We have a verified winner!' : 'Sorry, this cartela has not won yet.',
        lang: 'en',
        gender: 'female',
        voice: 'Kore',
        style: isWinner ? 'Celebratory, joyful female bingo host' : 'Polite, clear female bingo announcer',
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    } else {
      const ok = await tryPlayAiTts({
        cacheKey: `TTS_AM_F_${isWinner ? 'WIN' : 'NOWIN'}`,
        text: isWinner ? 'ቢንጎ! ይህ ካርቴላ አሸንፏል! እንኳን ደስ ያለህ!' : 'ይቅርታ፣ ይህ ካርቴላ ገና አላሸነፈም።',
        lang: 'am',
        gender: 'female',
        voice: 'Kore',
        style: isWinner ? 'Excited celebratory Ethiopian female bingo host' : 'Calm clear Amharic female announcer',
        volume: cfg.voiceVolume,
      });
      if (ok) return;
    }
  }

  const hasAm = getRankedVoices('am').length > 0;
  if (cfg.voicePack === 'english_studio' || !hasAm) {
    speakText(
      isWinner ? `Bingo! Cartela number ${cardId} is a winner!` : `Cartela number ${cardId} has not won yet.`,
      {
        volume: cfg.voiceVolume,
        pack: 'english_studio',
        preferredEnVoiceName: cfg.preferredEnVoiceName,
      },
    );
  } else {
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
  if (isRecordedVoicePack(cfg.voicePack)) {
    const played = await tryPlayRecordedClip(cfg.voicePack, 'UNREG', cfg.voiceVolume);
    if (played) return;
  }
  speakText('ይህ ካርቴላ አልተመዘገበም', {
    volume: cfg.voiceVolume,
    pack: cfg.voicePack,
    preferredAmVoiceName: cfg.preferredAmVoiceName,
    gender: isRecordedVoicePack(cfg.voicePack) ? 'male' : 'female',
  });
}
