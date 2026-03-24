import type { SearchProfile } from "@jobsearch/shared";

import { config } from "../config.js";
import { repository } from "../db.js";
import { createId } from "../lib/ids.js";

export function createDefaultProfile(enabledSites: SearchProfile["enabledSites"]): SearchProfile {
  return {
    id: createId("profile"),
    name: "Default Search",
    enabledSites,
    keywords: ["software engineer", "full stack", ".net", "azure"],
    booleanQuery: "\"software engineer\" AND (.NET OR C# OR TypeScript)",
    locationFilters: ["United States", "Remote"],
    workModePreferences: ["remote", "hybrid"],
    schedule: {
      cron: "0 */6 * * *",
      timezone: config.timeZone
    },
    resumeUseEnabled: true,
    llmSearchExpansionEnabled: true
  };
}

export function ensureDefaultProfile(enabledSites: SearchProfile["enabledSites"]) {
  const profiles = repository.getProfiles();
  if (profiles.length === 0) {
    repository.saveProfile(createDefaultProfile(enabledSites));
  }
}

