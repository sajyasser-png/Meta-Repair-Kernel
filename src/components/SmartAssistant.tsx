import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  Bot,
  User,
  Trash2,
  MessageSquare,
  Square,
  Globe,
  SlidersHorizontal,
  StickyNote,
  Copy,
  Check,
  Volume2,
  VolumeX,
  RotateCcw,
  Quote,
  Pencil,
  RefreshCw,
  ExternalLink,
  Sparkles,
  Radar,
  ArrowDown,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ChatMessage,
  ThemeType,
  AgentState,
  AgentType,
  AssistantPersonaMode,
  AssistantSettings,
  GroundedSource,
} from '../types';
import ReactMarkdown from 'react-markdown';
import { THEME_TOKENS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';
import assistantAvatarImg from '../assets/images/assistant_avatar_1796370157568.jpg';

interface SmartAssistantProps {
  id?: string;
  appTheme: ThemeType;
  lang: Lang;
  contextDefect: string;
  agents: Record<AgentType, AgentState>;
  activeModel: string;
  messages?: ChatMessage[];
  onMessagesChange?: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  zenMode?: boolean;
  userApiKey?: string;
  scratchpad?: string;
  onAppendToScratchpad?: (text: string) => void;
  externalPrompt?: { text: string; seq: number } | null;
  onWebSearchChange?: (enabled: boolean) => void;
}

const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
  personaMode: 'architect',
  enableWebSearch: true,
  syncScratchpad: true,
  customInstructions: '',
};

function loadAssistantSettings(): AssistantSettings {
  try {
    const raw = localStorage.getItem('meta_assistant_settings');
    if (!raw) return DEFAULT_ASSISTANT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      personaMode: parsed.personaMode || 'architect',
      enableWebSearch: typeof parsed.enableWebSearch === 'boolean' ? parsed.enableWebSearch : true,
      syncScratchpad: typeof parsed.syncScratchpad === 'boolean' ? parsed.syncScratchpad : true,
      customInstructions: typeof parsed.customInstructions === 'string' ? parsed.customInstructions : '',
    };
  } catch {
    return DEFAULT_ASSISTANT_SETTINGS;
  }
}

export function SmartAssistant({
  id = 'smart-assistant-section',
  appTheme,
  lang,
  contextDefect,
  agents,
  activeModel,
  messages: controlledMessages,
  onMessagesChange,
  zenMode = false,
  userApiKey,
  scratchpad = '',
  onAppendToScratchpad,
  externalPrompt,
  onWebSearchChange,
}: SmartAssistantProps) {
  const [internalMessages, setInternalMessages] = useState<ChatMessage[]>([]);
  const messages = controlledMessages ?? internalMessages;
  const setMessages = onMessagesChange ?? setInternalMessages;

  const [input, setInput] = useState(
    () => localStorage.getItem('meta_assistant_draft_input') || ''
  );
  const [isStreaming, setIsStreaming] = useState(false);
  const [confirmClearChat, setConfirmClearChat] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  // Assistant Persona, Mechanisms & Custom Directives
  const [settings, setSettings] = useState<AssistantSettings>(loadAssistantSettings);
  const [showDirectives, setShowDirectives] = useState(false);
  const [draftDirectives, setDraftDirectives] = useState(
    () => localStorage.getItem('meta_assistant_draft_directives') ?? settings.customInstructions
  );
  const [directivesSavedFlash, setDirectivesSavedFlash] = useState(false);

  // Per-message UI feedback states
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Dynamic context + real-world suggestions state
  const [dynamicSuggestions, setDynamicSuggestions] = useState<string[]>([]);
  const [worldBrief, setWorldBrief] = useState<string>('');
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [showJumpBottom, setShowJumpBottom] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const chatInnerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const suggestionsAbortRef = useRef<AbortController | null>(null);
  const lastSuggestionSignatureRef = useRef<string>('');
  const suggestionsQuotaPausedRef = useRef<boolean>(false);
  const isPinnedRef = useRef<boolean>(true);
  const programmaticScrollRef = useRef<boolean>(false);
  const lastScrollTopRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);

  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];
  const isRtl = lang === 'ar';
  const cleanModel = (activeModel || 'gemini-3-flash-preview').replace(/^models\//, '');
  const hasContext = agents.architect.status === 'completed';

  // Persist assistant settings & unsent draft inputs immediately
  useEffect(() => {
    try {
      localStorage.setItem('meta_assistant_settings', JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
    onWebSearchChange?.(settings.enableWebSearch);
  }, [settings, onWebSearchChange]);

  useEffect(() => {
    try {
      if (input) {
        localStorage.setItem('meta_assistant_draft_input', input);
      } else {
        localStorage.removeItem('meta_assistant_draft_input');
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [input]);

  useEffect(() => {
    try {
      localStorage.setItem('meta_assistant_draft_directives', draftDirectives);
    } catch {
      // Ignore storage quota errors
    }
  }, [draftDirectives]);

  // Handle external prompt injection (e.g. clicking "Ask Sage" on an AgentMonitor)
  useEffect(() => {
    if (externalPrompt && externalPrompt.seq > 0 && externalPrompt.text) {
      setInput(externalPrompt.text);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 150);
    }
  }, [externalPrompt]);

  const snapChatToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    programmaticScrollRef.current = true;
    el.scrollTop = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;
    window.requestAnimationFrame(() => {
      programmaticScrollRef.current = false;
    });
  }, []);

  // Sticky auto-scroll: only follows when user hasn't dragged/scrolled away
  useEffect(() => {
    if (isPinnedRef.current) {
      const raf = window.requestAnimationFrame(snapChatToBottom);
      return () => window.cancelAnimationFrame(raf);
    }
  }, [messages, isStreaming, worldBrief, dynamicSuggestions.length, snapChatToBottom]);

  useEffect(() => {
    const inner = chatInnerRef.current;
    if (!inner || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (isPinnedRef.current) {
        snapChatToBottom();
      }
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, [snapChatToBottom]);

  const handleChatScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    if (programmaticScrollRef.current) {
      lastScrollTopRef.current = el.scrollTop;
      return;
    }
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (el.scrollTop < lastScrollTopRef.current - 2 && dist > 16) {
      isPinnedRef.current = false;
      setShowJumpBottom(true);
    } else if (dist <= 32) {
      isPinnedRef.current = true;
      setShowJumpBottom(false);
    } else if (dist > 56) {
      isPinnedRef.current = false;
      setShowJumpBottom(true);
    }
    lastScrollTopRef.current = el.scrollTop;
  };

  const handleChatWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY < 0) {
      isPinnedRef.current = false;
      const el = scrollRef.current;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight > 40) {
        setShowJumpBottom(true);
      }
    }
  };

  const handleChatTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleChatTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const startY = touchStartYRef.current;
    const currentY = e.touches[0]?.clientY;
    if (startY !== null && typeof currentY === 'number' && currentY - startY > 6) {
      isPinnedRef.current = false;
      const el = scrollRef.current;
      if (el && el.scrollHeight - el.scrollTop - el.clientHeight > 24) {
        setShowJumpBottom(true);
      }
    }
  };

  useEffect(() => {
    if (!copiedId) return;
    const timer = window.setTimeout(() => setCopiedId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copiedId]);

  useEffect(() => {
    if (!savedNoteId) return;
    const timer = window.setTimeout(() => setSavedNoteId(null), 1800);
    return () => window.clearTimeout(timer);
  }, [savedNoteId]);

  useEffect(() => {
    if (!confirmClearChat) return;
    const timer = window.setTimeout(() => setConfirmClearChat(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmClearChat]);

  useEffect(() => {
    if (!directivesSavedFlash) return;
    const timer = window.setTimeout(() => setDirectivesSavedFlash(false), 2000);
    return () => window.clearTimeout(timer);
  }, [directivesSavedFlash]);

  // Cleanup aborts & speech on unmount
  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      suggestionsAbortRef.current?.abort();
      window.speechSynthesis.cancel();
    };
  }, []);

  const fetchDynamicSuggestions = useCallback(
    async (dialogueMessages: ChatMessage[], force = false) => {
      const hasDialogue = dialogueMessages.some((m) => !m.streaming && !m.error && m.text.trim());
      if (!force && !hasContext && !hasDialogue && !contextDefect.trim()) return;
      if (!force && suggestionsQuotaPausedRef.current) return;
      if (force) {
        suggestionsQuotaPausedRef.current = false;
      }

      const lastMsgId = dialogueMessages[dialogueMessages.length - 1]?.id || 'init';
      const keyTag = (localStorage.getItem('meta_user_api_key') || userApiKey || '').trim().slice(-6);
      const notesSnippet = settings.syncScratchpad ? scratchpad.trim() : '';
      const sig = `${lang}|${settings.enableWebSearch ? 'web1' : 'web0'}|${contextDefect.slice(0, 80)}|${agents.architect.status}|${dialogueMessages.length}|${lastMsgId}|${notesSnippet.slice(0, 80)}|${keyTag}`;
      if (!force && lastSuggestionSignatureRef.current === sig) return;

      suggestionsAbortRef.current?.abort();
      const controller = new AbortController();
      suggestionsAbortRef.current = controller;

      setLoadingSuggestions(true);
      try {
        const apiMessages = dialogueMessages
          .filter((m) => !m.streaming && !m.error && m.text.trim())
          .map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
          }));

        const res = await fetch('/api/chat/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: apiMessages,
            context: {
              defect: contextDefect,
              archeologist: agents.archeologist.content,
              telemetry: agents.telemetry.content,
              architect: agents.architect.content,
              scratchpad: notesSnippet,
              modelUsed: cleanModel,
            },
            enableWebSearch: settings.enableWebSearch,
            lang,
            force,
            customApiKey: (() => {
              const raw = (localStorage.getItem('meta_user_api_key') || userApiKey || '').trim();
              return /^[\x21-\x7E]+$/.test(raw) ? raw : undefined;
            })(),
          }),
        });

        if (!res.ok) return;
        const data = await res.json();
        if (controller.signal.aborted) return;

        if (data.quotaLimited) {
          suggestionsQuotaPausedRef.current = true;
          return;
        }
        if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          lastSuggestionSignatureRef.current = sig;
          setDynamicSuggestions(data.suggestions);
        }
        if (typeof data.worldBrief === 'string') {
          setWorldBrief(data.worldBrief.trim());
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Dynamic suggestions fetch error:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingSuggestions(false);
        }
      }
    },
    [
      hasContext,
      contextDefect,
      lang,
      agents.archeologist.content,
      agents.telemetry.content,
      agents.architect.content,
      agents.architect.status,
      cleanModel,
      userApiKey,
      scratchpad,
      settings.enableWebSearch,
      settings.syncScratchpad,
    ]
  );

  // Clear stale suggestions when switching to a different defect context
  const prevDefectRef = useRef(contextDefect);
  useEffect(() => {
    if (prevDefectRef.current !== contextDefect) {
      prevDefectRef.current = contextDefect;
      setDynamicSuggestions([]);
      setWorldBrief('');
      lastSuggestionSignatureRef.current = '';
    }
  }, [contextDefect]);

  // Reset quota pause when user updates custom API key
  useEffect(() => {
    suggestionsQuotaPausedRef.current = false;
  }, [userApiKey]);

  // Trigger live contextual + real-world suggestions after diagnostic completion OR direct chat turns
  useEffect(() => {
    const lastMsg = messages[messages.length - 1];
    const hasSettledDialogue = messages.some((m) => !m.streaming && !m.error && m.text.trim().length > 0);
    if (!isStreaming && !lastMsg?.error && (hasContext || hasSettledDialogue || contextDefect.trim().length > 0)) {
      fetchDynamicSuggestions(messages, false);
    }
  }, [hasContext, isStreaming, messages, contextDefect, fetchDynamicSuggestions]);

  const buildSanitizedApiMessages = (history: ChatMessage[]) => {
    const clean = history.filter((m) => !m.error && !m.streaming && m.text.trim().length > 0);
    // Ensure strict alternating user/model turns starting with user
    const normalized: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const msg of clean) {
      if (normalized.length === 0 && msg.role === 'model') continue;
      const last = normalized[normalized.length - 1];
      if (last && last.role === msg.role) {
        last.parts[0].text += `\n\n${msg.text}`;
      } else {
        normalized.push({ role: msg.role, parts: [{ text: msg.text }] });
      }
    }
    return normalized;
  };

  const runStreamingTurn = useCallback(
    async (conversationHistory: ChatMessage[]) => {
      streamAbortRef.current?.abort();
      const abortController = new AbortController();
      streamAbortRef.current = abortController;

      const botId = `model_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const placeholderBot: ChatMessage = {
        id: botId,
        role: 'model',
        text: '',
        timestamp: Date.now(),
        streaming: true,
        personaMode: settings.personaMode,
      };

      setMessages([...conversationHistory, placeholderBot]);
      setIsStreaming(true);

      const apiMessages = buildSanitizedApiMessages(conversationHistory);

      const currentContext = {
        defect: contextDefect,
        archeologist: agents.archeologist.content,
        telemetry: agents.telemetry.content,
        architect: agents.architect.content,
        scratchpad: settings.syncScratchpad ? scratchpad : '',
        modelUsed: cleanModel,
      };

      let accumulatedText = '';
      let finalSources: GroundedSource[] = [];

      try {
        const res = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            messages: apiMessages,
            context: currentContext,
            lang,
            customApiKey: (() => {
              const raw = (localStorage.getItem('meta_user_api_key') || userApiKey || '').trim();
              return /^[\x21-\x7E]+$/.test(raw) ? raw : undefined;
            })(),
            personaMode: settings.personaMode,
            customInstructions: settings.customInstructions,
            enableWebSearch: settings.enableWebSearch,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`Stream request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let sseBuffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const events = sseBuffer.split('\n\n');
          sseBuffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const lines = rawEvent.split('\n');
            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;
              const payloadStr = line.slice(6).trim();
              if (!payloadStr) continue;

              try {
                const payload = JSON.parse(payloadStr);
                if (payload.type === 'chunk' && typeof payload.text === 'string') {
                  accumulatedText += payload.text;
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === botId ? { ...m, text: accumulatedText, streaming: true } : m
                    )
                  );
                } else if (payload.type === 'sources' && Array.isArray(payload.sources)) {
                  finalSources = payload.sources;
                  setMessages((prev) =>
                    prev.map((m) => (m.id === botId ? { ...m, sources: finalSources } : m))
                  );
                } else if (payload.type === 'error') {
                  const errText = payload.error || copy.assistantError;
                  accumulatedText = accumulatedText
                    ? `${accumulatedText}\n\n> ${errText}`
                    : errText;
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === botId
                        ? { ...m, text: accumulatedText, streaming: false, error: true }
                        : m
                    )
                  );
                } else if (payload.type === 'done') {
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === botId
                        ? {
                            ...m,
                            text: accumulatedText,
                            sources: finalSources.length > 0 ? finalSources : m.sources,
                            streaming: false,
                          }
                        : m
                    )
                  );
                }
              } catch {
                // Ignore malformed SSE line
              }
            }
          }
        }

        // Flush any remaining decoder bytes / buffered SSE frame
        sseBuffer += decoder.decode();
        if (sseBuffer.trim()) {
          for (const line of sseBuffer.split('\n')) {
            if (!line.startsWith('data: ')) continue;
            const payloadStr = line.slice(6).trim();
            if (!payloadStr) continue;
            try {
              const payload = JSON.parse(payloadStr);
              if (payload.type === 'chunk' && typeof payload.text === 'string') {
                accumulatedText += payload.text;
              } else if (payload.type === 'sources' && Array.isArray(payload.sources)) {
                finalSources = payload.sources;
              }
            } catch {
              // Ignore trailing incomplete fragment
            }
          }
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === botId
              ? {
                  ...m,
                  text: accumulatedText || m.text,
                  sources: finalSources.length > 0 ? finalSources : m.sources,
                  streaming: false,
                }
              : m
          )
        );
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) => (m.id === botId ? { ...m, streaming: false } : m))
          );
        } else {
          console.error('Stream Chat Error:', err);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botId
                ? {
                    ...m,
                    text: accumulatedText || copy.assistantError,
                    streaming: false,
                    error: !accumulatedText,
                  }
                : m
            )
          );
        }
      } finally {
        setIsStreaming(false);
        streamAbortRef.current = null;
      }
    },
    [
      agents.archeologist.content,
      agents.telemetry.content,
      agents.architect.content,
      cleanModel,
      contextDefect,
      copy.assistantError,
      lang,
      scratchpad,
      setMessages,
      settings.customInstructions,
      settings.enableWebSearch,
      settings.personaMode,
      settings.syncScratchpad,
      userApiKey,
    ]
  );

  const handleSendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isStreaming) return;

    const newUserMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: Date.now(),
    };
    const nextHistory = [...messages, newUserMsg];
    isPinnedRef.current = true;
    setShowJumpBottom(false);
    setInput('');
    await runStreamingTurn(nextHistory);
  };

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleRegenerateMessage = async (msgIndex: number) => {
    if (isStreaming) return;
    // Slice conversation right before this model message
    const baseHistory = messages.slice(0, msgIndex);
    if (baseHistory.length === 0) return;
    isPinnedRef.current = true;
    setShowJumpBottom(false);
    await runStreamingTurn(baseHistory);
  };

  const handleDeleteMessage = (msgId: string) => {
    if (speakingId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }
    setMessages((prev) => prev.filter((m) => m.id !== msgId));
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
    } catch (e) {
      console.error('Copy message failed', e);
    }
  };

  const handleSpeakMessage = (msg: ChatMessage) => {
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const plain = msg.text
      .replace(/#+\s*/g, '')
      .replace(/(\*\*|\*|__|_|`+)/g, '')
      .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
      .trim();
    if (!plain) return;

    const utterance = new SpeechSynthesisUtterance(plain);
    utterance.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utterance);
  };

  const handleSaveMessageToNote = (msg: ChatMessage) => {
    if (!onAppendToScratchpad || !msg.text) return;
    onAppendToScratchpad(msg.text);
    setSavedNoteId(msg.id);
  };

  const handleQuoteMessage = (msg: ChatMessage) => {
    const snippet = msg.text.replace(/\s+/g, ' ').trim().slice(0, 140);
    const prefix = isRtl ? `بخصوص: "${snippet}..." — ` : `Regarding: "${snippet}..." — `;
    setInput(prefix);
    inputRef.current?.focus();
  };

  const handleReuseUserMessage = (msg: ChatMessage) => {
    setInput(msg.text);
    inputRef.current?.focus();
  };

  const handleClearChat = () => {
    if (!confirmClearChat) {
      setConfirmClearChat(true);
      return;
    }
    streamAbortRef.current?.abort();
    setIsStreaming(false);
    setMessages([]);
    setDynamicSuggestions([]);
    setWorldBrief('');
    lastSuggestionSignatureRef.current = '';
    setConfirmClearChat(false);
  };

  const handleApplyDirectives = () => {
    setSettings((prev) => ({ ...prev, customInstructions: draftDirectives.trim() }));
    setDirectivesSavedFlash(true);
  };

  const handleAddQuickDirective = (snippet: string) => {
    setDraftDirectives((prev) => {
      const clean = prev.trim();
      if (clean.includes(snippet)) return prev;
      return clean ? `${clean}\n• ${snippet}` : `• ${snippet}`;
    });
  };

  const directivesDirty = draftDirectives.trim() !== settings.customInstructions.trim();

  const hasAnySessionContext =
    hasContext ||
    contextDefect.trim().length > 0 ||
    messages.some((m) => !m.error && m.text.trim().length > 0);

  const visibleSuggestions =
    dynamicSuggestions.length > 0
      ? dynamicSuggestions.slice(0, 4)
      : hasAnySessionContext
      ? [...copy.quickActions]
      : [...copy.starterActions];

  const personaModes: AssistantPersonaMode[] = ['architect', 'rapid', 'deep', 'mentor'];

  return (
    <section
      id={id}
      dir={isRtl ? 'rtl' : 'ltr'}
      aria-label={copy.assistantTitle}
      className={`flex flex-col ${
        zenMode
          ? `flex-1 min-h-0 w-full h-full ${t.windowSurface}`
          : `h-[560px] border ${t.windowSurface} ${t.radius}`
      } overflow-hidden transition-colors`}
    >
      {/* Signature Persona Header Bar */}
      <div className={`px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 ${t.windowHeader}`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 shrink-0 border overflow-hidden flex items-center justify-center ${
              t.isTerminal ? 'rounded-none border-green-500' : 'rounded-lg border-cyan-500/35'
            } ${t.windowSubSurface}`}
          >
            {!avatarError ? (
              <img
                src={assistantAvatarImg}
                alt={copy.assistantTitle}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Bot className={`w-4 h-4 ${t.accentText}`} />
            )}
          </div>
          <div className="min-w-0 text-start">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className={`text-xs sm:text-sm font-semibold truncate ${t.textPrimary}`}>
                {copy.assistantTitle}
              </h3>
              <span className={`hidden sm:inline text-[11px] font-medium truncate ${t.accentText}`}>
                · {copy.assistantModes[settings.personaMode]}
              </span>
            </div>
            {!zenMode && (
              <p className={`text-[11px] truncate ${t.textMuted}`}>
                <span>{copy.assistantSubtitle}</span>
                <span aria-hidden="true"> · </span>
                <span dir="ltr" className="font-mono">
                  {cleanModel}
                </span>
              </p>
            )}
          </div>
        </div>

        {/* Mechanisms & Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Live Web Grounding Toggle */}
          <button
            type="button"
            onClick={() =>
              setSettings((prev) => ({ ...prev, enableWebSearch: !prev.enableWebSearch }))
            }
            aria-pressed={settings.enableWebSearch}
            title={copy.assistantWebSearch}
            className={`h-7 px-2 border text-[11px] font-medium flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
              settings.enableWebSearch
                ? t.accentSoft
                : `${t.windowSubSurface} ${t.textMuted}`
            }`}
          >
            <Globe className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">{copy.assistantWebSearch}</span>
          </button>

          {/* Directives & Persona Drawer Toggle */}
          <button
            type="button"
            onClick={() => setShowDirectives((v) => !v)}
            aria-expanded={showDirectives}
            className={`h-7 px-2 border text-[11px] font-medium flex items-center gap-1 transition-all whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.accentRing} ${
              showDirectives || settings.customInstructions.trim()
                ? t.accentSoft
                : `${t.secondaryBtn}`
            }`}
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0" />
            <span>{copy.assistantDirectivesBtn}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearChat}
              title={copy.clearNotes}
              aria-label={copy.clearNotes}
              className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium ${t.btnRadius} transition-colors cursor-pointer whitespace-nowrap ${
                confirmClearChat ? 'bg-rose-600 text-white' : t.dangerGhostBtn
              }`}
            >
              <Trash2 className="w-3 h-3" />
              <span>{confirmClearChat ? copy.confirmClear : copy.clearNotes}</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Persona Modes & Custom Directives Drawer */}
      {showDirectives && (
        <div className={`px-3.5 py-3 border-b space-y-2.5 ${t.windowSubSurface} ${t.border}`}>
          {/* Persona Modes + Notes Sync */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <span className={`text-[11px] font-medium me-1 ${t.textMuted}`}>
                {copy.assistantPersonaLabel}:
              </span>
              {personaModes.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSettings((prev) => ({ ...prev, personaMode: mode }))}
                  className={`h-6 px-2 text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${t.btnRadius} ${
                    settings.personaMode === mode ? t.primaryBtn : t.secondaryBtn
                  }`}
                >
                  {copy.assistantModes[mode]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, syncScratchpad: !prev.syncScratchpad }))
              }
              aria-pressed={settings.syncScratchpad}
              className={`h-6 px-2 border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${t.btnRadius} ${
                settings.syncScratchpad
                  ? t.accentSoft
                  : `${t.windowSurface} ${t.textMuted}`
              }`}
            >
              <StickyNote className="w-3 h-3" />
              <span>{copy.assistantSyncNotes}</span>
            </button>
          </div>

          {/* Quick Directive Chips */}
          <div className="flex flex-wrap gap-1">
            {copy.assistantQuickDirectives.map((qDir) => (
              <button
                key={qDir}
                type="button"
                onClick={() => handleAddQuickDirective(qDir)}
                className={`h-6 px-2 border text-[11px] transition-colors whitespace-nowrap cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
              >
                + {qDir}
              </button>
            ))}
          </div>

          {/* Custom Persistent Instructions Textarea + Confirmation */}
          <div className="space-y-1.5">
            <textarea
              rows={2}
              dir={isRtl ? 'rtl' : 'ltr'}
              value={draftDirectives}
              onChange={(e) => setDraftDirectives(e.target.value)}
              placeholder={copy.assistantDirectivesPlaceholder}
              className={`w-full p-2 text-xs text-start leading-relaxed border resize-none outline-none kernel-scroll ${t.innerRadius} ${t.inputBg}`}
            />
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] ${t.accentText}`}>
                {directivesSavedFlash ? copy.assistantDirectivesApplied : ''}
              </span>
              <div className="flex items-center gap-1.5">
                {directivesDirty && (
                  <button
                    type="button"
                    onClick={() => setDraftDirectives(settings.customInstructions)}
                    className={`h-6 px-2 border text-[11px] cursor-pointer ${t.btnRadius} ${t.secondaryBtn}`}
                  >
                    {copy.assistantDirectivesRevert}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleApplyDirectives}
                  disabled={!directivesDirty && !draftDirectives.trim()}
                  className={`h-6 px-2.5 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-45 ${t.btnRadius} ${t.primaryBtn}`}
                >
                  <Check className="w-3 h-3" />
                  <span>{copy.assistantDirectivesApply}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Chat Messages Viewport */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollRef}
          onScroll={handleChatScroll}
          onWheel={handleChatWheel}
          onTouchStart={handleChatTouchStart}
          onTouchMove={handleChatTouchMove}
          className={`flex-1 min-h-0 overflow-y-auto ${
            zenMode
              ? 'kernel-scroll-contain px-1.5 py-2.5 sm:px-3 sm:py-3'
              : 'kernel-scroll p-3.5 sm:p-4'
          }`}
        >
          <div ref={chatInnerRef} className={`min-h-full flex flex-col ${zenMode ? 'space-y-2.5' : 'space-y-4'}`}>
            {messages.length === 0 && (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-4 space-y-3">
            <div
              className={`w-12 h-12 border overflow-hidden flex items-center justify-center ${
                t.isTerminal ? 'rounded-none border-green-500' : 'rounded-xl border-cyan-500/35'
              } ${t.windowSubSurface}`}
            >
              {!avatarError ? (
                <img
                  src={assistantAvatarImg}
                  alt={copy.assistantTitle}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <MessageSquare className={`w-5 h-5 ${t.accentText}`} />
              )}
            </div>
            <p className={`text-xs sm:text-sm max-w-md leading-relaxed ${t.textMuted}`}>
              {copy.assistantEmpty}
            </p>
          </div>
        )}

        {messages.map((msg, idx) => {
          const isUser = msg.role === 'user';
          const isThisSpeaking = speakingId === msg.id;
          const isThisCopied = copiedId === msg.id;
          const isThisSavedNote = savedNoteId === msg.id;

          return (
            <div
              key={msg.id}
              className={
                zenMode
                  ? 'w-full flex flex-col gap-1'
                  : `flex gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`
              }
            >
              {/* Side Avatar in boxed mode only */}
              {!zenMode && (
                <div
                  className={`w-7 h-7 shrink-0 border overflow-hidden flex items-center justify-center mt-0.5 ${
                    t.isTerminal ? 'rounded-none' : 'rounded-lg'
                  } ${
                    isUser
                      ? `${t.accentBg} ${t.isTerminal ? 'text-black border-green-400' : 'text-white border-transparent'}`
                      : `${t.windowSubSurface} ${t.textSecondary}`
                  }`}
                >
                  {isUser ? (
                    <User className="w-3.5 h-3.5" />
                  ) : !avatarError ? (
                    <img
                      src={assistantAvatarImg}
                      alt={copy.assistantTitle}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Bot className="w-3.5 h-3.5" />
                  )}
                </div>
              )}

              {/* Bubble + Action Buttons */}
              <div
                className={
                  zenMode
                    ? 'w-full flex flex-col gap-1'
                    : `max-w-[90%] flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`
                }
              >
                <div
                  className={`w-full border ${
                    zenMode ? 'px-3 py-2.5 sm:px-4' : 'px-3.5 py-2.5'
                  } text-sm text-start ${t.innerRadius} ${
                    isUser
                      ? `${t.accentSoft}`
                      : `${t.windowSubSurface} ${t.textPrimary}`
                  }`}
                >
                  {zenMode && (
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <div
                        className={`w-5 h-5 shrink-0 border overflow-hidden flex items-center justify-center ${
                          t.isTerminal ? 'rounded-none' : 'rounded-md'
                        } ${
                          isUser
                            ? `${t.accentBg} ${t.isTerminal ? 'text-black border-green-400' : 'text-white border-transparent'}`
                            : `${t.windowSurface} ${t.textSecondary}`
                        }`}
                      >
                        {isUser ? (
                          <User className="w-3 h-3" />
                        ) : !avatarError ? (
                          <img
                            src={assistantAvatarImg}
                            alt={copy.assistantTitle}
                            referrerPolicy="no-referrer"
                            onError={() => setAvatarError(true)}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Bot className="w-3 h-3" />
                        )}
                      </div>
                      <span className={`text-[11px] font-semibold ${isUser ? t.accentText : t.textSecondary}`}>
                        {isUser ? (isRtl ? 'أنت' : 'You') : copy.assistantTitle}
                      </span>
                    </div>
                  )}
                  {msg.streaming && !msg.text ? (
                    <div className={`flex items-center gap-2 text-xs ${t.accentText}`}>
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                      <span>{copy.assistantStreaming}</span>
                    </div>
                  ) : (
                    <div
                      dir={isRtl ? 'rtl' : 'ltr'}
                      className={`prose prose-rtl prose-sm max-w-none prose-p:leading-relaxed prose-code:font-mono ${t.proseClass}`}
                    >
                      <ReactMarkdown>{msg.text}</ReactMarkdown>
                      {msg.streaming && (
                        <span
                          aria-hidden="true"
                          className={`inline-block w-1.5 h-3.5 ms-1 align-middle animate-pulse ${t.accentBg}`}
                        />
                      )}
                    </div>
                  )}

                  {/* Grounded Real-World Web Sources */}
                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className={`mt-2.5 pt-2 border-t ${t.border} space-y-1.5`}>
                      <div className={`flex items-center gap-1.5 text-[11px] font-medium ${t.textMuted}`}>
                        <Globe className="w-3 h-3 shrink-0" />
                        <span>{copy.sourcesTitle}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src) => (
                          <a
                            key={src.uri}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 border text-[11px] max-w-[230px] truncate transition-colors ${t.btnRadius} ${t.secondaryBtn}`}
                          >
                            <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                            <span className="truncate">{src.title}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Per-Message Interactive Action Bar */}
                {!msg.streaming && msg.text && (
                  <div className="flex flex-wrap items-center gap-1 px-0.5">
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(msg)}
                      className={`h-6 px-1.5 text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${t.btnRadius} ${t.ghostBtn}`}
                    >
                      {isThisCopied ? (
                        <>
                          <Check className={`w-3 h-3 ${t.accentText}`} />
                          <span className={t.accentText}>{copy.msgCopied}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>{copy.msgCopy}</span>
                        </>
                      )}
                    </button>

                    {!isUser && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSpeakMessage(msg)}
                          className={`h-6 px-1.5 text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${t.btnRadius} ${t.ghostBtn}`}
                        >
                          {isThisSpeaking ? (
                            <>
                              <VolumeX className={`w-3 h-3 ${t.accentText}`} />
                              <span className={t.accentText}>{copy.msgStopAudio}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" />
                              <span>{copy.msgListen}</span>
                            </>
                          )}
                        </button>

                        {onAppendToScratchpad && (
                          <button
                            type="button"
                            onClick={() => handleSaveMessageToNote(msg)}
                            className={`h-6 px-1.5 text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${t.btnRadius} ${t.ghostBtn}`}
                          >
                            {isThisSavedNote ? (
                              <>
                                <Check className={`w-3 h-3 ${t.accentText}`} />
                                <span className={t.accentText}>{copy.msgSavedNote}</span>
                              </>
                            ) : (
                              <>
                                <StickyNote className="w-3 h-3" />
                                <span>{copy.msgSaveNote}</span>
                              </>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleQuoteMessage(msg)}
                          className={`h-6 px-1.5 text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${t.btnRadius} ${t.ghostBtn}`}
                        >
                          <Quote className="w-3 h-3" />
                          <span>{copy.msgQuote}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRegenerateMessage(idx)}
                          disabled={isStreaming}
                          className={`h-6 px-1.5 text-[11px] flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 ${t.btnRadius} ${t.ghostBtn}`}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{copy.msgRegenerate}</span>
                        </button>
                      </>
                    )}

                    {isUser && (
                      <button
                        type="button"
                        onClick={() => handleReuseUserMessage(msg)}
                        className={`h-6 px-1.5 text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${t.btnRadius} ${t.ghostBtn}`}
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{copy.msgReuse}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteMessage(msg.id)}
                      title={copy.msgDelete}
                      aria-label={copy.msgDelete}
                      className={`h-6 px-1.5 text-[11px] flex items-center gap-1 transition-colors cursor-pointer ${t.btnRadius} ${t.dangerGhostBtn}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
          </div>
        </div>

        {showJumpBottom && messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              isPinnedRef.current = true;
              setShowJumpBottom(false);
              snapChatToBottom();
            }}
            className={`absolute bottom-3 end-3 z-10 h-8 px-2.5 border text-xs font-medium shadow-md flex items-center gap-1.5 cursor-pointer transition-all ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
          >
            <ArrowDown className="w-3.5 h-3.5" />
            <span>{isStreaming ? copy.followLive : copy.scrollToBottom}</span>
          </button>
        )}
      </div>

      {/* Dynamic Contextual & Real-World Suggestions Strip */}
      <div
        className={`shrink-0 ${
          zenMode ? 'px-3 sm:px-5 py-2 space-y-1.5' : 'px-3.5 py-2.5 space-y-2'
        } border-t ${t.windowSubSurface} ${t.border}`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowSuggestions((v) => !v)}
            className="flex items-center gap-1.5 min-w-0 cursor-pointer text-start"
          >
            <Radar className={`w-3.5 h-3.5 shrink-0 ${t.accentText}`} />
            <span className={`text-[11px] font-semibold truncate ${t.textSecondary}`}>
              {copy.suggestionsTitle}
            </span>
            {showSuggestions ? (
              <ChevronDown className={`w-3 h-3 shrink-0 ${t.textMuted}`} />
            ) : (
              <ChevronUp className={`w-3 h-3 shrink-0 ${t.textMuted}`} />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSuggestions(true);
              fetchDynamicSuggestions(messages, true);
            }}
            disabled={loadingSuggestions}
            className={`h-6 px-2 text-[11px] flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${t.btnRadius} ${t.ghostBtn}`}
          >
            <RefreshCw className={`w-3 h-3 ${loadingSuggestions ? 'animate-spin' : ''}`} />
            <span>{copy.refreshSuggestions}</span>
          </button>
        </div>

        {showSuggestions && (
          <>
            {worldBrief && (
              <p className={`text-[11px] leading-snug line-clamp-2 ${t.textMuted}`}>
                {worldBrief}
              </p>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              {visibleSuggestions.map((action) => (
                <button
                  key={action}
                  type="button"
                  disabled={isStreaming}
                  onClick={() => handleSendMessage(action)}
                  className={`w-full min-h-[30px] px-2.5 py-1.5 text-[11px] font-medium leading-snug text-start border transition-all flex items-center cursor-pointer disabled:opacity-45 ${t.btnRadius} ${t.secondaryBtn} ${t.accentRing}`}
                >
                  <span className="line-clamp-2">{action}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Live Stream Composer Bar */}
      <div
        className={`shrink-0 ${
          zenMode
            ? 'px-3 sm:px-5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]'
            : 'p-2.5'
        } border-t ${t.windowHeader}`}
      >
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            dir={isRtl ? 'rtl' : 'ltr'}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage(input);
              }
            }}
            placeholder={copy.assistantPlaceholder}
            className={`flex-1 min-w-0 h-9 px-3 text-sm text-start border transition-all ${t.innerRadius} ${t.inputBg} outline-none`}
            disabled={isStreaming}
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={handleStopStreaming}
              className={`h-9 px-3.5 border text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${t.btnRadius} ${
                t.isTerminal
                  ? 'border-red-500 text-red-400 hover:bg-red-500/15'
                  : t.isLight
                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
              } ${t.accentRing}`}
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>{copy.assistantStop}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSendMessage(input)}
              disabled={!input.trim()}
              title={copy.assistantSend}
              aria-label={copy.assistantSend}
              className={`h-9 px-3.5 flex items-center justify-center gap-1.5 text-xs font-semibold transition-all shrink-0 cursor-pointer disabled:cursor-not-allowed ${t.btnRadius} ${t.primaryBtn} ${t.accentRing}`}
            >
              <Send className="w-3.5 h-3.5 rtl:-scale-x-100" />
              <span className="hidden sm:inline">{copy.assistantSend}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
