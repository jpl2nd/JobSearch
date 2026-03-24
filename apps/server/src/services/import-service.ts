import path from "node:path";

import XLSX from "xlsx";
import type { Job } from "@jobsearch/shared";

import { repository } from "../db.js";
import { createId } from "../lib/ids.js";

function valueOf(row: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = row[key];
    if (value) {
      return String(value).trim();
    }
  }
  return "";
}

export function importJobsSpreadsheet(filePath: string) {
  const workbook = XLSX.readFile(filePath);
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);
  const now = new Date().toISOString();

  for (const row of rows) {
    const postingUrl = valueOf(row, ["Posting Url", "Link", "URL", "Apply Link"]);
    const title = valueOf(row, ["Job Title", "Title", "Position"]) || path.basename(postingUrl || "Imported Job");
    const company = valueOf(row, ["Company", "Employer"]) || "Imported";
    if (!postingUrl || repository.findJobByUrl(postingUrl)) {
      continue;
    }

    const job: Job = {
      id: createId("job"),
      sourceSite: "custom",
      postingUrl,
      company,
      title,
      description: valueOf(row, ["Description", "Notes"]) || "Imported from user spreadsheet.",
      location: valueOf(row, ["Location", "City", "State"]) || "Unknown",
      workMode: "unknown",
      salary: valueOf(row, ["Salary", "Compensation"]) || undefined,
      status: "applied",
      discoveredAt: now,
      lastSeenAt: now
    };
    repository.upsertJob(job);
  }
}

