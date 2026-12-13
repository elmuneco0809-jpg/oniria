import type {
  AnimalSpecies,
  AudioMixSettings,
  SoundscapeType,
  SurfaceMaterialType,
} from '../types/oniria';

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  voices: 0.9,
  ambient: 0.65,
  music: 0.45,
  sfx: 0.75,
  reverb: 0.35,
};

export interface SpatialPoint {
  x: number;
  y?: number;
  z: number;
}

/**
 * Procedural Web Audio API Engine for ONIRIA v0.4 Living Dreams:
 * - Independent mixer channels: voices (exposed to VoiceEngine), ambient, music, sfx, reverb
 * - Stereo spatial panning & smooth distance attenuation relative to listener pose
 * - Procedural impulse-response ConvolverNode reverb (zero external files)
 * - Surface-aware footsteps, door hinges, portal chimes, dream shift cues & 7 procedural animal vocalizations
 */
class OniriaAudioEngine {
  private ctx: AudioContext | null = null;
  private ambientGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSendGain: GainNode | null = null;

  private activeNodes: AudioNode[] = [];
  private activeSources: Array<{ stop: () => void }> = [];
  private currentType: SoundscapeType = 'silencio';
  private volume = 0.42;
  private mix: AudioMixSettings = { ...DEFAULT_AUDIO_MIX };
  private noiseBuffer: AudioBuffer | null = null;

  private listener = { x: 0, y: 1.6, z: 0, yaw: 0 };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.ambientGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.reverbSendGain = this.ctx.createGain();
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this.createImpulseResponse(this.ctx, 1.8, 2.6);

      this.ambientGain.gain.value = 0;
      this.musicGain.gain.value = this.mix.music;
      this.sfxGain.gain.value = this.mix.sfx;
      this.reverbSendGain.gain.value = this.mix.reverb * 0.45;

      this.ambientGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);

      this.ambientGain.connect(this.reverbSendGain);
      this.musicGain.connect(this.reverbSendGain);
      this.sfxGain.connect(this.reverbSendGain);
      this.reverbSendGain.connect(this.reverbNode);
      this.reverbNode.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createImpulseResponse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return impulse;
  }

  private getShortNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public updateListener(x: number, y: number, z: number, yaw: number): void {
    this.listener = { x, y, z, yaw };
  }

  public computeSpatialGainAndPan(
    source?: SpatialPoint,
    maxDist = 26
  ): { gain: number; pan: number } {
    if (!source) return { gain: 1, pan: 0 };
    const dx = source.x - this.listener.x;
    const dz = source.z - this.listener.z;
    const dist = Math.hypot(dx, dz);
    const gain = Math.max(0.08, Math.min(1, 1 - dist / maxDist));
    // Project source vector onto listener's right axis (yaw=0 looks along -Z, right is +X)
    const rightX = Math.cos(this.listener.yaw);
    const rightZ = -Math.sin(this.listener.yaw);
    const pan = dist > 0.001 ? Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / dist)) : 0;
    return { gain, pan };
  }

  private routeSfxNode(ctx: AudioContext, node: AudioNode, source?: SpatialPoint): void {
    const dest = this.sfxGain ?? ctx.destination;
    const { gain, pan } = this.computeSpatialGainAndPan(source);
    const distGain = ctx.createGain();
    distGain.gain.value = gain;

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      node.connect(distGain);
      distGain.connect(panner);
      panner.connect(dest);
    } else {
      node.connect(distGain);
      distGain.connect(dest);
    }
  }

  public setAudioMix(next: Partial<AudioMixSettings>): void {
    this.mix = { ...this.mix, ...next };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.ambientGain && this.currentType !== 'silencio') {
      const target =
        this.currentType === 'dron_armonic'
          ? this.volume * this.mix.music
          : this.volume * this.mix.ambient;
      this.ambientGain.gain.setTargetAtTime(target, now, 0.15);
    }
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(this.mix.music, now, 0.15);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(this.mix.sfx, now, 0.15);
    if (this.reverbSendGain) {
      this.reverbSendGain.gain.setTargetAtTime(this.mix.reverb * 0.45, now, 0.15);
    }
  }

  public getAudioMix(): AudioMixSettings {
    return { ...this.mix };
  }

  public getCurrent(): SoundscapeType {
    return this.currentType;
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.ambientGain && this.currentType !== 'silencio') {
      const target =
        this.currentType === 'dron_armonic'
          ? this.volume * this.mix.music
          : this.volume * this.mix.ambient;
      this.ambientGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  public playFootstep(
    surface: SurfaceMaterialType,
    sprinting = false,
    source?: SpatialPoint
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || this.mix.sfx <= 0.01) return;

    const now = ctx.currentTime;
    const amp = sprinting ? 0.16 : 0.1;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getShortNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const pitchJitter = 0.9 + Math.random() * 0.22;

    if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150 * pitchJitter, now);
      filter.Q.value = 1.1;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp * 1.15, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);
    } else if (surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(340 * pitchJitter, now);
      filter.Q.value = 2.6;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp * 1.2, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);

      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(128 * pitchJitter, now);
      thud.frequency.exponentialRampToValueAtTime(62, now + 0.075);
      thudGain.gain.setValueAtTime(amp * 0.6, now);
      thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);
      thud.connect(thudGain);
      this.routeSfxNode(ctx, thudGain, source);
      thud.start(now);
      thud.stop(now + 0.085);
    } else if (surface === 'ceramic') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1750 * pitchJitter, now);
      filter.Q.value = 3.2;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp * 0.95, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
    } else if (surface === 'metal') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1400 * pitchJitter, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp * 0.85, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
    } else if (surface === 'grass' || surface === 'dirt') {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((surface === 'grass' ? 1650 : 680) * pitchJitter, now);
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp * 0.85, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
    } else {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(860 * pitchJitter, now);
      filter.Q.value = 1.6;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
    }

    noise.connect(filter);
    filter.connect(gain);
    this.routeSfxNode(ctx, gain, source);
    noise.start(now);
    noise.stop(now + 0.2);
  }

  public playDoorSound(opening: boolean, source?: SpatialPoint): void {
    const ctx = this.ensureContext();
    if (!ctx || this.mix.sfx <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(opening ? 140 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 220 : 115, now + 0.18);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    this.routeSfxNode(ctx, gain, source);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playPortalChime(source?: SpatialPoint): void {
    const ctx = this.ensureContext();
    if (!ctx || this.mix.sfx <= 0.01) return;
    const now = ctx.currentTime;
    [293.66, 440, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.001, now + idx * 0.05);
      gain.gain.linearRampToValueAtTime(0.06, now + idx * 0.05 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.05 + 0.65);
      osc.connect(gain);
      this.routeSfxNode(ctx, gain, source);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.7);
    });
  }

  public playDreamShiftCue(source?: SpatialPoint): void {
    const ctx = this.ensureContext();
    if (!ctx || this.mix.sfx <= 0.01) return;
    const now = ctx.currentTime;
    [220, 329.63, 493.88].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + i * 0.09 + 0.7);
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.045, now + i * 0.09 + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.09 + 0.85);
      osc.connect(gain);
      this.routeSfxNode(ctx, gain, source);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.9);
    });
  }

  public playAnimalSound(species: AnimalSpecies, source?: SpatialPoint): void {
    const ctx = this.ensureContext();
    if (!ctx || this.mix.sfx <= 0.01) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (species === 'gato') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(760, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(430, now + 0.42);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
      osc.connect(gain);
      this.routeSfxNode(ctx, gain, source);
      osc.start(now);
      osc.stop(now + 0.47);
    } else if (species === 'perro') {
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 640;
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
      osc.connect(filter);
      filter.connect(gain);
      this.routeSfxNode(ctx, gain, source);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (species === 'vaca' || species === 'caballo') {
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = species === 'vaca' ? 320 : 520;
      osc.frequency.setValueAtTime(species === 'vaca' ? 118 : 260, now);
      osc.frequency.linearRampToValueAtTime(species === 'vaca' ? 96 : 195, now + 0.55);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.62);
      osc.connect(filter);
      filter.connect(gain);
      this.routeSfxNode(ctx, gain, source);
      osc.start(now);
      osc.stop(now + 0.65);
    } else {
      // gallina, loro, ave_pequena
      osc.type = 'sine';
      const base = species === 'ave_pequena' ? 1480 : species === 'loro' ? 980 : 620;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.linearRampToValueAtTime(base * 1.28, now + 0.08);
      osc.frequency.linearRampToValueAtTime(base * 0.9, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
      osc.connect(gain);
      this.routeSfxNode(ctx, gain, source);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  }

  public stop(): void {
    if (this.ctx && this.ambientGain) {
      const now = this.ctx.currentTime;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.15);
    }
    const sourcesToStop = [...this.activeSources];
    const nodesToDisconnect = [...this.activeNodes];
    this.activeSources = [];
    this.activeNodes = [];
    this.currentType = 'silencio';

    window.setTimeout(() => {
      for (const s of sourcesToStop) {
        try {
          s.stop();
        } catch {
          // ignore
        }
      }
      for (const n of nodesToDisconnect) {
        try {
          n.disconnect();
        } catch {
          // ignore
        }
      }
    }, 350);
  }

  public start(type: SoundscapeType): void {
    if (type === 'silencio') {
      this.stop();
      return;
    }
    if (this.currentType === type) return;

    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || !this.ambientGain) return;

    this.currentType = type;
    const now = ctx.currentTime;

    if (type === 'lluvia') {
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.015) * 1.4;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1100;
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 160;

      noise.connect(lowpass);
      lowpass.connect(highpass);
      highpass.connect(this.ambientGain);
      noise.start();
      this.activeSources.push(noise);
      this.activeNodes.push(noise, lowpass, highpass);
    } else if (type === 'brisa_cosmica') {
      const bufferSize = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (last + 0.02 * white) / 1.02;
        last = data[i];
        data[i] *= 2.4;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 420;
      bandpass.Q.value = 2.4;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 210;
      lfo.connect(lfoGain);
      lfoGain.connect(bandpass.frequency);
      source.connect(bandpass);
      bandpass.connect(this.ambientGain);
      source.start();
      lfo.start();
      this.activeSources.push(source, lfo);
      this.activeNodes.push(source, bandpass, lfo, lfoGain);
    } else if (type === 'dron_armonic') {
      const freqs = [73.42, 110.0, 174.61, 329.63];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      filter.connect(this.ambientGain);
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      this.activeSources.push(lfo);
      this.activeNodes.push(filter, lfo, lfoGain);
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx < 2 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 4;
        const g = ctx.createGain();
        g.gain.value = idx < 2 ? 0.16 : 0.055;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.activeSources.push(osc);
        this.activeNodes.push(osc, g);
      });
    }

    const target =
      type === 'dron_armonic' ? this.volume * this.mix.music : this.volume * this.mix.ambient;
    this.ambientGain.gain.cancelScheduledValues(now);
    this.ambientGain.gain.setValueAtTime(0.0001, now);
    this.ambientGain.gain.setTargetAtTime(target, now, 0.65);
  }
}

export const audioEngine = new OniriaAudioEngine();
