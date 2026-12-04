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
  Square,
  Maximize2,
  Minimize2,
  ArrowDown,
  User,
  MessageSquare,
  Check,
  ChevronsUp,
  ChevronsDown,
} from 'lucide-react';
import {
  AgentState,
  AgentType,
  ThemeType,
  ResolvedThemeType,
  EngineConfig,
  DiagnosticRecord,
  PresetProfile,
  ChatMessage,
} from './types';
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
import kernelAppIcon from './assets/images/kernel_app_icon_1796370158497.jpg';

const DEFAULT_MODEL = 'gemini-3-flash-preview';

function loadInitialUiState() {
  try {
    const raw = localStorage.getItem('meta_ui_state');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function loadInitialAgents(): Record<AgentType, AgentState> {
  try {
    const raw = localStorage.getItem('meta_active_agents');
    if (!raw) {
      return {
        archeologist: { status: 'idle', content: '' },
        telemetry: { status: 'idle', content: '' },
        architect: { status: 'idle', content: '' },
      };
    }
    const parsed = JSON.parse(raw);
    const normalize = (a: any): AgentState => {
      const content = typeof a?.content === 'string' ? a.content : '';
      const rawStatus = a?.status;
      const status: AgentState['status'] =
        rawStatus === 'completed'
          ? 'completed'
          : rawStatus === 'running'
          ? content.trim()
            ? 'completed'
            : 'idle'
          : 'idle';
      return {
        status,
        content,
        timeMs: typeof a?.timeMs === 'number' ? a.timeMs : undefined,
        ttftMs: typeof a?.ttftMs === 'number' ? a.ttftMs : undefined,
        score: typeof a?.score === 'number' ? a.score : undefined,
      };
    };
    return {
      archeologist: normalize(parsed.archeologist),
      telemetry: normalize(parsed.telemetry),
      architect: normalize(parsed.architect),
    };
  } catch {
    return {
      archeologist: { status: 'idle', content: '' },
      telemetry: { status: 'idle', content: '' },
      architect: { status: 'idle', content: '' },
    };
  }
}

function loadInitialAssistantMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem('meta_assistant_messages');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m) =>
          m &&
          typeof m.id === 'string' &&
          typeof m.text === 'string' &&
          (m.role === 'user' || m.text.trim().length > 0)
      )
      .map((m) => ({ ...m, streaming: false }));
  } catch {
    return [];
  }
}

export default function App() {
  const initialUi = useMemo(loadInitialUiState, []);
  const [defect, setDefect] = useState(() => localStorage.getItem('meta_draft_defect') || '');
  const [submittedDefect, setSubmittedDefect] = useState(
    () => localStorage.getItem('meta_submitted_defect') || ''
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [showSidebar, setShowSidebar] = useState<boolean>(
    typeof initialUi.showSidebar === 'boolean' ? initialUi.showSidebar : true
  );
  const [zenMode, setZenMode] = useState<boolean>(Boolean(initialUi.zenMode));
  const [zenComposerMode, setZenComposerMode] = useState<'diagnose' | 'chat'>(
    initialUi.zenComposerMode === 'chat' ? 'chat' : 'diagnose'
  );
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

  // Inline confirmation states (prevent accidental clicks)
  const [confirmLangSwitch, setConfirmLangSwitch] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearDefect, setConfirmClearDefect] = useState(false);
  const [confirmClearNotes, setConfirmClearNotes] = useState(false);
  const [notesSavedFlash, setNotesSavedFlash] = useState(false);

  // Collapse/Expand all agent windows signal
  const [collapseSignal, setCollapseSignal] = useState<{ collapsed: boolean; seq: number }>({
    collapsed: false,
    seq: 0,
  });

  // Lifted SmartAssistant state (persisted across reloads)
  const [assistantMessages, setAssistantMessages] = useState<ChatMessage[]>(
    loadInitialAssistantMessages
  );
  const [showAssistantDrawer, setShowAssistantDrawer] = useState<boolean>(
    Boolean(initialUi.showAssistantDrawer)
  );
  const [brandIconError, setBrandIconError] = useState(false);
  const [externalAssistantPrompt, setExternalAssistantPrompt] = useState<{
    text: string;
    seq: number;
  } | null>(null);

  useEffect(() => {
    const direction = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    document.documentElement.dir = direction;
    document.body.dir = direction;
    localStorage.setItem('meta_lang', lang);
  }, [lang]);

  // Auto-dismiss inline confirmations after 4 seconds
  useEffect(() => {
    if (!confirmLangSwitch) return;
    const timer = window.setTimeout(() => setConfirmLangSwitch(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmLangSwitch]);

  useEffect(() => {
    if (!confirmReset) return;
    const timer = window.setTimeout(() => setConfirmReset(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmReset]);

  useEffect(() => {
    if (!confirmClearDefect) return;
    const timer = window.setTimeout(() => setConfirmClearDefect(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirmClearDefect]);

  useEffect(() => {
    if (!confirmClearNotes) return;
    const timer = window.setTimeout(() => setConfirmClearNotes(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmClearNotes]);

  useEffect(() => {
    if (!notesSavedFlash) return;
    const timer = window.setTimeout(() => setNotesSavedFlash(false), 1800);
    return () => window.clearTimeout(timer);
  }, [notesSavedFlash]);

  // Settings state — defaults to device system theme & gemini-3-flash-preview
  const [theme, setTheme] = useState<ThemeType>(() => {
    const migrated = localStorage.getItem('meta_theme_system_default_v1');
    if (!migrated) {
      localStorage.setItem('meta_theme_system_default_v1', '1');
      localStorage.setItem('meta_theme', 'system');
      return 'system';
    }
    return (localStorage.getItem('meta_theme') as ThemeType) || 'system';
  });

  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemPrefersDark(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [config, setConfig] = useState<EngineConfig>(() => {
    try {
      const saved = localStorage.getItem('meta_config');
      const parsed = saved ? JSON.parse(saved) : null;
      return {
        model: parsed?.model ? String(parsed.model).replace(/^models\//, '') : DEFAULT_MODEL,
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

  const [userApiKey, setUserApiKey] = useState(() => {
    const raw = (localStorage.getItem('meta_user_api_key') || '').trim();
    if (raw && !/^[\x21-\x7E]+$/.test(raw)) {
      localStorage.removeItem('meta_user_api_key');
      return '';
    }
    return raw;
  });

  const userApiKeyRef = useRef(userApiKey);
  userApiKeyRef.current = userApiKey;

  const [assistantWebSearch, setAssistantWebSearch] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('meta_assistant_settings');
      if (!raw) return true;
      const parsed = JSON.parse(raw);
      return typeof parsed.enableWebSearch === 'boolean' ? parsed.enableWebSearch : true;
    } catch {
      return true;
    }
  });
  const assistantWebSearchRef = useRef(assistantWebSearch);
  assistantWebSearchRef.current = assistantWebSearch;

  useEffect(() => {
    const trimmed = userApiKey.trim();
    if (!trimmed) {
      localStorage.removeItem('meta_user_api_key');
    } else if (/^[\x21-\x7E]+$/.test(trimmed)) {
      localStorage.setItem('meta_user_api_key', trimmed);
    }
  }, [userApiKey]);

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

  const [agents, setAgents] = useState<Record<AgentType, AgentState>>(loadInitialAgents);

  const [defectQueue, setDefectQueue] = useState<string[]>([]);
  const [currentQueueIndex, setCurrentQueueIndex] = useState(0);
  const [currentBatchId, setCurrentBatchId] = useState<string | undefined>();
  const [batchMode, setBatchMode] = useState<boolean>(Boolean(initialUi.batchMode));
  const [retryCount, setRetryCount] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const zenBottomRef = useRef<HTMLDivElement>(null);
  const zenDiagScrollRef = useRef<HTMLDivElement>(null);
  const zenDiagContentRef = useRef<HTMLDivElement>(null);
  const zenDiagPinnedRef = useRef(true);
  const zenProgrammaticScrollRef = useRef(false);
  const zenLastScrollTopRef = useRef(0);
  const zenTargetScrollTopRef = useRef(0);
  const zenTouchStartYRef = useRef<number | null>(null);
  const pageFollowPinnedRef = useRef(true);
  const pageLastScrollYRef = useRef(0);
  const [zenShowFollowBtn, setZenShowFollowBtn] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const activeRunIdRef = useRef(0);
  const savedRunIdRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const batchTimerRef = useRef<number | null>(null);

  const [currentRecordId, setCurrentRecordId] = useState<string | undefined>(
    typeof initialUi.currentRecordId === 'string' ? initialUi.currentRecordId : undefined
  );
  const [activeTab, setActiveTab] = useState<'config' | 'history' | 'scratchpad'>(
    initialUi.activeTab === 'history' || initialUi.activeTab === 'scratchpad'
      ? initialUi.activeTab
      : 'config'
  );
  const [scratchpad, setScratchpad] = useState(() => localStorage.getItem('meta_scratchpad') || '');

  // Immediate zero-loss persistence for drafts, messages, reports, and UI mode
  useEffect(() => {
    try {
      localStorage.setItem('meta_draft_defect', defect);
    } catch {
      // Ignore storage quota errors
    }
  }, [defect]);

  useEffect(() => {
    try {
      localStorage.setItem('meta_submitted_defect', submittedDefect);
    } catch {
      // Ignore storage quota errors
    }
  }, [submittedDefect]);

  useEffect(() => {
    try {
      localStorage.setItem('meta_scratchpad', scratchpad);
    } catch {
      // Ignore storage quota errors
    }
  }, [scratchpad]);

  useEffect(() => {
    try {
      localStorage.setItem('meta_theme', theme);
      localStorage.setItem('meta_config', JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [theme, config]);

  useEffect(() => {
    try {
      localStorage.setItem('meta_active_agents', JSON.stringify(agents));
    } catch {
      // Ignore storage quota errors
    }
  }, [agents]);

  useEffect(() => {
    try {
      const sanitized = assistantMessages.map((m) =>
        m.streaming ? { ...m, streaming: false } : m
      );
      localStorage.setItem('meta_assistant_messages', JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota errors
    }
  }, [assistantMessages]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'meta_ui_state',
        JSON.stringify({
          zenMode,
          zenComposerMode,
          showAssistantDrawer,
          showSidebar,
          batchMode,
          activeTab,
          currentRecordId,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [zenMode, zenComposerMode, showAssistantDrawer, showSidebar, batchMode, activeTab, currentRecordId]);

  const flushSnapshotRef = useRef<() => void>(() => {});
  flushSnapshotRef.current = () => {
    try {
      localStorage.setItem('meta_draft_defect', defect);
      localStorage.setItem('meta_submitted_defect', submittedDefect);
      localStorage.setItem('meta_scratchpad', scratchpad);
      localStorage.setItem('meta_theme', theme);
      localStorage.setItem('meta_config', JSON.stringify(config));
      localStorage.setItem('meta_active_agents', JSON.stringify(agents));
      localStorage.setItem(
        'meta_assistant_messages',
        JSON.stringify(assistantMessages.map((m) => (m.streaming ? { ...m, streaming: false } : m)))
      );
      localStorage.setItem(
        'meta_ui_state',
        JSON.stringify({
          zenMode,
          zenComposerMode,
          showAssistantDrawer,
          showSidebar,
          batchMode,
          activeTab,
          currentRecordId,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  useEffect(() => {
    const onHide = () => flushSnapshotRef.current();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSnapshotRef.current();
    };
    window.addEventListener('beforeunload', onHide);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onHide);
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Count how many batch items are currently in the input textarea (only when batch mode is explicitly enabled)
  const draftQueueCount = useMemo(() => {
    if (!batchMode || !defect.trim()) return 0;
    return defect
      .trim()
      .split(/(?:\r?\n){2,}/)
      .filter((d) => d.trim().length > 0).length;
  }, [defect, batchMode]);

  const clearPendingTimers = useCallback(() => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (batchTimerRef.current !== null) {
      window.clearTimeout(batchTimerRef.current);
      batchTimerRef.current = null;
    }
  }, []);

  const processDefect = useCallback(
    (text: string, currentConfig: EngineConfig, activeLang: Lang, attempt = 0) => {
      clearPendingTimers();

      const runId = attempt === 0 ? ++activeRunIdRef.current : activeRunIdRef.current;
      setIsProcessing(true);

      if (attempt === 0) {
        savedRunIdRef.current = null;
        setSubmittedDefect(text);
        setError('');
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
        setCurrentRecordId(undefined);
        setRetryCount(0);
        setAssistantMessages([]);
        setZenComposerMode('diagnose');
        setConfirmReset(false);
      } else {
        setRetryCount(attempt);
        setError(`${UI_COPY[activeLang].connectionLostRetry} (${attempt}/3)`);
      }

      setAgents({
        archeologist: { status: 'idle', content: '' },
        telemetry: { status: 'idle', content: '' },
        architect: { status: 'idle', content: '' },
      });

      if (wsRef.current) {
        const prevWs = wsRef.current;
        wsRef.current = null;
        if (
          prevWs.readyState === WebSocket.OPEN ||
          prevWs.readyState === WebSocket.CONNECTING
        ) {
          prevWs.close(1000);
        }
      }

      const { protocol, host } = window.location;
      const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${wsProtocol}//${host}/ws/diagnose`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (runId !== activeRunIdRef.current) {
          ws.close(1000);
          return;
        }
        if (attempt > 0) setError('');
        const storedKey = (localStorage.getItem('meta_user_api_key') || userApiKeyRef.current || '').trim();
        const safeCustomKey = /^[\x21-\x7E]+$/.test(storedKey) ? storedKey : undefined;
        ws.send(
          JSON.stringify({
            type: 'diagnose_request',
            defect: text,
            config: currentConfig,
            lang: activeLang,
            customApiKey: safeCustomKey,
            enableWebSearch: assistantWebSearchRef.current,
          })
        );
      };

      let isDone = false;
      let architectCompleted = false;

      ws.onmessage = (event) => {
        if (runId !== activeRunIdRef.current) return;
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
            if (pageFollowPinnedRef.current && !zenModeRef.current) {
              window.requestAnimationFrame(() => {
                const agentEl = document.getElementById(`agent-window-${agent}`);
                if (agentEl) {
                  agentEl.scrollIntoView({ behavior: 'auto', block: 'nearest' });
                }
              });
            }
          } else if (data.status === 'completed') {
            if (agent === 'architect') {
              architectCompleted = true;
            }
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
        if (runId !== activeRunIdRef.current) return;
        if (attempt >= 3) {
          setError(UI_COPY[activeLang].wsError);
          setIsProcessing(false);
        }
      };

      ws.onclose = (event) => {
        if (runId !== activeRunIdRef.current) return;

        // If all 3 agents already completed, never discard results or retry
        if (isDone || architectCompleted || event.code === 1000) {
          setIsProcessing(false);
          setRetryCount(0);
          return;
        }

        if (attempt < 3) {
          const nextAttempt = attempt + 1;
          retryTimerRef.current = window.setTimeout(() => {
            if (runId !== activeRunIdRef.current) return;
            processDefect(text, currentConfig, activeLang, nextAttempt);
          }, 2000);
        } else {
          setIsProcessing(false);
          setRetryCount(0);
        }
      };
    },
    [clearPendingTimers]
  );

  // Save to History on Completion (guarded synchronously by savedRunIdRef so it fires at most once per run)
  useEffect(() => {
    const currentRunId = activeRunIdRef.current;
    if (
      agents.architect.status === 'completed' &&
      !currentRecordId &&
      currentRunId > 0 &&
      savedRunIdRef.current !== currentRunId
    ) {
      savedRunIdRef.current = currentRunId;
      const newId = Date.now().toString();
      setCurrentRecordId(newId);

      const currentDefectText =
        defectQueue.length > 0
          ? defectQueue[currentQueueIndex]
          : submittedDefect || defect;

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

      if (defectQueue.length > 1 && currentQueueIndex < defectQueue.length - 1) {
        const nextIndex = currentQueueIndex + 1;
        setCurrentQueueIndex(nextIndex);
        batchTimerRef.current = window.setTimeout(() => {
          if (activeRunIdRef.current !== currentRunId) return;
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
    submittedDefect,
    agents,
    currentQueueIndex,
    defectQueue,
    processDefect,
    currentBatchId,
  ]);

  // Cleanup WebSocket, timers, and SpeechSynthesis on unmount
  useEffect(() => {
    return () => {
      activeRunIdRef.current += 1;
      clearPendingTimers();
      if (wsRef.current) {
        wsRef.current.close(1000);
      }
      window.speechSynthesis.cancel();
    };
  }, [clearPendingTimers]);

  const handleStopDiagnostic = useCallback(() => {
    activeRunIdRef.current += 1;
    clearPendingTimers();
    if (wsRef.current) {
      const activeWs = wsRef.current;
      wsRef.current = null;
      activeWs.close(1000);
    }
    setIsProcessing(false);
    setRetryCount(0);
  }, [clearPendingTimers]);

  const handleStartDiagnostic = useCallback(() => {
    if (!defect.trim() || isProcessing) return;

    const queue = batchMode
      ? defect
          .trim()
          .split(/(?:\r?\n){2,}/)
          .filter((d) => d.trim().length > 0)
      : [defect.trim()];

    // Clear the composer immediately on submit while keeping submittedDefect displayed
    setDefect('');
    localStorage.removeItem('meta_draft_defect');
    setSubmittedDefect(queue[0]);

    setDefectQueue(queue);
    setCurrentQueueIndex(0);

    if (queue.length > 1) {
      setCurrentBatchId(`batch_${Date.now()}`);
    } else {
      setCurrentBatchId(undefined);
    }

    zenDiagPinnedRef.current = true;
    setZenShowFollowBtn(false);
    pageFollowPinnedRef.current = true;

    if (!zenMode) {
      const pipelineEl = document.getElementById('pipeline-progress-section');
      if (pipelineEl) {
        pipelineEl.scrollIntoView({ behavior: 'auto', block: 'nearest' });
      }
    }

    processDefect(queue[0], config, lang);
  }, [defect, isProcessing, batchMode, config, lang, processDefect, zenMode]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && zenMode) {
        setZenMode(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleStartDiagnostic();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        localStorage.setItem('meta_scratchpad', scratchpad);
        localStorage.setItem('meta_draft_defect', defect);
        setNotesSavedFlash(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [scratchpad, defect, handleStartDiagnostic, zenMode]);

  const handleExport = () => {
    const c = UI_COPY[lang];
    const exportDefect =
      defectQueue.length > 0
        ? defectQueue[currentQueueIndex] || submittedDefect || defect
        : submittedDefect || defect;
    const content = `# ${c.exportHeading}\n\n## ${c.exportSymptom}\n${exportDefect}\n\n## ${c.exportArch}\n${agents.archeologist.content}\n\n## ${c.exportTel}\n${agents.telemetry.content}\n\n## ${c.exportPatch}\n${agents.architect.content}`;
    const blob = new Blob(['\uFEFF' + content], { type: 'text/markdown;charset=utf-8;' });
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
    activeRunIdRef.current += 1;
    savedRunIdRef.current = null;
    clearPendingTimers();
    if (wsRef.current) {
      const activeWs = wsRef.current;
      wsRef.current = null;
      activeWs.close(1000);
    }
    setIsProcessing(false);
    setRetryCount(0);
    setDefect('');
    setSubmittedDefect('');
    setDefectQueue([]);
    setCurrentQueueIndex(0);
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setCurrentRecordId(undefined);
    setAssistantMessages([]);
    setZenComposerMode('diagnose');
    setConfirmReset(false);
    setAgents({
      archeologist: { status: 'idle', content: '' },
      telemetry: { status: 'idle', content: '' },
      architect: { status: 'idle', content: '' },
    });
    setError('');
    localStorage.removeItem('meta_draft_defect');
    localStorage.removeItem('meta_submitted_defect');
    localStorage.removeItem('meta_active_agents');
    localStorage.removeItem('meta_assistant_messages');
  };

  const handleLoadRecord = (record: DiagnosticRecord) => {
    activeRunIdRef.current += 1;
    savedRunIdRef.current = null;
    clearPendingTimers();
    if (wsRef.current) {
      const activeWs = wsRef.current;
      wsRef.current = null;
      activeWs.close(1000);
    }
    setIsProcessing(false);
    setRetryCount(0);
    setDefect('');
    setSubmittedDefect(record.defect);
    setDefectQueue([]);
    setCurrentQueueIndex(0);
    setCurrentRecordId(record.id);
    setAssistantMessages([]);
    setZenComposerMode('diagnose');
    setConfirmReset(false);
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

  const handleScrollToZenBottom = () => {
    const container = zenDiagScrollRef.current;
    if (container) {
      zenDiagPinnedRef.current = true;
      setZenShowFollowBtn(false);
      zenProgrammaticScrollRef.current = true;
      container.scrollTop = container.scrollHeight;
      zenLastScrollTopRef.current = container.scrollTop;
      window.requestAnimationFrame(() => {
        zenProgrammaticScrollRef.current = false;
      });
      return;
    }
    zenBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  };

  const zenModeRef = useRef(zenMode);
  zenModeRef.current = zenMode;

  const snapZenToActiveTail = useCallback(() => {
    const container = zenDiagScrollRef.current;
    if (!container) return;

    const activeAgent: AgentType | null =
      agents.architect.status === 'running'
        ? 'architect'
        : agents.telemetry.status === 'running'
        ? 'telemetry'
        : agents.archeologist.status === 'running'
        ? 'archeologist'
        : null;

    const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
    let desired = maxScroll;

    if (activeAgent) {
      const el = document.getElementById(`agent-window-${activeAgent}`);
      if (el) {
        const containerRect = container.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const elBottomInScroll = elRect.bottom - containerRect.top + container.scrollTop;
        desired = Math.max(0, Math.min(maxScroll, elBottomInScroll - container.clientHeight + 24));
      }
    }

    zenTargetScrollTopRef.current = desired;
    zenProgrammaticScrollRef.current = true;
    container.scrollTop = desired;
    zenLastScrollTopRef.current = container.scrollTop;
    window.requestAnimationFrame(() => {
      zenProgrammaticScrollRef.current = false;
    });
  }, [agents.archeologist.status, agents.telemetry.status, agents.architect.status]);

  useEffect(() => {
    if (!zenMode || zenComposerMode !== 'diagnose' || !isProcessing) return;
    if (!zenDiagPinnedRef.current) return;
    const raf = window.requestAnimationFrame(snapZenToActiveTail);
    return () => window.cancelAnimationFrame(raf);
  }, [
    zenMode,
    zenComposerMode,
    isProcessing,
    agents.archeologist.content,
    agents.telemetry.content,
    agents.architect.content,
    agents.archeologist.status,
    agents.telemetry.status,
    agents.architect.status,
    snapZenToActiveTail,
  ]);

  useEffect(() => {
    if (!zenMode || zenComposerMode !== 'diagnose') return;
    const contentEl = zenDiagContentRef.current;
    if (!contentEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (isProcessing && zenDiagPinnedRef.current) {
        snapZenToActiveTail();
      }
    });
    ro.observe(contentEl);
    return () => ro.disconnect();
  }, [zenMode, zenComposerMode, isProcessing, snapZenToActiveTail]);

  // Allow user window drag/scroll to immediately cancel auto-scroll in Normal Mode
  useEffect(() => {
    if (zenMode || !isProcessing) return;
    pageLastScrollYRef.current = window.scrollY;
    let touchStartY: number | null = null;
    const onWinScroll = () => {
      if (window.scrollY < pageLastScrollYRef.current - 4) {
        pageFollowPinnedRef.current = false;
      }
      pageLastScrollYRef.current = window.scrollY;
    };
    const onWinWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) pageFollowPinnedRef.current = false;
    };
    const onWinTouchStart = (e: TouchEvent) => {
      touchStartY = e.touches[0]?.clientY ?? null;
    };
    const onWinTouchMove = (e: TouchEvent) => {
      const currentY = e.touches[0]?.clientY;
      if (touchStartY !== null && typeof currentY === 'number' && currentY - touchStartY > 6) {
        pageFollowPinnedRef.current = false;
      }
    };
    window.addEventListener('scroll', onWinScroll, { passive: true });
    window.addEventListener('wheel', onWinWheel, { passive: true });
    window.addEventListener('touchstart', onWinTouchStart, { passive: true });
    window.addEventListener('touchmove', onWinTouchMove, { passive: true });
    return () => {
      window.removeEventListener('scroll', onWinScroll);
      window.removeEventListener('wheel', onWinWheel);
      window.removeEventListener('touchstart', onWinTouchStart);
      window.removeEventListener('touchmove', onWinTouchMove);
    };
  }, [zenMode, isProcessing]);

  const handleZenDiagScroll = () => {
    const el = zenDiagScrollRef.current;
    if (!el) return;
    if (zenProgrammaticScrollRef.current) {
      zenLastScrollTopRef.current = el.scrollTop;
      return;
    }
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const distFromBottom = maxScroll - el.scrollTop;
    const distFromTail = Math.abs(el.scrollTop - zenTargetScrollTopRef.current);

    if (el.scrollTop < zenLastScrollTopRef.current - 2 && distFromBottom > 16) {
      zenDiagPinnedRef.current = false;
      setZenShowFollowBtn(true);
    } else if (distFromBottom <= 32 || (isProcessing && distFromTail <= 32)) {
      zenDiagPinnedRef.current = true;
      setZenShowFollowBtn(false);
    } else if (distFromBottom > 56) {
      zenDiagPinnedRef.current = false;
      setZenShowFollowBtn(true);
    }
    zenLastScrollTopRef.current = el.scrollTop;
  };

  const handleZenDiagWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY < 0) {
      zenDiagPinnedRef.current = false;
      const el = zenDiagScrollRef.current;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight > 32) {
        setZenShowFollowBtn(true);
      }
    }
  };

  const handleZenDiagTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    zenTouchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleZenDiagTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const startY = zenTouchStartYRef.current;
    const currentY = e.touches[0]?.clientY;
    if (startY !== null && typeof currentY === 'number' && currentY - startY > 6) {
      zenDiagPinnedRef.current = false;
      const el = zenDiagScrollRef.current;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight > 24) {
        setZenShowFollowBtn(true);
      }
    }
  };

  const handleAppendToScratchpad = useCallback((snippet: string) => {
    const clean = snippet.trim();
    if (!clean) return;
    setScratchpad((prev) => (prev.trim() ? `${prev.trim()}\n\n---\n${clean}` : clean));
    setNotesSavedFlash(true);
  }, []);

  const handleScrollToAssistant = useCallback(() => {
    setShowAssistantDrawer(true);
    window.setTimeout(() => {
      document.getElementById('smart-assistant-section')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  }, []);

  const handleAskAssistantAboutAgent = useCallback(
    (stageTitle: string, content: string) => {
      const excerpt = content.replace(/\s+/g, ' ').trim().slice(0, 180);
      const prompt =
        lang === 'ar'
          ? `بخصوص تقرير (${stageTitle}): "${excerpt}..." — وضّح لي الخطوة العملية الأهم هنا.`
          : `Regarding (${stageTitle}): "${excerpt}..." — clarify the most critical practical step here.`;
      setShowAssistantDrawer(true);
      if (zenMode) {
        setZenComposerMode('chat');
      }
      setExternalAssistantPrompt((prev) => ({
        text: prompt,
        seq: (prev?.seq || 0) + 1,
      }));
      window.setTimeout(() => {
        document.getElementById('smart-assistant-section')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 80);
    },
    [lang, zenMode]
  );

  const resolvedTheme: ResolvedThemeType =
    theme === 'system' ? (systemPrefersDark ? 'dark-cyan' : 'clean-light') : theme;

  useEffect(() => {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        resolvedTheme === 'clean-light'
          ? '#f4f5f7'
          : resolvedTheme === 'terminal-brutalist'
          ? '#000000'
          : '#080d16'
      );
    }
  }, [resolvedTheme]);

  const t = THEME_TOKENS[resolvedTheme];
  const copy = UI_COPY[lang];
  const isCompleted = agents.architect.status === 'completed';
  const hasAnyOutput =
    agents.archeologist.status !== 'idle' ||
    agents.telemetry.status !== 'idle' ||
    agents.architect.status !== 'idle' ||
    Boolean(
      agents.archeologist.content ||
        agents.telemetry.content ||
        agents.architect.content
    ) ||
    isProcessing;
  const isRtl = lang === 'ar';
  const activeDefectContext =
    defectQueue.length > 0
      ? defectQueue[currentQueueIndex] || submittedDefect || defect
      : submittedDefect || defect;

  // Distraction-Free Full-Screen View: 100% Edge-to-Edge Viewport for Both Diagnosis & Smart Assistant
  if (zenMode) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`h-dvh w-full flex flex-col overflow-hidden overscroll-none transition-colors duration-200 ${t.pageBg}`}
      >
        {/* Full-Width Anchored Top Bar */}
        <header
          className={`shrink-0 w-full border-b px-3 sm:px-5 h-12 flex items-center justify-between gap-2 ${t.headerBg}`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setZenMode(false)}
              className={`h-8 px-2.5 border text-xs font-medium flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>{copy.zenExit}</span>
            </button>

            {zenComposerMode === 'diagnose' && hasAnyOutput && (
              <button
                type="button"
                onClick={handleScrollToZenBottom}
                title={copy.zenScrollBottom}
                className={`h-8 px-2.5 border text-xs font-medium flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{copy.zenScrollBottom}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isProcessing && (
              <button
                type="button"
                onClick={handleStopDiagnostic}
                className={`h-8 px-2.5 border text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${
                  t.isTerminal
                    ? 'bg-black border-red-500 text-red-400 hover:bg-red-500/15'
                    : t.isLight
                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    : 'border-rose-500/50 bg-rose-950/90 text-rose-300 hover:bg-rose-900'
                }`}
              >
                <Square className="w-3 h-3 fill-current" />
                <span>{copy.stopDiagnostic}</span>
              </button>
            )}

            <div
              className={`p-0.5 border flex items-center gap-1 ${t.btnRadius} ${t.windowSurface}`}
            >
              <button
                type="button"
                onClick={() => setZenComposerMode('chat')}
                className={`h-7 px-2.5 text-[11px] font-medium flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${
                  zenComposerMode === 'chat' ? t.primaryBtn : t.ghostBtn
                }`}
              >
                <MessageSquare className="w-3 h-3" />
                <span>{copy.zenComposeChat}</span>
              </button>
              <button
                type="button"
                onClick={() => setZenComposerMode('diagnose')}
                className={`h-7 px-2.5 text-[11px] font-medium flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${
                  zenComposerMode === 'diagnose' ? t.primaryBtn : t.ghostBtn
                }`}
              >
                <Play className="w-3 h-3" />
                <span>{copy.zenComposeNew}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Full-Screen Viewport Content */}
        <main className="flex-1 min-h-0 w-full flex flex-col overflow-hidden">
          {zenComposerMode === 'chat' ? (
            <SmartAssistant
              appTheme={resolvedTheme}
              lang={lang}
              contextDefect={activeDefectContext}
              agents={agents}
              activeModel={config.model}
              messages={assistantMessages}
              onMessagesChange={setAssistantMessages}
              zenMode
              userApiKey={userApiKey}
              scratchpad={scratchpad}
              onAppendToScratchpad={handleAppendToScratchpad}
              externalPrompt={externalAssistantPrompt}
              onWebSearchChange={setAssistantWebSearch}
            />
          ) : (
            <>
              <div className="relative flex-1 min-h-0 w-full flex flex-col">
                <div
                  ref={zenDiagScrollRef}
                  onScroll={handleZenDiagScroll}
                  onWheel={handleZenDiagWheel}
                  onTouchStart={handleZenDiagTouchStart}
                  onTouchMove={handleZenDiagTouchMove}
                  className="flex-1 min-h-0 w-full overflow-y-auto kernel-scroll-contain px-1.5 sm:px-3 py-3"
                >
                  {!hasAnyOutput && !error ? (
                    <div className="min-h-full flex flex-col items-center justify-center text-center px-4 py-8 gap-3">
                      <div
                        className={`w-12 h-12 border overflow-hidden flex items-center justify-center ${
                          t.isTerminal ? 'rounded-none border-green-500' : 'rounded-xl border-cyan-500/35'
                        } ${t.windowSubSurface}`}
                      >
                        {!t.isTerminal && !brandIconError ? (
                          <img
                            src={kernelAppIcon}
                            alt={copy.brandTitle}
                            referrerPolicy="no-referrer"
                            onError={() => setBrandIconError(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Cpu className={`w-5 h-5 ${t.accentText}`} />
                        )}
                      </div>
                      <h2 className={`text-sm sm:text-base font-semibold ${t.textPrimary}`}>
                        {copy.brandTitle}
                      </h2>
                      <p className={`text-xs sm:text-sm max-w-md leading-relaxed ${t.textMuted}`}>
                        {copy.zenEmptyHint}
                      </p>
                    </div>
                  ) : (
                    <div ref={zenDiagContentRef} className="space-y-3 pb-2">
                    {/* User Prompt Bubble — Full Width */}
                    {activeDefectContext.trim() && (
                      <div
                        dir={isRtl ? 'rtl' : 'ltr'}
                        className={`w-full border px-3 py-2.5 sm:px-4 text-sm leading-relaxed whitespace-pre-wrap text-start ${t.innerRadius} ${t.accentSoft}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1.5">
                          <div
                            className={`w-5 h-5 shrink-0 border flex items-center justify-center ${
                              t.isTerminal ? 'rounded-none' : 'rounded-md'
                            } ${t.accentBg} ${t.isTerminal ? 'text-black border-green-400' : 'text-white border-transparent'}`}
                          >
                            <User className="w-3 h-3" />
                          </div>
                          <span className={`text-[11px] font-semibold ${t.accentText}`}>
                            {copy.symptomTitle}
                          </span>
                        </div>
                        <div>{activeDefectContext}</div>
                      </div>
                    )}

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

                    {/* Agent Diagnostic Reports (Block Stack so all 3 always render at full height) */}
                    <AgentMonitor
                      id="agent-window-archeologist"
                      title={copy.archTitle}
                      role={copy.archRole}
                      icon={<Search className="w-4 h-4" />}
                      state={agents.archeologist}
                      colorTheme="emerald"
                      appTheme={resolvedTheme}
                      lang={lang}
                      collapseSignal={collapseSignal}
                      zenMode
                      zenShowIdle={hasAnyOutput}
                      onSaveToNotes={handleAppendToScratchpad}
                      onAskAssistant={handleAskAssistantAboutAgent}
                    />

                    <AgentMonitor
                      id="agent-window-telemetry"
                      title={copy.telTitle}
                      role={copy.telRole}
                      icon={<Activity className="w-4 h-4" />}
                      state={agents.telemetry}
                      colorTheme="rose"
                      appTheme={resolvedTheme}
                      lang={lang}
                      collapseSignal={collapseSignal}
                      zenMode
                      zenShowIdle={hasAnyOutput}
                      onSaveToNotes={handleAppendToScratchpad}
                      onAskAssistant={handleAskAssistantAboutAgent}
                    />

                    <AgentMonitor
                      id="agent-window-architect"
                      title={copy.patchTitle}
                      role={copy.patchRole}
                      icon={<Wrench className="w-4 h-4" />}
                      state={agents.architect}
                      colorTheme="blue"
                      appTheme={resolvedTheme}
                      lang={lang}
                      collapseSignal={collapseSignal}
                      zenMode
                      zenShowIdle={hasAnyOutput}
                      onSaveToNotes={handleAppendToScratchpad}
                      onAskAssistant={handleAskAssistantAboutAgent}
                    />

                    {isCompleted && assistantMessages.length > 0 && (
                      <SmartAssistant
                        appTheme={resolvedTheme}
                        lang={lang}
                        contextDefect={activeDefectContext}
                        agents={agents}
                        activeModel={config.model}
                        messages={assistantMessages}
                        onMessagesChange={setAssistantMessages}
                        userApiKey={userApiKey}
                        scratchpad={scratchpad}
                        onAppendToScratchpad={handleAppendToScratchpad}
                        externalPrompt={externalAssistantPrompt}
                        onWebSearchChange={setAssistantWebSearch}
                      />
                    )}

                    <div ref={zenBottomRef} />
                  </div>
                )}
                </div>

                {zenShowFollowBtn && hasAnyOutput && (
                  <button
                    type="button"
                    onClick={() => {
                      zenDiagPinnedRef.current = true;
                      setZenShowFollowBtn(false);
                      if (isProcessing) {
                        snapZenToActiveTail();
                      } else {
                        handleScrollToZenBottom();
                      }
                    }}
                    className={`absolute bottom-3 end-3 z-10 h-8 px-2.5 border text-xs font-medium shadow-md flex items-center gap-1.5 cursor-pointer transition-all ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    <span>{isProcessing ? copy.followLive : copy.scrollToBottom}</span>
                  </button>
                )}
              </div>

              {/* Full-Width Pinned Diagnosis Writing Bar */}
              <div
                className={`shrink-0 w-full border-t px-3 sm:px-6 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] flex items-end gap-2 ${t.windowSurface}`}
              >
                <textarea
                  rows={2}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  value={defect}
                  onChange={(e) => setDefect(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleStartDiagnostic();
                    }
                  }}
                  placeholder={copy.symptomPlaceholder}
                  disabled={isProcessing}
                  className={`flex-1 min-w-0 max-h-36 p-2.5 text-sm text-start leading-relaxed border resize-none outline-none kernel-scroll ${t.innerRadius} ${t.inputBg}`}
                />
                {isProcessing ? (
                  <button
                    type="button"
                    onClick={handleStopDiagnostic}
                    className={`h-10 px-3.5 border text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer ${t.btnRadius} ${
                      t.isTerminal
                        ? 'border-red-500 text-red-400 hover:bg-red-500/15'
                        : t.isLight
                        ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                    }`}
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{copy.stopDiagnostic}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartDiagnostic}
                    disabled={!defect.trim()}
                    className={`h-10 px-4 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{copy.startDiagnostic}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </main>

        <OfflineIndicator appTheme={resolvedTheme} lang={lang} />
      </div>
    );
  }

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className={`min-h-screen transition-colors duration-200 ${t.pageBg}`}>
      {/* Compact Workspace Header Bar */}
      <header className={`sticky top-0 z-20 border-b transition-colors ${t.headerBg}`}>
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-12 flex items-center justify-between gap-3">
          {/* Zone 1: Brand Title with Flagship Kernel Icon */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <div
              className={`w-7 h-7 border overflow-hidden flex items-center justify-center shrink-0 ${
                t.isTerminal ? 'rounded-none border-green-500' : 'rounded-lg border-cyan-500/35'
              } ${t.windowSubSurface}`}
            >
              {!t.isTerminal && !brandIconError ? (
                <img
                  src={kernelAppIcon}
                  alt={copy.brandTitle}
                  referrerPolicy="no-referrer"
                  onError={() => setBrandIconError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Cpu className={`w-3.5 h-3.5 ${t.accentText}`} />
              )}
            </div>
            <h1
              className={`font-semibold text-sm sm:text-base tracking-tight whitespace-nowrap ${
                t.isTerminal ? 'font-mono tracking-widest uppercase' : ''
              } ${t.textPrimary}`}
            >
              {t.isTerminal ? copy.terminalTitle : copy.brandTitle}
            </h1>
          </div>

          {/* Zone 2: Active Engine Model Readout */}
          <div className={`hidden md:flex items-center gap-1.5 text-xs truncate ${t.textMuted}`}>
            <span>{copy.activeModel}:</span>
            <span dir="ltr" className={`font-mono font-medium ${t.accentText}`}>
              {config.model.replace(/^models\//, '')}
            </span>
          </div>

          {/* Zone 3: Crisp Compact Workspace Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton appTheme={resolvedTheme} lang={lang} />

            {/* Kernel Sage Quick Access */}
            <button
              type="button"
              onClick={handleScrollToAssistant}
              title={copy.assistantTitle}
              className={`h-8 px-2.5 border flex items-center gap-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${
                showAssistantDrawer || isCompleted ? t.accentSoft : t.secondaryBtn
              } ${t.accentRing}`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{copy.assistantTitle}</span>
            </button>

            {/* Language Switch with Inline Confirmation */}
            {!confirmLangSwitch ? (
              <button
                type="button"
                onClick={() => setConfirmLangSwitch(true)}
                className={`h-8 px-2.5 border flex items-center gap-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'العربية' : 'English'}</span>
              </button>
            ) : (
              <div
                className={`h-8 px-1.5 border flex items-center gap-1 shrink-0 ${t.btnRadius} ${t.windowSubSurface}`}
              >
                <span className={`text-[11px] font-medium px-1 hidden sm:inline whitespace-nowrap ${t.textSecondary}`}>
                  {copy.langConfirm}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLang((prev) => (prev === 'en' ? 'ar' : 'en'));
                    setConfirmLangSwitch(false);
                  }}
                  className={`h-6 px-2 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${t.btnRadius} ${t.primaryBtn}`}
                >
                  <Check className="w-3 h-3" />
                  <span>{copy.confirmBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmLangSwitch(false)}
                  aria-label={copy.cancelBtn}
                  className={`h-6 px-1.5 text-[11px] border cursor-pointer whitespace-nowrap ${t.btnRadius} ${t.secondaryBtn}`}
                >
                  {copy.cancelBtn}
                </button>
              </div>
            )}

            {/* Clean / Distraction-Free View Toggle */}
            <button
              type="button"
              onClick={() => setZenMode(true)}
              title={copy.zenEnter}
              className={`h-8 px-2.5 border flex items-center gap-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{copy.zenEnter}</span>
            </button>

            {/* Sidebar Toggle */}
            <button
              type="button"
              onClick={() => setShowSidebar((v) => !v)}
              title={showSidebar ? copy.toggleSidebarHide : copy.toggleSidebarShow}
              className={`h-8 px-2.5 border flex items-center gap-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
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
      <main className="max-w-[1440px] mx-auto px-3 sm:px-5 py-4 sm:py-5 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Control Rail with Independent Contained Scroll */}
        {showSidebar && (
          <aside className="lg:col-span-4 xl:col-span-4 space-y-4 lg:sticky lg:top-16 lg:max-h-[calc(100vh-4.5rem)] lg:overflow-y-auto kernel-scroll lg:pe-1 flex flex-col">
            {/* Symptom Input Window */}
            <section
              aria-label={copy.symptomTitle}
              className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors shrink-0`}
            >
              <div
                className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}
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

                <div className="flex items-center gap-1.5 shrink-0">
                  {draftQueueCount > 1 && (
                    <span className={`text-[11px] font-mono tabular-nums ${t.accentText}`}>
                      {draftQueueCount} {copy.itemsQueued}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => setBatchMode((v) => !v)}
                    aria-pressed={batchMode}
                    className={`h-6 px-2 text-[11px] font-medium border flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${t.btnRadius} ${
                      batchMode ? t.accentSoft : `${t.windowSubSurface} ${t.textMuted}`
                    }`}
                  >
                    <ListTodo className="w-3 h-3" />
                    <span>{copy.batchMode}</span>
                  </button>

                  {defect.length > 0 && !isProcessing && (
                    !confirmClearDefect ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClearDefect(true)}
                        title={copy.clearNotes}
                        aria-label={copy.clearNotes}
                        className={`h-6 w-6 flex items-center justify-center ${t.btnRadius} ${t.ghostBtn} transition-colors cursor-pointer`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setDefect('');
                            setConfirmClearDefect(false);
                          }}
                          className={`h-6 px-1.5 text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer ${t.btnRadius}`}
                        >
                          {copy.confirmClear}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearDefect(false)}
                          className={`h-6 px-1.5 text-[11px] border cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
                        >
                          {copy.cancelBtn}
                        </button>
                      </div>
                    )
                  )}
                </div>
              </div>

              <div className="p-3.5 space-y-3">
                <textarea
                  dir={isRtl ? 'rtl' : 'ltr'}
                  value={defect}
                  onChange={(e) => {
                    setDefect(e.target.value);
                    setConfirmClearDefect(false);
                  }}
                  className={`w-full h-32 p-3 text-sm text-start leading-relaxed border resize-none transition-all outline-none kernel-scroll ${t.innerRadius} ${t.inputBg}`}
                  placeholder={batchMode ? copy.batchPlaceholder : copy.symptomPlaceholder}
                  disabled={isProcessing}
                />

                {defectQueue.length > 1 && (
                  <div
                    className={`px-3 py-1.5 border text-xs font-mono tabular-nums flex items-center justify-between gap-2 ${t.innerRadius} ${t.windowSubSurface} ${t.accentText}`}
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

                {/* Primary Run CTA / Stop Control */}
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleStartDiagnostic}
                    disabled={isProcessing || !defect.trim()}
                    className={`flex-1 h-10 px-3.5 text-sm font-semibold flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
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

                  {isProcessing && (
                    <button
                      type="button"
                      onClick={handleStopDiagnostic}
                      className={`h-10 px-3 border text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer ${t.btnRadius} ${
                        t.isTerminal
                          ? 'border-red-500 text-red-400 hover:bg-red-500/15'
                          : t.isLight
                          ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                          : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
                      } ${t.accentRing}`}
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>{copy.stopDiagnostic}</span>
                    </button>
                  )}
                </div>

                {error && (
                  <div
                    role="alert"
                    className={`p-2.5 border text-xs leading-relaxed flex items-start gap-2 ${t.innerRadius} ${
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
                  <div className={`pt-2.5 border-t grid grid-cols-3 gap-1.5 ${t.border}`}>
                    {!confirmReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className={`h-8 px-2 text-xs font-medium border flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
                      >
                        <RefreshCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>{copy.reset}</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleReset}
                          className={`flex-1 h-8 px-1.5 text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-500 flex items-center justify-center whitespace-nowrap cursor-pointer ${t.btnRadius}`}
                        >
                          {copy.confirmReset}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          aria-label={copy.cancelBtn}
                          className={`h-8 px-2 text-[11px] border flex items-center justify-center cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleReadAloud}
                      disabled={!isCompleted}
                      className={`h-8 px-2 text-xs font-medium border flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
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
                      className={`h-8 px-2 text-xs font-medium border flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${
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
                  className={`h-8 px-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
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
                  className={`h-8 px-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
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
                  className={`h-8 px-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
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
                  resolvedTheme={resolvedTheme}
                  onThemeChange={setTheme}
                  config={config}
                  onConfigChange={setConfig}
                  presets={presets}
                  onSavePreset={handleSavePreset}
                  onLoadPreset={handleLoadPreset}
                  onDeletePreset={handleDeletePreset}
                  lang={lang}
                  onLangChange={setLang}
                  userApiKey={userApiKey}
                  onUserApiKeyChange={setUserApiKey}
                />
              )}

              {activeTab === 'history' && (
                <DiagnosticHistory
                  appTheme={resolvedTheme}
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
                  className={`border ${t.windowSurface} ${t.radius} overflow-hidden flex flex-col h-[340px] transition-colors`}
                >
                  <div
                    className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${t.windowHeader}`}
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
                      !confirmClearNotes ? (
                        <button
                          type="button"
                          onClick={() => setConfirmClearNotes(true)}
                          className={`h-6 px-2 text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${t.btnRadius} ${t.dangerGhostBtn}`}
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{copy.clearNotes}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setScratchpad('');
                              setConfirmClearNotes(false);
                            }}
                            className={`h-6 px-2 text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer ${t.btnRadius}`}
                          >
                            {copy.confirmClear}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearNotes(false)}
                            className={`h-6 px-1.5 text-[11px] border cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
                          >
                            {copy.cancelBtn}
                          </button>
                        </div>
                      )
                    )}
                  </div>
                  <textarea
                    dir={isRtl ? 'rtl' : 'ltr'}
                    value={scratchpad}
                    onChange={(e) => setScratchpad(e.target.value)}
                    className={`flex-1 w-full p-3.5 text-sm text-start leading-relaxed resize-none outline-none bg-transparent kernel-scroll ${t.textPrimary} placeholder:opacity-50`}
                    placeholder={copy.scratchpadPlaceholder}
                  />
                </section>
              )}
            </div>
          </aside>
        )}

        {/* Right Diagnostic Output Viewport */}
        <div
          className={`${showSidebar ? 'lg:col-span-8' : 'lg:col-span-12'} flex flex-col gap-4 min-w-0`}
          ref={scrollRef}
        >
          {/* Unified Telemetry Summary Bar */}
          <SummaryStats
            appTheme={resolvedTheme}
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

          {/* Active Symptom Banner (persists visible context after composer clears on send) */}
          {hasAnyOutput && activeDefectContext.trim() && (
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className={`border px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed flex items-start gap-2.5 ${t.innerRadius} ${t.accentSoft}`}
            >
              <User className={`w-4 h-4 shrink-0 mt-0.5 ${t.accentText}`} />
              <div className="min-w-0 flex-1 whitespace-pre-wrap text-start">
                {activeDefectContext}
              </div>
            </div>
          )}

          {/* Interactive Pipeline Progress Bar */}
          {hasAnyOutput && (
            <PipelineProgress
              appTheme={resolvedTheme}
              lang={lang}
              agents={agents}
              onSelectStage={handleScrollToStage}
            />
          )}

          {/* Live Confidence Telemetry Chart */}
          {hasAnyOutput && (
            <ConfidenceChart
              appTheme={resolvedTheme}
              lang={lang}
              agents={agents}
              isProcessing={isProcessing}
            />
          )}

          {/* Agent Windows Section Bar with Compact Collapse/Expand & Assistant Jump */}
          {hasAnyOutput && (
            <div
              className={`px-3.5 py-2 border flex items-center justify-between gap-2 ${t.windowSurface} ${t.radius}`}
            >
              <span className={`text-xs font-semibold tracking-wide ${t.textSecondary}`}>
                {copy.reportsSectionTitle}
              </span>
              <div className="flex items-center gap-1">
                {isCompleted && (
                  <button
                    type="button"
                    onClick={handleScrollToAssistant}
                    className={`h-7 px-2 text-[11px] font-medium border flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentSoft} ${t.accentRing}`}
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span className="hidden sm:inline">{copy.jumpToAssistant}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setCollapseSignal((prev) => ({ collapsed: true, seq: prev.seq + 1 }))
                  }
                  className={`h-7 px-2 text-[11px] font-medium flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.ghostBtn} ${t.accentRing}`}
                >
                  <ChevronsUp className="w-3 h-3" />
                  <span>{copy.collapseAll}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCollapseSignal((prev) => ({ collapsed: false, seq: prev.seq + 1 }))
                  }
                  className={`h-7 px-2 text-[11px] font-medium flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.ghostBtn} ${t.accentRing}`}
                >
                  <ChevronsDown className="w-3 h-3" />
                  <span>{copy.expandAll}</span>
                </button>
              </div>
            </div>
          )}

          {/* Agent 1 Window: The Archeologist */}
          <AgentMonitor
            id="agent-window-archeologist"
            title={copy.archTitle}
            role={copy.archRole}
            icon={<Search className="w-4 h-4" />}
            state={agents.archeologist}
            colorTheme="emerald"
            appTheme={resolvedTheme}
            lang={lang}
            collapseSignal={collapseSignal}
            onSaveToNotes={handleAppendToScratchpad}
            onAskAssistant={handleAskAssistantAboutAgent}
          />

          {/* Agent 2 Window: Telemetry Sentinel */}
          <AgentMonitor
            id="agent-window-telemetry"
            title={copy.telTitle}
            role={copy.telRole}
            icon={<Activity className="w-4 h-4" />}
            state={agents.telemetry}
            colorTheme="rose"
            appTheme={resolvedTheme}
            lang={lang}
            collapseSignal={collapseSignal}
            onSaveToNotes={handleAppendToScratchpad}
            onAskAssistant={handleAskAssistantAboutAgent}
          />

          {/* Agent 3 Window: Patch Architect */}
          <AgentMonitor
            id="agent-window-architect"
            title={copy.patchTitle}
            role={copy.patchRole}
            icon={<Wrench className="w-4 h-4" />}
            state={agents.architect}
            colorTheme="blue"
            appTheme={resolvedTheme}
            lang={lang}
            collapseSignal={collapseSignal}
            onSaveToNotes={handleAppendToScratchpad}
            onAskAssistant={handleAskAssistantAboutAgent}
          />

          {/* Follow-up Smart Assistant Window (Kernel Sage) */}
          {(isCompleted || showAssistantDrawer || assistantMessages.length > 0) && (
            <SmartAssistant
              appTheme={resolvedTheme}
              lang={lang}
              contextDefect={activeDefectContext}
              agents={agents}
              activeModel={config.model}
              messages={assistantMessages}
              onMessagesChange={setAssistantMessages}
              userApiKey={userApiKey}
              scratchpad={scratchpad}
              onAppendToScratchpad={handleAppendToScratchpad}
              externalPrompt={externalAssistantPrompt}
              onWebSearchChange={setAssistantWebSearch}
            />
          )}
        </div>
      </main>

      <OfflineIndicator appTheme={resolvedTheme} lang={lang} />
    </div>
  );
}
