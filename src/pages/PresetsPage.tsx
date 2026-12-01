import React, {useMemo, useState} from 'react';
import {Copy, Edit3, Play, Plus, Search, Trash2, X} from 'lucide-react';
import {useStudio} from '../context/StudioContext';
import type {AudioMode, AudioPreset, WaveCategoryId} from '../types';
import {getAmbientSoundName} from '../core/presets';
import {MAX_BEAT_HZ, MAX_CARRIER_HZ, MIN_BEAT_HZ, MIN_CARRIER_HZ} from '../core/audioMath';

interface PresetFormState {
  id: string | null;
  name: string;
  description: string;
  beatFrequency: string;
  carrierFrequency: string;
  mode: AudioMode;
  stereoBalance: number;
}

const EMPTY_FORM: PresetFormState = {
  id: null,
  name: '',
  description: '',
  beatFrequency: '10.0',
  carrierFrequency: '200',
  mode: 'binaural',
  stereoBalance: 0,
};

export const PresetsPage: React.FC = () => {
  const {
    presets,
    activePresetId,
    applyPreset,
    createPreset,
    updatePreset,
    duplicatePreset,
    deletePreset,
    ambientMix,
    setRoute,
  } = useStudio();

  const [search, setSearch] = useState('');
  const [bandFilter, setBandFilter] = useState<'all' | WaveCategoryId>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PresetFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const filteredPresets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return presets.filter((p) => {
      if (bandFilter !== 'all' && p.waveCategory !== bandFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.mode.toLowerCase().includes(q)
      );
    });
  }, [presets, search, bandFilter]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (preset: AudioPreset) => {
    setForm({
      id: preset.id,
      name: preset.name,
      description: preset.description,
      beatFrequency: String(preset.beatFrequency),
      carrierFrequency: String(preset.carrierFrequency),
      mode: preset.mode,
      stereoBalance: preset.stereoBalance,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    const beat = parseFloat(form.beatFrequency);
    const carrier = parseFloat(form.carrierFrequency);

    if (!trimmedName) {
      setFormError('Preset name is required.');
      return;
    }
    if (Number.isNaN(beat) || beat < MIN_BEAT_HZ || beat > MAX_BEAT_HZ) {
      setFormError(`Beat frequency must be between ${MIN_BEAT_HZ} and ${MAX_BEAT_HZ} Hz.`);
      return;
    }
    if (Number.isNaN(carrier) || carrier < MIN_CARRIER_HZ || carrier > MAX_CARRIER_HZ) {
      setFormError(`Carrier frequency must be between ${MIN_CARRIER_HZ} and ${MAX_CARRIER_HZ} Hz.`);
      return;
    }

    if (form.id) {
      const existing = presets.find((p) => p.id === form.id);
      if (existing) {
        await updatePreset({
          ...existing,
          name: trimmedName,
          description: form.description.trim() || existing.description,
          beatFrequency: beat,
          carrierFrequency: carrier,
          mode: form.mode,
          stereoBalance: form.stereoBalance,
        });
      }
    } else {
      await createPreset({
        name: trimmedName,
        description:
          form.description.trim() ||
          `Custom ${beat.toFixed(1)} Hz ${form.mode} configuration (${carrier.toFixed(0)} Hz carrier).`,
        beatFrequency: beat,
        carrierFrequency: carrier,
        mode: form.mode,
        stereoBalance: form.stereoBalance,
        ambientMix: {...ambientMix},
      });
    }

    setModalOpen(false);
    setFormError('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Session Presets
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Customizable listening presets saved locally in IndexedDB. Presets are acoustic configurations for personal preference, not scientifically guaranteed cognitive treatments.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Preset
        </button>
      </div>

      {/* Search & Wave Band Filters */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search presets..."
            aria-label="Search presets"
            className="w-full rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1326] py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter presets by brainwave band"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-white/[0.05] p-1 self-start"
        >
          {(['all', 'delta', 'theta', 'alpha', 'beta', 'gamma'] as const).map((band) => (
            <button
              key={band}
              type="button"
              role="tab"
              aria-selected={bandFilter === band}
              onClick={() => setBandFilter(band)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                bandFilter === band
                  ? 'bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {band}
            </button>
          ))}
        </div>
      </div>

      {/* Presets Grid */}
      {filteredPresets.length === 0 ? (
        <div className="studio-panel rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No presets match your current filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredPresets.map((preset) => {
            const isActive = preset.id === activePresetId;
            const ambientNames = Object.entries(preset.ambientMix)
              .filter(([, level]) => typeof level === 'number' && level > 0.01)
              .map(([id]) => getAmbientSoundName(id as keyof typeof preset.ambientMix));

            return (
              <article
                key={preset.id}
                data-testid={`preset-card-${preset.id}`}
                className={`rounded-xl p-5 flex flex-col justify-between transition-all border ${
                  isActive
                    ? 'border-violet-500/70 bg-violet-600/[0.08] dark:bg-violet-500/[0.12]'
                    : 'studio-panel'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      {preset.name}
                    </h2>
                    <span className="text-sm font-mono-tabular font-bold text-violet-600 dark:text-cyan-400 shrink-0">
                      {preset.beatFrequency.toFixed(1)} Hz
                    </span>
                  </div>

                  <p className="mt-1 text-xs font-mono-tabular text-slate-500 dark:text-slate-400 capitalize">
                    {preset.waveCategory} · {preset.mode} · {preset.carrierFrequency.toFixed(0)} Hz carrier
                  </p>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {preset.description}
                  </p>

                  {ambientNames.length > 0 && (
                    <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Ambient: {ambientNames.join(', ')}
                    </p>
                  )}
                </div>

                <div className="mt-5 pt-3 border-t border-slate-200/80 dark:border-white/[0.07] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void applyPreset(preset, true)}
                      aria-label={`Play preset ${preset.name}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void applyPreset(preset, false);
                        setRoute('generator');
                      }}
                      className="rounded-lg border border-slate-200 dark:border-white/12 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] whitespace-nowrap"
                    >
                      Tune
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(preset)}
                      aria-label={`Edit preset ${preset.name}`}
                      className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void duplicatePreset(preset)}
                      aria-label={`Duplicate preset ${preset.name}`}
                      className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deletePreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Preset Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Edit preset' : 'Create new preset'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={(e) => void handleSubmitForm(e)}
            className="w-full max-w-md rounded-xl bg-white dark:bg-[#0D1326] border border-slate-200 dark:border-white/10 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {form.id ? 'Edit Preset' : 'Create Custom Preset'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close preset modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label
                htmlFor="preset-form-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Preset Name
              </label>
              <input
                id="preset-form-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm({...form, name: e.target.value})}
                placeholder="e.g. Deep Study Lab"
                className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="preset-form-beat"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Beat Frequency (Hz)
                </label>
                <input
                  id="preset-form-beat"
                  type="number"
                  min={MIN_BEAT_HZ}
                  max={MAX_BEAT_HZ}
                  step={0.1}
                  value={form.beatFrequency}
                  onChange={(e) => setForm({...form, beatFrequency: e.target.value})}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="preset-form-carrier"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Carrier Pitch (Hz)
                </label>
                <input
                  id="preset-form-carrier"
                  type="number"
                  min={MIN_CARRIER_HZ}
                  max={MAX_CARRIER_HZ}
                  step={1}
                  value={form.carrierFrequency}
                  onChange={(e) => setForm({...form, carrierFrequency: e.target.value})}
                  className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="preset-form-mode"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Audio Generation Mode
              </label>
              <select
                id="preset-form-mode"
                value={form.mode}
                onChange={(e) => setForm({...form, mode: e.target.value as AudioMode})}
                className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              >
                <option value="binaural">Binaural Beats</option>
                <option value="monaural">Monaural Beats</option>
                <option value="isochronic">Isochronic Tones</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="preset-form-desc"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Description
              </label>
              <textarea
                id="preset-form-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({...form, description: e.target.value})}
                placeholder="Describe this listening preset"
                className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#080D1B] px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-violet-500 focus:outline-none"
              />
            </div>

            {formError && <p className="text-xs text-rose-500">{formError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                {form.id ? 'Save Changes' : 'Create Preset'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
