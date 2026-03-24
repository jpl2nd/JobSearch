import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import dotenv from "dotenv";

dotenv.config();

const rootDir = process.cwd();
const appDataDir = path.join(os.homedir(), "AppData", "Local", "JobSearchAI");
const uploadDir = path.join(appDataDir, "uploads");
const logDir = path.join(appDataDir, "logs");
const crawlDir = path.join(appDataDir, "crawls");
const dbPath = path.join(appDataDir, "jobsearch.db");

for (const dir of [appDataDir, uploadDir, logDir, crawlDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const config = {
  rootDir,
  appDataDir,
  uploadDir,
  logDir,
  crawlDir,
  dbPath,
  port: Number(process.env.PORT ?? 4010),
  uiOrigin: process.env.UI_ORIGIN ?? "http://localhost:5173",
  defaultLlmHostType: (process.env.LLM_HOST_TYPE as "ollama" | "lmstudio" | undefined) ?? "ollama",
  defaultLlmBaseUrl: process.env.LLM_BASE_URL ?? "http://localhost:11434/v1",
  defaultLlmModel: process.env.LLM_MODEL ?? "llama3.2:3b",
  timeZone: process.env.TZ ?? "America/New_York",
  serviceName: "JobSearchAIService"
};
