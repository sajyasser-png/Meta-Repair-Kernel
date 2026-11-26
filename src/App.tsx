import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Activity,
  Wrench,
  Search,
  Play,
  Cpu,
  AlertTriangle,
  Download,
  RefreshCcw,
  Volume2,
  VolumeX,
  ListTodo,
  Trash2,
  PanelLeftClose,
  PanelLeftOpen,
  Languages,
  StickyNote,
  SlidersHorizontal,
  History,
  X,
} from 'lucide-react';
import { AgentState, AgentType, ThemeType, EngineConfig, DiagnosticRecord, PresetProfile } from './types';
import { THEME_TOKENS } from './themeTokens';
import { UI_COPY, Lang } from './i18n';
import { AgentMonitor } from './components/AgentMonitor';
import { ThemeSettings } from './components/ThemeSettings';
import { SmartAssistant } from './components/SmartAssistant';
import { DiagnosticHistory } from './components/DiagnosticHistory';
import { PipelineProgress } from './components/PipelineProgress';
import { ConfidenceChart } from './components/ConfidenceChart';
import { SummaryStats } from './components/SummaryStats';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const DEFAULT_MODEL = 'gemini-3-flash-preview';

export default function App() {
  const [defect, setDefect] = useState(() => localStorage.getItem('meta_draft_defect') || '');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [showSidebar, setShowSidebar] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lang, setLang] = useState<Lang>(() => {
    const migrated = localStorage.getItem('meta_lang_ar_default_v1');
    if (!migrated) {
      localStorage.setItem('meta_lang_ar_default_v1', '1');
      localStorage.setItem('meta_lang', 'ar');
      return 'ar';
    }
    return (localStorage.getItem('meta_lang') as Lang) || 'ar';
  });
  const [historyVersion, setHistoryVersion] = useState(0);
  const [confirmClearNotes, setConfirmClearNotes] = useState(false);
  const [notesSavedFlash, setNotesSavedFlash] = useState(false);

  useEffect(() => {
    const direction = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = direction;
    document.body.dir = direction;
    localStorage.setItem('meta_lang', lang);
  }, [lang]);

  // Settings state — always opens with gemini-3-flash-preview as the default model
  const [theme, setTheme] = useState<ThemeType>(
    () => (localStorage.getItem('meta_theme') as ThemeType) || 'dark-cyan'
  );
  const [config, setConfig] = useState<EngineConfig>(() => {
    try {
      const saved = localStorage.getItem('meta_config');
      const parsed = saved ? JSON.parse(saved) : null;
      return {
        model: DEFAULT_MODEL,
        temperature: typeof parsed?.temperature === 'number' ? parsed.temperature : 0.3,
        maxTokens: typeof parsed?.maxTokens === 'number' ? parsed.maxTokens : 2048,
        archeologistInstructions: parsed?.archeologistInstructions || '',
        telemetryInstructions: parsed?.telemetryInstructions || '',
        architectInstructions: parsed?.architectInstructions || '',
      };
    } catch {
      return {
        model: DEFAULT_MODEL,
        temperature: 0.3,
        maxTokens: 2048,
      };
    }
  });

  const [presets, setPresets] = useState<PresetProfile[]>(() => {
    try {
      const saved = localStorage.getItem('meta_presets');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleSavePreset = (name: string, currentConfig: EngineConfig) => {
    if (!name) return;
    const filtered = presets.filter((p) => p.name !== name);
    const newPresets = [...filtered, { name, config: currentConfig }];
    setPresets(newPresets);
    localStorage.setItem('meta_presets', JSON.stringify(newPresets));
  };

  const handleLoadPreset = (preset: PresetProfile) => {
    setConfig(preset.config);
  };

  const handleDeletePreset = (name: string) => {
    const next = presets.filter((p) => p.name !== name);
    setPresets(next);
    localStorage.setItem('meta_presets', JSON.stringify(next));
  };

  const [agents, setAgents] = useState<Record<AgentType, AgentState>>({
    archeologist: { status: 'idle', content: '' },
    telemetry: { status: 'idle', content: '' },
    architect: { status: 'idle', content: '' },
  });

  const [defectQueue, setDefectQueue] = useState<string[]>([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(0);
  const [currentBatchId, setCurrentBatchId] = useState<string | undefined>();
  const [retryCount, setRetryCount] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [currentRecordId, setCurrentRecordId] = useState<string | undefined>();
  const [activeTab, setActiveTab] = useState<'config' | 'history' | 'scratchpad'>('config');
  const [scratchpad, setScratchpad] = useState(() => localStorage.getItem('meta_scratchpad') || '');

  // Auto-save user inputs smartly with debounce
  useEffect(() => {
    const timeout = setTimeout(() => {
      localStorage.setItem('meta_draft_defect', defect);
      localStorage.setItem('meta_theme', theme);
      localStorage.setItem('meta_config', JSON.stringify(config));
      localStorage.setItem('meta_scratchpad', scratchpad);
    }, 500);
    return () => clearTimeout(timeout);
  }, [defect, theme, config, scratchpad]);

  // Count how many batch items are currently in the input textarea
  const draftQueueCount = useMemo(() => {
    if (!defect.trim()) return 0;
    return defect
      .trim()
      .split(/(?:\r?\n){2,}/)
      .filter((d) => d.trim().length > 0).length;
  }, [defect]);

  const processDefect = useCallback((text: string, currentConfig: EngineConfig, activeLang: Lang, attempt = 0) => {
    setIsProcessing(true);

    if (attempt === 0) {
      setError('');
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setCurrentRecordId(undefined);
      setRetryCount(0);
    } else {
      setRetryCount(attempt);
      setError(`${UI_COPY[activeLang].connectionLostRetry} (${attempt}/3)`);
    }

    setAgents({
      archeologist: { status: 'idle', content: '' },
      telemetry: { status: 'idle', content: '' },
      architect: { status: 'idle', content: '' },
    });

    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      wsRef.current.close(1000);
    }

    const { protocol, host } = window.location;
    const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${wsProtocol}//${host}/ws/diagnose`);
    wsRef.current = ws;

    ws.onopen = () => {
      if (attempt > 0) setError('');
      ws.send(
        JSON.stringify({
          type: 'diagnose_request',
          defect: text,
          config: currentConfig,
          lang: activeLang,
        })
      );
    };

    let isDone = false;

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'error') {
          setError(data.message);
          setIsProcessing(false);
          isDone = true;
          ws.close(1000);
          return;
        }

        if (data.type === 'done') {
          setIsProcessing(false);
          isDone = true;
          setRetryCount(0);
          ws.close(1000);
          return;
        }

        const agent = data.agent as AgentType;
        if (!agent) return;

        if (data.status === 'started') {
          setAgents((prev) => ({
            ...prev,
            [agent]: { ...prev[agent], status: 'running', startTime: Date.now() },
          }));
        } else if (data.status === 'completed') {
          setAgents((prev) => ({
            ...prev,
            [agent]: {
              ...prev[agent],
              status: 'completed',
              timeMs: data.timeMs,
              score: data.score,
            },
          }));
        } else if (data.type === 'chunk' && data.text) {
          setAgents((prev) => {
            const agentState = prev[agent];
            let ttftMs = agentState.ttftMs;
            if (agentState.startTime && !ttftMs) {
              ttftMs = Date.now() - agentState.startTime;
            }
            return {
              ...prev,
              [agent]: {
                ...agentState,
                content: agentState.content + data.text,
                ttftMs,
              },
            };
          });
        }
      } catch (e) {
        console.error('Error parsing websocket message', e);
      }
    };

    ws.onerror = () => {
      if (attempt >= 3) {
        setError(UI_COPY[activeLang].wsError);
        setIsProcessing(false);
      }
    };

    ws.onclose = (event) => {
      if (!isDone && event.code !== 1000 && attempt < 3) {
        const nextAttempt = attempt + 1;
        setTimeout(() => {
          processDefect(text, currentConfig, activeLang, nextAttempt);
        }, 2000);
      } else if (!isDone && event.code !== 1000) {
        setIsProcessing(false);
        setRetryCount(0);
      }
    };
  }, []);

  // Save to History on Completion
  useEffect(() => {
    if (agents.architect.status === 'completed' && !currentRecordId) {
      const newId = Date.now().toString();
      setCurrentRecordId(newId);

      const currentDefectText = defectQueue.length > 0 ? defectQueue[currentQueueIndex] : defect;

      const record: DiagnosticRecord = {
        id: newId,
        timestamp: Date.now(),
        defect: currentDefectText,
        archeologist: agents.archeologist.content,
        telemetry: agents.telemetry.content,
        architect: agents.architect.content,
        modelUsed: config.model,
        batchId: defectQueue.length > 1 ? currentBatchId : undefined,
        batchIndex: defectQueue.length > 1 ? currentQueueIndex : undefined,
        batchTotal: defectQueue.length > 1 ? defectQueue.length : undefined,
      };

      try {
        const existing = JSON.parse(localStorage.getItem('meta_repair_history') || '[]');
        localStorage.setItem('meta_repair_history', JSON.stringify([record, ...existing]));
        setHistoryVersion((v) => v + 1);
      } catch (e) {
        console.error('Save history failed:', e);
      }

      if (defectQueue.length > 0 && currentQueueIndex < defectQueue.length - 1) {
        const nextIndex = currentQueueIndex + 1;
        setCurrentQueueIndex(nextIndex);
        setTimeout(() => {
          processDefect(defectQueue[nextIndex], config, lang);
        }, 2000);
      } else if (defectQueue.length > 1 && currentQueueIndex === defectQueue.length - 1) {
        setActiveTab('history');
      }
    }
  }, [
    agents.architect.status,
    currentRecordId,
    config,
    lang,
    defect,
    agents,
    currentQueueIndex,
    defectQueue,
    processDefect,
    currentBatchId,
  ]);

  // Cleanup WebSocket and SpeechSynthesis on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      window.speechSynthesis.cancel();
    };
  }, []);

  const handleStartDiagnostic = useCallback(() => {
    if (!defect.trim() || isProcessing) return;

    const queue = defect
      .trim()
      .split(/(?:\r?\n){2,}/)
      .filter((d) => d.trim().length > 0);

    setDefectQueue(queue);
    setCurrentQueueIndex(0);

    if (queue.length > 1) {
      setCurrentBatchId(`batch_${Date.now()}`);
    } else {
      setCurrentBatchId(undefined);
    }

    processDefect(queue[0], config, lang);
  }, [defect, isProcessing, config, lang, processDefect]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleStartDiagnostic();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        localStorage.setItem('meta_scratchpad', scratchpad);
        localStorage.setItem('meta_draft_defect', defect);
        setNotesSavedFlash(true);
        setTimeout(() => setNotesSavedFlash(false), 1600);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [scratchpad, defect, handleStartDiagnostic]);

  const handleExport = () => {
    const c = UI_COPY[lang];
    const content = `# ${c.exportHeading}\n\n## ${c.exportSymptom}\n${defect}\n\n## ${c.exportArch}\n${agents.archeologist.content}\n\n## ${c.exportTel}\n${agents.telemetry.content}\n\n## ${c.exportPatch}\n${agents.architect.content}`;
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repair_report_${new Date().getTime()}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleReadAloud = () => {
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const textToRead = agents.architect.content
      .replace(/#+\s*/g, '')
      .replace(/(\*\*|\*|__|_|`+)/g, '')
      .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1');

    if (!textToRead) return;

    const utterance = new SpeechSynthesisUtterance(textToRead);
    utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  const handleReset = () => {
    setDefect('');
    setDefectQueue([]);
    setCurrentQueueIndex(0);
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setCurrentRecordId(undefined);
    setAgents({
      archeologist: { status: 'idle', content: '' },
      telemetry: { status: 'idle', content: '' },
      architect: { status: 'idle', content: '' },
    });
    setError('');
  };

  const handleLoadRecord = (record: DiagnosticRecord) => {
    setDefect(record.defect);
    setDefectQueue([]);
    setCurrentQueueIndex(0);
    setCurrentRecordId(record.id);
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setAgents({
      archeologist: { status: 'completed', content: record.archeologist },
      telemetry: { status: 'completed', content: record.telemetry },
      architect: { status: 'completed', content: record.architect },
    });
    setConfig((prev) => ({
      ...prev,
      model: (record.modelUsed || DEFAULT_MODEL).replace(/^models\//, ''),
    }));
  };

  const handleScrollToStage = (stage: AgentType) => {
    const el = document.getElementById(`agent-window-${stage}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const t = THEME_TOKENS[theme];
  const copy = UI_COPY[lang];
  const isCompleted = agents.architect.status === 'completed';
  const hasAnyOutput = agents.archeologist.status !== 'idle' || isCompleted || isProcessing;

  const isRtl = lang === 'ar';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className={`min-h-screen transition-colors duration-200 ${t.pageBg}`}>
      {/* Top Workspace Bar */}
      <header className={`sticky top-0 z-20 border-b transition-colors ${t.headerBg}`}>
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Title */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <div
              className={`w-8 h-8 border flex items-center justify-center shrink-0 ${
                t.isTerminal ? 'rounded-none' : 'rounded-lg'
              } ${t.accentSoft}`}
            >
              <Cpu className="w-4 h-4" />
            </div>
            <h1
              className={`font-semibold text-base tracking-tight whitespace-nowrap ${
                t.isTerminal ? 'font-mono tracking-widest uppercase' : ''
              } ${t.textPrimary}`}
            >
              {t.isTerminal ? copy.terminalTitle : copy.brandTitle}
            </h1>
          </div>

          {/* Zone 2: Active Engine Model Readout (unboxed clean metadata) */}
          <div className={`hidden md:flex items-center gap-2 text-xs truncate ${t.textMuted}`}>
            <span>{copy.activeModel}:</span>
            <span dir="ltr" className={`font-mono font-medium ${t.accentText}`}>
              {config.model.replace(/^models\//, '')}
            </span>
          </div>

          {/* Zone 3: Workspace Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton appTheme={theme} lang={lang} />

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
              className={`h-9 px-3 border flex items-center gap-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{lang === 'en' ? 'العربية' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSidebar((v) => !v)}
              title={showSidebar ? copy.toggleSidebarHide : copy.toggleSidebarShow}
              className={`h-9 px-3 border flex items-center gap-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
            >
              {showSidebar ? (
                <PanelLeftClose className="w-3.5 h-3.5 rtl:-scale-x-100" />
              ) : (
                <PanelLeftOpen className="w-3.5 h-3.5 rtl:-scale-x-100" />
              )}
              <span className="hidden sm:inline">
                {showSidebar ? copy.toggleSidebarHide : copy.toggleSidebarShow}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workstation Viewport */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Rail */}
        {showSidebar && (
          <aside className="lg:col-span-4 xl:col-span-4 space-y-5 lg:sticky lg:top-20 flex flex-col">
            {/* Symptom Input Window */}
            <section
              aria-label={copy.symptomTitle}
              className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}
            >
              <div
                className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      t.isTerminal ? 'text-green-400' : t.isLight ? 'text-amber-600' : 'text-amber-400'
                    }`}
                  />
                  <h2 className={`text-xs font-semibold tracking-wide truncate ${t.textPrimary}`}>
                    {copy.symptomTitle}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {draftQueueCount > 1 && (
                    <span className={`text-[11px] font-mono tabular-nums ${t.accentText}`}>
                      {draftQueueCount} {copy.itemsQueued}
                    </span>
                  )}
                  {defect.length > 0 && !isProcessing && (
                    <button
                      type="button"
                      onClick={() => setDefect('')}
                      title={copy.clearNotes}
                      aria-label={copy.clearNotes}
                      className={`p-1 ${t.btnRadius} ${t.ghostBtn} transition-colors cursor-pointer`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 space-y-3.5">
                <textarea
                  value={defect}
                  onChange={(e) => setDefect(e.target.value)}
                  className={`w-full h-36 p-3.5 text-sm leading-relaxed border resize-none transition-all outline-none ${t.innerRadius} ${t.inputBg}`}
                  placeholder={copy.symptomPlaceholder}
                  disabled={isProcessing}
                />

                {defectQueue.length > 1 && (
                  <div
                    className={`px-3 py-2 border text-xs font-mono tabular-nums flex items-center justify-between gap-2 ${t.innerRadius} ${t.windowSubSurface} ${t.accentText}`}
                  >
                    <span className="flex items-center gap-2">
                      <ListTodo className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {copy.queueProgress}{' '}
                        {isProcessing || agents.architect.status === 'completed'
                          ? currentQueueIndex + 1
                          : 0}{' '}
                        {copy.of} {defectQueue.length}
                      </span>
                    </span>
                  </div>
                )}

                {/* Primary Run CTA Button */}
                <button
                  type="button"
                  onClick={handleStartDiagnostic}
                  disabled={isProcessing || !defect.trim()}
                  className={`w-full h-11 px-4 text-sm font-semibold flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
                >
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    {isProcessing ? (
                      <>
                        <Activity className="w-4 h-4 animate-pulse" />
                        <span>
                          {retryCount > 0
                            ? `${copy.reconnecting} (${retryCount}/3)`
                            : copy.runningDiagnostics}
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>{copy.startDiagnostic}</span>
                      </>
                    )}
                  </span>
                  {!isProcessing && (
                    <kbd dir="ltr" className="text-[11px] font-mono opacity-75 hidden sm:inline whitespace-nowrap">
                      {copy.shortcutRun}
                    </kbd>
                  )}
                </button>

                {error && (
                  <div
                    role="alert"
                    className={`p-3 border text-xs leading-relaxed flex items-start gap-2 ${t.innerRadius} ${
                      t.isTerminal
                        ? 'bg-black text-red-400 border-red-500'
                        : t.isLight
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p>{error}</p>
                  </div>
                )}

                {/* Post-run Utility Action Bar */}
                {(isCompleted || (agents.archeologist.status !== 'idle' && !isProcessing)) && (
                  <div className={`pt-3 border-t grid grid-cols-3 gap-2 ${t.border}`}>
                    <button
                      type="button"
                      onClick={handleReset}
                      className={`h-9 px-2.5 text-xs font-medium border flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
                    >
                      <RefreshCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>{copy.reset}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleReadAloud}
                      disabled={!isCompleted}
                      className={`h-9 px-2.5 text-xs font-medium border flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
                    >
                      {isSpeaking ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5 shrink-0" />
                          <span>{copy.stop}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{copy.listen}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleExport}
                      disabled={!isCompleted}
                      className={`h-9 px-2.5 text-xs font-medium border flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${
                        t.isTerminal
                          ? 'bg-green-500 text-black border-green-500 hover:bg-green-400'
                          : t.accentSoft
                      } hover:brightness-110 ${t.accentRing}`}
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{copy.exportMd}</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Segmented Tab Bar: Config / Memory / Notes */}
            <div className="flex flex-col gap-3">
              <div
                role="tablist"
                aria-label="Workspace panels"
                className={`grid grid-cols-3 gap-1 p-1 ${t.radius} ${t.tabContainer}`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'config'}
                  onClick={() => setActiveTab('config')}
                  className={`h-9 px-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
                    activeTab === 'config' ? t.tabActive : t.tabInactive
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.tabConfig}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'history'}
                  onClick={() => setActiveTab('history')}
                  className={`h-9 px-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
                    activeTab === 'history' ? t.tabActive : t.tabInactive
                  }`}
                >
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.tabMemory}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'scratchpad'}
                  onClick={() => setActiveTab('scratchpad')}
                  className={`h-9 px-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
                    activeTab === 'scratchpad' ? t.tabActive : t.tabInactive
                  }`}
                >
                  <StickyNote className="w-3.5 h-3.5 shrink-0" />
                  <span>{copy.tabScratchpad}</span>
                </button>
              </div>

              {/* Active Sidebar Tab Window */}
              {activeTab === 'config' && (
                <ThemeSettings
                  currentTheme={theme}
                  onThemeChange={setTheme}
                  config={config}
                  onConfigChange={setConfig}
                  presets={presets}
                  onSavePreset={handleSavePreset}
                  onLoadPreset={handleLoadPreset}
                  onDeletePreset={handleDeletePreset}
                  lang={lang}
                  onLangChange={setLang}
                />
              )}

              {activeTab === 'history' && (
                <DiagnosticHistory
                  appTheme={theme}
                  lang={lang}
                  currentRecordId={currentRecordId}
                  onSelectRecord={handleLoadRecord}
                  historyVersion={historyVersion}
                  onHistoryChanged={() => setHistoryVersion((v) => v + 1)}
                />
              )}

              {activeTab === 'scratchpad' && (
                <section
                  aria-label={copy.tabScratchpad}
                  className={`border ${t.windowSurface} ${t.radius} overflow-hidden flex flex-col h-[380px] transition-colors`}
                >
                  <div
                    className={`px-4 py-2.5 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}
                  >
                    <div className="flex items-center gap-2">
                      <StickyNote className={`w-3.5 h-3.5 ${t.accentText}`} />
                      <h3 className={`text-xs font-semibold ${t.textPrimary}`}>
                        {copy.tabScratchpad}
                      </h3>
                      {notesSavedFlash && (
                        <span className={`text-[11px] font-mono ${t.accentText}`}>
                          · {copy.saved}
                        </span>
                      )}
                    </div>

                    {scratchpad.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!confirmClearNotes) {
                            setConfirmClearNotes(true);
                            setTimeout(() => setConfirmClearNotes(false), 3000);
                            return;
                          }
                          setScratchpad('');
                          setConfirmClearNotes(false);
                        }}
                        className={`h-7 px-2.5 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${t.btnRadius} ${
                          confirmClearNotes
                            ? 'bg-rose-600 text-white hover:bg-rose-500'
                            : t.dangerGhostBtn
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{confirmClearNotes ? copy.confirmClear : copy.clearNotes}</span>
                      </button>
                    )}
                  </div>
                  <textarea
                    value={scratchpad}
                    onChange={(e) => setScratchpad(e.target.value)}
                    className={`flex-1 w-full p-4 text-sm leading-relaxed resize-none outline-none bg-transparent ${t.textPrimary} placeholder:opacity-50`}
                    placeholder={copy.scratchpadPlaceholder}
                  />
                </section>
              )}
            </div>
          </aside>
        )}

        {/* Right Diagnostic Output Viewport */}
        <div
          className={`${showSidebar ? 'lg:col-span-8' : 'lg:col-span-12'} flex flex-col gap-5 min-w-0`}
          ref={scrollRef}
        >
          {/* Unified Telemetry Summary Bar */}
          <SummaryStats
            appTheme={theme}
            lang={lang}
            agents={agents}
            historyVersion={historyVersion}
            sessionTimeMs={
              (agents.archeologist.timeMs || 0) +
              (agents.telemetry.timeMs || 0) +
              (agents.architect.timeMs || 0)
            }
            sessionTokens={Math.floor(
              (agents.archeologist.content.length +
                agents.telemetry.content.length +
                agents.architect.content.length) /
                4
            )}
          />

          {/* Interactive Pipeline Progress Bar */}
          {hasAnyOutput && (
            <PipelineProgress
              appTheme={theme}
              lang={lang}
              agents={agents}
              onSelectStage={handleScrollToStage}
            />
          )}

          {/* Live Confidence Telemetry Chart */}
          {hasAnyOutput && (
            <ConfidenceChart
              appTheme={theme}
              lang={lang}
              agents={agents}
              isProcessing={isProcessing}
            />
          )}

          {/* Agent 1 Window: The Archeologist */}
          <AgentMonitor
            id="agent-window-archeologist"
            title={copy.archTitle}
            role={copy.archRole}
            icon={<Search className="w-4 h-4" />}
            state={agents.archeologist}
            colorTheme="emerald"
            appTheme={theme}
            lang={lang}
          />

          {/* Agent 2 Window: Telemetry Sentinel */}
          <AgentMonitor
            id="agent-window-telemetry"
            title={copy.telTitle}
            role={copy.telRole}
            icon={<Activity className="w-4 h-4" />}
            state={agents.telemetry}
            colorTheme="rose"
            appTheme={theme}
            lang={lang}
          />

          {/* Agent 3 Window: Patch Architect */}
          <AgentMonitor
            id="agent-window-architect"
            title={copy.patchTitle}
            role={copy.patchRole}
            icon={<Wrench className="w-4 h-4" />}
            state={agents.architect}
            colorTheme="blue"
            appTheme={theme}
            lang={lang}
          />

          {/* Follow-up Smart Assistant Window */}
          {isCompleted && (
            <SmartAssistant
              appTheme={theme}
              lang={lang}
              contextDefect={defect}
              agents={agents}
              activeModel={config.model}
            />
          )}
        </div>
      </main>

      <OfflineIndicator appTheme={theme} lang={lang} />
    </div>
  );
}
