import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Database, Layers, Clock, Cpu } from 'lucide-react';
import { ThemeType, DiagnosticRecord, AgentState, AgentType } from '../types';
import { THEME_TOKENS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface SummaryStatsProps {
  appTheme: ThemeType;
  lang: Lang;
  agents: Record<AgentType, AgentState>;
  sessionTimeMs?: number;
  sessionTokens?: number;
  historyVersion: number;
}

export function SummaryStats({
  appTheme,
  lang,
  agents,
  sessionTimeMs,
  sessionTokens,
  historyVersion,
}: SummaryStatsProps) {
  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);
  const runStartRef = useRef<number | null>(null);

  const totalRuns = useMemo(() => {
    try {
      const history: DiagnosticRecord[] = JSON.parse(
        localStorage.getItem('meta_repair_history') || '[]'
      );
      return history.length;
    } catch {
      return 0;
    }
  }, [historyVersion]);

  const completedStages = [
    agents.archeologist.status,
    agents.telemetry.status,
    agents.architect.status,
  ].filter((s) => s === 'completed').length;

  const runningStage = [
    agents.archeologist.status,
    agents.telemetry.status,
    agents.architect.status,
  ].some((s) => s === 'running');

  const allIdle =
    agents.archeologist.status === 'idle' &&
    agents.telemetry.status === 'idle' &&
    agents.architect.status === 'idle';

  useEffect(() => {
    if (allIdle) {
      runStartRef.current = null;
      setLiveElapsedMs(0);
      return;
    }
    if (!runningStage) {
      return;
    }
    if (!runStartRef.current) {
      runStartRef.current = Date.now();
    }
    const timer = window.setInterval(() => {
      if (runStartRef.current) {
        setLiveElapsedMs(Date.now() - runStartRef.current);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [runningStage, allIdle]);

  const displayTimeMs =
    runningStage && liveElapsedMs > 0
      ? liveElapsedMs
      : sessionTimeMs && sessionTimeMs > 0
      ? sessionTimeMs
      : liveElapsedMs;

  const timeStr = displayTimeMs > 0 ? `${(displayTimeMs / 1000).toFixed(1)}s` : '—';
  const tokensStr = sessionTokens ? `~${sessionTokens.toLocaleString()}` : '—';

  const metrics = [
    {
      label: copy.historicRuns,
      value: totalRuns.toString(),
      icon: Database,
      accent: t.accentText,
    },
    {
      label: copy.completedStages,
      value: `${completedStages} / 3`,
      icon: Layers,
      accent:
        completedStages === 3
          ? t.isTerminal
            ? 'text-green-400'
            : t.isLight
            ? 'text-emerald-700'
            : 'text-emerald-400'
          : runningStage
          ? t.accentText
          : t.textPrimary,
      progress: (completedStages / 3) * 100,
    },
    {
      label: copy.sessionTime,
      value: timeStr,
      icon: Clock,
      accent: t.isTerminal
        ? 'text-green-400'
        : t.isLight
        ? 'text-amber-700'
        : 'text-amber-400',
    },
    {
      label: copy.estTokens,
      value: tokensStr,
      icon: Cpu,
      accent: t.isTerminal
        ? 'text-green-400'
        : t.isLight
        ? 'text-indigo-700'
        : 'text-indigo-400',
    },
  ];

  return (
    <section
      aria-label="Diagnostic telemetry summary"
      className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}
    >
      <div className={`grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x rtl:lg:divide-x-reverse ${t.isTerminal ? 'divide-green-500/40' : t.isLight ? 'divide-zinc-200/80' : 'divide-white/8'}`}>
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <div key={metric.label} className="px-4 py-3.5 flex flex-col justify-between gap-1.5">
              <div className={`flex items-center justify-between gap-2 text-xs font-medium ${t.textMuted}`}>
                <span className="truncate">{metric.label}</span>
                <Icon className="w-3.5 h-3.5 shrink-0 opacity-75" />
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className={`text-lg font-semibold font-mono tabular-nums tracking-tight ${metric.accent}`}>
                  {metric.value}
                </span>
                {metric.progress !== undefined && (
                  <div className={`w-14 h-1.5 overflow-hidden ${t.isTerminal ? 'bg-green-950 rounded-none' : t.isLight ? 'bg-zinc-200 rounded-full' : 'bg-white/10 rounded-full'}`}>
                    <div
                      className={`h-full transition-all duration-300 ${t.isTerminal ? 'bg-green-400' : completedStages === 3 ? 'bg-emerald-500' : t.accentBg}`}
                      style={{ width: `${metric.progress}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
