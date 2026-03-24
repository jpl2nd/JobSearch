export const jobStatuses = ["saved", "applied", "rejected", "interviewing"] as const;
export type JobStatus = (typeof jobStatuses)[number];

export const workModes = ["remote", "hybrid", "onsite", "unknown"] as const;
export type WorkMode = (typeof workModes)[number];

export type SourceSite = "linkedin" | "indeed" | "dice" | "custom";

export interface Job {
  id: string;
  sourceSite: SourceSite;
  sourcePostingId?: string;
  postingUrl: string;
  company: string;
  title: string;
  description: string;
  location: string;
  workMode: WorkMode;
  salary?: string;
  status: JobStatus;
  fitScore?: number;
  fitReason?: string;
  discoveredAt: string;
  lastSeenAt: string;
}

export interface InvestigationJob {
  id: string;
  sourceSite: SourceSite;
  postingUrl: string;
  title: string;
  reasonToReview: string;
  rawSnapshotRef?: string;
  status: "open" | "dismissed" | "promoted";
}

export interface SearchSchedule {
  cron: string;
  timezone: string;
}

export interface SearchProfile {
  id: string;
  name: string;
  enabledSites: SourceSite[];
  keywords: string[];
  booleanQuery?: string;
  locationFilters: string[];
  workModePreferences: WorkMode[];
  schedule: SearchSchedule;
  resumeUseEnabled: boolean;
  llmSearchExpansionEnabled: boolean;
}

export interface SiteCredential {
  siteKey: string;
  username: string;
  secretRef: string;
  mfaMode?: "none" | "totp" | "sms" | "manual";
  lastVerifiedAt?: string;
}

export interface CustomSite {
  id: string;
  name: string;
  url: string;
  username?: string;
  enabled: boolean;
  notes?: string;
}

export interface AppSettings {
  llmHostType: "ollama" | "lmstudio";
  llmBaseUrl: string;
  llmModel: string;
  llmAuthMode: "none" | "bearer";
  linkedInProfileUrl?: string;
  resumePath?: string;
  onboardingCompleted: boolean;
  autoStartService: boolean;
}

export interface LlmModelInfo {
  name: string;
  size?: number;
  parameterSize?: string;
  family?: string;
  digest?: string;
  modifiedAt?: string;
  recommended: boolean;
}

export interface LlmStatus {
  hostType: "ollama" | "lmstudio";
  reachable: boolean;
  baseUrl: string;
  authMode: "none" | "bearer";
  selectedModel?: string;
  availableModels: LlmModelInfo[];
  pullSupported: boolean;
  blockingError?: string;
}

export interface ServiceHealth {
  running: boolean;
  lastRunAt?: string;
  lastSuccessAt?: string;
  lastError?: string;
  pendingUserAction?: {
    siteKey: string;
    message: string;
  };
}

export interface RunSearchRequest {
  profileId: string;
}

export interface BootstrapResponse {
  settings: AppSettings;
  jobs: Job[];
  investigations: InvestigationJob[];
  profiles: SearchProfile[];
  credentials: SiteCredential[];
  customSites: CustomSite[];
  serviceHealth: ServiceHealth;
  llm: LlmStatus;
}

export interface OnboardingPayload {
  linkedInProfileUrl?: string;
  enabledSites: SourceSite[];
  llmHostType: "ollama" | "lmstudio";
  llmBaseUrl: string;
  llmModel: string;
  llmApiKey?: string;
  pullModelName?: string;
  credentials: Array<{
    siteKey: string;
    username: string;
    password?: string;
  }>;
}

export interface SearchResultCandidate {
  sourceSite: SourceSite;
  postingUrl: string;
  sourcePostingId?: string;
  title?: string;
  company?: string;
  description?: string;
  location?: string;
  salary?: string;
  workMode?: WorkMode;
  fitReasonHint?: string;
  rawSnapshotRef?: string;
}

export interface SearchOutcome {
  addedJobs: number;
  addedInvestigations: number;
  duplicatesSkipped: number;
}

export interface LlmValidateRequest {
  hostType: "ollama" | "lmstudio";
  baseUrl: string;
  authMode?: "none" | "bearer";
  apiKey?: string;
}

export interface LlmPullRequest extends LlmValidateRequest {
  model: string;
}
