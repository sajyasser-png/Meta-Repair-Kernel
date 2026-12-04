import React from 'react';
import { Search, Activity, Wrench, Check, Loader2 } from 'lucide-react';
import { AgentState, AgentType, ThemeType } from '../types';
import { THEME_TOKENS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface PipelineProgressProps {
  appTheme: ThemeType;
  lang: Lang;
  agents: Record<AgentType, AgentState>;
  onSelectStage?: (agent: AgentType) => void;
}

export function PipelineProgress({
  appTheme,
  lang,
  agents,
  onSelectStage,
}: PipelineProgressProps) {
  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];

  const steps: Array<{
    id: AgentType;
    index: string;
    label: string;
    icon: typeof Search;
  }> = [
    { id: 'archeologist', index: '01', label: copy.stageArch, icon: Search },
    { id: 'telemetry', index: '02', label: copy.stageTel, icon: Activity },
    { id: 'architect', index: '03', label: copy.stagePatch, icon: Wrench },
  ];

  const completedCount = steps.filter((s) => agents[s.id].status === 'completed').length;
  const runningCount = steps.filter((s) => agents[s.id].status === 'running').length;
  const percent = Math.min(100, Math.round(((completedCount + runningCount * 0.5) / steps.length) * 100));

  return (
    <section
      id="pipeline-progress-section"
      aria-label={copy.pipelineTitle}
      className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}
    >
      {/* Window bar header */}
      <div className={`px-4 py-2.5 border-b flex items-center justify-between gap-4 ${t.windowHeader}`}>
        <span className={`text-xs font-semibold tracking-wide ${t.textSecondary}`}>
          {copy.pipelineTitle}
        </span>
        <span className={`text-xs font-mono tabular-nums ${t.accentText}`}>
          {percent}%
        </span>
      </div>

      {/* Continuous progress track bar */}
      <div className={`w-full h-1 ${t.isTerminal ? 'bg-green-950' : t.isLight ? 'bg-zinc-200' : 'bg-white/6'}`}>
        <div
          className={`h-full transition-all duration-500 ${
            t.isTerminal ? 'bg-green-400' : completedCount === 3 ? 'bg-emerald-500' : t.accentBg
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* Interactive 3-step selector bar */}
      <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
        {steps.map((step) => {
          const state = agents[step.id];
          const isRunning = state.status === 'running';
          const isCompleted = state.status === 'completed';
          const Icon = step.icon;

          const stepBorder = isRunning
            ? t.accentBorder
            : isCompleted
            ? t.isTerminal
              ? 'border-green-500/70'
              : t.isLight
              ? 'border-emerald-300'
              : 'border-emerald-500/35'
            : t.border;

          const stepBg = isRunning
            ? t.isTerminal
              ? 'bg-green-500/15'
              : t.isLight
              ? 'bg-zinc-50'
              : 'bg-white/[0.04]'
            : isCompleted
            ? t.isTerminal
              ? 'bg-green-950/30'
              : t.isLight
              ? 'bg-emerald-50/50'
              : 'bg-emerald-500/[0.06]'
            : t.windowSubSurface;

          const iconWrap = isRunning
            ? `${t.accentBg} ${t.isTerminal ? 'text-black' : 'text-white'}`
            : isCompleted
            ? t.isTerminal
              ? 'bg-green-500/20 text-green-400 border border-green-500/60'
              : t.isLight
              ? 'bg-emerald-600 text-white'
              : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
            : t.isTerminal
            ? 'bg-black text-green-700 border border-green-900'
            : t.isLight
            ? 'bg-zinc-200/80 text-zinc-500'
            : 'bg-white/6 text-slate-500';

          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelectStage?.(step.id)}
              className={`w-full px-3 py-2.5 border ${stepBorder} ${stepBg} ${t.innerRadius} ${t.accentRing} flex items-center gap-3 text-start transition-all duration-150 hover:brightness-105 active:scale-[0.99] cursor-pointer`}
            >
              <div className={`w-8 h-8 shrink-0 flex items-center justify-center ${t.isTerminal ? 'rounded-none' : 'rounded-lg'} transition-colors ${iconWrap}`}>
                {isRunning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : isCompleted ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Icon className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold truncate ${isRunning || isCompleted ? t.textPrimary : t.textMuted}`}>
                    {step.index}. {step.label}
                  </span>
                </div>
                <div className={`text-[11px] font-mono tabular-nums mt-0.5 flex items-center gap-1.5 ${
                  isRunning
                    ? t.accentText
                    : isCompleted
                    ? t.isTerminal
                      ? 'text-green-400/80'
                      : t.isLight
                      ? 'text-emerald-700'
                      : 'text-emerald-400/90'
                    : t.textMuted
                }`}>
                  <span>
                    {isRunning ? copy.statusRunning : isCompleted ? copy.statusDone : copy.statusIdle}
                  </span>
                  {state.timeMs && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{(state.timeMs / 1000).toFixed(2)}s</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
