import crypto from "node:crypto";

import type { Job, SearchProfile, SearchResultCandidate } from "@jobsearch/shared";

import { generateText } from "../lib/llm-provider.js";
import { scoreByKeywords } from "../lib/heuristics.js";

function extractJsonObject(text: string) {
  const match = text.match(/\{[\s\S]*\}/);
  return match ? match[0] : text;
}

export async function expandSearchTerms(profile: SearchProfile, resumeText?: string) {
  const baseTerms = [...profile.keywords];
  if (!profile.llmSearchExpansionEnabled) {
    return baseTerms;
  }

  let responseText = "";
  try {
    responseText = await generateText([
      "Return 4 concise job search terms, one per line.",
      `Keywords: ${profile.keywords.join(", ")}`,
      `Boolean query: ${profile.booleanQuery ?? "none"}`,
      `Resume context: ${resumeText?.slice(0, 1500) ?? "none"}`
    ].join("\n"));
  } catch {
    return baseTerms;
  }
  const text = responseText
    .split("\n")
    .map((line) => line.replace(/^[\-\d\.\s]+/, "").trim())
    .filter(Boolean);

  return Array.from(new Set([...baseTerms, ...text])).slice(0, 8);
}

export async function rankCandidate(candidate: SearchResultCandidate, profile: SearchProfile, resumeText?: string) {
  const body = `${candidate.title ?? ""}\n${candidate.company ?? ""}\n${candidate.description ?? ""}\n${candidate.location ?? ""}`;
  const heuristic = scoreByKeywords(body, profile.keywords);
  const fallbackReason = heuristic.matches.length
    ? `Matched keywords: ${heuristic.matches.join(", ")}`
    : "Matched configured search terms.";

  try {
    const responseText = await generateText([
      "Return only compact JSON.",
      "Schema: {\"fitScore\": number between 0 and 1, \"fitReason\": string under 160 characters}.",
      `Keywords: ${profile.keywords.join(", ")}`,
      `Boolean query: ${profile.booleanQuery ?? "none"}`,
      `Resume snippet: ${resumeText?.slice(0, 1800) ?? "none"}`,
      `Candidate: ${JSON.stringify(candidate)}`
    ].join("\n"));
    const parsed = JSON.parse(extractJsonObject(responseText)) as { fitScore: number; fitReason: string };
    if (typeof parsed.fitScore === "number" && typeof parsed.fitReason === "string") {
      return {
        fitScore: Math.max(0, Math.min(1, parsed.fitScore)),
        fitReason: parsed.fitReason.slice(0, 160)
      };
    }
  } catch {
    return {
      fitScore: Math.round((0.5 + heuristic.score) * 100) / 100,
      fitReason: fallbackReason
    };
  }
  return {
    fitScore: Math.round((0.5 + heuristic.score) * 100) / 100,
    fitReason: fallbackReason
  };
}

export function toJob(candidate: SearchResultCandidate, ranking: Pick<Job, "fitScore" | "fitReason">): Job {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    sourceSite: candidate.sourceSite,
    sourcePostingId: candidate.sourcePostingId,
    postingUrl: candidate.postingUrl,
    company: candidate.company ?? "Unknown company",
    title: candidate.title ?? "Unknown title",
    description: candidate.description ?? "",
    location: candidate.location ?? "Unknown",
    workMode: candidate.workMode ?? "unknown",
    salary: candidate.salary,
    status: "saved",
    fitScore: ranking.fitScore,
    fitReason: ranking.fitReason,
    discoveredAt: now,
    lastSeenAt: now
  };
}
