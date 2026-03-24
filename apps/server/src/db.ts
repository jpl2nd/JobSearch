import Database from "better-sqlite3";

import type {
  AppSettings,
  CustomSite,
  InvestigationJob,
  Job,
  LlmStatus,
  SearchProfile,
  ServiceHealth,
  SiteCredential
} from "@jobsearch/shared";

import { config } from "./config.js";

type DatabaseRow = Record<string, unknown>;

const db = new Database(config.dbPath);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS app_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    llmHostType TEXT NOT NULL DEFAULT 'ollama',
    llmBaseUrl TEXT NOT NULL DEFAULT 'http://localhost:11434/v1',
    llmModel TEXT NOT NULL DEFAULT 'llama3.2:3b',
    llmAuthMode TEXT NOT NULL DEFAULT 'none',
    linkedInProfileUrl TEXT,
    resumePath TEXT,
    onboardingCompleted INTEGER NOT NULL DEFAULT 0,
    autoStartService INTEGER NOT NULL DEFAULT 0
  );

  INSERT OR IGNORE INTO app_settings (id) VALUES (1);

  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    sourceSite TEXT NOT NULL,
    sourcePostingId TEXT,
    postingUrl TEXT NOT NULL,
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    location TEXT NOT NULL,
    workMode TEXT NOT NULL,
    salary TEXT,
    status TEXT NOT NULL,
    fitScore REAL,
    fitReason TEXT,
    discoveredAt TEXT NOT NULL,
    lastSeenAt TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_url ON jobs(postingUrl);

  CREATE TABLE IF NOT EXISTS investigations (
    id TEXT PRIMARY KEY,
    sourceSite TEXT NOT NULL,
    postingUrl TEXT NOT NULL,
    title TEXT NOT NULL,
    reasonToReview TEXT NOT NULL,
    rawSnapshotRef TEXT,
    status TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_investigations_url ON investigations(postingUrl);

  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credentials (
    siteKey TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    secretRef TEXT NOT NULL,
    mfaMode TEXT,
    lastVerifiedAt TEXT
  );

  CREATE TABLE IF NOT EXISTS custom_sites (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    username TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS service_health (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    running INTEGER NOT NULL DEFAULT 0,
    lastRunAt TEXT,
    lastSuccessAt TEXT,
    lastError TEXT,
    pendingUserAction TEXT
  );

  INSERT OR IGNORE INTO service_health (id) VALUES (1);
`);

const appSettingsColumns = db.prepare("PRAGMA table_info(app_settings)").all() as Array<{ name: string }>;
const appSettingsColumnNames = new Set(appSettingsColumns.map((column) => column.name));

function ensureColumn(name: string, sql: string) {
  if (!appSettingsColumnNames.has(name)) {
    db.exec(sql);
  }
}

ensureColumn("llmHostType", "ALTER TABLE app_settings ADD COLUMN llmHostType TEXT NOT NULL DEFAULT 'ollama'");
ensureColumn("llmBaseUrl", "ALTER TABLE app_settings ADD COLUMN llmBaseUrl TEXT NOT NULL DEFAULT 'http://localhost:11434/v1'");
ensureColumn("llmModel", "ALTER TABLE app_settings ADD COLUMN llmModel TEXT NOT NULL DEFAULT 'llama3.2:3b'");
ensureColumn("llmAuthMode", "ALTER TABLE app_settings ADD COLUMN llmAuthMode TEXT NOT NULL DEFAULT 'none'");
if (appSettingsColumnNames.has("openAiModel")) {
  db.exec("UPDATE app_settings SET llmModel = COALESCE(NULLIF(openAiModel, ''), llmModel) WHERE llmModel IS NULL OR llmModel = ''");
}
if (appSettingsColumnNames.has("ollamaBaseUrl")) {
  db.exec("UPDATE app_settings SET llmBaseUrl = COALESCE(NULLIF(ollamaBaseUrl, ''), llmBaseUrl) WHERE llmBaseUrl IS NULL OR llmBaseUrl = ''");
}
if (appSettingsColumnNames.has("ollamaModel")) {
  db.exec("UPDATE app_settings SET llmModel = COALESCE(NULLIF(ollamaModel, ''), llmModel) WHERE llmModel IS NULL OR llmModel = ''");
}
if (appSettingsColumnNames.has("ollamaAuthMode")) {
  db.exec("UPDATE app_settings SET llmAuthMode = COALESCE(NULLIF(ollamaAuthMode, ''), llmAuthMode) WHERE llmAuthMode IS NULL OR llmAuthMode = ''");
}

function parseJsonColumn<T>(rows: Array<{ json: string }>): T[] {
  return rows.map((row) => JSON.parse(row.json) as T);
}

export const repository = {
  getSettings(): AppSettings {
    const row = db.prepare("SELECT * FROM app_settings WHERE id = 1").get() as DatabaseRow;
    return {
      llmHostType: row.llmHostType ? String(row.llmHostType) as AppSettings["llmHostType"] : config.defaultLlmHostType,
      llmBaseUrl: row.llmBaseUrl ? String(row.llmBaseUrl) : config.defaultLlmBaseUrl,
      llmModel: row.llmModel ? String(row.llmModel) : config.defaultLlmModel,
      llmAuthMode: row.llmAuthMode ? String(row.llmAuthMode) as AppSettings["llmAuthMode"] : "none",
      linkedInProfileUrl: row.linkedInProfileUrl ? String(row.linkedInProfileUrl) : undefined,
      resumePath: row.resumePath ? String(row.resumePath) : undefined,
      onboardingCompleted: Boolean(row.onboardingCompleted),
      autoStartService: Boolean(row.autoStartService)
    };
  },

  saveSettings(settings: Partial<AppSettings>) {
    const current = this.getSettings();
    db.prepare(`
      UPDATE app_settings
      SET llmHostType = ?,
          llmBaseUrl = ?,
          llmModel = ?,
          llmAuthMode = ?,
          linkedInProfileUrl = ?,
          resumePath = ?,
          onboardingCompleted = ?,
          autoStartService = ?
      WHERE id = 1
    `).run(
      settings.llmHostType ?? current.llmHostType,
      settings.llmBaseUrl ?? current.llmBaseUrl,
      settings.llmModel ?? current.llmModel,
      settings.llmAuthMode ?? current.llmAuthMode,
      settings.linkedInProfileUrl ?? current.linkedInProfileUrl ?? null,
      settings.resumePath ?? current.resumePath ?? null,
      Number(settings.onboardingCompleted ?? current.onboardingCompleted),
      Number(settings.autoStartService ?? current.autoStartService)
    );
  },

  getLlmStatus(): LlmStatus {
    const settings = this.getSettings();
    return {
      hostType: settings.llmHostType,
      reachable: false,
      baseUrl: settings.llmBaseUrl,
      authMode: settings.llmAuthMode,
      selectedModel: settings.llmModel,
      availableModels: [],
      pullSupported: settings.llmHostType === "ollama",
      blockingError: settings.onboardingCompleted ? undefined : "LLM endpoint has not been validated yet."
    };
  },

  getJobs(): Job[] {
    return db.prepare("SELECT * FROM jobs ORDER BY discoveredAt DESC").all() as Job[];
  },

  upsertJob(job: Job) {
    db.prepare(`
      INSERT INTO jobs (
        id, sourceSite, sourcePostingId, postingUrl, company, title, description,
        location, workMode, salary, status, fitScore, fitReason, discoveredAt, lastSeenAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        sourceSite = excluded.sourceSite,
        sourcePostingId = excluded.sourcePostingId,
        postingUrl = excluded.postingUrl,
        company = excluded.company,
        title = excluded.title,
        description = excluded.description,
        location = excluded.location,
        workMode = excluded.workMode,
        salary = excluded.salary,
        status = excluded.status,
        fitScore = excluded.fitScore,
        fitReason = excluded.fitReason,
        discoveredAt = excluded.discoveredAt,
        lastSeenAt = excluded.lastSeenAt
    `).run(
      job.id,
      job.sourceSite,
      job.sourcePostingId ?? null,
      job.postingUrl,
      job.company,
      job.title,
      job.description,
      job.location,
      job.workMode,
      job.salary ?? null,
      job.status,
      job.fitScore ?? null,
      job.fitReason ?? null,
      job.discoveredAt,
      job.lastSeenAt
    );
  },

  findJobByUrl(postingUrl: string): Job | undefined {
    return db.prepare("SELECT * FROM jobs WHERE postingUrl = ?").get(postingUrl) as Job | undefined;
  },

  deleteJobs(ids: string[]) {
    const stmt = db.prepare("DELETE FROM jobs WHERE id = ?");
    const transaction = db.transaction((jobIds: string[]) => {
      for (const id of jobIds) {
        stmt.run(id);
      }
    });
    transaction(ids);
  },

  updateJobStatus(ids: string[], status: Job["status"]) {
    const stmt = db.prepare("UPDATE jobs SET status = ? WHERE id = ?");
    const transaction = db.transaction((jobIds: string[]) => {
      for (const id of jobIds) {
        stmt.run(status, id);
      }
    });
    transaction(ids);
  },

  getInvestigations(): InvestigationJob[] {
    return db.prepare("SELECT * FROM investigations ORDER BY rowid DESC").all() as InvestigationJob[];
  },

  findInvestigationByUrl(postingUrl: string): InvestigationJob | undefined {
    return db.prepare("SELECT * FROM investigations WHERE postingUrl = ?").get(postingUrl) as InvestigationJob | undefined;
  },

  upsertInvestigation(item: InvestigationJob) {
    db.prepare(`
      INSERT INTO investigations (id, sourceSite, postingUrl, title, reasonToReview, rawSnapshotRef, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        sourceSite = excluded.sourceSite,
        postingUrl = excluded.postingUrl,
        title = excluded.title,
        reasonToReview = excluded.reasonToReview,
        rawSnapshotRef = excluded.rawSnapshotRef,
        status = excluded.status
    `).run(
      item.id,
      item.sourceSite,
      item.postingUrl,
      item.title,
      item.reasonToReview,
      item.rawSnapshotRef ?? null,
      item.status
    );
  },

  updateInvestigationStatus(id: string, status: InvestigationJob["status"]) {
    db.prepare("UPDATE investigations SET status = ? WHERE id = ?").run(status, id);
  },

  getProfiles(): SearchProfile[] {
    const rows = db.prepare("SELECT json FROM profiles").all() as Array<{ json: string }>;
    return parseJsonColumn<SearchProfile>(rows);
  },

  saveProfile(profile: SearchProfile) {
    db.prepare(`
      INSERT INTO profiles (id, json) VALUES (?, ?)
      ON CONFLICT(id) DO UPDATE SET json = excluded.json
    `).run(profile.id, JSON.stringify(profile));
  },

  deleteProfile(id: string) {
    db.prepare("DELETE FROM profiles WHERE id = ?").run(id);
  },

  getCredentials(): SiteCredential[] {
    return db.prepare("SELECT * FROM credentials ORDER BY siteKey").all() as SiteCredential[];
  },

  saveCredential(credential: SiteCredential) {
    db.prepare(`
      INSERT INTO credentials (siteKey, username, secretRef, mfaMode, lastVerifiedAt)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(siteKey) DO UPDATE SET
        username = excluded.username,
        secretRef = excluded.secretRef,
        mfaMode = excluded.mfaMode,
        lastVerifiedAt = excluded.lastVerifiedAt
    `).run(
      credential.siteKey,
      credential.username,
      credential.secretRef,
      credential.mfaMode ?? null,
      credential.lastVerifiedAt ?? null
    );
  },

  getCustomSites(): CustomSite[] {
    const rows = db.prepare("SELECT * FROM custom_sites ORDER BY name").all() as Array<DatabaseRow>;
    return rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      url: String(row.url),
      username: row.username ? String(row.username) : undefined,
      enabled: Boolean(row.enabled),
      notes: row.notes ? String(row.notes) : undefined
    }));
  },

  saveCustomSite(site: CustomSite) {
    db.prepare(`
      INSERT INTO custom_sites (id, name, url, username, enabled, notes)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        url = excluded.url,
        username = excluded.username,
        enabled = excluded.enabled,
        notes = excluded.notes
    `).run(site.id, site.name, site.url, site.username ?? null, Number(site.enabled), site.notes ?? null);
  },

  getServiceHealth(): ServiceHealth {
    const row = db.prepare("SELECT * FROM service_health WHERE id = 1").get() as DatabaseRow;
    const pendingUserAction = row.pendingUserAction ? JSON.parse(String(row.pendingUserAction)) as ServiceHealth["pendingUserAction"] : undefined;
    return {
      running: Boolean(row.running),
      lastRunAt: row.lastRunAt ? String(row.lastRunAt) : undefined,
      lastSuccessAt: row.lastSuccessAt ? String(row.lastSuccessAt) : undefined,
      lastError: row.lastError ? String(row.lastError) : undefined,
      pendingUserAction
    };
  },

  saveServiceHealth(health: Partial<ServiceHealth>) {
    const current = this.getServiceHealth();
    const lastRunAt = Object.prototype.hasOwnProperty.call(health, "lastRunAt") ? health.lastRunAt ?? null : current.lastRunAt ?? null;
    const lastSuccessAt = Object.prototype.hasOwnProperty.call(health, "lastSuccessAt") ? health.lastSuccessAt ?? null : current.lastSuccessAt ?? null;
    const lastError = Object.prototype.hasOwnProperty.call(health, "lastError") ? health.lastError ?? null : current.lastError ?? null;
    const pendingUserAction = Object.prototype.hasOwnProperty.call(health, "pendingUserAction")
      ? health.pendingUserAction ?? null
      : current.pendingUserAction ?? null;
    db.prepare(`
      UPDATE service_health
      SET running = ?,
          lastRunAt = ?,
          lastSuccessAt = ?,
          lastError = ?,
          pendingUserAction = ?
      WHERE id = 1
    `).run(
      Number(health.running ?? current.running),
      lastRunAt,
      lastSuccessAt,
      lastError,
      JSON.stringify(pendingUserAction)
    );
  }
};
