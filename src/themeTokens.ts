import { ThemeType } from './types';

export interface ThemeTokens {
  isTerminal: boolean;
  isLight: boolean;
  pageBg: string;
  headerBg: string;
  windowSurface: string;
  windowHeader: string;
  windowSubSurface: string;
  border: string;
  divider: string;
  radius: string;
  innerRadius: string;
  btnRadius: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accentText: string;
  accentBg: string;
  accentBgHover: string;
  accentSoft: string;
  accentBorder: string;
  accentRing: string;
  primaryBtn: string;
  secondaryBtn: string;
  ghostBtn: string;
  dangerGhostBtn: string;
  inputBg: string;
  tabContainer: string;
  tabActive: string;
  tabInactive: string;
  sliderTrack: string;
  sliderThumbColor: string;
  proseClass: string;
  chartGrid: string;
  chartAxis: string;
  chartTooltipBg: string;
  chartTooltipBorder: string;
  chartTooltipText: string;
  chartStrokes: {
    archeologist: string;
    telemetry: string;
    architect: string;
  };
}

export const THEME_TOKENS: Record<ThemeType, ThemeTokens> = {
  'dark-cyan': {
    isTerminal: false,
    isLight: false,
    pageBg: 'bg-[#080d16] text-slate-200 selection:bg-cyan-500/30 selection:text-cyan-50',
    headerBg: 'bg-[#0b1220]/90 border-slate-800/80 backdrop-blur-md',
    windowSurface: 'bg-[#0e1626] border-slate-800/90 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]',
    windowHeader: 'bg-[#111b2e]/90 border-slate-800/80',
    windowSubSurface: 'bg-[#0a101d] border-slate-800/80',
    border: 'border-slate-800/90',
    divider: 'bg-slate-800/80',
    radius: 'rounded-xl',
    innerRadius: 'rounded-lg',
    btnRadius: 'rounded-lg',
    textPrimary: 'text-slate-100',
    textSecondary: 'text-slate-300',
    textMuted: 'text-slate-400',
    accentText: 'text-cyan-400',
    accentBg: 'bg-cyan-500',
    accentBgHover: 'hover:bg-cyan-400',
    accentSoft: 'bg-cyan-500/12 text-cyan-300 border-cyan-500/30',
    accentBorder: 'border-cyan-500/45',
    accentRing: 'focus-visible:ring-2 focus-visible:ring-cyan-500/60 focus-visible:outline-none',
    primaryBtn: 'bg-cyan-600 hover:bg-cyan-500 active:scale-[0.985] text-white border border-cyan-400/25 shadow-sm disabled:bg-slate-800/90 disabled:text-slate-500 disabled:border-slate-700/60 disabled:shadow-none',
    secondaryBtn: 'bg-slate-900/90 hover:bg-slate-800 active:scale-[0.985] text-slate-200 border border-slate-700/80 hover:border-slate-600 disabled:opacity-45',
    ghostBtn: 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 active:scale-[0.97]',
    dangerGhostBtn: 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/10',
    inputBg: 'bg-[#070c14] border-slate-800 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/70 focus:ring-2 focus:ring-cyan-500/20',
    tabContainer: 'bg-[#070c14] border border-slate-800/90',
    tabActive: 'bg-[#162238] text-slate-100 border border-slate-700/80 shadow-xs',
    tabInactive: 'text-slate-400 hover:text-slate-200 border border-transparent',
    sliderTrack: 'bg-slate-800',
    sliderThumbColor: 'text-cyan-400',
    proseClass: 'prose-invert prose-pre:bg-[#070c14] prose-pre:border prose-pre:border-slate-800',
    chartGrid: '#1e293b',
    chartAxis: '#94a3b8',
    chartTooltipBg: '#0b1220',
    chartTooltipBorder: '#334155',
    chartTooltipText: '#f1f5f9',
    chartStrokes: { archeologist: '#10b981', telemetry: '#f43f5e', architect: '#06b6d4' },
  },
  'cosmic-slate': {
    isTerminal: false,
    isLight: false,
    pageBg: 'bg-[#0e1118] text-slate-200 selection:bg-indigo-500/30 selection:text-indigo-50',
    headerBg: 'bg-[#121620]/90 border-[#232a3b] backdrop-blur-md',
    windowSurface: 'bg-[#151a26] border-[#252d40] shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]',
    windowHeader: 'bg-[#192030]/90 border-[#252d40]',
    windowSubSurface: 'bg-[#10141e] border-[#232a3b]',
    border: 'border-[#252d40]',
    divider: 'bg-[#252d40]',
    radius: 'rounded-xl',
    innerRadius: 'rounded-lg',
    btnRadius: 'rounded-lg',
    textPrimary: 'text-slate-100',
    textSecondary: 'text-slate-300',
    textMuted: 'text-[#8b95ad]',
    accentText: 'text-sky-400',
    accentBg: 'bg-sky-500',
    accentBgHover: 'hover:bg-sky-400',
    accentSoft: 'bg-sky-500/12 text-sky-300 border-sky-500/30',
    accentBorder: 'border-sky-400/45',
    accentRing: 'focus-visible:ring-2 focus-visible:ring-sky-400/60 focus-visible:outline-none',
    primaryBtn: 'bg-[#3b6696] hover:bg-[#4978ad] active:scale-[0.985] text-white border border-sky-300/20 shadow-sm disabled:bg-[#1e2536] disabled:text-slate-500 disabled:border-[#2a3347]',
    secondaryBtn: 'bg-[#1a202f] hover:bg-[#222a3d] active:scale-[0.985] text-slate-200 border border-[#2d364d] hover:border-[#3c4866] disabled:opacity-45',
    ghostBtn: 'text-[#8b95ad] hover:text-slate-100 hover:bg-[#222a3d] active:scale-[0.97]',
    dangerGhostBtn: 'text-[#8b95ad] hover:text-rose-400 hover:bg-rose-500/10',
    inputBg: 'bg-[#0d1017] border-[#252d40] text-slate-100 placeholder:text-[#5d667d] focus:border-sky-400/70 focus:ring-2 focus:ring-sky-400/20',
    tabContainer: 'bg-[#0d1017] border border-[#252d40]',
    tabActive: 'bg-[#20283a] text-slate-100 border border-[#34405c] shadow-xs',
    tabInactive: 'text-[#8b95ad] hover:text-slate-200 border border-transparent',
    sliderTrack: 'bg-[#252d40]',
    sliderThumbColor: 'text-sky-400',
    proseClass: 'prose-invert prose-pre:bg-[#0d1017] prose-pre:border prose-pre:border-[#252d40]',
    chartGrid: '#252d40',
    chartAxis: '#8b95ad',
    chartTooltipBg: '#121620',
    chartTooltipBorder: '#34405c',
    chartTooltipText: '#f1f5f9',
    chartStrokes: { archeologist: '#34d399', telemetry: '#fb7185', architect: '#38bdf8' },
  },
  'clean-light': {
    isTerminal: false,
    isLight: true,
    pageBg: 'bg-[#f4f5f7] text-zinc-900 selection:bg-zinc-900/10 selection:text-zinc-900',
    headerBg: 'bg-white/95 border-zinc-200/90 backdrop-blur-md',
    windowSurface: 'bg-white border-zinc-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
    windowHeader: 'bg-zinc-50/85 border-zinc-200/80',
    windowSubSurface: 'bg-zinc-50 border-zinc-200/80',
    border: 'border-zinc-200/90',
    divider: 'bg-zinc-200/80',
    radius: 'rounded-xl',
    innerRadius: 'rounded-lg',
    btnRadius: 'rounded-lg',
    textPrimary: 'text-zinc-900',
    textSecondary: 'text-zinc-700',
    textMuted: 'text-zinc-500',
    accentText: 'text-sky-700',
    accentBg: 'bg-zinc-900',
    accentBgHover: 'hover:bg-zinc-800',
    accentSoft: 'bg-sky-50 text-sky-800 border-sky-200',
    accentBorder: 'border-zinc-900/40',
    accentRing: 'focus-visible:ring-2 focus-visible:ring-zinc-900/30 focus-visible:outline-none',
    primaryBtn: 'bg-zinc-900 hover:bg-zinc-800 active:scale-[0.985] text-white border border-zinc-900 shadow-xs disabled:bg-zinc-200 disabled:text-zinc-400 disabled:border-zinc-200 disabled:shadow-none',
    secondaryBtn: 'bg-white hover:bg-zinc-50 active:scale-[0.985] text-zinc-700 border border-zinc-200 hover:border-zinc-300 shadow-[0_1px_1px_rgba(0,0,0,0.02)] disabled:opacity-45',
    ghostBtn: 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 active:scale-[0.97]',
    dangerGhostBtn: 'text-zinc-500 hover:text-rose-600 hover:bg-rose-50',
    inputBg: 'bg-zinc-50/80 border-zinc-200 text-zinc-900 placeholder:text-zinc-400 focus:bg-white focus:border-zinc-400 focus:ring-2 focus:ring-zinc-900/10',
    tabContainer: 'bg-zinc-100 border border-zinc-200/80',
    tabActive: 'bg-white text-zinc-900 border border-zinc-200/90 shadow-xs',
    tabInactive: 'text-zinc-500 hover:text-zinc-900 border border-transparent',
    sliderTrack: 'bg-zinc-200',
    sliderThumbColor: 'text-zinc-900',
    proseClass: 'prose-zinc prose-pre:bg-zinc-900 prose-pre:text-zinc-100 prose-pre:border prose-pre:border-zinc-800',
    chartGrid: '#e4e4e7',
    chartAxis: '#71717a',
    chartTooltipBg: '#ffffff',
    chartTooltipBorder: '#d4d4d8',
    chartTooltipText: '#18181b',
    chartStrokes: { archeologist: '#059669', telemetry: '#e11d48', architect: '#0284c7' },
  },
  'terminal-brutalist': {
    isTerminal: true,
    isLight: false,
    pageBg: 'bg-black text-green-400 selection:bg-green-500 selection:text-black font-mono',
    headerBg: 'bg-black border-green-500/70',
    windowSurface: 'bg-black border-green-500/65',
    windowHeader: 'bg-green-950/25 border-green-500/50',
    windowSubSurface: 'bg-black border-green-500/40',
    border: 'border-green-500/60',
    divider: 'bg-green-500/35',
    radius: 'rounded-none',
    innerRadius: 'rounded-none',
    btnRadius: 'rounded-none',
    textPrimary: 'text-green-400',
    textSecondary: 'text-green-400/90',
    textMuted: 'text-green-500/60',
    accentText: 'text-green-400',
    accentBg: 'bg-green-500',
    accentBgHover: 'hover:bg-green-400',
    accentSoft: 'bg-green-500/15 text-green-400 border-green-500/70',
    accentBorder: 'border-green-500',
    accentRing: 'focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:outline-none',
    primaryBtn: 'bg-green-500 hover:bg-green-400 active:scale-[0.99] text-black font-semibold border border-green-400 disabled:bg-green-950/40 disabled:text-green-800 disabled:border-green-900',
    secondaryBtn: 'bg-black hover:bg-green-500/15 active:scale-[0.99] text-green-400 border border-green-500/70 disabled:opacity-40',
    ghostBtn: 'text-green-500/70 hover:text-green-400 hover:bg-green-500/15',
    dangerGhostBtn: 'text-green-500/60 hover:text-red-400 hover:bg-red-500/15',
    inputBg: 'bg-black border-green-500/60 text-green-400 placeholder:text-green-800 focus:border-green-400 focus:ring-1 focus:ring-green-500',
    tabContainer: 'bg-black border border-green-500/60',
    tabActive: 'bg-green-500 text-black font-semibold border border-green-500',
    tabInactive: 'text-green-500/65 hover:text-green-400 hover:bg-green-500/10 border border-transparent',
    sliderTrack: 'bg-green-950',
    sliderThumbColor: 'text-green-400',
    proseClass: 'prose-invert prose-p:text-green-400 prose-headings:text-green-300 prose-strong:text-green-300 prose-li:text-green-400 prose-pre:bg-green-950/30 prose-pre:border prose-pre:border-green-500/40',
    chartGrid: '#14532d',
    chartAxis: '#4ade80',
    chartTooltipBg: '#000000',
    chartTooltipBorder: '#22c55e',
    chartTooltipText: '#4ade80',
    chartStrokes: { archeologist: '#4ade80', telemetry: '#22c55e', architect: '#86efac' },
  },
  'midnight-purple': {
    isTerminal: false,
    isLight: false,
    pageBg: 'bg-[#0b0812] text-violet-100 selection:bg-violet-500/35 selection:text-white',
    headerBg: 'bg-[#100b1a]/90 border-violet-900/50 backdrop-blur-md',
    windowSurface: 'bg-[#130e1f] border-violet-900/50 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]',
    windowHeader: 'bg-[#181127]/90 border-violet-900/45',
    windowSubSurface: 'bg-[#0e0a17] border-violet-900/45',
    border: 'border-violet-900/50',
    divider: 'bg-violet-900/45',
    radius: 'rounded-xl',
    innerRadius: 'rounded-lg',
    btnRadius: 'rounded-lg',
    textPrimary: 'text-violet-50',
    textSecondary: 'text-violet-200/90',
    textMuted: 'text-violet-300/60',
    accentText: 'text-violet-300',
    accentBg: 'bg-violet-600',
    accentBgHover: 'hover:bg-violet-500',
    accentSoft: 'bg-violet-500/15 text-violet-200 border-violet-500/35',
    accentBorder: 'border-violet-500/50',
    accentRing: 'focus-visible:ring-2 focus-visible:ring-violet-400/60 focus-visible:outline-none',
    primaryBtn: 'bg-violet-600 hover:bg-violet-500 active:scale-[0.985] text-white border border-violet-400/25 shadow-sm disabled:bg-violet-950/60 disabled:text-violet-400/40 disabled:border-violet-900/40',
    secondaryBtn: 'bg-[#1a132b] hover:bg-[#23193a] active:scale-[0.985] text-violet-100 border border-violet-800/60 hover:border-violet-700/70 disabled:opacity-45',
    ghostBtn: 'text-violet-300/70 hover:text-violet-50 hover:bg-violet-900/40 active:scale-[0.97]',
    dangerGhostBtn: 'text-violet-300/60 hover:text-rose-400 hover:bg-rose-500/10',
    inputBg: 'bg-[#0a0711] border-violet-900/60 text-violet-100 placeholder:text-violet-400/40 focus:border-violet-400/70 focus:ring-2 focus:ring-violet-500/20',
    tabContainer: 'bg-[#0a0711] border border-violet-900/55',
    tabActive: 'bg-[#211738] text-violet-50 border border-violet-700/60 shadow-xs',
    tabInactive: 'text-violet-300/60 hover:text-violet-100 border border-transparent',
    sliderTrack: 'bg-violet-950',
    sliderThumbColor: 'text-violet-400',
    proseClass: 'prose-invert prose-pre:bg-[#0a0711] prose-pre:border prose-pre:border-violet-900/60',
    chartGrid: '#2e1065',
    chartAxis: '#a78bfa',
    chartTooltipBg: '#100b1a',
    chartTooltipBorder: '#5b21b6',
    chartTooltipText: '#f5f3ff',
    chartStrokes: { archeologist: '#34d399', telemetry: '#fb7185', architect: '#a78bfa' },
  },
  'sunset-orange': {
    isTerminal: false,
    isLight: false,
    pageBg: 'bg-[#161210] text-stone-200 selection:bg-orange-500/35 selection:text-orange-50',
    headerBg: 'bg-[#1c1714]/90 border-orange-950/80 backdrop-blur-md',
    windowSurface: 'bg-[#201a17] border-stone-800/90 shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]',
    windowHeader: 'bg-[#261f1b]/90 border-stone-800/80',
    windowSubSurface: 'bg-[#191412] border-stone-800/80',
    border: 'border-stone-800/90',
    divider: 'bg-stone-800/80',
    radius: 'rounded-xl',
    innerRadius: 'rounded-lg',
    btnRadius: 'rounded-lg',
    textPrimary: 'text-stone-100',
    textSecondary: 'text-stone-300',
    textMuted: 'text-stone-400',
    accentText: 'text-amber-400',
    accentBg: 'bg-orange-600',
    accentBgHover: 'hover:bg-orange-500',
    accentSoft: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    accentBorder: 'border-orange-500/50',
    accentRing: 'focus-visible:ring-2 focus-visible:ring-orange-500/60 focus-visible:outline-none',
    primaryBtn: 'bg-orange-600 hover:bg-orange-500 active:scale-[0.985] text-white border border-orange-400/25 shadow-sm disabled:bg-stone-800 disabled:text-stone-500 disabled:border-stone-700',
    secondaryBtn: 'bg-[#261f1b] hover:bg-[#312823] active:scale-[0.985] text-stone-200 border border-stone-700/80 hover:border-stone-600 disabled:opacity-45',
    ghostBtn: 'text-stone-400 hover:text-stone-100 hover:bg-stone-800/80 active:scale-[0.97]',
    dangerGhostBtn: 'text-stone-400 hover:text-rose-400 hover:bg-rose-500/10',
    inputBg: 'bg-[#14100e] border-stone-800 text-stone-100 placeholder:text-stone-500 focus:border-orange-500/70 focus:ring-2 focus:ring-orange-500/20',
    tabContainer: 'bg-[#14100e] border border-stone-800/90',
    tabActive: 'bg-[#2c231f] text-stone-100 border border-stone-700/80 shadow-xs',
    tabInactive: 'text-stone-400 hover:text-stone-200 border border-transparent',
    sliderTrack: 'bg-stone-800',
    sliderThumbColor: 'text-orange-400',
    proseClass: 'prose-invert prose-pre:bg-[#14100e] prose-pre:border prose-pre:border-stone-800',
    chartGrid: '#292524',
    chartAxis: '#a8a29e',
    chartTooltipBg: '#1c1714',
    chartTooltipBorder: '#57534e',
    chartTooltipText: '#fafaf9',
    chartStrokes: { archeologist: '#34d399', telemetry: '#fb7185', architect: '#fb923c' },
  },
};

export const THEME_OPTIONS: Array<{
  id: ThemeType;
  labelEn: string;
  labelAr: string;
  swatchBg: string;
  swatchAccent: string;
}> = [
  { id: 'dark-cyan', labelEn: 'Dark Cyan', labelAr: 'داكن سماوي', swatchBg: '#0e1626', swatchAccent: '#06b6d4' },
  { id: 'cosmic-slate', labelEn: 'Cosmic Slate', labelAr: 'سليت كوني', swatchBg: '#151a26', swatchAccent: '#38bdf8' },
  { id: 'clean-light', labelEn: 'Clean Light', labelAr: 'فاتح نقي', swatchBg: '#ffffff', swatchAccent: '#18181b' },
  { id: 'terminal-brutalist', labelEn: 'Terminal', labelAr: 'طرفية', swatchBg: '#000000', swatchAccent: '#22c55e' },
  { id: 'midnight-purple', labelEn: 'Midnight', labelAr: 'منتصف الليل', swatchBg: '#130e1f', swatchAccent: '#8b5cf6' },
  { id: 'sunset-orange', labelEn: 'Sunset', labelAr: 'غروب دافئ', swatchBg: '#201a17', swatchAccent: '#f97316' },
];
