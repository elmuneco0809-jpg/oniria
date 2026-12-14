/**
 * Night Narrator neural player (v0.5.3, browser only).
 *
 * - Generates chapter audio with the FER Neural Voice Engine on this device and plays it
 *   continuously; chapter N+1 is prepared while chapter N plays (one model in memory).
 * - Reuses ONE HTMLAudioElement and swaps its source between chapters, which is what lets
 *   Safari keep playing with the screen locked where the OS allows it.
 * - Exposes Media Session metadata/actions (lock screen / headphones controls) where supported.
 * - Never contacts external services.
 */
import type { PerformanceStyle } from '../engineVoice/core/types';
import { concatFloat32, decodeWavPcm16, encodeWavPcm16, silence } from '../engineVoice/audio/wav';
import { synthesizeNeuralClip, type NeuralClip } from './voiceEngine';
import type { NarrationChapter } from './narratorChapters';

export interface NarratorVoiceConfig {
  identityId: string;
  style: PerformanceStyle;
  speed: number;
  dialect?: 'es_MX' | 'es_MX_michoacan' | 'es_AR' | 'es_CO' | 'es_419';
}

export type NarratorPlayerState = 'idle' | 'preparing' | 'playing' | 'paused';

export interface NarratorPlayerCallbacks {
  onState?: (state: NarratorPlayerState) => void;
  onPosition?: (chapterIndex: number, seconds: number, duration: number) => void;
  onChapterReady?: (chapterIndex: number, clip: NeuralClip) => void;
  onError?: (message: string) => void;
  onFinished?: () => void;
}

/** Can this browser change HTMLMediaElement.volume? (iOS Safari keeps it fixed at 1.) */
export function mediaVolumeIsAdjustable(): boolean {
  if (typeof Audio === 'undefined') return false;
  try {
    const a = new Audio();
    a.volume = 0.5;
    return Math.abs(a.volume - 0.5) < 0.01;
  } catch {
    return false;
  }
}

export class NeuralNarrationPlayer {
  private audio: HTMLAudioElement | null = null;
  private chapters: NarrationChapter[] = [];
  private voice: NarratorVoiceConfig | null = null;
  private clips = new Map<number, Promise<NeuralClip>>();
  private resolvedClips = new Map<number, NeuralClip>();
  private chain: Promise<unknown> = Promise.resolve();
  private abort = new AbortController();
  private currentIndex = 0;
  private state: NarratorPlayerState = 'idle';
  private voiceVolume = 1;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private title = 'Narración nocturna';

  constructor(private cb: NarratorPlayerCallbacks = {}) {}

  getState(): NarratorPlayerState {
    return this.state;
  }

  getPosition(): { chapterIndex: number; seconds: number } {
    return { chapterIndex: this.currentIndex, seconds: this.audio?.currentTime ?? 0 };
  }

  private setState(s: NarratorPlayerState) {
    this.state = s;
    this.cb.onState?.(s);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = s === 'playing' ? 'playing' : s === 'paused' ? 'paused' : 'none';
      } catch {
        // ignore
      }
    }
  }

  /** Loads a narration. Changing chapters or voice invalidates prepared audio. */
  load(chapters: NarrationChapter[], voice: NarratorVoiceConfig, title?: string) {
    const voiceChanged = JSON.stringify(voice) !== JSON.stringify(this.voice);
    const textChanged =
      chapters.length !== this.chapters.length || chapters.some((c, i) => c.text !== this.chapters[i]?.text);
    this.chapters = chapters;
    this.voice = voice;
    if (title) this.title = title;
    if (voiceChanged || textChanged) this.invalidate();
  }

  private invalidate() {
    this.abort.abort();
    this.abort = new AbortController();
    for (const clip of this.resolvedClips.values()) {
      // The chapter that is sounding right now keeps its URL until the next swap.
      if (this.audio && this.audio.src === clip.url) continue;
      URL.revokeObjectURL(clip.url);
    }
    this.clips.clear();
    this.resolvedClips.clear();
    this.chain = Promise.resolve();
  }

  /** Prepares a chapter (sequentially: the engine keeps a single model and one job at a time). */
  prepare(index: number): Promise<NeuralClip> {
    const existing = this.clips.get(index);
    if (existing) return existing;
    const ch = this.chapters[index];
    const voice = this.voice;
    if (!ch || !voice) return Promise.reject(new Error('Capítulo inexistente.'));
    const signal = this.abort.signal;
    const job = this.chain
      .catch(() => undefined)
      .then(() =>
        synthesizeNeuralClip({
          text: ch.text,
          identityIdOverride: voice.identityId,
          styleOverride: voice.style,
          speedOverride: voice.speed,
          profile: voice.dialect ? { dialect: voice.dialect } : undefined,
          signal,
        })
      )
      .then((clip) => {
        this.resolvedClips.set(index, clip);
        this.cb.onChapterReady?.(index, clip);
        return clip;
      });
    this.chain = job;
    this.clips.set(index, job);
    job.catch(() => this.clips.delete(index));
    return job;
  }

  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const a = new Audio();
    a.preload = 'auto';
    a.ontimeupdate = () => this.cb.onPosition?.(this.currentIndex, a.currentTime, a.duration || 0);
    a.onended = () => {
      const next = this.currentIndex + 1;
      if (next < this.chapters.length) {
        void this.playChapter(next, 0);
      } else {
        this.setState('idle');
        this.cb.onFinished?.();
      }
    };
    a.onerror = () => {
      if (this.state !== 'idle') this.cb.onError?.('No se pudo reproducir el audio generado.');
    };
    this.audio = a;
    this.installMediaSession();
    return a;
  }

  private installMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safe = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // action not supported
      }
    };
    safe('play', () => void this.resume());
    safe('pause', () => this.pause());
    safe('nexttrack', () => void this.playChapter(Math.min(this.chapters.length - 1, this.currentIndex + 1), 0));
    safe('previoustrack', () => void this.playChapter(Math.max(0, this.currentIndex - 1), 0));
    safe('seekbackward', () => {
      if (this.audio) this.audio.currentTime = Math.max(0, this.audio.currentTime - 15);
    });
    safe('seekforward', () => {
      if (this.audio) this.audio.currentTime = Math.min(this.audio.duration || 0, this.audio.currentTime + 15);
    });
  }

  private updateMediaMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const ch = this.chapters[this.currentIndex];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: ch ? `${ch.title}` : this.title,
        artist: 'ONIRIA · Narrador nocturno',
        album: this.title,
      });
    } catch {
      // ignore
    }
  }

  async playChapter(index: number, fromSeconds = 0): Promise<void> {
    if (!this.chapters.length || !this.voice) return;
    const i = Math.max(0, Math.min(this.chapters.length - 1, index));
    this.currentIndex = i;
    const audio = this.ensureAudio();
    if (!this.resolvedClips.has(i)) this.setState('preparing');
    let clip: NeuralClip;
    try {
      clip = await this.prepare(i);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || (err as Error)?.name === 'SynthesisCancelledError') return;
      this.setState('idle');
      this.cb.onError?.(err instanceof Error ? err.message : 'No se pudo generar la voz neuronal.');
      return;
    }
    if (this.currentIndex !== i) return;
    const previousSrc = audio.src;
    audio.src = clip.url;
    if (previousSrc.startsWith('blob:') && ![...this.resolvedClips.values()].some((c) => c.url === previousSrc)) {
      URL.revokeObjectURL(previousSrc);
    }
    this.applyVolume();
    const startAt = Math.max(0, Math.min(fromSeconds, Math.max(0, clip.duration - 0.2)));
    const seek = () => {
      try {
        audio.currentTime = startAt;
      } catch {
        // ignore
      }
    };
    if (startAt > 0) {
      if (audio.readyState >= 1) seek();
      else audio.addEventListener('loadedmetadata', seek, { once: true });
    }
    this.updateMediaMetadata();
    try {
      await audio.play();
      this.setState('playing');
    } catch {
      this.setState('paused');
      this.cb.onError?.('El navegador bloqueó la reproducción automática. Pulsa «Continuar».');
    }
    // Prepare the next chapter while this one plays.
    if (i + 1 < this.chapters.length) void this.prepare(i + 1).catch(() => undefined);
    // Keep memory bounded: release clips that are far behind.
    for (const [k, c] of this.resolvedClips) {
      if (k < i - 1) {
        URL.revokeObjectURL(c.url);
        this.resolvedClips.delete(k);
        this.clips.delete(k);
      }
    }
  }

  pause() {
    if (this.audio && this.state === 'playing') {
      this.audio.pause();
      this.setState('paused');
    }
  }

  async resume() {
    if (!this.audio || !this.audio.src) return this.playChapter(this.currentIndex, 0);
    try {
      await this.audio.play();
      this.setState('playing');
    } catch {
      this.cb.onError?.('No se pudo reanudar el audio.');
    }
  }

  stop() {
    this.abort.abort();
    this.abort = new AbortController();
    this.clips.clear();
    this.chain = Promise.resolve();
    if (this.audio) {
      this.audio.pause();
      try {
        this.audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    this.clearFade();
    this.setState('idle');
  }

  setVoiceVolume(v: number) {
    this.voiceVolume = Math.max(0, Math.min(1, v));
    this.applyVolume();
  }

  private applyVolume() {
    if (this.audio) {
      try {
        this.audio.volume = this.voiceVolume;
      } catch {
        // iOS: fixed volume
      }
    }
  }

  /** Gradually lowers the voice (where the browser allows it) and calls `done`. */
  fadeOut(seconds: number, done: () => void) {
    this.clearFade();
    const start = this.voiceVolume;
    const steps = Math.max(1, Math.round(seconds * 4));
    let n = 0;
    this.fadeTimer = setInterval(() => {
      n++;
      const v = start * (1 - n / steps);
      if (this.audio) {
        try {
          this.audio.volume = Math.max(0, v);
        } catch {
          // ignore
        }
      }
      if (n >= steps) {
        this.clearFade();
        done();
        this.applyVolume();
      }
    }, 250);
  }

  private clearFade() {
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    this.fadeTimer = null;
  }

  /** Generates every chapter and returns a single WAV of the whole narration. */
  async exportFullWav(onProgress?: (done: number, total: number) => void): Promise<Blob> {
    const parts: Float32Array[] = [];
    let sampleRate = 22050;
    for (let i = 0; i < this.chapters.length; i++) {
      const clip = await this.prepare(i);
      const { samples, sampleRate: sr } = decodeWavPcm16(new Uint8Array(await clip.wav.arrayBuffer()));
      sampleRate = sr;
      parts.push(samples);
      if (i < this.chapters.length - 1) parts.push(silence(1.2, sr));
      onProgress?.(i + 1, this.chapters.length);
    }
    const bytes = encodeWavPcm16(concatFloat32(parts), sampleRate);
    return new Blob([bytes as unknown as BlobPart], { type: 'audio/wav' });
  }

  dispose() {
    this.stop();
    this.invalidate();
    if (this.audio) {
      this.audio.src = '';
      this.audio = null;
    }
  }
}
