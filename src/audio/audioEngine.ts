import type {AmbientMix, AmbientSoundId, AudioMode, PlaybackStatus} from '../types';
import {
  clampBeatFrequency,
  clampCarrierFrequency,
  clampStereoBalance,
  clampVolume,
  computeEarFrequencies,
  computeStereoGains,
} from '../core/audioMath';
import {createAmbientSoundGraph, type ActiveAmbientNode} from './ambientSynth';

export interface EngineParameters {
  mode: AudioMode;
  beatFrequency: number;
  carrierFrequency: number;
  stereoBalance: number;
  masterVolume: number;
  fadeEnabled: boolean;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  ambientMix: AmbientMix;
}

export interface VisualizerSnapshot {
  waveform: Float32Array;
  frequency: Uint8Array;
  leftWaveform: Float32Array;
  rightWaveform: Float32Array;
  leftRms: number;
  rightRms: number;
}

class NeuroWaveAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private toneBusGain: GainNode | null = null;
  private ambientBusGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;
  private splitter: ChannelSplitterNode | null = null;

  // Active tone oscillators & routing nodes
  private activeToneNodes: AudioNode[] = [];
  private activeToneStoppables: OscillatorNode[] = [];
  private leftOsc: OscillatorNode | null = null;
  private rightOsc: OscillatorNode | null = null;
  private isoCarrierOsc: OscillatorNode | null = null;
  private isoLfoOsc: OscillatorNode | null = null;
  private leftBalanceGain: GainNode | null = null;
  private rightBalanceGain: GainNode | null = null;
  private stereoPanner: StereoPannerNode | null = null;

  // Active ambient channels
  private ambientChannels: Partial<Record<AmbientSoundId, ActiveAmbientNode>> = {};

  private status: PlaybackStatus = 'stopped';
  private currentMode: AudioMode = 'binaural';
  private stopTimer: ReturnType<typeof setTimeout> | null = null;

  // Reusable typed arrays for zero-GC 60fps canvas rendering
  private waveformBuf = new Float32Array(512);
  private frequencyBuf = new Uint8Array(128);
  private leftWaveBuf = new Float32Array(256);
  private rightWaveBuf = new Float32Array(256);

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master safety chain: buses -> masterGain -> DynamicsCompressor (anti-clip) -> destination + analyzers
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);

      this.toneBusGain = this.ctx.createGain();
      this.toneBusGain.gain.setValueAtTime(0.65, this.ctx.currentTime);

      this.ambientBusGain = this.ctx.createGain();
      this.ambientBusGain.gain.setValueAtTime(0.85, this.ctx.currentTime);

      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.setValueAtTime(-3, this.ctx.currentTime);
      this.limiter.knee.setValueAtTime(6, this.ctx.currentTime);
      this.limiter.ratio.setValueAtTime(12, this.ctx.currentTime);
      this.limiter.attack.setValueAtTime(0.003, this.ctx.currentTime);
      this.limiter.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 1024;
      this.masterAnalyser.smoothingTimeConstant = 0.82;

      this.splitter = this.ctx.createChannelSplitter(2);
      this.leftAnalyser = this.ctx.createAnalyser();
      this.leftAnalyser.fftSize = 512;
      this.leftAnalyser.smoothingTimeConstant = 0.8;

      this.rightAnalyser = this.ctx.createAnalyser();
      this.rightAnalyser.fftSize = 512;
      this.rightAnalyser.smoothingTimeConstant = 0.8;

      this.waveformBuf = new Float32Array(this.masterAnalyser.fftSize);
      this.frequencyBuf = new Uint8Array(this.masterAnalyser.frequencyBinCount);
      this.leftWaveBuf = new Float32Array(this.leftAnalyser.fftSize);
      this.rightWaveBuf = new Float32Array(this.rightAnalyser.fftSize);

      this.toneBusGain.connect(this.masterGain);
      this.ambientBusGain.connect(this.masterGain);
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.masterAnalyser);
      this.limiter.connect(this.splitter);
      this.splitter.connect(this.leftAnalyser, 0);
      this.splitter.connect(this.rightAnalyser, 1);
      this.masterAnalyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private teardownToneGraph(): void {
    for (const osc of this.activeToneStoppables) {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped
      }
    }
    for (const node of this.activeToneNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore already disconnected
      }
    }
    this.activeToneStoppables = [];
    this.activeToneNodes = [];
    this.leftOsc = null;
    this.rightOsc = null;
    this.isoCarrierOsc = null;
    this.isoLfoOsc = null;
    this.leftBalanceGain = null;
    this.rightBalanceGain = null;
    this.stereoPanner = null;
  }

  private teardownAllAmbient(): void {
    const keys = Object.keys(this.ambientChannels) as AmbientSoundId[];
    for (const id of keys) {
      this.ambientChannels[id]?.stop();
      delete this.ambientChannels[id];
    }
  }

  private buildToneGraph(params: EngineParameters): void {
    const ctx = this.ensureContext();
    if (!this.toneBusGain) return;

    this.teardownToneGraph();
    this.currentMode = params.mode;

    const now = ctx.currentTime;
    const {leftHz, rightHz, beatHz, carrierHz} = computeEarFrequencies(
      params.carrierFrequency,
      params.beatFrequency,
      params.mode
    );
    const {left: leftBal, right: rightBal} = computeStereoGains(params.stereoBalance);

    if (params.mode === 'binaural') {
      // True stereo separation via ChannelMergerNode (Channel 0 = Left, Channel 1 = Right)
      const leftOsc = ctx.createOscillator();
      leftOsc.type = 'sine';
      leftOsc.frequency.setValueAtTime(leftHz, now);

      const rightOsc = ctx.createOscillator();
      rightOsc.type = 'sine';
      rightOsc.frequency.setValueAtTime(rightHz, now);

      const leftGain = ctx.createGain();
      leftGain.gain.setValueAtTime(0.45 * leftBal, now);

      const rightGain = ctx.createGain();
      rightGain.gain.setValueAtTime(0.45 * rightBal, now);

      const merger = ctx.createChannelMerger(2);

      leftOsc.connect(leftGain);
      leftGain.connect(merger, 0, 0);

      rightOsc.connect(rightGain);
      rightGain.connect(merger, 0, 1);

      merger.connect(this.toneBusGain);

      leftOsc.start(now);
      rightOsc.start(now);

      this.leftOsc = leftOsc;
      this.rightOsc = rightOsc;
      this.leftBalanceGain = leftGain;
      this.rightBalanceGain = rightGain;
      this.activeToneStoppables.push(leftOsc, rightOsc);
      this.activeToneNodes.push(leftOsc, rightOsc, leftGain, rightGain, merger);
    } else if (params.mode === 'monaural') {
      // Acoustic sum of both sine waves before reaching both ears
      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(leftHz, now);

      const oscB = ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(rightHz, now);

      const sumGain = ctx.createGain();
      sumGain.gain.setValueAtTime(0.26, now);

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampStereoBalance(params.stereoBalance), now);

      oscA.connect(sumGain);
      oscB.connect(sumGain);
      sumGain.connect(panner);
      panner.connect(this.toneBusGain);

      oscA.start(now);
      oscB.start(now);

      this.leftOsc = oscA;
      this.rightOsc = oscB;
      this.stereoPanner = panner;
      this.activeToneStoppables.push(oscA, oscB);
      this.activeToneNodes.push(oscA, oscB, sumGain, panner);
    } else {
      // Isochronic tones: carrier sine wave modulated by smooth-edged rhythmic pulse at beatHz
      const carrier = ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(carrierHz, now);

      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(0.25, now);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(beatHz, now);

      // Soft-clipped pulse shaper so transitions are crisp yet click-free
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * 2 - 1;
        // Smooth sigmoid pulse from -0.22 to +0.25 around 0.25 center -> [0.03, 0.50]
        curve[i] = Math.tanh(x * 3.5) * 0.23;
      }
      shaper.curve = curve;

      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clampStereoBalance(params.stereoBalance), now);

      lfo.connect(shaper);
      shaper.connect(modGain.gain);

      carrier.connect(modGain);
      modGain.connect(panner);
      panner.connect(this.toneBusGain);

      carrier.start(now);
      lfo.start(now);

      this.isoCarrierOsc = carrier;
      this.isoLfoOsc = lfo;
      this.stereoPanner = panner;
      this.activeToneStoppables.push(carrier, lfo);
      this.activeToneNodes.push(carrier, lfo, shaper, modGain, panner);
    }
  }

  public syncAmbientMix(mix: AmbientMix): void {
    if (!this.ctx || !this.ambientBusGain || this.status === 'stopped') return;

    const now = this.ctx.currentTime;
    const soundIds = Object.keys(mix) as AmbientSoundId[];

    for (const id of soundIds) {
      const targetVol = clampVolume(mix[id] ?? 0);
      const existing = this.ambientChannels[id];

      if (targetVol > 0.001) {
        if (!existing) {
          const node = createAmbientSoundGraph(this.ctx, id, this.ambientBusGain, 0, now);
          node.gainNode.gain.setTargetAtTime(targetVol * 0.55, now, 0.08);
          this.ambientChannels[id] = node;
        } else {
          existing.gainNode.gain.setTargetAtTime(targetVol * 0.55, now, 0.06);
        }
      } else if (existing) {
        existing.gainNode.gain.setTargetAtTime(0, now, 0.05);
        const nodeToStop = existing;
        delete this.ambientChannels[id];
        setTimeout(() => nodeToStop.stop(), 220);
      }
    }
  }

  public async play(params: EngineParameters): Promise<void> {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (this.status === 'paused') {
      this.status = 'playing';
      this.updateParameters(params);
      this.syncAmbientMix(params.ambientMix);
      this.rampMasterGain(
        clampVolume(params.masterVolume),
        params.fadeEnabled ? Math.max(0.15, params.fadeInSeconds) : 0.08
      );
      return;
    }

    this.status = 'playing';
    this.buildToneGraph(params);
    this.syncAmbientMix(params.ambientMix);

    const fadeDuration = params.fadeEnabled ? Math.max(0.2, params.fadeInSeconds) : 0.08;
    this.rampMasterGain(clampVolume(params.masterVolume), fadeDuration);
  }

  public pause(fadeEnabled: boolean, fadeOutSeconds: number): void {
    if (!this.ctx || !this.masterGain || this.status !== 'playing') return;
    this.status = 'paused';

    const fadeDur = fadeEnabled ? Math.min(1.5, Math.max(0.12, fadeOutSeconds * 0.5)) : 0.08;
    this.rampMasterGain(0, fadeDur);

    if (this.stopTimer) clearTimeout(this.stopTimer);
    this.stopTimer = setTimeout(() => {
      if (this.status === 'paused' && this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend();
      }
    }, Math.ceil(fadeDur * 1000) + 60);
  }

  public stop(fadeEnabled: boolean, fadeOutSeconds: number): void {
    if (this.stopTimer) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }

    if (!this.ctx || !this.masterGain) {
      this.status = 'stopped';
      return;
    }

    const wasPlaying = this.status === 'playing';
    this.status = 'stopped';

    if (wasPlaying) {
      const fadeDur = fadeEnabled ? Math.max(0.15, Math.min(4, fadeOutSeconds)) : 0.06;
      this.rampMasterGain(0, fadeDur);
      this.stopTimer = setTimeout(() => {
        if (this.status === 'stopped') {
          this.teardownToneGraph();
          this.teardownAllAmbient();
        }
      }, Math.ceil(fadeDur * 1000) + 60);
    } else {
      this.rampMasterGain(0, 0.02);
      this.teardownToneGraph();
      this.teardownAllAmbient();
    }
  }

  public updateParameters(params: EngineParameters): void {
    if (!this.ctx || !this.masterGain || this.status === 'stopped') return;

    const now = this.ctx.currentTime;

    // Rebuild tone topology cleanly if audio mode changed
    if (params.mode !== this.currentMode) {
      this.buildToneGraph(params);
    } else {
      const carrier = clampCarrierFrequency(params.carrierFrequency);
      const beat = clampBeatFrequency(params.beatFrequency);
      const {leftHz, rightHz} = computeEarFrequencies(carrier, beat, params.mode);

      if (params.mode === 'binaural') {
        this.leftOsc?.frequency.setTargetAtTime(leftHz, now, 0.03);
        this.rightOsc?.frequency.setTargetAtTime(rightHz, now, 0.03);
        const {left, right} = computeStereoGains(params.stereoBalance);
        this.leftBalanceGain?.gain.setTargetAtTime(0.45 * left, now, 0.03);
        this.rightBalanceGain?.gain.setTargetAtTime(0.45 * right, now, 0.03);
      } else if (params.mode === 'monaural') {
        this.leftOsc?.frequency.setTargetAtTime(leftHz, now, 0.03);
        this.rightOsc?.frequency.setTargetAtTime(rightHz, now, 0.03);
        this.stereoPanner?.pan.setTargetAtTime(clampStereoBalance(params.stereoBalance), now, 0.03);
      } else {
        this.isoCarrierOsc?.frequency.setTargetAtTime(carrier, now, 0.03);
        this.isoLfoOsc?.frequency.setTargetAtTime(beat, now, 0.03);
        this.stereoPanner?.pan.setTargetAtTime(clampStereoBalance(params.stereoBalance), now, 0.03);
      }
    }

    if (this.status === 'playing') {
      this.masterGain.gain.setTargetAtTime(clampVolume(params.masterVolume), now, 0.04);
    }

    this.syncAmbientMix(params.ambientMix);
  }

  public playCompletionChime(): void {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const notes = [528, 660, 792];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.linearRampToValueAtTime(0.1, now + idx * 0.14 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 1.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 1.2);
      });
    } catch {
      // Ignore if audio context cannot chime without gesture
    }
  }

  private rampMasterGain(target: number, durationSeconds: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const current = this.masterGain.gain.value;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(current, now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + Math.max(0.02, durationSeconds));
  }

  public getStatus(): PlaybackStatus {
    return this.status;
  }

  public getVisualizerSnapshot(): VisualizerSnapshot {
    if (
      !this.masterAnalyser ||
      !this.leftAnalyser ||
      !this.rightAnalyser ||
      this.status !== 'playing'
    ) {
      this.waveformBuf.fill(0);
      this.frequencyBuf.fill(0);
      this.leftWaveBuf.fill(0);
      this.rightWaveBuf.fill(0);
      return {
        waveform: this.waveformBuf,
        frequency: this.frequencyBuf,
        leftWaveform: this.leftWaveBuf,
        rightWaveform: this.rightWaveBuf,
        leftRms: 0,
        rightRms: 0,
      };
    }

    this.masterAnalyser.getFloatTimeDomainData(this.waveformBuf);
    this.masterAnalyser.getByteFrequencyData(this.frequencyBuf);
    this.leftAnalyser.getFloatTimeDomainData(this.leftWaveBuf);
    this.rightAnalyser.getFloatTimeDomainData(this.rightWaveBuf);

    let lSum = 0;
    let rSum = 0;
    for (let i = 0; i < this.leftWaveBuf.length; i++) {
      lSum += this.leftWaveBuf[i] * this.leftWaveBuf[i];
      rSum += this.rightWaveBuf[i] * this.rightWaveBuf[i];
    }

    return {
      waveform: this.waveformBuf,
      frequency: this.frequencyBuf,
      leftWaveform: this.leftWaveBuf,
      rightWaveform: this.rightWaveBuf,
      leftRms: Math.min(1, Math.sqrt(lSum / this.leftWaveBuf.length) * 2.5),
      rightRms: Math.min(1, Math.sqrt(rSum / this.rightWaveBuf.length) * 2.5),
    };
  }
}

export const audioEngine = new NeuroWaveAudioEngine();
