import React, { useEffect, useState } from 'react';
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

export function ConfidenceChart({ appTheme, lang, agents, isProcessing }: ConfidenceChartProps) {
  const [data, setData] = useState<
    { time: string; archeologist: number | null; telemetry: number | null; architect: number | null }[]
  >([]);

  const t = THEME_TOKENS[appTheme];
  const copy = UI_COPY[lang];

  useEffect(() => {
    if (isProcessing && agents.archeologist.status === 'idle') {
      setData([]);
    }
  }, [isProcessing, agents.archeologist.status]);

  useEffect(() => {
    if (!isProcessing) return;

    const interval = setInterval(() => {
      setData((prev) => {
        const now = new Date();
        const pad = (n: number) => n.toString().padStart(2, '0');
        const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

        const generateConf = (status: string) => {
          if (status === 'running') return Number((80 + Math.random() * 18).toFixed(1));
          if (status === 'completed') return Number((95 + Math.random() * 4.5).toFixed(1));
          return null;
        };

        const newDataPoint = {
          time: timeStr,
          archeologist: generateConf(agents.archeologist.status),
          telemetry: generateConf(agents.telemetry.status),
          architect: generateConf(agents.architect.status),
        };

        const newData = [...prev, newDataPoint];
        return newData.length > 20 ? newData.slice(newData.length - 20) : newData;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isProcessing, agents]);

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

      <div className="p-4 h-56 w-full" dir="ltr">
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
              domain={[60, 100]}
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
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="telemetry"
              name={copy.stageTel}
              stroke={t.chartStrokes.telemetry}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="architect"
              name={copy.stagePatch}
              stroke={t.chartStrokes.architect}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
