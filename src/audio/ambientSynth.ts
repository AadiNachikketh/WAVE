import type {AmbientSoundId} from '../types';

export interface ActiveAmbientNode {
  gainNode: GainNode;
  stop: () => void;
}

function createNoiseBuffer(
  ctx: BaseAudioContext,
  type: 'white' | 'pink' | 'brown' | 'crackle',
  durationSeconds = 4
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSeconds);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);

    if (type === 'white') {
      for (let i = 0; i < length; i++) {
        out[i] = (Math.random() * 2 - 1) * 0.45;
      }
    } else if (type === 'pink') {
      // Paul Kellet's pink noise filter (-3 dB/octave)
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
        b6 = white * 0.115926;
      }
    } else if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        out[i] = lastOut * 2.1;
      }
    } else {
      // Sparse stochastic crackle/pop impulses for fireplace texture
      for (let i = 0; i < length; i++) {
        const r = Math.random();
        if (r > 0.99935) {
          out[i] = (Math.random() * 0.9 + 0.1) * (Math.random() > 0.5 ? 1 : -1);
        } else if (r > 0.9982) {
          out[i] = (Math.random() * 0.25) * (Math.random() > 0.5 ? 1 : -1);
        } else {
          out[i] = 0;
        }
      }
    }

    // Apply short crossfade at loop boundaries to avoid loop click artifacts
    const fadeSamples = Math.min(256, Math.floor(length / 16));
    for (let i = 0; i < fadeSamples; i++) {
      const ratio = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      const blended = out[i] * ratio + out[tailIdx] * (1 - ratio);
      out[i] = blended;
      out[tailIdx] = blended;
    }
  }

  return buffer;
}

/**
 * Builds a complete, procedural Web Audio graph for any of the 12 ambient soundscapes.
 * Compatible with both real-time AudioContext and OfflineAudioContext for WAV exports.
 */
export function createAmbientSoundGraph(
  ctx: BaseAudioContext,
  soundId: AmbientSoundId,
  destination: AudioNode,
  initialGain = 0,
  startTime = 0
): ActiveAmbientNode {
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(initialGain, startTime);
  masterGain.connect(destination);

  const stoppables: Array<{stop: () => void; disconnect?: () => void}> = [];
  const disconnectables: AudioNode[] = [masterGain];

  const makeLoopedNoise = (type: 'white' | 'pink' | 'brown' | 'crackle', duration = 4) => {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, type, duration);
    src.loop = true;
    src.start(startTime);
    stoppables.push(src);
    disconnectables.push(src);
    return src;
  };

  const makeLfo = (freq: number, depth: number, target: AudioParam, type: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(depth, startTime);
    osc.connect(gain);
    gain.connect(target);
    osc.start(startTime);
    stoppables.push(osc);
    disconnectables.push(osc, gain);
    return osc;
  };

  switch (soundId) {
    case 'white-noise': {
      const src = makeLoopedNoise('white', 4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(9000, startTime);
      src.connect(lp);
      lp.connect(masterGain);
      disconnectables.push(lp);
      break;
    }

    case 'pink-noise': {
      const src = makeLoopedNoise('pink', 5);
      src.connect(masterGain);
      break;
    }

    case 'brown-noise': {
      const src = makeLoopedNoise('brown', 5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(600, startTime);
      src.connect(lp);
      lp.connect(masterGain);
      disconnectables.push(lp);
      break;
    }

    case 'rain': {
      // Steady rain wash + crisp droplet shimmer
      const baseRain = makeLoopedNoise('pink', 5);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, startTime);
      bp.Q.setValueAtTime(0.55, startTime);
      baseRain.connect(bp);
      bp.connect(masterGain);

      const droplets = makeLoopedNoise('white', 4);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, startTime);
      const dropGain = ctx.createGain();
      dropGain.gain.setValueAtTime(0.24, startTime);
      droplets.connect(hp);
      hp.connect(dropGain);
      dropGain.connect(masterGain);

      makeLfo(0.18, 280, bp.frequency);
      disconnectables.push(bp, hp, dropGain);
      break;
    }

    case 'thunderstorm': {
      // Heavy rain bed
      const rainSrc = makeLoopedNoise('pink', 5);
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.setValueAtTime(1100, startTime);
      rainFilter.Q.setValueAtTime(0.45, startTime);
      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0.8, startTime);
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(masterGain);

      // Deep rolling distant thunder rumble
      const rumbleSrc = makeLoopedNoise('brown', 6);
      const rumbleLp = ctx.createBiquadFilter();
      rumbleLp.type = 'lowpass';
      rumbleLp.frequency.setValueAtTime(115, startTime);
      rumbleLp.Q.setValueAtTime(1.8, startTime);
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.setValueAtTime(0.55, startTime);

      rumbleSrc.connect(rumbleLp);
      rumbleLp.connect(rumbleGain);
      rumbleGain.connect(masterGain);

      makeLfo(0.08, 0.45, rumbleGain.gain);
      makeLfo(0.05, 50, rumbleLp.frequency);
      disconnectables.push(rainFilter, rainGain, rumbleLp, rumbleGain);
      break;
    }

    case 'ocean-waves': {
      const surf = makeLoopedNoise('brown', 6);
      const foam = makeLoopedNoise('pink', 5);

      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'lowpass';
      surfFilter.frequency.setValueAtTime(420, startTime);
      const surfGain = ctx.createGain();
      surfGain.gain.setValueAtTime(0.65, startTime);

      const foamFilter = ctx.createBiquadFilter();
      foamFilter.type = 'bandpass';
      foamFilter.frequency.setValueAtTime(1600, startTime);
      foamFilter.Q.setValueAtTime(0.7, startTime);
      const foamGain = ctx.createGain();
      foamGain.gain.setValueAtTime(0.28, startTime);

      surf.connect(surfFilter);
      surfFilter.connect(surfGain);
      surfGain.connect(masterGain);

      foam.connect(foamFilter);
      foamFilter.connect(foamGain);
      foamGain.connect(masterGain);

      // Slow organic surf cycles (~10s and ~14s)
      makeLfo(0.10, 0.42, surfGain.gain);
      makeLfo(0.10, 260, surfFilter.frequency);
      makeLfo(0.075, 0.22, foamGain.gain);
      disconnectables.push(surfFilter, surfGain, foamFilter, foamGain);
      break;
    }

    case 'flowing-river': {
      const bed = makeLoopedNoise('pink', 5);
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.setValueAtTime(480, startTime);
      bp1.Q.setValueAtTime(1.2, startTime);

      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.setValueAtTime(1350, startTime);
      bp2.Q.setValueAtTime(1.4, startTime);

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.75, startTime);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.45, startTime);

      bed.connect(bp1);
      bp1.connect(g1);
      g1.connect(masterGain);

      bed.connect(bp2);
      bp2.connect(g2);
      g2.connect(masterGain);

      makeLfo(0.32, 160, bp1.frequency);
      makeLfo(0.47, 420, bp2.frequency);
      disconnectables.push(bp1, bp2, g1, g2);
      break;
    }

    case 'forest': {
      // Gentle rustling leaves
      const breeze = makeLoopedNoise('pink', 5);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(900, startTime);
      bp.Q.setValueAtTime(0.85, startTime);
      const breezeGain = ctx.createGain();
      breezeGain.gain.setValueAtTime(0.55, startTime);
      breeze.connect(bp);
      bp.connect(breezeGain);
      breezeGain.connect(masterGain);
      makeLfo(0.14, 340, bp.frequency);
      makeLfo(0.09, 0.22, breezeGain.gain);

      // Subtle distant harmonic woodland resonance
      const chirpOsc = ctx.createOscillator();
      chirpOsc.type = 'sine';
      chirpOsc.frequency.setValueAtTime(2450, startTime);
      const chirpGain = ctx.createGain();
      chirpGain.gain.setValueAtTime(0.012, startTime);
      chirpOsc.connect(chirpGain);
      chirpGain.connect(masterGain);
      chirpOsc.start(startTime);
      makeLfo(0.28, 320, chirpOsc.frequency, 'triangle');
      makeLfo(0.19, 0.012, chirpGain.gain, 'sine');
      stoppables.push(chirpOsc);
      disconnectables.push(bp, breezeGain, chirpOsc, chirpGain);
      break;
    }

    case 'fireplace': {
      // Warm low hearth glow
      const hearth = makeLoopedNoise('brown', 5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(280, startTime);
      const hearthGain = ctx.createGain();
      hearthGain.gain.setValueAtTime(0.85, startTime);
      hearth.connect(lp);
      lp.connect(hearthGain);
      hearthGain.connect(masterGain);
      makeLfo(0.45, 75, lp.frequency);

      // Intermittent wood crackle & embers
      const crackle = makeLoopedNoise('crackle', 6);
      const crackleBp = ctx.createBiquadFilter();
      crackleBp.type = 'bandpass';
      crackleBp.frequency.setValueAtTime(3400, startTime);
      crackleBp.Q.setValueAtTime(0.9, startTime);
      const crackleGain = ctx.createGain();
      crackleGain.gain.setValueAtTime(0.48, startTime);
      crackle.connect(crackleBp);
      crackleBp.connect(crackleGain);
      crackleGain.connect(masterGain);
      disconnectables.push(lp, hearthGain, crackleBp, crackleGain);
      break;
    }

    case 'wind': {
      const air = makeLoopedNoise('pink', 6);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(380, startTime);
      bp.Q.setValueAtTime(2.6, startTime);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.75, startTime);
      air.connect(bp);
      bp.connect(airGain);
      airGain.connect(masterGain);

      makeLfo(0.11, 210, bp.frequency);
      makeLfo(0.07, 0.3, airGain.gain);
      disconnectables.push(bp, airGain);
      break;
    }

    case 'fan': {
      const air = makeLoopedNoise('pink', 4);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(780, startTime);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.7, startTime);
      air.connect(lp);
      lp.connect(airGain);
      airGain.connect(masterGain);

      // Quiet motor hum (58 Hz + soft 116 Hz harmonic)
      const hum1 = ctx.createOscillator();
      hum1.type = 'sine';
      hum1.frequency.setValueAtTime(58, startTime);
      const humGain = ctx.createGain();
      humGain.gain.setValueAtTime(0.055, startTime);
      hum1.connect(humGain);
      humGain.connect(masterGain);
      hum1.start(startTime);

      stoppables.push(hum1);
      disconnectables.push(lp, airGain, hum1, humGain);
      break;
    }

    case 'night-ambience': {
      // Quiet evening breeze
      const nightAir = makeLoopedNoise('brown', 5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(320, startTime);
      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.45, startTime);
      nightAir.connect(lp);
      lp.connect(airGain);
      airGain.connect(masterGain);

      // Gentle distant cricket pulse texture (~4.15 kHz)
      const cricketOsc = ctx.createOscillator();
      cricketOsc.type = 'sine';
      cricketOsc.frequency.setValueAtTime(4150, startTime);
      const cricketGate = ctx.createGain();
      cricketGate.gain.setValueAtTime(0.018, startTime);
      const cricketEnv = ctx.createGain();
      cricketEnv.gain.setValueAtTime(0.7, startTime);

      cricketOsc.connect(cricketGate);
      cricketGate.connect(cricketEnv);
      cricketEnv.connect(masterGain);
      cricketOsc.start(startTime);

      makeLfo(16, 0.016, cricketGate.gain, 'sine');
      makeLfo(0.65, 0.55, cricketEnv.gain, 'triangle');

      stoppables.push(cricketOsc);
      disconnectables.push(lp, airGain, cricketOsc, cricketGate, cricketEnv);
      break;
    }
  }

  return {
    gainNode: masterGain,
    stop: () => {
      for (const s of stoppables) {
        try {
          s.stop();
        } catch {
          // Ignore already-stopped nodes
        }
      }
      for (const n of disconnectables) {
        try {
          n.disconnect();
        } catch {
          // Ignore already-disconnected nodes
        }
      }
    },
  };
}
