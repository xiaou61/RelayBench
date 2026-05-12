export type ProviderType = "openai_compatible" | "custom";
export type StationStatus = "healthy" | "warning" | "critical";
export type CheckLogType = "speed";
export type TestScenario = "basic" | "complex";
export type LocalSkillSource = "codex" | "agents";
export type TestModelPreset =
  | "gpt-5.5"
  | "gpt-5"
  | "gpt-4.1"
  | "gpt-4o-mini"
  | "claude-3-5-haiku"
  | "claude-3-7-sonnet"
  | "gemini-2.0-flash"
  | "gemini-2.5-pro"
  | "qwen-plus"
  | "deepseek-chat"
  | "custom";

export type LocalSkill = {
  id: string;
  slug: string;
  name: string;
  description: string;
  title: string;
  headings: string[];
  skillFile: string;
  source: LocalSkillSource;
  sourceLabel: string;
};

export type SpeedMetrics = {
  model?: string;
  scenario?: TestScenario;
  skillId?: string;
  skillName?: string;
  skillSource?: LocalSkillSource;
  firstTokenMs?: number | null;
  totalMs?: number | null;
  outputTokens?: number | null;
  outputTokensEstimated?: boolean;
  tokensPerSecond?: number | null;
};

export type Station = {
  id: string;
  baseUrl: string;
  apiKey: string;
  apiKeyPreview: string;
  testModelPreset?: TestModelPreset;
  customTestModel?: string;
  providerType: ProviderType;
  enabled: boolean;
  avgLatencyMs?: number | null;
  successRate?: number | null;
  lastCheckedAt?: string;
  lastSucceededAt?: string;
  lastTestOk?: boolean;
  lastError: string;
  status: StationStatus;
  speedMetrics?: SpeedMetrics;
  createdAt: string;
  updatedAt: string;
};

export type StationCheckLog = {
  id: string;
  stationId: string;
  stationName: string;
  type: CheckLogType;
  success: boolean;
  message: string;
  latencyMs?: number | null;
  firstTokenMs?: number | null;
  outputTokens?: number | null;
  tokensPerSecond?: number | null;
  model?: string;
  scenario?: TestScenario;
  skillId?: string;
  skillName?: string;
  skillSource?: LocalSkillSource;
  createdAt: string;
};

export type DashboardSummary = {
  stationCount: number;
  onlineCount: number;
  averageLatencyMs: number;
  averageFirstTokenMs: number;
};

export type RankingRow = {
  rank: number;
  stationId: string;
  stationName: string;
  avgLatencyMs: number;
  firstTokenMs: number;
  successRate: number;
  status: StationStatus;
  score: number;
  model?: string;
  scenario?: TestScenario;
  skillName?: string;
  tokensPerSecond?: number | null;
};
