import type { InvestigationJob, SearchOutcome, SearchProfile, SearchResultCandidate } from "@jobsearch/shared";

import { repository } from "../db.js";
import { createId } from "../lib/ids.js";
import { expandSearchTerms, rankCandidate, toJob } from "./llm-service.js";
import { getResumeText } from "./resume-service.js";
import { getSearchAdapters } from "./search-adapters.js";

function hasRequiredJobFields(candidate: SearchResultCandidate) {
  return Boolean(candidate.title && candidate.company && candidate.description && candidate.location && candidate.postingUrl);
}

export async function runSearch(profile: SearchProfile): Promise<SearchOutcome> {
  const serviceHealth = repository.getServiceHealth();
  repository.saveServiceHealth({
    ...serviceHealth,
    running: true,
    lastRunAt: new Date().toISOString(),
    lastError: undefined
  });

  try {
    const resumeText = await getResumeText();
    const terms = await expandSearchTerms(profile, resumeText);
    const adapters = getSearchAdapters(repository.getCustomSites());
    const enabled = adapters.filter((adapter) =>
      profile.enabledSites.includes(adapter.key as SearchProfile["enabledSites"][number]) || adapter.key === "custom"
    );

    let addedJobs = 0;
    let addedInvestigations = 0;
    let duplicatesSkipped = 0;

    for (const adapter of enabled) {
      const candidates = await adapter.search(profile, terms);
      for (const candidate of candidates) {
        if (repository.findJobByUrl(candidate.postingUrl) || repository.findInvestigationByUrl(candidate.postingUrl)) {
          duplicatesSkipped += 1;
          continue;
        }

        if (!hasRequiredJobFields(candidate)) {
          const item: InvestigationJob = {
            id: createId("investigation"),
            sourceSite: candidate.sourceSite,
            postingUrl: candidate.postingUrl,
            title: candidate.title ?? "Needs investigation",
            reasonToReview: candidate.fitReasonHint ?? "This lead looked relevant but had incomplete required fields.",
            rawSnapshotRef: candidate.rawSnapshotRef,
            status: "open"
          };
          repository.upsertInvestigation(item);
          addedInvestigations += 1;
          continue;
        }

        const ranking = await rankCandidate(candidate, profile, resumeText);
        repository.upsertJob(toJob(candidate, ranking));
        addedJobs += 1;
      }
    }

    repository.saveServiceHealth({
      running: false,
      lastSuccessAt: new Date().toISOString(),
      lastError: undefined
    });

    return { addedJobs, addedInvestigations, duplicatesSkipped };
  } catch (error) {
    repository.saveServiceHealth({
      running: false,
      lastError: error instanceof Error ? error.message : "Search failed"
    });
    throw error;
  }
}

