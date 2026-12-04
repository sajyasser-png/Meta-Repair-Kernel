import React, { useState, useEffect, useMemo } from 'react';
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
  Check,
  RotateCcw,
  ShieldAlert,
  Monitor,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { ThemeType, ResolvedThemeType, EngineConfig, PresetProfile } from '../types';
import { THEME_TOKENS, THEME_OPTIONS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface ThemeSettingsProps {
  currentTheme: ThemeType;
  resolvedTheme?: ResolvedThemeType;
  onThemeChange: (theme: ThemeType) => void;
  config: EngineConfig;
  onConfigChange: (config: EngineConfig) => void;
  presets: PresetProfile[];
  onSavePreset: (name: string, config: EngineConfig) => void;
  onLoadPreset: (preset: PresetProfile) => void;
  onDeletePreset: (name: string) => void;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  userApiKey: string;
  onUserApiKeyChange: (key: string) => void;
}

const DEFAULT_MODELS = [
  'gemini-3-flash-preview',
  'gemini-4-hydrogen',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-robotics-er-2-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.1-pro-preview',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
];

export function ThemeSettings({
  currentTheme,
  resolvedTheme,
  onThemeChange,
  config,
  onConfigChange,
  presets,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  lang,
  userApiKey,
  onUserApiKeyChange,
}: ThemeSettingsProps) {
  const [availableModels, setAvailableModels] = useState<string[]>(DEFAULT_MODELS);
  const [isFetchingModels, setIsFetchingModels] = useState(false);
  const [confirmRefreshModels, setConfirmRefreshModels] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [showInstructions, setShowInstructions] = useState(false);
  const [draftUserKey, setDraftUserKey] = useState(userApiKey || '');
  const [showKeyMask, setShowKeyMask] = useState(false);
  const [isVerifyingKey, setIsVerifyingKey] = useState(false);
  const [keyVerifyResult, setKeyVerifyResult] = useState<{ valid?: boolean; modelsCount?: number; error?: string } | null>(null);

  const handleVerifyAndSaveKey = async () => {
    if (!draftUserKey.trim()) {
      onUserApiKeyChange('');
      setKeyVerifyResult(null);
      return;
    }
    setIsVerifyingKey(true);
    setKeyVerifyResult(null);
    try {
      const res = await fetch('/api/verify-custom-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: draftUserKey.trim() }),
      });
      const data = await res.json();
      if (data.valid) {
        onUserApiKeyChange(draftUserKey.trim());
        setKeyVerifyResult({ valid: true, modelsCount: data.modelsCount });
      } else {
        setKeyVerifyResult({ valid: false, error: data.error || copy.customKeyInvalid });
      }
    } catch (err: any) {
      setKeyVerifyResult({ valid: false, error: err.message || copy.customKeyInvalid });
    } finally {
      setIsVerifyingKey(false);
    }
  };

  // Staged draft state — prevents accidental clicks from immediately modifying settings
  const [draftConfig, setDraftConfig] = useState<EngineConfig>(config);
  const [draftTheme, setDraftTheme] = useState<ThemeType>(currentTheme);
  const [appliedFlash, setAppliedFlash] = useState(false);

  // Inline confirmations for Preset actions
  const [confirmSavePreset, setConfirmSavePreset] = useState(false);
  const [confirmLoadPresetName, setConfirmLoadPresetName] = useState<string | null>(null);
  const [confirmDeletePresetName, setConfirmDeletePresetName] = useState<string | null>(null);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  useEffect(() => {
    setDraftTheme(currentTheme);
  }, [currentTheme]);

  useEffect(() => {
    setDraftUserKey(userApiKey || '');
  }, [userApiKey]);

  useEffect(() => {
    if (!confirmRefreshModels) return;
    const timer = window.setTimeout(() => setConfirmRefreshModels(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmRefreshModels]);

  // Preview tokens use active resolvedTheme until confirmed so accidental clicks never flash the UI
  const t = THEME_TOKENS[resolvedTheme ?? currentTheme];
  const copy = UI_COPY[lang];
  const isRtl = lang === 'ar';

  const fetchModels = async () => {
    setIsFetchingModels(true);
    try {
      const cleanKey = (userApiKey || localStorage.getItem('meta_user_api_key') || '').trim();
      const headers: Record<string, string> = {};
      if (cleanKey && /^[\x21-\x7E]+$/.test(cleanKey)) {
        headers['x-custom-api-key'] = cleanKey;
      }
      const modelsRes = await fetch('/api/models', { headers });
      if (modelsRes.ok) {
        const data = await modelsRes.json();
        if (data.models && data.models.length > 0) {
          const normalized = (data.models as string[]).map((m) =>
            m.replace(/^models\//, '')
          );
          const merged = Array.from(
            new Set([...DEFAULT_MODELS, config.model, ...normalized])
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
  }, [userApiKey]);

  const changedFields = useMemo(() => {
    const tags: string[] = [];
    if (draftConfig.model !== config.model) tags.push(copy.changeModelTag);
    if (draftConfig.temperature !== config.temperature) tags.push(copy.changeTempTag);
    if (draftConfig.maxTokens !== config.maxTokens) tags.push(copy.changeTokensTag);
    if (
      (draftConfig.archeologistInstructions || '') !== (config.archeologistInstructions || '') ||
      (draftConfig.telemetryInstructions || '') !== (config.telemetryInstructions || '') ||
      (draftConfig.architectInstructions || '') !== (config.architectInstructions || '')
    ) {
      tags.push(copy.changeInstTag);
    }
    if (draftTheme !== currentTheme) tags.push(copy.changeThemeTag);
    return tags;
  }, [draftConfig, config, draftTheme, currentTheme, copy]);

  const hasPendingChanges = changedFields.length > 0;

  const handleConfirmApply = () => {
    if (draftTheme !== currentTheme) {
      onThemeChange(draftTheme);
    }
    onConfigChange(draftConfig);
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1800);
  };

  const handleRevertChanges = () => {
    setDraftConfig(config);
    setDraftTheme(currentTheme);
  };

  const modelOptions = Array.from(new Set([draftConfig.model, config.model, ...availableModels]));

  const customInstructionsCount = [
    draftConfig.archeologistInstructions,
    draftConfig.telemetryInstructions,
    draftConfig.architectInstructions,
  ].filter((v) => v && v.trim().length > 0).length;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-3.5 pb-4">
      {/* Sticky Confirmation Guard Banner when any setting is modified */}
      {(hasPendingChanges || appliedFlash) && (
        <div
          role="status"
          className={`sticky top-0 z-10 p-3 border ${t.radius} transition-all shadow-sm ${
            appliedFlash && !hasPendingChanges
              ? t.isTerminal
                ? 'bg-black border-green-500 text-green-400'
                : t.isLight
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-emerald-950/90 border-emerald-500/40 text-emerald-200'
              : t.isTerminal
              ? 'bg-black border-green-400 text-green-400'
              : t.isLight
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-[#131d2e]/95 backdrop-blur-md border-amber-500/45 text-amber-100'
          }`}
        >
          {appliedFlash && !hasPendingChanges ? (
            <div className="flex items-center gap-2 text-xs font-medium">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{copy.changesApplied}</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold">{copy.pendingChangesTitle}</p>
                  <p className="text-[11px] opacity-80 truncate mt-0.5">
                    {changedFields.join(' · ')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleConfirmApply}
                  className={`h-7 px-3 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
                >
                  <Check className="w-3 h-3" />
                  <span>{copy.applyChanges}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRevertChanges}
                  className={`h-7 px-2.5 text-xs font-medium border flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{copy.revertChanges}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Window 1: Engine & Google Gemini Models Configuration */}
      <section className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}>
        <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}>
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
            <h3 className={`text-xs font-semibold tracking-wide truncate ${t.textPrimary}`}>
              {copy.engineTitle}
            </h3>
          </div>
          {!confirmRefreshModels ? (
            <button
              type="button"
              onClick={() => setConfirmRefreshModels(true)}
              disabled={isFetchingModels}
              title={copy.refreshModels}
              aria-label={copy.refreshModels}
              className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap`}
            >
              <RefreshCw className={`w-3 h-3 ${isFetchingModels ? 'animate-spin' : ''}`} />
              <span>{copy.refreshModels}</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setConfirmRefreshModels(false);
                  fetchModels();
                }}
                className={`h-6 px-2 text-[11px] font-semibold cursor-pointer ${t.btnRadius} ${t.primaryBtn}`}
              >
                {copy.confirmBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfirmRefreshModels(false)}
                className={`h-6 px-1.5 text-[11px] border cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
              >
                {copy.cancelBtn}
              </button>
            </div>
          )}
        </div>

        <div className="p-3.5 space-y-3.5">
          {/* Model Selector */}
          <div>
            <label
              htmlFor="engine-model-select"
              className={`text-[11px] font-medium block mb-1.5 ${t.textMuted}`}
            >
              {copy.modelLabel}
            </label>
            <div className="relative">
              <select
                id="engine-model-select"
                dir={isRtl ? 'rtl' : 'ltr'}
                value={draftConfig.model}
                onChange={(e) => setDraftConfig({ ...draftConfig, model: e.target.value })}
                className={`w-full h-9 ps-3 pe-8 text-xs font-mono text-start appearance-none border transition-all ${t.innerRadius} ${t.inputBg} ${t.accentRing} cursor-pointer`}
              >
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <ChevronDown
                className={`w-3.5 h-3.5 pointer-events-none absolute top-1/2 -translate-y-1/2 end-2.5 ${t.textMuted}`}
              />
            </div>
          </div>

          {/* Custom API Key Input Card */}
          <div className={`p-3 border ${t.windowSubSurface} ${t.innerRadius} space-y-2`}>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="custom-api-key-input" className={`text-[11px] font-semibold flex items-center gap-1.5 ${t.textPrimary}`}>
                <KeyRound className={`w-3.5 h-3.5 ${t.accentText}`} />
                <span>{copy.customKeyTitle}</span>
              </label>
              {userApiKey && (
                <span className={`text-[11px] font-mono font-medium ${t.isTerminal ? 'text-green-400' : 'text-emerald-500'}`}>
                  {copy.customKeyValid}
                </span>
              )}
            </div>
            <div className="flex gap-1.5">
              <div className="relative flex-1 min-w-0">
                <input
                  id="custom-api-key-input"
                  name="gemini-custom-api-key"
                  type={showKeyMask ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="off"
                  spellCheck={false}
                  value={draftUserKey}
                  onChange={(e) => {
                    const val = e.target.value.trim();
                    setDraftUserKey(val);
                    if (!val) {
                      onUserApiKeyChange('');
                      localStorage.removeItem('meta_user_api_key');
                      setKeyVerifyResult(null);
                      return;
                    }
                    if (!/^[\x21-\x7E]+$/.test(val)) {
                      setKeyVerifyResult({ valid: false, error: copy.customKeyAsciiError });
                      return;
                    }
                    onUserApiKeyChange(val);
                    localStorage.setItem('meta_user_api_key', val);
                    setKeyVerifyResult(null);
                  }}
                  placeholder={copy.customKeyPlaceholder}
                  className={`w-full h-8 ps-3 pe-14 text-xs font-mono border transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
                />
                {draftUserKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftUserKey('');
                      onUserApiKeyChange('');
                      localStorage.removeItem('meta_user_api_key');
                      setKeyVerifyResult(null);
                    }}
                    title={copy.clearNotes}
                    aria-label={copy.clearNotes}
                    className={`absolute top-1/2 -translate-y-1/2 end-8 p-0.5 text-[11px] font-mono ${t.textMuted} hover:text-rose-400 cursor-pointer`}
                  >
                    ×
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowKeyMask((v) => !v)}
                  className={`absolute top-1/2 -translate-y-1/2 end-2 p-0.5 ${t.textMuted} hover:opacity-100 cursor-pointer`}
                >
                  {showKeyMask ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={handleVerifyAndSaveKey}
                disabled={isVerifyingKey || (!!draftUserKey && !/^[\x21-\x7E]+$/.test(draftUserKey))}
                className={`h-8 px-3 text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50 ${t.btnRadius} ${t.primaryBtn}`}
              >
                {isVerifyingKey ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                <span>{copy.customKeyVerify}</span>
              </button>
            </div>
            {keyVerifyResult && (
              <p className={`text-[11px] font-mono ${keyVerifyResult.valid ? (t.isTerminal ? 'text-green-400' : 'text-emerald-500') : 'text-rose-400'}`}>
                {keyVerifyResult.valid ? `${copy.customKeyValid} (${keyVerifyResult.modelsCount} models)` : keyVerifyResult.error}
              </p>
            )}
            <p className={`text-[10px] leading-relaxed ${t.textMuted}`}>{copy.customKeyHint}</p>
          </div>

          {/* Temperature & Max Tokens */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={`p-2.5 border ${t.windowSubSurface} ${t.innerRadius} ${draftConfig.model.startsWith('gemini-4') ? 'opacity-65' : ''}`}>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="engine-temp-slider"
                  className={`text-[11px] font-medium ${t.textMuted}`}
                >
                  {copy.temperatureLabel}
                </label>
                <span className={`text-xs font-mono font-semibold tabular-nums ${t.accentText}`}>
                  {draftConfig.model.startsWith('gemini-4')
                    ? isRtl
                      ? 'تلقائي'
                      : 'Auto'
                    : draftConfig.temperature.toFixed(1)}
                </span>
              </div>
              <input
                id="engine-temp-slider"
                type="range"
                min="0"
                max="2"
                step="0.1"
                disabled={draftConfig.model.startsWith('gemini-4')}
                value={draftConfig.temperature}
                onChange={(e) =>
                  setDraftConfig({ ...draftConfig, temperature: parseFloat(e.target.value) })
                }
                className={`w-full kernel-slider ${t.sliderTrack} ${t.sliderThumbColor} disabled:cursor-not-allowed`}
              />
              <div className={`flex justify-between text-[10px] font-mono tabular-nums mt-1 ${t.textMuted}`}>
                <span>0.0</span>
                <span>1.0</span>
                <span>2.0</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="engine-tokens-select"
                className={`text-[11px] font-medium block mb-1.5 ${t.textMuted}`}
              >
                {copy.maxTokensLabel}
              </label>
              <div className="relative">
                <select
                  id="engine-tokens-select"
                  dir={isRtl ? 'rtl' : 'ltr'}
                  value={draftConfig.maxTokens}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, maxTokens: parseInt(e.target.value, 10) })
                  }
                  className={`w-full h-9 ps-3 pe-8 text-xs text-start appearance-none border transition-all ${t.innerRadius} ${t.inputBg} ${t.accentRing} cursor-pointer`}
                >
                  <option value="1024">{copy.tokensFast}</option>
                  <option value="2048">{copy.tokensBalanced}</option>
                  <option value="4096">{copy.tokensDetailed}</option>
                  <option value="8192">{copy.tokensMax}</option>
                </select>
                <ChevronDown
                  className={`w-3.5 h-3.5 pointer-events-none absolute top-1/2 -translate-y-1/2 end-2.5 ${t.textMuted}`}
                />
              </div>
            </div>
          </div>

          {/* Collapsible Custom Agent Instructions */}
          <div className={`border-t pt-2.5 ${t.border}`}>
            <button
              type="button"
              onClick={() => setShowInstructions((v) => !v)}
              className={`w-full py-1 flex items-center justify-between text-xs font-medium ${t.textSecondary} hover:opacity-90 transition-opacity cursor-pointer`}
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
                <ChevronUp className={`w-3.5 h-3.5 ${t.textMuted}`} />
              ) : (
                <ChevronDown className={`w-3.5 h-3.5 ${t.textMuted}`} />
              )}
            </button>

            {showInstructions && (
              <div className="mt-2.5 space-y-2">
                <textarea
                  dir={isRtl ? 'rtl' : 'ltr'}
                  value={draftConfig.archeologistInstructions || ''}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, archeologistInstructions: e.target.value })
                  }
                  placeholder={copy.archInstPlaceholder}
                  rows={2}
                  className={`w-full p-2.5 text-xs text-start border resize-y transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
                />
                <textarea
                  dir={isRtl ? 'rtl' : 'ltr'}
                  value={draftConfig.telemetryInstructions || ''}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, telemetryInstructions: e.target.value })
                  }
                  placeholder={copy.telInstPlaceholder}
                  rows={2}
                  className={`w-full p-2.5 text-xs text-start border resize-y transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
                />
                <textarea
                  dir={isRtl ? 'rtl' : 'ltr'}
                  value={draftConfig.architectInstructions || ''}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, architectInstructions: e.target.value })
                  }
                  placeholder={copy.patchInstPlaceholder}
                  rows={2}
                  className={`w-full p-2.5 text-xs text-start border resize-y transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Window 2: Appearance & System-Synced Theme Selector */}
      <section className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}>
        <div className={`px-3.5 py-2 border-b flex items-center gap-2 ${t.windowHeader}`}>
          <Palette className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
          <h3 className={`text-xs font-semibold tracking-wide ${t.textPrimary}`}>
            {copy.appearanceTitle}
          </h3>
        </div>

        <div className="p-3 space-y-2">
          <div className="grid grid-cols-2 gap-1.5">
            {THEME_OPTIONS.map((option) => {
              const isSelected = draftTheme === option.id;
              const isSystemOpt = option.id === 'system';
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setDraftTheme(option.id)}
                  className={`h-8 px-2.5 border flex items-center gap-2 text-xs font-medium transition-all duration-150 ${
                    isSystemOpt ? 'col-span-2' : ''
                  } ${t.btnRadius} ${t.accentRing} cursor-pointer ${
                    isSelected
                      ? `${t.accentSoft} font-semibold`
                      : `${t.windowSubSurface} ${t.textSecondary} hover:brightness-110`
                  }`}
                >
                  {isSystemOpt ? (
                    <Monitor className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 shrink-0 rounded-sm border border-white/20 flex items-center justify-center"
                      style={{ backgroundColor: option.swatchBg }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: option.swatchAccent }}
                      />
                    </span>
                  )}
                  <span className="truncate whitespace-nowrap">
                    {isRtl ? option.labelAr : option.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
          {draftTheme === 'system' && (
            <p className={`text-[11px] leading-relaxed ${t.textMuted}`}>{copy.systemThemeNote}</p>
          )}
        </div>
      </section>

      {/* Window 3: Saved Presets with inline confirmations */}
      <section className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}>
        <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}>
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

        <div className="p-3 space-y-2">
          <div className="flex gap-1.5">
            <input
              type="text"
              dir={isRtl ? 'rtl' : 'ltr'}
              value={newPresetName}
              onChange={(e) => {
                setNewPresetName(e.target.value);
                setConfirmSavePreset(false);
              }}
              placeholder={copy.presetPlaceholder}
              className={`flex-1 min-w-0 h-8 px-2.5 text-xs text-start border transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
            />
            {!confirmSavePreset ? (
              <button
                type="button"
                disabled={!newPresetName.trim()}
                onClick={() => setConfirmSavePreset(true)}
                className={`h-8 px-2.5 text-xs font-medium flex items-center gap-1 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
              >
                <Save className="w-3 h-3" />
                <span>{copy.savePreset}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (newPresetName.trim()) {
                      onSavePreset(newPresetName.trim(), draftConfig);
                      setNewPresetName('');
                    }
                    setConfirmSavePreset(false);
                  }}
                  className={`h-8 px-2.5 text-xs font-semibold transition-all cursor-pointer ${t.btnRadius} ${t.primaryBtn}`}
                >
                  {copy.confirmBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmSavePreset(false)}
                  className={`h-8 px-2 text-xs border transition-all cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
                >
                  {copy.cancelBtn}
                </button>
              </div>
            )}
          </div>

          {presets.length === 0 ? (
            <p className={`text-[11px] py-0.5 ${t.textMuted}`}>{copy.noPresets}</p>
          ) : (
            <div className="space-y-1.5">
              {presets.map((p) => {
                const isConfirmLoad = confirmLoadPresetName === p.name;
                const isConfirmDelete = confirmDeletePresetName === p.name;

                return (
                  <div
                    key={p.name}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 border ${t.windowSubSurface} ${t.innerRadius}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeletePresetName(null);
                        setConfirmLoadPresetName(isConfirmLoad ? null : p.name);
                      }}
                      className={`flex items-center gap-2 min-w-0 flex-1 text-start text-xs font-medium ${t.textPrimary} hover:opacity-80 transition-opacity cursor-pointer`}
                    >
                      <FolderOpen className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
                      <span className="truncate">{p.name}</span>
                      <span className={`text-[11px] font-mono truncate ${t.textMuted}`}>
                        · {p.config.model.replace(/^models\//, '').replace('gemini-', '')}
                      </span>
                    </button>

                    {isConfirmLoad ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadPreset(p);
                            setDraftConfig(p.config);
                            setConfirmLoadPresetName(null);
                          }}
                          className={`h-6 px-2 text-[11px] font-semibold cursor-pointer ${t.btnRadius} ${t.primaryBtn}`}
                        >
                          {copy.confirmBtn}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmLoadPresetName(null)}
                          className={`h-6 px-1.5 text-[11px] border cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
                        >
                          {copy.cancelBtn}
                        </button>
                      </div>
                    ) : isConfirmDelete ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePreset(p.name);
                            setConfirmDeletePresetName(null);
                          }}
                          className={`h-6 px-2 text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer ${t.btnRadius}`}
                        >
                          {copy.confirmDeletePreset}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePresetName(null)}
                          className={`h-6 px-1.5 text-[11px] border cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
                        >
                          {copy.cancelBtn}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmLoadPresetName(null);
                          setConfirmDeletePresetName(p.name);
                        }}
                        title={copy.deleteItem}
                        aria-label={copy.deleteItem}
                        className={`p-1 ${t.btnRadius} ${t.dangerGhostBtn} transition-colors cursor-pointer`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
