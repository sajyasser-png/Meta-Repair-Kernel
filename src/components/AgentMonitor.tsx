import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { CheckCircle2, Copy, Check, ChevronDown, ChevronUp, Maximize2, Minimize2 } from 'lucide-react';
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
}: AgentMonitorProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isExpandedView, setIsExpandedView] = useState(false);
  const [copied, setCopied] = useState(false);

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

  const handleCopy = async () => {
    if (!state.content) return;
    try {
      await navigator.clipboard.writeText(state.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      console.error('Copy failed', e);
    }
  };

  // Compact standby window when idle
  if (!isActive && !hasContent) {
    return (
      <article
        id={id}
        className={`border ${t.windowSurface} ${t.radius} px-4 py-3.5 flex items-center justify-between gap-4 transition-colors`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`w-9 h-9 shrink-0 border flex items-center justify-center ${
              t.isTerminal ? 'rounded-none' : 'rounded-lg'
            } ${t.windowSubSurface} ${t.textMuted}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className={`text-sm font-semibold truncate ${t.textSecondary}`}>{title}</h3>
            <p className={`text-xs truncate mt-0.5 ${t.textMuted}`}>{role}</p>
          </div>
        </div>
        <span className={`text-xs font-mono whitespace-nowrap shrink-0 ${t.textMuted}`}>
          {copy.awaitingInput}
        </span>
      </article>
    );
  }

  return (
    <article
      id={id}
      className={`border ${t.windowSurface} ${isRunning ? accent.activeBorder : ''} ${t.radius} overflow-hidden transition-all duration-200 ${
        isExpandedView ? 'ring-1 ring-current/15' : ''
      }`}
    >
      {/* Window Title Bar */}
      <div
        className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${t.windowHeader}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 shrink-0 border flex items-center justify-center ${
              t.isTerminal ? 'rounded-none' : 'rounded-lg'
            } ${accent.iconBg} ${accent.iconText}`}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className={`text-sm font-semibold truncate ${t.textPrimary}`}>{title}</h3>
            <p className={`text-xs truncate mt-0.5 ${t.textMuted}`}>{role}</p>
          </div>
        </div>

        {/* Unboxed Telemetry Metadata + Window Controls */}
        <div className="flex items-center gap-3 shrink-0">
          <div className={`hidden sm:flex items-center gap-2 text-xs font-mono tabular-nums ${t.textMuted}`}>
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

          {isRunning && (
            <div className={`flex items-center gap-2 text-xs font-medium ${accent.iconText}`}>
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
            <div className={`flex items-center gap-1.5 text-xs font-medium ${accent.iconText}`}>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="whitespace-nowrap">{copy.statusDone}</span>
            </div>
          )}

          {/* Window Action Buttons */}
          <div className={`flex items-center gap-1 ps-2 border-s ${t.border}`}>
            {hasContent && (
              <button
                type="button"
                onClick={handleCopy}
                title={copied ? copy.copied : copy.copyReport}
                aria-label={copied ? copy.copied : copy.copyReport}
                className={`h-8 px-2.5 flex items-center gap-1.5 text-xs font-medium ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all whitespace-nowrap shrink-0 cursor-pointer`}
              >
                {copied ? (
                  <>
                    <Check className={`w-3.5 h-3.5 ${accent.iconText}`} />
                    <span className={accent.iconText}>{copy.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">{copy.copyReport}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsExpandedView((v) => !v)}
              title={isExpandedView ? copy.restore : copy.maximize}
              aria-label={isExpandedView ? copy.restore : copy.maximize}
              className={`h-8 w-8 flex items-center justify-center ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all cursor-pointer`}
            >
              {isExpandedView ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsCollapsed((v) => !v)}
              title={isCollapsed ? copy.expand : copy.collapse}
              aria-label={isCollapsed ? copy.expand : copy.collapse}
              className={`h-8 w-8 flex items-center justify-center ${t.btnRadius} ${t.ghostBtn} ${t.accentRing} transition-all cursor-pointer`}
            >
              {isCollapsed ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronUp className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Window Content Viewport */}
      {!isCollapsed && (
        <div
          className={`px-5 py-4 sm:px-6 sm:py-5 overflow-y-auto transition-all ${
            isExpandedView ? 'max-h-[75vh]' : 'max-h-[540px]'
          }`}
        >
          {hasContent ? (
            <div
              dir={lang === 'ar' ? 'rtl' : 'auto'}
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
      )}
    </article>
  );
}
