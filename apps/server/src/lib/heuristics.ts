import type { WorkMode } from "@jobsearch/shared";

export function detectWorkMode(input: string | undefined): WorkMode {
  const text = input?.toLowerCase() ?? "";
  if (text.includes("remote")) {
    return "remote";
  }
  if (text.includes("hybrid")) {
    return "hybrid";
  }
  if (text.includes("onsite") || text.includes("on-site")) {
    return "onsite";
  }
  return "unknown";
}

export function scoreByKeywords(text: string, keywords: string[]) {
  const lowered = text.toLowerCase();
  const matches = keywords.filter((keyword) => lowered.includes(keyword.toLowerCase()));
  return {
    score: Math.min(0.95, matches.length * 0.18),
    matches
  };
}

