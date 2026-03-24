import type {
  InvestigationJob,
  LlmPullRequest,
  LlmValidateRequest,
  SearchProfile,
  SiteCredential
} from "@jobsearch/shared";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";

import { repository } from "./db.js";
import { saveSecret } from "./lib/credentials.js";
import { saveUpload } from "./lib/files.js";
import { createId } from "./lib/ids.js";
import {
  getAvailableModels,
  pullModel,
  saveLlmApiKey,
  validateLlmEndpoint
} from "./lib/llm-provider.js";
import { importJobsSpreadsheet } from "./services/import-service.js";
import { ensureDefaultProfile } from "./services/profile-service.js";
import { getResumeText, setResumePath } from "./services/resume-service.js";
import { refreshSchedules } from "./services/scheduler-service.js";
import { runSearch } from "./services/search-service.js";

const upload = multer();
const router = Router();

const profileSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  enabledSites: z.array(z.enum(["linkedin", "indeed", "dice", "custom"])),
  keywords: z.array(z.string()),
  booleanQuery: z.string().optional(),
  locationFilters: z.array(z.string()),
  workModePreferences: z.array(z.enum(["remote", "hybrid", "onsite", "unknown"])),
  schedule: z.object({
    cron: z.string(),
    timezone: z.string()
  }),
  resumeUseEnabled: z.boolean(),
  llmSearchExpansionEnabled: z.boolean()
});

router.get("/bootstrap", async (_req, res) => {
  const llm = await validateLlmEndpoint();
  res.json({
    settings: repository.getSettings(),
    jobs: repository.getJobs(),
    investigations: repository.getInvestigations(),
    profiles: repository.getProfiles(),
    credentials: repository.getCredentials(),
    customSites: repository.getCustomSites(),
    serviceHealth: repository.getServiceHealth(),
    llm,
    resumeLoaded: Boolean(await getResumeText())
  });
});

router.post("/onboarding/complete", upload.fields([
  { name: "resume", maxCount: 1 },
  { name: "history", maxCount: 1 }
]), async (req, res, next) => {
  try {
    const files = req.files as Record<string, Express.Multer.File[]>;
    const payload = JSON.parse(String(req.body.payload)) as {
      linkedInProfileUrl?: string;
      enabledSites: Array<"linkedin" | "indeed" | "dice" | "custom">;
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
    };
    const resumePath = await saveUpload(files?.resume?.[0], "resume");
    const historyPath = await saveUpload(files?.history?.[0], "history");

    if (historyPath) {
      importJobsSpreadsheet(historyPath);
    }
    if (resumePath) {
      setResumePath(resumePath);
    }

    if (payload.llmApiKey) {
      await saveLlmApiKey(payload.llmApiKey);
    }

    if (payload.pullModelName) {
      await pullModel(payload.pullModelName, {
        hostType: payload.llmHostType,
        baseUrl: payload.llmBaseUrl,
        authMode: payload.llmApiKey ? "bearer" : "none",
        apiKey: payload.llmApiKey
      });
    }

    const llmStatus = await validateLlmEndpoint({
      hostType: payload.llmHostType,
      baseUrl: payload.llmBaseUrl,
      authMode: payload.llmApiKey ? "bearer" : "none",
      apiKey: payload.llmApiKey,
      selectedModel: payload.llmModel
    });
    if (!llmStatus.reachable || llmStatus.blockingError) {
      throw new Error(llmStatus.blockingError ?? "Unable to validate the configured LLM endpoint.");
    }

    for (const credential of payload.credentials) {
      if (!credential.password) {
        continue;
      }
      const secretRef = `site_${credential.siteKey}`;
      await saveSecret(secretRef, credential.username, credential.password);
      const metadata: SiteCredential = {
        siteKey: credential.siteKey,
        username: credential.username,
        secretRef,
        mfaMode: "manual",
        lastVerifiedAt: new Date().toISOString()
      };
      repository.saveCredential(metadata);
    }

    repository.saveSettings({
      llmHostType: payload.llmHostType,
      llmBaseUrl: payload.llmBaseUrl,
      llmModel: payload.llmModel,
      llmAuthMode: payload.llmApiKey ? "bearer" : "none",
      linkedInProfileUrl: payload.linkedInProfileUrl,
      resumePath,
      onboardingCompleted: true
    });
    ensureDefaultProfile(payload.enabledSites);
    refreshSchedules();
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.get("/llm/status", async (_req, res, next) => {
  try {
    res.json(await validateLlmEndpoint());
  } catch (error) {
    next(error);
  }
});

router.get("/llm/models", async (_req, res, next) => {
  try {
    res.json({
      models: await getAvailableModels()
    });
  } catch (error) {
    next(error);
  }
});

router.post("/llm/validate", async (req, res, next) => {
  try {
    const body = z.object({
      hostType: z.enum(["ollama", "lmstudio"]),
      baseUrl: z.string().url(),
      authMode: z.enum(["none", "bearer"]).optional(),
      apiKey: z.string().optional(),
      selectedModel: z.string().optional()
    }).parse(req.body) satisfies LlmValidateRequest & { selectedModel?: string };
    res.json(await validateLlmEndpoint(body));
  } catch (error) {
    next(error);
  }
});

router.post("/llm/pull", async (req, res, next) => {
  try {
    const body = z.object({
      hostType: z.enum(["ollama", "lmstudio"]),
      baseUrl: z.string().url(),
      authMode: z.enum(["none", "bearer"]).optional(),
      apiKey: z.string().optional(),
      model: z.string().min(1)
    }).parse(req.body) satisfies LlmPullRequest;
    await pullModel(body.model, body);
    res.json(await validateLlmEndpoint({
      hostType: body.hostType,
      baseUrl: body.baseUrl,
      authMode: body.authMode,
      apiKey: body.apiKey,
      selectedModel: body.model
    }));
  } catch (error) {
    next(error);
  }
});

router.get("/profiles", (_req, res) => {
  res.json(repository.getProfiles());
});

router.post("/settings/llm", async (req, res, next) => {
  try {
    const body = z.object({
      hostType: z.enum(["ollama", "lmstudio"]),
      baseUrl: z.string().url(),
      authMode: z.enum(["none", "bearer"]).optional(),
      apiKey: z.string().optional(),
      selectedModel: z.string().min(1)
    }).parse(req.body);

    const status = await validateLlmEndpoint({
      hostType: body.hostType,
      baseUrl: body.baseUrl,
      authMode: body.authMode,
      apiKey: body.apiKey,
      selectedModel: body.selectedModel
    });
    if (!status.reachable || (status.blockingError && !status.availableModels.some((model) => model.name === body.selectedModel))) {
      throw new Error(status.blockingError ?? "Unable to save the LLM settings.");
    }

    if (body.apiKey) {
      await saveLlmApiKey(body.apiKey);
    }

    repository.saveSettings({
      llmHostType: body.hostType,
      llmBaseUrl: body.baseUrl,
      llmModel: body.selectedModel,
      llmAuthMode: body.authMode ?? "none"
    });

    res.json({
      ok: true,
      llm: await validateLlmEndpoint()
    });
  } catch (error) {
    next(error);
  }
});

router.post("/profiles", (req, res) => {
  const parsed = profileSchema.parse(req.body);
  const profile: SearchProfile = {
    ...parsed,
    id: parsed.id ?? createId("profile")
  };
  repository.saveProfile(profile);
  refreshSchedules();
  res.json(profile);
});

router.delete("/profiles/:id", (req, res) => {
  repository.deleteProfile(req.params.id);
  refreshSchedules();
  res.json({ ok: true });
});

router.post("/search/run", async (req, res, next) => {
  try {
    const profile = repository.getProfiles().find((entry) => entry.id === String(req.body.profileId));
    if (!profile) {
      res.status(404).json({ message: "Profile not found" });
      return;
    }
    const outcome = await runSearch(profile);
    res.json(outcome);
  } catch (error) {
    next(error);
  }
});

router.post("/jobs/status", (req, res) => {
  const body = z.object({
    ids: z.array(z.string()),
    status: z.enum(["saved", "applied", "rejected", "interviewing"])
  }).parse(req.body);
  repository.updateJobStatus(body.ids, body.status);
  res.json({ ok: true });
});

router.delete("/jobs", (req, res) => {
  const body = z.object({ ids: z.array(z.string()) }).parse(req.body);
  repository.deleteJobs(body.ids);
  res.json({ ok: true });
});

router.patch("/investigations/:id", (req, res) => {
  const body = z.object({
    status: z.enum(["open", "dismissed", "promoted"])
  }).parse(req.body);
  repository.updateInvestigationStatus(req.params.id, body.status);
  res.json({ ok: true });
});

router.post("/custom-sites", async (req, res, next) => {
  try {
    const body = z.object({
      id: z.string().optional(),
      name: z.string(),
      url: z.string().url(),
      username: z.string().optional(),
      password: z.string().optional(),
      enabled: z.boolean(),
      notes: z.string().optional()
    }).parse(req.body);

    const id = body.id ?? createId("site");
    repository.saveCustomSite({
      id,
      name: body.name,
      url: body.url,
      username: body.username,
      enabled: body.enabled,
      notes: body.notes
    });

    if (body.username && body.password) {
      const secretRef = `site_${id}`;
      await saveSecret(secretRef, body.username, body.password);
      repository.saveCredential({
        siteKey: id,
        username: body.username,
        secretRef,
        mfaMode: "manual",
        lastVerifiedAt: new Date().toISOString()
      });
    }

    res.json({ ok: true, id });
  } catch (error) {
    next(error);
  }
});

router.get("/health", (_req, res) => {
  res.json(repository.getServiceHealth());
});

router.get("/service/install-command", (_req, res) => {
  res.json({
    command: "powershell -ExecutionPolicy Bypass -File scripts/install-service.ps1"
  });
});

router.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({
    message: error instanceof Error ? error.message : "Unknown server error"
  });
});

export { router };
