/**
 * Pure offline Web Audio slicer & WAV encoder.
 * Cuts any time range [startSec, endSec] from an AudioBuffer into a crisp downloadable/storable WAV Blob.
 */

export async function decodeAudioFromUrl(url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load audio file (${res.status})`);
  const arr = await res.arrayBuffer();
  return decodeAudioBuffer(arr);
}

export async function decodeAudioFromFile(file: File): Promise<AudioBuffer> {
  const arr = await file.arrayBuffer();
  return decodeAudioBuffer(arr);
}

async function decodeAudioBuffer(arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) throw new Error('Web Audio API is not supported in this browser.');
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    ctx.close().catch(() => {});
  }
}

/** Downsample an AudioBuffer into min/max peak pairs for crisp canvas waveform rendering */
export function computePeaks(buffer: AudioBuffer, buckets: number): Float32Array {
  const ch0 = buffer.getChannelData(0);
  const len = ch0.length;
  const step = Math.max(1, Math.floor(len / buckets));
  const peaks = new Float32Array(buckets);
  for (let i = 0; i < buckets; i++) {
    const start = i * step;
    const end = Math.min(len, start + step);
    let max = 0;
    for (let j = start; j < end; j++) {
      const v = Math.abs(ch0[j]);
      if (v > max) max = v;
    }
    peaks[i] = max;
  }
  return peaks;
}

/** Slice [startSec, endSec] from AudioBuffer and encode as mono 16-bit PCM WAV Blob */
export function sliceBufferToWavBlob(buffer: AudioBuffer, startSec: number, endSec: number): Blob {
  const sr = buffer.sampleRate;
  const clampedStart = Math.max(0, Math.min(buffer.duration, startSec));
  const clampedEnd = Math.max(clampedStart + 0.05, Math.min(buffer.duration, endSec));
  const startSample = Math.floor(clampedStart * sr);
  const endSample = Math.min(buffer.length, Math.floor(clampedEnd * sr));
  const frameCount = Math.max(1, endSample - startSample);

  const numChannels = buffer.numberOfChannels;
  const mono = new Float32Array(frameCount);
  for (let c = 0; c < numChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < frameCount; i++) {
      mono[i] += data[startSample + i] / numChannels;
    }
  }

  // Gentle 6ms fade-in/out to prevent clicks at slice boundaries
  const fadeSamples = Math.min(Math.floor(sr * 0.006), Math.floor(frameCount / 4));
  for (let i = 0; i < fadeSamples; i++) {
    const gain = i / fadeSamples;
    mono[i] *= gain;
    mono[frameCount - 1 - i] *= gain;
  }

  // Write 16-bit PCM WAV header + samples
  const wavBytes = 44 + frameCount * 2;
  const out = new ArrayBuffer(wavBytes);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + frameCount * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, frameCount * 2, true);

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    const s = Math.max(-1, Math.min(1, mono[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return new Blob([out], { type: 'audio/wav' });
}

export function formatTimeSec(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}
