import type { LlmModelInfo, LlmStatus } from "@jobsearch/shared";

import { config } from "../config.js";
import { repository } from "../db.js";
import { getSecret, saveSecret } from "./credentials.js";

const LLM_SECRET_REF = "llm_api_key";

const recommendedModelPatterns = [
  "llama3.2:1b",
  "llama3.2:3b",
  "qwen2.5:3b",
  "qwen2.5:7b",
  "phi3:mini",
  "mistral:7b",
  "gemma2:2b",
  "gemma2:9b"
];

function normalizeBaseUrl(baseUrl: string) {
  return baseUrl.replace(/\/+$/, "");
}

function toOpenAiCompatibleBaseUrl(baseUrl: string) {
  const normalized = normalizeBaseUrl(baseUrl);
  return normalized.endsWith("/v1") ? normalized : `${normalized}/v1`;
}

function toProviderRoot(baseUrl: string) {
  return normalizeBaseUrl(baseUrl).replace(/\/v1$/, "");
}

function isRecommendedModel(name: string) {
  const lowered = name.toLowerCase();
  return recommendedModelPatterns.some((pattern) => lowered.includes(pattern));
}

export async function saveLlmApiKey(apiKey: string) {
  await saveSecret(LLM_SECRET_REF, "default", apiKey);
}

export async function getLlmApiKey() {
  return getSecret(LLM_SECRET_REF, "default");
}

function buildHeaders(apiKey: string | undefined, authMode: "none" | "bearer") {
  const headers: Record<string, string> = {
    "Content-Type": "application/json"
  };
  if (authMode === "bearer" && apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  return headers;
}

async function providerRequest<T>(
  path: string,
  init?: RequestInit,
  override?: {
    baseUrl?: string;
    authMode?: "none" | "bearer";
    apiKey?: string;
  }
): Promise<T> {
  const settings = repository.getSettings();
  const baseUrl = toOpenAiCompatibleBaseUrl(override?.baseUrl ?? settings.llmBaseUrl ?? config.defaultLlmBaseUrl);
  const authMode = override?.authMode ?? settings.llmAuthMode;
  const apiKey = override?.apiKey ?? await getLlmApiKey();
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      ...buildHeaders(apiKey ?? undefined, authMode),
      ...(init?.headers ?? {})
    }
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`LLM endpoint request failed (${response.status}): ${text || response.statusText}`);
  }

  return response.json() as Promise<T>;
}

export async function getAvailableModels(override?: {
  hostType?: "ollama" | "lmstudio";
  baseUrl?: string;
  authMode?: "none" | "bearer";
  apiKey?: string;
}): Promise<LlmModelInfo[]> {
  const response = await providerRequest<{ data?: Array<{
    id: string;
    object?: string;
    owned_by?: string;
  }> }>("/models", { method: "GET" }, override);

  return (response.data ?? []).map((model) => ({
    name: model.id,
    family: model.owned_by,
    recommended: isRecommendedModel(model.id)
  }));
}

export async function validateLlmEndpoint(input?: {
  hostType?: "ollama" | "lmstudio";
  baseUrl?: string;
  authMode?: "none" | "bearer";
  apiKey?: string;
  selectedModel?: string;
}): Promise<LlmStatus> {
  const settings = repository.getSettings();
  const hostType = input?.hostType ?? settings.llmHostType;
  const baseUrl = input?.baseUrl ?? settings.llmBaseUrl;
  const authMode = input?.authMode ?? settings.llmAuthMode;
  const selectedModel = input?.selectedModel ?? settings.llmModel;

  try {
    const models = await getAvailableModels({
      hostType,
      baseUrl,
      authMode,
      apiKey: input?.apiKey
    });
    const modelNames = models.map((model) => model.name);
    const selectedMissing = selectedModel ? !modelNames.includes(selectedModel) : true;
    const blockingError = models.length === 0
      ? `${hostType === "ollama" ? "Ollama" : "LM Studio"} is reachable, but no models were exposed by the OpenAI-compatible /models endpoint.`
      : selectedMissing
        ? "Select a model exposed by this LLM host before onboarding can finish."
        : undefined;

    return {
      hostType,
      reachable: true,
      baseUrl,
      authMode,
      selectedModel,
      availableModels: models,
      pullSupported: hostType === "ollama",
      blockingError
    };
  } catch (error) {
    return {
      hostType,
      reachable: false,
      baseUrl,
      authMode,
      selectedModel,
      availableModels: [],
      pullSupported: hostType === "ollama",
      blockingError: error instanceof Error ? error.message : "Unable to reach the configured LLM endpoint."
    };
  }
}

export async function pullModel(model: string, override?: {
  hostType?: "ollama" | "lmstudio";
  baseUrl?: string;
  authMode?: "none" | "bearer";
  apiKey?: string;
}) {
  const settings = repository.getSettings();
  const hostType = override?.hostType ?? settings.llmHostType;
  if (hostType !== "ollama") {
    throw new Error("Model pull is only supported when the selected host type is Ollama.");
  }

  const baseUrl = toProviderRoot(override?.baseUrl ?? settings.llmBaseUrl);
  const authMode = override?.authMode ?? settings.llmAuthMode;
  const apiKey = override?.apiKey ?? await getLlmApiKey();

  const response = await fetch(`${baseUrl}/api/pull`, {
    method: "POST",
    headers: buildHeaders(apiKey ?? undefined, authMode),
    body: JSON.stringify({
      name: model,
      stream: false
    })
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Model pull failed (${response.status}): ${text || response.statusText}`);
  }

  return response.json();
}

export async function generateText(prompt: string) {
  const settings = repository.getSettings();
  const response = await providerRequest<{ choices?: Array<{ message?: { content?: string } }> }>("/chat/completions", {
    method: "POST",
    body: JSON.stringify({
      model: settings.llmModel,
      messages: [
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: 0.2,
      max_tokens: 256
    })
  });

  return response.choices?.[0]?.message?.content ?? "";
}
