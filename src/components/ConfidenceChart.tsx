import React, { useEffect, useRef, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Activity } from 'lucide-react';
import { AgentState, AgentType, ThemeType } from '../types';
import { THEME_TOKENS } from '../themeTokens';
import { Lang, UI_COPY } from '../i18n';

interface ConfidenceChartProps {
  appTheme: ThemeType;
  lang: Lang;
  agents: Record<AgentType, AgentState>;
  isProcessing: boolean;
}

interface ChartPoint {
  time: string;
  archeologist: number | null;
  telemetry: number | null;
  architect: number | null;
}

function computeDeterministicConfidence(state: AgentState): number | null {
  if (state.status === 'idle') return null;
  if (state.status === 'completed') {
    return typeof state.score === 'number' ? state.score : 95;
  }
  const charLen = state.content.length;
  const progressBoost = Math.min(17.5, Math.log10(charLen + 10) * 5.2);
  const ttftPenalty = state.ttftMs && state.ttftMs > 3000 ? 1.5 : 0;
  return Number((77.5 + progressBoost - ttftPenalty).toFixed(1));
}

function formatTimeLabel(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function ConfidenceChart({ appTheme, lang, agents, isProcessing }: ConfidenceChartProps) {
  const [data, setData] = useState<ChartPoint[]>([]);
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const wasProcessingRef = useRef(false);
  const lastStaticSignatureRef = useRef<string>('');

  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];

  useEffect(() => {
    const sample = () => {
      const current = agentsRef.current;
      const point: ChartPoint = {
        time: formatTimeLabel(new Date()),
        archeologist: computeDeterministicConfidence(current.archeologist),
        telemetry: computeDeterministicConfidence(current.telemetry),
        architect: computeDeterministicConfidence(current.architect),
      };
      setData((prev) => {
        const next = [...prev, point];
        return next.length > 24 ? next.slice(next.length - 24) : next;
      });
    };

    if (isProcessing) {
      if (!wasProcessingRef.current) {
        setData([]);
        lastStaticSignatureRef.current = '';
        wasProcessingRef.current = true;
      }
      sample();
      const interval = window.setInterval(sample, 800);
      return () => window.clearInterval(interval);
    }

    if (wasProcessingRef.current) {
      wasProcessingRef.current = false;
      sample();
    }
  }, [isProcessing]);

  // Keep telemetry synced if a saved record is loaded directly or switched from history
  useEffect(() => {
    if (isProcessing) return;

    const allIdle =
      agents.archeologist.status === 'idle' &&
      agents.telemetry.status === 'idle' &&
      agents.architect.status === 'idle';

    if (allIdle) {
      if (data.length > 0) setData([]);
      lastStaticSignatureRef.current = '';
      return;
    }

    if (agents.architect.status === 'completed') {
      const signature = `${agents.archeologist.content.length}:${agents.telemetry.content.length}:${agents.architect.content.length}:${agents.architect.content.slice(0, 48)}`;
      if (data.length === 0 || (!wasProcessingRef.current && signature !== lastStaticSignatureRef.current && !agents.architect.timeMs)) {
        lastStaticSignatureRef.current = signature;
        const time = formatTimeLabel(new Date());
        setData([
          {
            time,
            archeologist: computeDeterministicConfidence(agents.archeologist),
            telemetry: computeDeterministicConfidence(agents.telemetry),
            architect: computeDeterministicConfidence(agents.architect),
          },
        ]);
      }
    }
  }, [isProcessing, agents, data.length]);

  if (data.length === 0 && !isProcessing) {
    return null;
  }

  return (
    <section
      aria-label={copy.confidenceTitle}
      className={`border ${t.windowSurface} ${t.radius} overflow-hidden transition-colors`}
    >
      <div className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 ${t.windowHeader}`}>
        <div className="flex items-center gap-2">
          <Activity className={`w-3.5 h-3.5 ${t.accentText}`} />
          <h3 className={`text-xs font-semibold tracking-wide ${t.textSecondary}`}>
            {copy.confidenceTitle}
          </h3>
        </div>
        <div className={`flex items-center gap-3 text-xs font-mono ${t.textMuted}`}>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: t.chartStrokes.archeologist }} />
            {copy.stageArch}
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: t.chartStrokes.telemetry }} />
            {copy.stageTel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 inline-block" style={{ backgroundColor: t.chartStrokes.architect }} />
            {copy.stagePatch}
          </span>
        </div>
      </div>

      <div className="p-4 h-52 w-full" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 8, left: -18, bottom: 2 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={t.chartGrid} vertical={false} />
            <XAxis
              dataKey="time"
              stroke={t.chartAxis}
              fontSize={10}
              tickLine={false}
              axisLine={false}
              tick={{ fill: t.chartAxis, fontFamily: 'var(--font-mono)' }}
            />
            <YAxis
              domain={[70, 100]}
              stroke={t.chartAxis}
              fontSize={10}
              tickLine={false}
              axisLine={false}
              tick={{ fill: t.chartAxis, fontFamily: 'var(--font-mono)' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: t.chartTooltipBg,
                borderColor: t.chartTooltipBorder,
                color: t.chartTooltipText,
                borderRadius: t.isTerminal ? '0px' : '8px',
                fontSize: '12px',
                fontFamily: 'var(--font-mono)',
              }}
            />
            <Line
              type="monotone"
              dataKey="archeologist"
              name={copy.stageArch}
              stroke={t.chartStrokes.archeologist}
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="telemetry"
              name={copy.stageTel}
              stroke={t.chartStrokes.telemetry}
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="architect"
              name={copy.stagePatch}
              stroke={t.chartStrokes.architect}
              strokeWidth={2}
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
