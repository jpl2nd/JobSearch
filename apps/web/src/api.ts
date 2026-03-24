import type { BootstrapResponse, LlmStatus, SearchProfile } from "@jobsearch/shared";

const API_BASE = "http://localhost:4010/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...init?.headers
    },
    ...init
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({ message: "Request failed" }));
    throw new Error(body.message ?? "Request failed");
  }

  return response.json() as Promise<T>;
}

export const api = {
  bootstrap: () => request<BootstrapResponse & { resumeLoaded: boolean }>("/bootstrap"),
  completeOnboarding: (payload: FormData) => request<{ ok: boolean }>("/onboarding/complete", { method: "POST", body: payload }),
  saveProfile: (profile: Omit<SearchProfile, "id"> & { id?: string }) => request<SearchProfile>("/profiles", { method: "POST", body: JSON.stringify(profile) }),
  runSearch: (profileId: string) => request<{ addedJobs: number; addedInvestigations: number; duplicatesSkipped: number }>("/search/run", {
    method: "POST",
    body: JSON.stringify({ profileId })
  }),
  updateJobStatus: (ids: string[], status: string) => request<{ ok: boolean }>("/jobs/status", {
    method: "POST",
    body: JSON.stringify({ ids, status })
  }),
  deleteJobs: (ids: string[]) => request<{ ok: boolean }>("/jobs", {
    method: "DELETE",
    body: JSON.stringify({ ids })
  }),
  updateInvestigation: (id: string, status: string) => request<{ ok: boolean }>(`/investigations/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  }),
  saveCustomSite: (payload: unknown) => request<{ ok: boolean; id: string }>("/custom-sites", {
    method: "POST",
    body: JSON.stringify(payload)
  }),
  getServiceCommand: () => request<{ command: string }>("/service/install-command"),
  validateLlm: (payload: { hostType: "ollama" | "lmstudio"; baseUrl: string; authMode?: "none" | "bearer"; apiKey?: string; selectedModel?: string }) =>
    request<LlmStatus>("/llm/validate", { method: "POST", body: JSON.stringify(payload) }),
  pullLlmModel: (payload: { hostType: "ollama" | "lmstudio"; baseUrl: string; authMode?: "none" | "bearer"; apiKey?: string; model: string }) =>
    request<LlmStatus>("/llm/pull", { method: "POST", body: JSON.stringify(payload) }),
  saveLlmSettings: (payload: { hostType: "ollama" | "lmstudio"; baseUrl: string; authMode?: "none" | "bearer"; apiKey?: string; selectedModel: string }) =>
    request<{ ok: boolean; llm: LlmStatus }>("/settings/llm", { method: "POST", body: JSON.stringify(payload) })
};
