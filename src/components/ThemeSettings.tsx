import React, { useState, useEffect } from 'react';
import {
  Palette,
  SlidersHorizontal,
  RefreshCw,
  Save,
  FolderOpen,
  ChevronDown,
  ChevronUp,
  Trash2,
  Bookmark,
} from 'lucide-react';
import { ThemeType, EngineConfig, PresetProfile } from '../types';
import { THEME_TOKENS, THEME_OPTIONS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface ThemeSettingsProps {
  currentTheme: ThemeType;
  onThemeChange: (theme: ThemeType) => void;
  config: EngineConfig;
  onConfigChange: (config: EngineConfig) => void;
  presets: PresetProfile[];
  onSavePreset: (name: string, config: EngineConfig) => void;
  onLoadPreset: (preset: PresetProfile) => void;
  onDeletePreset: (name: string) => void;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
}

const DEFAULT_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-pro-preview',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
];

export function ThemeSettings({
  currentTheme,
  onThemeChange,
  config,
  onConfigChange,
  presets,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  lang,
}: ThemeSettingsProps) {
  const [availableModels, setAvailableModels] = useState<string[]>(DEFAULT_MODELS);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [showInstructions, setShowInstructions] = useState(false);

  const t = THEME_TOKENS[currentTheme];
  const copy = UI_COPY[lang];

  const fetchModels = async () => {
    setIsFetchingModels(true);
    try {
      const res = await fetch('/api/models');
      if (res.ok) {
        const data = await res.json();
        if (data.models && data.models.length > 0) {
          const normalized = (data.models as string[]).map((m) =>
            m.replace(/^models\//, '')
          );
          const merged = Array.from(
            new Set(['gemini-3-flash-preview', config.model, ...normalized])
          );
          setAvailableModels(merged);
        }
      }
    } catch (error) {
      console.error('Failed to fetch models', error);
    } finally {
      setIsFetchingModels(false);
    }
  };

  useEffect(() => {
    fetchModels();
  }, []);

  // Ensure the active config.model is always selectable in the dropdown
  const modelOptions = Array.from(new Set([config.model, ...availableModels]));

  const customInstructionsCount = [
    config.archeologistInstructions,
    config.telemetryInstructions,
    config.architectInstructions,
  ].filter((v) => v && v.trim().length > 0).length;

  return (
    <div className="space-y-4 pb-6">
      {/* Window 1: Engine Configuration */}
      <section className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}>
        <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}>
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
            <h3 className={`text-xs font-semibold tracking-wide truncate ${t.textPrimary}`}>
              {copy.engineTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={fetchModels}
            disabled={isFetchingModels}
            title={copy.refreshModels}
            aria-label={copy.refreshModels}
            className={`h-7 px-2 flex items-center gap-1.5 text-xs ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all cursor-pointer disabled:opacity-50`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetchingModels ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* Model Selector */}
          <div>
            <label
              htmlFor="engine-model-select"
              className={`text-xs font-medium block mb-1.5 ${t.textMuted}`}
            >
              {copy.modelLabel}
            </label>
            <div className="relative">
              <select
                id="engine-model-select"
                value={config.model}
                onChange={(e) => onConfigChange({ ...config, model: e.target.value })}
                className={`w-full h-10 ps-3 pe-9 text-sm font-mono appearance-none border transition-all ${t.innerRadius} ${t.inputBg} ${t.accentRing} cursor-pointer`}
              >
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown
                className={`w-4 h-4 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3 ${t.textMuted}`}
              />
            </div>
          </div>

          {/* Temperature & Max Tokens */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={`p-3 border ${t.windowSubSurface} ${t.innerRadius}`}>
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="engine-temp-slider"
                  className={`text-xs font-medium ${t.textMuted}`}
                >
                  {copy.temperatureLabel}
                </label>
                <span className={`text-xs font-mono font-semibold tabular-nums ${t.accentText}`}>
                  {config.temperature.toFixed(1)}
                </span>
              </div>
              <input
                id="engine-temp-slider"
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={config.temperature}
                onChange={(e) =>
                  onConfigChange({ ...config, temperature: parseFloat(e.target.value) })
                }
                className={`w-full kernel-slider ${t.sliderTrack} ${t.sliderThumbColor}`}
              />
              <div className={`flex justify-between text-[10px] font-mono tabular-nums mt-1.5 ${t.textMuted}`}>
                <span>0.0</span>
                <span>1.0</span>
                <span>2.0</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="engine-tokens-select"
                className={`text-xs font-medium block mb-1.5 ${t.textMuted}`}
              >
                {copy.maxTokensLabel}
              </label>
              <div className="relative">
                <select
                  id="engine-tokens-select"
                  value={config.maxTokens}
                  onChange={(e) =>
                    onConfigChange({ ...config, maxTokens: parseInt(e.target.value, 10) })
                  }
                  className={`w-full h-10 ps-3 pe-9 text-sm appearance-none border transition-all ${t.innerRadius} ${t.inputBg} ${t.accentRing} cursor-pointer`}
                >
                  <option value="1024">{copy.tokensFast}</option>
                  <option value="2048">{copy.tokensBalanced}</option>
                  <option value="4096">{copy.tokensDetailed}</option>
                  <option value="8192">{copy.tokensMax}</option>
                </select>
                <ChevronDown
                  className={`w-4 h-4 pointer-events-none absolute top-1/2 -translate-y-1/2 end-3 ${t.textMuted}`}
                />
              </div>
            </div>
          </div>

          {/* Collapsible Custom Agent Instructions */}
          <div className={`border-t pt-3 ${t.border}`}>
            <button
              type="button"
              onClick={() => setShowInstructions((v) => !v)}
              className={`w-full py-1.5 flex items-center justify-between text-xs font-medium ${t.textSecondary} hover:opacity-90 transition-opacity cursor-pointer`}
            >
              <span className="flex items-center gap-2">
                <span>{copy.instructionsToggle}</span>
                {customInstructionsCount > 0 && (
                  <span className={`font-mono tabular-nums ${t.accentText}`}>
                    · {customInstructionsCount}/3
                  </span>
                )}
              </span>
              {showInstructions ? (
                <ChevronUp className={`w-4 h-4 ${t.textMuted}`} />
              ) : (
                <ChevronDown className={`w-4 h-4 ${t.textMuted}`} />
              )}
            </button>

            {showInstructions && (
              <div className="mt-3 space-y-2.5">
                <textarea
                  value={config.archeologistInstructions || ''}
                  onChange={(e) =>
                    onConfigChange({ ...config, archeologistInstructions: e.target.value })
                  }
                  placeholder={copy.archInstPlaceholder}
                  rows={2}
                  className={`w-full p-2.5 text-xs border resize-y transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
                />
                <textarea
                  value={config.telemetryInstructions || ''}
                  onChange={(e) =>
                    onConfigChange({ ...config, telemetryInstructions: e.target.value })
                  }
                  placeholder={copy.telInstPlaceholder}
                  rows={2}
                  className={`w-full p-2.5 text-xs border resize-y transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
                />
                <textarea
                  value={config.architectInstructions || ''}
                  onChange={(e) =>
                    onConfigChange({ ...config, architectInstructions: e.target.value })
                  }
                  placeholder={copy.patchInstPlaceholder}
                  rows={2}
                  className={`w-full p-2.5 text-xs border resize-y transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Window 2: Appearance & Theme Selector */}
      <section className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}>
        <div className={`px-4 py-2.5 border-b flex items-center gap-2 ${t.windowHeader}`}>
          <Palette className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
          <h3 className={`text-xs font-semibold tracking-wide ${t.textPrimary}`}>
            {copy.appearanceTitle}
          </h3>
        </div>

        <div className="p-3.5 grid grid-cols-2 gap-2">
          {THEME_OPTIONS.map((option) => {
            const isSelected = currentTheme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onThemeChange(option.id)}
                className={`h-10 px-3 border flex items-center gap-2.5 text-xs font-medium transition-all duration-150 ${t.btnRadius} ${t.accentRing} cursor-pointer ${
                  isSelected
                    ? `${t.accentSoft} font-semibold`
                    : `${t.windowSubSurface} ${t.textSecondary} hover:brightness-110`
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-4 h-4 shrink-0 rounded-sm border border-white/20 flex items-center justify-center"
                  style={{ backgroundColor: option.swatchBg }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: option.swatchAccent }}
                  />
                </span>
                <span className="truncate whitespace-nowrap">
                  {lang === 'ar' ? option.labelAr : option.labelEn}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Window 3: Saved Presets */}
      <section className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}>
        <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}>
          <div className="flex items-center gap-2">
            <Bookmark className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
            <h3 className={`text-xs font-semibold tracking-wide ${t.textPrimary}`}>
              {copy.presetsTitle}
            </h3>
          </div>
          {presets.length > 0 && (
            <span className={`text-xs font-mono tabular-nums ${t.textMuted}`}>
              {presets.length}
            </span>
          )}
        </div>

        <div className="p-3.5 space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newPresetName.trim()) {
                  onSavePreset(newPresetName.trim(), config);
                  setNewPresetName('');
                }
              }}
              placeholder={copy.presetPlaceholder}
              className={`flex-1 min-w-0 h-9 px-3 text-xs border transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
            />
            <button
              type="button"
              disabled={!newPresetName.trim()}
              onClick={() => {
                if (!newPresetName.trim()) return;
                onSavePreset(newPresetName.trim(), config);
                setNewPresetName('');
              }}
              className={`h-9 px-3.5 text-xs font-medium flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
            >
              <Save className="w-3.5 h-3.5" />
              <span>{copy.savePreset}</span>
            </button>
          </div>

          {presets.length === 0 ? (
            <p className={`text-xs py-1 ${t.textMuted}`}>{copy.noPresets}</p>
          ) : (
            <div className="space-y-1.5">
              {presets.map((p) => (
                <div
                  key={p.name}
                  className={`flex items-center justify-between gap-2 px-3 py-2 border ${t.windowSubSurface} ${t.innerRadius} group`}
                >
                  <button
                    type="button"
                    onClick={() => onLoadPreset(p)}
                    className={`flex items-center gap-2 min-w-0 flex-1 text-start text-xs font-medium ${t.textPrimary} hover:opacity-80 transition-opacity cursor-pointer`}
                  >
                    <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
                    <span className="truncate">{p.name}</span>
                    <span className={`text-[11px] font-mono truncate ${t.textMuted}`}>
                      · {p.config.model.replace('gemini-', '')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePreset(p.name)}
                    title={copy.deleteItem}
                    aria-label={copy.deleteItem}
                    className={`p-1 ${t.btnRadius} ${t.dangerGhostBtn} transition-colors cursor-pointer`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
