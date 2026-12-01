import React, {useEffect, useRef, useState} from 'react';
import {audioEngine} from '../audio/audioEngine';
import {useStudio} from '../context/StudioContext';
import {computeEarFrequencies, detectWaveCategory, formatDuration, getWaveBandById} from '../core/audioMath';

type VisualizerView = 'all' | 'waveform' | 'spectrum' | 'channels' | 'circular';

export const AudioVisualizerPanel: React.FC = () => {
  const {
    playbackStatus,
    playbackElapsedSeconds,
    mode,
    beatFrequency,
    carrierFrequency,
    timer,
    preferences,
  } = useStudio();

  const [viewMode, setViewMode] = useState<VisualizerView>('all');
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const spectrumCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const channelsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const circularCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const isDark = preferences.theme === 'dark';
  const earInfo = computeEarFrequencies(carrierFrequency, beatFrequency, mode);
  const waveBand = getWaveBandById(detectWaveCategory(beatFrequency));

  useEffect(() => {
    let rafId = 0;
    let phase = 0;
    let lastDrawTime = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const resizeCanvas = (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return {ctx, w: rect.width, h: rect.height};
    };

    const drawFrame = (timestamp: number) => {
      const playing = playbackStatus === 'playing';
      const minInterval = playing ? (reducedMotion ? 80 : 33) : 1000;
      if (lastDrawTime > 0 && timestamp - lastDrawTime < minInterval) {
        if (playing) {
          rafId = requestAnimationFrame(drawFrame);
        }
        return;
      }
      lastDrawTime = timestamp;

      const snap = audioEngine.getVisualizerSnapshot();
      phase += playing ? (reducedMotion ? 0.01 : 0.05) : 0.02;

      const gridColor = isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.07)';
      const bgSubtle = isDark ? 'rgba(6, 9, 19, 0.55)' : 'rgba(241, 245, 249, 0.85)';
      const textMuted = isDark ? '#94A3B8' : '#64748B';

      // 1. Real-time Waveform
      const wf = resizeCanvas(waveformCanvasRef.current);
      if (wf?.ctx) {
        const {ctx, w, h} = wf;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = bgSubtle;
        ctx.fillRect(0, 0, w, h);

        // Center hairline
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();

        const grad = ctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, '#8B5CF6');
        grad.addColorStop(0.5, '#38BDF8');
        grad.addColorStop(1, '#06B6D4');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();

        const len = snap.waveform.length;
        for (let i = 0; i < len; i++) {
          const x = (i / (len - 1)) * w;
          const sample = playing
            ? snap.waveform[i]
            : Math.sin((i / len) * Math.PI * 6 + phase) * 0.06;
          const y = h / 2 + sample * (h * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // 2. Frequency Spectrum
      const sp = resizeCanvas(spectrumCanvasRef.current);
      if (sp?.ctx) {
        const {ctx, w, h} = sp;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = bgSubtle;
        ctx.fillRect(0, 0, w, h);

        const bars = 48;
        const gap = 3;
        const barW = Math.max(2, (w - gap * (bars + 1)) / bars);
        for (let i = 0; i < bars; i++) {
          const binIndex = Math.floor((i / bars) * (snap.frequency.length * 0.55));
          const rawVal = playing
            ? snap.frequency[binIndex] / 255
            : 0.06 + 0.04 * Math.sin(phase + i * 0.28);
          const barH = Math.max(3, rawVal * (h - 16));
          const x = gap + i * (barW + gap);
          const y = h - barH - 6;

          const ratio = i / bars;
          ctx.fillStyle =
            ratio < 0.5
              ? isDark
                ? 'rgba(139, 92, 246, 0.85)'
                : 'rgba(109, 40, 217, 0.8)'
              : isDark
                ? 'rgba(6, 182, 212, 0.85)'
                : 'rgba(8, 145, 178, 0.8)';
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, [3, 3, 0, 0]);
          ctx.fill();
        }
      }

      // 3. Left & Right Channel Oscilloscopes
      const ch = resizeCanvas(channelsCanvasRef.current);
      if (ch?.ctx) {
        const {ctx, w, h} = ch;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = bgSubtle;
        ctx.fillRect(0, 0, w, h);

        const midY = h / 2;
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(w, midY);
        ctx.stroke();

        // Left channel (top half - Violet)
        ctx.strokeStyle = isDark ? '#A78BFA' : '#7C3AED';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        const lLen = snap.leftWaveform.length;
        for (let i = 0; i < lLen; i++) {
          const x = (i / (lLen - 1)) * w;
          const val = playing
            ? snap.leftWaveform[i]
            : Math.sin((i / lLen) * Math.PI * 4 + phase) * 0.05;
          const y = midY * 0.5 + val * (midY * 0.72);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Right channel (bottom half - Cyan)
        ctx.strokeStyle = isDark ? '#22D3EE' : '#0891B2';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        const rLen = snap.rightWaveform.length;
        for (let i = 0; i < rLen; i++) {
          const x = (i / (rLen - 1)) * w;
          const val = playing
            ? snap.rightWaveform[i]
            : Math.sin((i / rLen) * Math.PI * 4.4 + phase) * 0.05;
          const y = midY * 1.5 + val * (midY * 0.72);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = textMuted;
        ctx.font = '11px "JetBrains Mono", monospace';
        ctx.fillText(`L ${earInfo.leftHz.toFixed(1)} Hz`, 10, 16);
        ctx.fillText(`R ${earInfo.rightHz.toFixed(1)} Hz`, 10, midY + 16);
      }

      // 4. Smooth Circular Harmonic Visualizer (zero strobing)
      const circ = resizeCanvas(circularCanvasRef.current);
      if (circ?.ctx) {
        const {ctx, w, h} = circ;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = bgSubtle;
        ctx.fillRect(0, 0, w, h);

        const cx = w / 2;
        const cy = h / 2;
        const baseR = Math.min(w, h) * 0.31;

        // Subtle reference rings
        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.stroke();

        const points = 96;
        const energy = playing ? Math.min(1, (snap.leftRms + snap.rightRms) * 0.9) : 0.12;

        // Outer Cyan Ring
        ctx.strokeStyle = isDark ? 'rgba(34, 211, 238, 0.8)' : 'rgba(8, 145, 178, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const angle = (i / points) * Math.PI * 2;
          const idx = Math.floor((i / points) * (snap.waveform.length - 1));
          const waveDelta = playing
            ? snap.waveform[idx] * 22
            : Math.sin(angle * 3 + phase) * 4;
          const r = baseR + waveDelta + Math.sin(angle * 2 - phase * 0.7) * (4 + energy * 6);
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        // Inner Violet Ring
        ctx.strokeStyle = isDark ? 'rgba(167, 139, 250, 0.85)' : 'rgba(124, 58, 237, 0.85)';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const angle = (i / points) * Math.PI * 2;
          const r = baseR * 0.72 + Math.cos(angle * 4 + phase * 0.85) * (3 + energy * 8);
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();

        // Center beat frequency label
        ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
        ctx.font = '600 15px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${beatFrequency.toFixed(1)} Hz`, cx, cy + 2);
        ctx.fillStyle = textMuted;
        ctx.font = '11px "DM Sans", sans-serif';
        ctx.fillText(waveBand.name, cx, cy + 18);
        ctx.textAlign = 'start';
      }

      if (playing) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const handleResize = () => {
      lastDrawTime = 0;
      drawFrame(performance.now());
    };

    rafId = requestAnimationFrame(drawFrame);
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [playbackStatus, isDark, beatFrequency, earInfo.leftHz, earInfo.rightHz, waveBand.name, viewMode]);

  const tabs: Array<{id: VisualizerView; label: string}> = [
    {id: 'all', label: 'All Scopes'},
    {id: 'waveform', label: 'Waveform'},
    {id: 'spectrum', label: 'Spectrum'},
    {id: 'channels', label: 'L / R Stereo'},
    {id: 'circular', label: 'Circular'},
  ];

  const showWaveform = viewMode === 'all' || viewMode === 'waveform';
  const showSpectrum = viewMode === 'all' || viewMode === 'spectrum';
  const showChannels = viewMode === 'all' || viewMode === 'channels';
  const showCircular = viewMode === 'all' || viewMode === 'circular';

  return (
    <section
      aria-label="Live audio visualization"
      data-testid="audio-visualizer-panel"
      className="studio-panel rounded-xl p-5"
    >
      {/* Header row + scope selector */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-200/80 dark:border-white/[0.07]">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Live Audio Visualization
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
            <span>Beat {beatFrequency.toFixed(1)} Hz ({waveBand.name})</span>
            <span aria-hidden="true">·</span>
            <span>Carrier {carrierFrequency.toFixed(1)} Hz</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">Status: {playbackStatus}</span>
            <span aria-hidden="true">·</span>
            <span>Elapsed {formatDuration(playbackElapsedSeconds)}</span>
            {timer.status === 'running' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-600 dark:text-cyan-400">
                  Remaining {formatDuration(timer.remainingSeconds)}
                </span>
              </>
            )}
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Visualization mode"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-white/[0.05] p-1 self-start sm:self-auto"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={viewMode === tab.id}
              onClick={() => setViewMode(tab.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                viewMode === tab.id
                  ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Canvas Grid */}
      <div
        className={`mt-4 grid gap-4 ${
          viewMode === 'all' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {showWaveform && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Real-Time Waveform
              </span>
              <span className="font-mono-tabular">Time Domain</span>
            </div>
            <canvas
              ref={waveformCanvasRef}
              data-testid="canvas-waveform"
              className={`w-full rounded-lg border border-slate-200/70 dark:border-white/[0.06] ${
                viewMode === 'all' ? 'h-36' : 'h-64'
              }`}
            />
          </div>
        )}

        {showSpectrum && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Frequency Spectrum
              </span>
              <span className="font-mono-tabular">FFT Magnitude</span>
            </div>
            <canvas
              ref={spectrumCanvasRef}
              data-testid="canvas-spectrum"
              className={`w-full rounded-lg border border-slate-200/70 dark:border-white/[0.06] ${
                viewMode === 'all' ? 'h-36' : 'h-64'
              }`}
            />
          </div>
        )}

        {showChannels && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Left &amp; Right Channels
              </span>
              <span className="font-mono-tabular">
                {earInfo.leftLabel} / {earInfo.rightLabel}
              </span>
            </div>
            <canvas
              ref={channelsCanvasRef}
              data-testid="canvas-channels"
              className={`w-full rounded-lg border border-slate-200/70 dark:border-white/[0.06] ${
                viewMode === 'all' ? 'h-36' : 'h-64'
              }`}
            />
          </div>
        )}

        {showCircular && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Harmonic Ring Visualizer
              </span>
              <span className="font-mono-tabular capitalize">{mode}</span>
            </div>
            <canvas
              ref={circularCanvasRef}
              data-testid="canvas-circular"
              className={`w-full rounded-lg border border-slate-200/70 dark:border-white/[0.06] ${
                viewMode === 'all' ? 'h-36' : 'h-64'
              }`}
            />
          </div>
        )}
      </div>
    </section>
  );
};
