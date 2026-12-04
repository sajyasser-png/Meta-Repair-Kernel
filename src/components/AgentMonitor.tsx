import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  CheckCircle2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  StickyNote,
  MessageSquare,
  ArrowDown,
} from 'lucide-react';
import { AgentState, ThemeType } from '../types';
import { THEME_TOKENS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface AgentMonitorProps {
  id?: string;
  title: string;
  role: string;
  icon: React.ReactNode;
  state: AgentState;
  colorTheme: 'emerald' | 'rose' | 'blue' | 'terminal';
  appTheme: ThemeType;
  lang: Lang;
  collapseSignal?: { collapsed: boolean; seq: number };
  zenMode?: boolean;
  zenShowIdle?: boolean;
  onSaveToNotes?: (text: string) => void;
  onAskAssistant?: (stageTitle: string, content: string) => void;
}

export function AgentMonitor({
  id,
  title,
  role,
  icon,
  state,
  colorTheme,
  appTheme,
  lang,
  collapseSignal,
  zenMode = false,
  zenShowIdle = false,
  onSaveToNotes,
  onAskAssistant,
}: AgentMonitorProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isExpandedView, setIsExpandedView] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [showFollowBtn, setShowFollowBtn] = useState(false);

  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const bodyContentRef = useRef<HTMLDivElement>(null);
  const isPinnedRef = useRef(true);
  const programmaticScrollRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);
  const prevStatusRef = useRef(state.status);

  useEffect(() => {
    if (collapseSignal && collapseSignal.seq > 0) {
      setIsCollapsed(collapseSignal.collapsed);
    }
  }, [collapseSignal]);

  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];

  const roleColorMap = {
    emerald: {
      iconText: t.isTerminal ? 'text-green-400' : t.isLight ? 'text-emerald-700' : 'text-emerald-400',
      iconBg: t.isTerminal
        ? 'bg-black border-green-500/70'
        : t.isLight
        ? 'bg-emerald-50 border-emerald-200'
        : 'bg-emerald-500/12 border-emerald-500/30',
      activeBorder: t.isTerminal
        ? 'border-green-500'
        : t.isLight
        ? 'border-emerald-300'
        : 'border-emerald-500/40',
      dot: t.isTerminal ? 'bg-green-400' : 'bg-emerald-500',
    },
    rose: {
      iconText: t.isTerminal ? 'text-green-400' : t.isLight ? 'text-rose-700' : 'text-rose-400',
      iconBg: t.isTerminal
        ? 'bg-black border-green-500/70'
        : t.isLight
        ? 'bg-rose-50 border-rose-200'
        : 'bg-rose-500/12 border-rose-500/30',
      activeBorder: t.isTerminal
        ? 'border-green-500'
        : t.isLight
        ? 'border-rose-300'
        : 'border-rose-500/40',
      dot: t.isTerminal ? 'bg-green-400' : 'bg-rose-500',
    },
    blue: {
      iconText: t.isTerminal ? 'text-green-400' : t.isLight ? 'text-sky-700' : 'text-sky-400',
      iconBg: t.isTerminal
        ? 'bg-black border-green-500/70'
        : t.isLight
        ? 'bg-sky-50 border-sky-200'
        : 'bg-sky-500/12 border-sky-500/30',
      activeBorder: t.isTerminal
        ? 'border-green-500'
        : t.isLight
        ? 'border-sky-300'
        : 'border-sky-500/40',
      dot: t.isTerminal ? 'bg-green-400' : 'bg-sky-500',
    },
    terminal: {
      iconText: 'text-green-400',
      iconBg: 'bg-black border-green-500/70',
      activeBorder: 'border-green-500',
      dot: 'bg-green-400',
    },
  };

  const accent = t.isTerminal ? roleColorMap.terminal : roleColorMap[colorTheme];
  const isActive = state.status !== 'idle';
  const isRunning = state.status === 'running';
  const isCompleted = state.status === 'completed';
  const hasContent = state.content.length > 0;

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!savedNote) return;
    const timer = window.setTimeout(() => setSavedNote(false), 1800);
    return () => window.clearTimeout(timer);
  }, [savedNote]);

  const snapBodyToBottom = useCallback(() => {
    if (zenMode) return;
    const el = bodyScrollRef.current;
    if (!el) return;
    programmaticScrollRef.current = true;
    el.scrollTop = el.scrollHeight;
    lastScrollTopRef.current = el.scrollTop;
    window.requestAnimationFrame(() => {
      programmaticScrollRef.current = false;
    });
  }, [zenMode]);

  useEffect(() => {
    if (prevStatusRef.current !== 'running' && state.status === 'running') {
      isPinnedRef.current = true;
      setShowFollowBtn(false);
    }
    if (state.status !== 'running') {
      setShowFollowBtn(false);
    }
    prevStatusRef.current = state.status;
  }, [state.status]);

  useEffect(() => {
    if (zenMode || isCollapsed || !isRunning) return;
    if (isPinnedRef.current) {
      const raf = window.requestAnimationFrame(snapBodyToBottom);
      return () => window.cancelAnimationFrame(raf);
    }
  }, [state.content, isRunning, isCollapsed, zenMode, snapBodyToBottom]);

  useEffect(() => {
    if (zenMode || isCollapsed) return;
    const contentEl = bodyContentRef.current;
    if (!contentEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (isRunning && isPinnedRef.current) {
        snapBodyToBottom();
      }
    });
    ro.observe(contentEl);
    return () => ro.disconnect();
  }, [zenMode, isCollapsed, isRunning, snapBodyToBottom]);

  const handleBodyScroll = () => {
    if (zenMode) return;
    const el = bodyScrollRef.current;
    if (!el) return;
    if (programmaticScrollRef.current) {
      lastScrollTopRef.current = el.scrollTop;
      return;
    }
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (el.scrollTop < lastScrollTopRef.current - 2 && dist > 16) {
      isPinnedRef.current = false;
      if (isRunning) setShowFollowBtn(true);
    } else if (dist <= 28) {
      isPinnedRef.current = true;
      setShowFollowBtn(false);
    } else if (dist > 48 && isRunning) {
      isPinnedRef.current = false;
      setShowFollowBtn(true);
    }
    lastScrollTopRef.current = el.scrollTop;
  };

  const handleBodyWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (zenMode) return;
    if (e.deltaY < 0) {
      isPinnedRef.current = false;
      if (isRunning) setShowFollowBtn(true);
    }
  };

  const handleBodyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (zenMode) return;
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleBodyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (zenMode) return;
    const startY = touchStartYRef.current;
    const currentY = e.touches[0]?.clientY;
    if (startY !== null && typeof currentY === 'number' && currentY - startY > 6) {
      isPinnedRef.current = false;
      if (isRunning) setShowFollowBtn(true);
    }
  };

  const handleCopy = async () => {
    if (!state.content) return;
    try {
      await navigator.clipboard.writeText(state.content);
      setCopied(true);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  const handleSaveNote = () => {
    if (!onSaveToNotes || !state.content) return;
    onSaveToNotes(`[${title}]\n${state.content}`);
    setSavedNote(true);
  };

  if (!isActive && !hasContent) {
    if (zenMode && !zenShowIdle) return null;
    return (
      <article
        id={id}
        className={`shrink-0 border ${t.windowSurface} ${t.radius} px-4 py-3 flex items-center justify-between gap-4 transition-colors`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-8 h-8 shrink-0 border flex items-center justify-center ${
              t.isTerminal ? 'rounded-none' : 'rounded-lg'
            } ${t.windowSubSurface} ${t.textMuted}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className={`text-xs font-semibold truncate ${t.textSecondary}`}>{title}</h3>
            <p className={`text-[11px] truncate mt-0.5 ${t.textMuted}`}>{role}</p>
          </div>
        </div>
        <span className={`text-[11px] font-mono whitespace-nowrap shrink-0 ${t.textMuted}`}>
          {copy.awaitingInput}
        </span>
      </article>
    );
  }

  return (
    <article
      id={id}
      className={`shrink-0 border ${t.windowSurface} ${isRunning ? accent.activeBorder : ''} ${t.radius} overflow-hidden transition-all duration-200 ${
        isExpandedView ? 'ring-1 ring-current/15' : ''
      }`}
    >
      {/* Window Title Bar */}
      <div
        className={`px-3.5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 ${t.windowHeader}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 shrink-0 border flex items-center justify-center ${
              t.isTerminal ? 'rounded-none' : 'rounded-lg'
            } ${accent.iconBg} ${accent.iconText}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className={`text-xs sm:text-sm font-semibold truncate ${t.textPrimary}`}>{title}</h3>
            {!zenMode && <p className={`text-[11px] truncate mt-0.5 ${t.textMuted}`}>{role}</p>}
          </div>
        </div>

        {/* Unboxed Telemetry Metadata + Compact Window Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {!zenMode && (
            <div className={`hidden sm:flex items-center gap-2 text-[11px] font-mono tabular-nums ${t.textMuted}`}>
              {state.timeMs !== undefined && <span dir="ltr">{(state.timeMs / 1000).toFixed(2)}s</span>}
              {state.timeMs !== undefined && state.ttftMs !== undefined && (
                <span aria-hidden="true">·</span>
              )}
              {state.ttftMs !== undefined && (
                <span>
                  {copy.ttftLabel} <span dir="ltr">{state.ttftMs}ms</span>
                </span>
              )}
              {state.score !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span dir="ltr" className={accent.iconText}>{state.score}%</span>
                </>
              )}
            </div>
          )}

          {isRunning && (
            <div className={`flex items-center gap-1.5 text-[11px] font-medium ${accent.iconText}`}>
              <span className="relative flex h-2 w-2 shrink-0">
                <span
                  className={`animate-ping absolute inline-flex h-full w-full rounded-full ${accent.dot} opacity-75`}
                />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${accent.dot}`} />
              </span>
              <span className="whitespace-nowrap">{copy.statusRunning}</span>
            </div>
          )}

          {isCompleted && (
            <div className={`flex items-center gap-1 text-[11px] font-medium ${accent.iconText}`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap hidden sm:inline">{copy.statusDone}</span>
            </div>
          )}

          {/* Compact Window Action Mini-Buttons */}
          <div className={`flex items-center gap-1 ps-2 border-s ${t.border}`}>
            {!zenMode && isRunning && showFollowBtn && (
              <button
                type="button"
                onClick={() => {
                  isPinnedRef.current = true;
                  setShowFollowBtn(false);
                  snapBodyToBottom();
                }}
                title={copy.followLive}
                aria-label={copy.followLive}
                className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium border ${t.btnRadius} ${t.accentSoft} ${t.accentRing} transition-all whitespace-nowrap shrink-0 cursor-pointer`}
              >
                <ArrowDown className="w-3 h-3" />
                <span className="hidden sm:inline">{copy.followLive}</span>
              </button>
            )}
            {hasContent && (
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  title={copied ? copy.copied : copy.copyReport}
                  aria-label={copied ? copy.copied : copy.copyReport}
                  className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all whitespace-nowrap shrink-0 cursor-pointer`}
                >
                  {copied ? (
                    <>
                      <Check className={`w-3 h-3 ${accent.iconText}`} />
                      <span className={accent.iconText}>{copy.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span className="hidden md:inline">{copy.copyReport}</span>
                    </>
                  )}
                </button>

                {isCompleted && onSaveToNotes && (
                  <button
                    type="button"
                    onClick={handleSaveNote}
                    title={savedNote ? copy.savedToNotesShort : copy.saveToNotesShort}
                    aria-label={savedNote ? copy.savedToNotesShort : copy.saveToNotesShort}
                    className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all whitespace-nowrap shrink-0 cursor-pointer`}
                  >
                    {savedNote ? (
                      <>
                        <Check className={`w-3 h-3 ${accent.iconText}`} />
                        <span className={accent.iconText}>{copy.savedToNotesShort}</span>
                      </>
                    ) : (
                      <>
                        <StickyNote className="w-3 h-3" />
                        <span className="hidden xl:inline">{copy.saveToNotesShort}</span>
                      </>
                    )}
                  </button>
                )}

                {isCompleted && onAskAssistant && (
                  <button
                    type="button"
                    onClick={() => onAskAssistant(title, state.content)}
                    title={copy.askAssistantShort}
                    aria-label={copy.askAssistantShort}
                    className={`h-7 px-2 flex items-center gap-1 text-[11px] font-medium ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all whitespace-nowrap shrink-0 cursor-pointer`}
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span className="hidden lg:inline">{copy.askAssistantShort}</span>
                  </button>
                )}
              </>
            )}
            {!zenMode && (
              <button
                type="button"
                onClick={() => setIsExpandedView((v) => !v)}
                title={isExpandedView ? copy.restore : copy.maximize}
                aria-label={isExpandedView ? copy.restore : copy.maximize}
                className={`h-7 w-7 flex items-center justify-center ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all cursor-pointer`}
              >
                {isExpandedView ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCollapsed((v) => !v)}
              title={isCollapsed ? copy.expand : copy.collapse}
              aria-label={isCollapsed ? copy.expand : copy.collapse}
              className={`h-7 w-7 flex items-center justify-center ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all cursor-pointer`}
            >
              {isCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Window Content Viewport */}
      {!isCollapsed && (
        <div
          ref={bodyScrollRef}
          onScroll={handleBodyScroll}
          onWheel={handleBodyWheel}
          onTouchStart={handleBodyTouchStart}
          onTouchMove={handleBodyTouchMove}
          className={`transition-all ${
            zenMode
              ? 'px-3 py-2.5 sm:px-4 sm:py-3 overflow-visible'
              : isExpandedView
              ? 'px-4 py-3.5 sm:px-5 sm:py-4 max-h-[75vh] overflow-y-auto kernel-scroll'
              : 'px-4 py-3.5 sm:px-5 sm:py-4 max-h-[480px] overflow-y-auto kernel-scroll'
          }`}
        >
          <div ref={bodyContentRef}>
            {hasContent ? (
              <div
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className={`prose prose-rtl ${t.proseClass} max-w-none prose-sm sm:prose-base prose-headings:font-semibold prose-headings:tracking-tight prose-p:leading-relaxed prose-code:font-mono prose-pre:rounded-lg`}
              >
                <ReactMarkdown
                  components={
                    lang === 'ar'
                      ? undefined
                      : {
                          p: ({ node: _node, ...props }) => <p dir="auto" {...props} />,
                          li: ({ node: _node, ...props }) => <li dir="auto" {...props} />,
                          h1: ({ node: _node, ...props }) => <h1 dir="auto" {...props} />,
                          h2: ({ node: _node, ...props }) => <h2 dir="auto" {...props} />,
                          h3: ({ node: _node, ...props }) => <h3 dir="auto" {...props} />,
                        }
                  }
                >
                  {state.content}
                </ReactMarkdown>
              </div>
            ) : (
              <div className="space-y-2.5 py-2 animate-pulse" aria-hidden="true">
                <div className={`h-3.5 w-3/4 rounded ${t.isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />
                <div className={`h-3.5 w-full rounded ${t.isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />
                <div className={`h-3.5 w-5/6 rounded ${t.isLight ? 'bg-zinc-200' : 'bg-white/10'}`} />
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
