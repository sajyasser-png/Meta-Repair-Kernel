export type AgentType = 'archeologist' | 'telemetry' | 'architect';

export interface AgentState {
  status: 'idle' | 'running' | 'completed';
  content: string;
  timeMs?: number;
  startTime?: number;
  ttftMs?: number;
  score?: number;
}

export type ThemeType = 'system' | 'dark-cyan' | 'cosmic-slate' | 'terminal-brutalist' | 'clean-light' | 'midnight-purple' | 'sunset-orange';
export type ResolvedThemeType = Exclude<ThemeType, 'system'>;

export const THEME_CLASSES: Record<ThemeType, string> = {
  'system': 'bg-slate-950 text-slate-200 selection:bg-cyan-900 selection:text-cyan-50',
  'dark-cyan': 'bg-slate-950 text-slate-200 selection:bg-cyan-900 selection:text-cyan-50',
  'cosmic-slate': 'bg-[#0f111a] text-[#8f93a2] selection:bg-[#4d6a8a] selection:text-white',
  'terminal-brutalist': 'bg-black text-green-500 selection:bg-green-500 selection:text-black font-mono',
  'clean-light': 'bg-zinc-50 text-zinc-900 selection:bg-zinc-200 selection:text-zinc-900',
  'midnight-purple': 'bg-[#0d0914] text-[#c4b5fd] selection:bg-[#5b21b6] selection:text-white',
  'sunset-orange': 'bg-[#1c1917] text-[#fdba74] selection:bg-[#ea580c] selection:text-white',
};

export interface EngineConfig {
  model: string;
  temperature: number;
  maxTokens: number;
  archeologistInstructions?: string;
  telemetryInstructions?: string;
  architectInstructions?: string;
}

export interface PresetProfile {
  name: string;
  config: EngineConfig;
}

export type AssistantPersonaMode = 'architect' | 'rapid' | 'deep' | 'mentor';

export interface GroundedSource {
  uri: string;
  title: string;
}

export interface AssistantSettings {
  personaMode: AssistantPersonaMode;
  enableWebSearch: boolean;
  syncScratchpad: boolean;
  customInstructions: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp?: number;
  streaming?: boolean;
  error?: boolean;
  sources?: GroundedSource[];
  personaMode?: AssistantPersonaMode;
}

export interface DiagnosticRecord {
  id: string;
  timestamp: number;
  defect: string;
  archeologist: string;
  telemetry: string;
  architect: string;
  modelUsed: string;
  batchId?: string;
  batchIndex?: number;
  batchTotal?: number;
}
