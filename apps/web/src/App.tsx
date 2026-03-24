import type {
  BootstrapResponse,
  InvestigationJob,
  Job,
  JobStatus,
  LlmModelInfo,
  LlmStatus,
  SearchProfile
} from "@jobsearch/shared";
import { useEffect, useMemo, useState } from "react";

import { api } from "./api";

type BootstrapState = BootstrapResponse & { resumeLoaded: boolean };
type TabKey = "board" | "investigations" | "settings";
type HostType = "ollama" | "lmstudio";

const defaultProfile = {
  id: undefined,
  name: "Default Search",
  enabledSites: ["linkedin", "indeed", "dice"],
  keywords: ["software engineer", ".net", "azure"],
  booleanQuery: "\"software engineer\" AND (.NET OR C#)",
  locationFilters: ["Remote", "United States"],
  workModePreferences: ["remote", "hybrid"],
  schedule: {
    cron: "0 */6 * * *",
    timezone: "America/New_York"
  },
  resumeUseEnabled: true,
  llmSearchExpansionEnabled: true
} satisfies Partial<SearchProfile> & Omit<SearchProfile, "id">;

const recommendedPulls = ["llama3.2:3b", "qwen2.5:3b", "phi3:mini", "mistral:7b"];

function groupByStatus(jobs: Job[]) {
  return {
    saved: jobs.filter((job) => job.status === "saved"),
    applied: jobs.filter((job) => job.status === "applied"),
    rejected: jobs.filter((job) => job.status === "rejected"),
    interviewing: jobs.filter((job) => job.status === "interviewing")
  };
}

function useBootstrap() {
  const [data, setData] = useState<BootstrapState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      setLoading(true);
      setData(await api.bootstrap());
      setError(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to load app");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  return { data, loading, error, refresh };
}

function endpointLabel(baseUrl: string) {
  return /localhost|127\.0\.0\.1/i.test(baseUrl) ? "Local endpoint" : "Remote endpoint";
}

function hostDefaults(hostType: HostType) {
  return hostType === "ollama"
    ? { baseUrl: "http://localhost:11434/v1", model: "llama3.2:3b" }
    : { baseUrl: "http://localhost:1234/v1", model: "" };
}

function modelSummary(model: LlmModelInfo) {
  return [model.name, model.parameterSize, model.recommended ? "recommended" : undefined].filter(Boolean).join(" · ");
}

function hostTitle(hostType: HostType) {
  return hostType === "ollama" ? "Ollama" : "LM Studio";
}

function AppShell({ data, refresh }: { data: BootstrapState; refresh: () => Promise<void> }) {
  const [tab, setTab] = useState<TabKey>("board");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const grouped = useMemo(() => groupByStatus(data.jobs), [data.jobs]);

  async function bulkMove(status: JobStatus) {
    if (selectedIds.length === 0) {
      return;
    }
    await api.updateJobStatus(selectedIds, status);
    setSelectedIds([]);
    await refresh();
  }

  async function deleteSelected() {
    if (selectedIds.length === 0) {
      return;
    }
    await api.deleteJobs(selectedIds);
    setSelectedIds([]);
    await refresh();
  }

  async function runNow(profileId: string) {
    await api.runSearch(profileId);
    await refresh();
  }

  return (
    <div className="app-shell">
      <header className="hero">
        <div>
          <p className="eyebrow">{hostTitle(data.llm.hostType)}-Backed Job Search Assistant</p>
          <h1>Search, score, and track roles through a configurable OpenAI-compatible endpoint.</h1>
        </div>
        <div className="hero-meta">
          <div className="stat">
            <span>{data.jobs.length}</span>
            <label>Tracked Jobs</label>
          </div>
          <div className="stat">
            <span>{data.investigations.filter((item) => item.status === "open").length}</span>
            <label>Needs Review</label>
          </div>
          <div className="stat">
            <span>{data.llm.reachable ? "Online" : "Offline"}</span>
            <label>{hostTitle(data.llm.hostType)}</label>
          </div>
        </div>
      </header>

      <div className="toolbar">
        <div className="tabs">
          {(["board", "investigations", "settings"] as TabKey[]).map((item) => (
            <button key={item} className={tab === item ? "tab active" : "tab"} onClick={() => setTab(item)}>
              {item}
            </button>
          ))}
        </div>
        <div className="actions">
          {data.profiles[0] ? <button onClick={() => void runNow(data.profiles[0].id)}>Run Search Now</button> : null}
          <button className="secondary" onClick={() => void refresh()}>Refresh</button>
        </div>
      </div>

      {tab === "board" ? (
        <section>
          <div className="bulk-bar">
            <span>{selectedIds.length} selected</span>
            <div>
              <button className="secondary" onClick={() => void bulkMove("saved")}>Move to Saved</button>
              <button className="secondary" onClick={() => void bulkMove("applied")}>Move to Applied</button>
              <button className="secondary" onClick={() => void bulkMove("interviewing")}>Move to Interviewing</button>
              <button className="secondary" onClick={() => void bulkMove("rejected")}>Move to Rejected</button>
              <button className="danger" onClick={() => void deleteSelected()}>Delete</button>
            </div>
          </div>
          <div className="board">
            {(Object.keys(grouped) as JobStatus[]).map((status) => (
              <div
                key={status}
                className="column"
                onDragOver={(event) => event.preventDefault()}
                onDrop={async () => {
                  const ids = draggingId ? [draggingId] : selectedIds;
                  if (ids.length > 0) {
                    await api.updateJobStatus(ids, status);
                    setDraggingId(null);
                    setSelectedIds([]);
                    await refresh();
                  }
                }}
              >
                <div className="column-head">
                  <h2>{status}</h2>
                  <span>{grouped[status].length}</span>
                </div>
                {grouped[status].map((job) => (
                  <article
                    key={job.id}
                    className={selectedIds.includes(job.id) ? "card selected" : "card"}
                    draggable
                    onDragStart={() => setDraggingId(job.id)}
                    onClick={() =>
                      setSelectedIds((current) =>
                        current.includes(job.id) ? current.filter((id) => id !== job.id) : [...current, job.id]
                      )
                    }
                  >
                    <header>
                      <h3>{job.title}</h3>
                      <a href={job.postingUrl} target="_blank" rel="noreferrer">Open</a>
                    </header>
                    <p>{job.company}</p>
                    <small>{job.location} · {job.workMode}</small>
                    {job.salary ? <small>{job.salary}</small> : null}
                    <p className="reason">{job.fitReason ?? "Awaiting explanation"}</p>
                  </article>
                ))}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "investigations" ? <InvestigationView items={data.investigations} refresh={refresh} /> : null}
      {tab === "settings" ? <SettingsView data={data} refresh={refresh} /> : null}
    </div>
  );
}

function InvestigationView({ items, refresh }: { items: InvestigationJob[]; refresh: () => Promise<void> }) {
  return (
    <section className="panel-list">
      {items.map((item) => (
        <article key={item.id} className="panel">
          <div>
            <h3>{item.title}</h3>
            <p>{item.reasonToReview}</p>
            <a href={item.postingUrl} target="_blank" rel="noreferrer">{item.postingUrl}</a>
          </div>
          <div className="row">
            <button className="secondary" onClick={async () => { await api.updateInvestigation(item.id, "promoted"); await refresh(); }}>Promote</button>
            <button className="secondary" onClick={async () => { await api.updateInvestigation(item.id, "dismissed"); await refresh(); }}>Dismiss</button>
          </div>
        </article>
      ))}
    </section>
  );
}

function SettingsView({ data, refresh }: { data: BootstrapState; refresh: () => Promise<void> }) {
  const [profile, setProfile] = useState<SearchProfile | undefined>(data.profiles[0]);
  const [customSite, setCustomSite] = useState({ name: "", url: "", username: "", password: "", notes: "" });
  const [serviceCommand, setServiceCommand] = useState("");
  const [hostType, setHostType] = useState<HostType>(data.settings.llmHostType);
  const [baseUrl, setBaseUrl] = useState(data.settings.llmBaseUrl);
  const [apiKey, setApiKey] = useState("");
  const [llmStatus, setLlmStatus] = useState<LlmStatus>(data.llm);
  const [selectedModel, setSelectedModel] = useState(data.settings.llmModel);
  const [pullModelName, setPullModelName] = useState(recommendedPulls[0]);
  const [llmMessage, setLlmMessage] = useState("");

  useEffect(() => {
    setProfile(data.profiles[0]);
    setHostType(data.settings.llmHostType);
    setBaseUrl(data.settings.llmBaseUrl);
    setSelectedModel(data.settings.llmModel);
    setLlmStatus(data.llm);
  }, [data]);

  function handleHostTypeChange(nextHostType: HostType) {
    setHostType(nextHostType);
    const defaults = hostDefaults(nextHostType);
    setBaseUrl(defaults.baseUrl);
    setSelectedModel(defaults.model);
    setLlmStatus({
      hostType: nextHostType,
      reachable: false,
      baseUrl: defaults.baseUrl,
      authMode: "none",
      selectedModel: defaults.model,
      availableModels: [],
      pullSupported: nextHostType === "ollama",
      blockingError: undefined
    });
  }

  async function validateEndpoint() {
    const status = await api.validateLlm({
      hostType,
      baseUrl,
      authMode: apiKey ? "bearer" : "none",
      apiKey: apiKey || undefined,
      selectedModel: selectedModel || undefined
    });
    setLlmStatus(status);
    if (!selectedModel && status.availableModels.length > 0) {
      setSelectedModel(status.availableModels[0].name);
    }
    setLlmMessage(status.blockingError ?? "Endpoint validation succeeded.");
  }

  async function pullModel() {
    const status = await api.pullLlmModel({
      hostType,
      baseUrl,
      authMode: apiKey ? "bearer" : "none",
      apiKey: apiKey || undefined,
      model: pullModelName
    });
    setLlmStatus(status);
    setSelectedModel(pullModelName);
    setLlmMessage(`Pulled ${pullModelName}. Save settings to make it active.`);
  }

  async function saveEndpointSettings() {
    const response = await api.saveLlmSettings({
      hostType,
      baseUrl,
      authMode: apiKey ? "bearer" : "none",
      apiKey: apiKey || undefined,
      selectedModel
    });
    setLlmStatus(response.llm);
    setLlmMessage("Saved LLM endpoint settings.");
    await refresh();
  }

  return (
    <div className="settings-grid">
      <section className="panel">
        <h2>Search Profile</h2>
        {profile ? (
          <>
            <label>Keywords</label>
            <textarea value={profile.keywords.join(", ")} onChange={(event) => setProfile({ ...profile, keywords: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
            <label>Boolean Search</label>
            <input value={profile.booleanQuery ?? ""} onChange={(event) => setProfile({ ...profile, booleanQuery: event.target.value })} />
            <label>Cron Schedule</label>
            <input value={profile.schedule.cron} onChange={(event) => setProfile({ ...profile, schedule: { ...profile.schedule, cron: event.target.value } })} />
            <button onClick={async () => { await api.saveProfile(profile); await refresh(); }}>Save Profile</button>
          </>
        ) : (
          <button onClick={async () => { await api.saveProfile(defaultProfile); await refresh(); }}>Create Default Profile</button>
        )}
      </section>

      <section className="panel">
        <h2>LLM Host</h2>
        <label>Server type</label>
        <select value={hostType} onChange={(event) => handleHostTypeChange(event.target.value as HostType)}>
          <option value="ollama">Ollama</option>
          <option value="lmstudio">LM Studio</option>
        </select>
        <label>OpenAI-compatible base URL</label>
        <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        <label>Bearer/API key</label>
        <input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Optional for hosted providers" />
        <label>Active model</label>
        <select value={selectedModel} onChange={(event) => setSelectedModel(event.target.value)}>
          <option value="">Select a model</option>
          {llmStatus.availableModels.map((model) => (
            <option key={model.name} value={model.name}>{modelSummary(model)}</option>
          ))}
        </select>
        <div className="row">
          <button className="secondary" onClick={() => void validateEndpoint()}>Validate Endpoint</button>
          <button onClick={() => void saveEndpointSettings()}>Save Endpoint</button>
          <button className="secondary" onClick={() => void refresh()}>Reload Saved State</button>
        </div>
        <p>{hostTitle(llmStatus.hostType)} · {endpointLabel(llmStatus.baseUrl)} · {llmStatus.reachable ? "reachable" : "unreachable"}</p>
        <p>Selected model: {(llmStatus.selectedModel ?? selectedModel) || "None"}</p>
        <p>{llmStatus.blockingError ?? "Endpoint and model are ready."}</p>
        {llmMessage ? <p>{llmMessage}</p> : null}
        {hostType === "ollama" ? (
          <>
            <label>Pull recommended model</label>
            <select value={pullModelName} onChange={(event) => setPullModelName(event.target.value)}>
              {recommendedPulls.map((model) => (
                <option key={model} value={model}>{model}</option>
              ))}
            </select>
            <button className="secondary" onClick={() => void pullModel()}>Pull Model</button>
          </>
        ) : (
          <p>LM Studio uses the models already exposed by its OpenAI-compatible endpoint. Pull/download models from LM Studio itself.</p>
        )}
      </section>

      <section className="panel">
        <h2>Custom Site</h2>
        <label>Name</label>
        <input value={customSite.name} onChange={(event) => setCustomSite({ ...customSite, name: event.target.value })} />
        <label>URL</label>
        <input value={customSite.url} onChange={(event) => setCustomSite({ ...customSite, url: event.target.value })} />
        <label>Username</label>
        <input value={customSite.username} onChange={(event) => setCustomSite({ ...customSite, username: event.target.value })} />
        <label>Password</label>
        <input type="password" value={customSite.password} onChange={(event) => setCustomSite({ ...customSite, password: event.target.value })} />
        <label>Notes</label>
        <textarea value={customSite.notes} onChange={(event) => setCustomSite({ ...customSite, notes: event.target.value })} />
        <button onClick={async () => {
          await api.saveCustomSite({ ...customSite, enabled: true });
          setCustomSite({ name: "", url: "", username: "", password: "", notes: "" });
          await refresh();
        }}>Add Site</button>
      </section>

      <section className="panel">
        <h2>Service Health</h2>
        <p>Running: {String(data.serviceHealth.running)}</p>
        <p>Last run: {data.serviceHealth.lastRunAt ?? "Never"}</p>
        <p>Last success: {data.serviceHealth.lastSuccessAt ?? "Never"}</p>
        <p>Error: {data.serviceHealth.lastError ?? "None"}</p>
        <button className="secondary" onClick={async () => setServiceCommand((await api.getServiceCommand()).command)}>Show Install Command</button>
        {serviceCommand ? <code className="code">{serviceCommand}</code> : null}
      </section>
    </div>
  );
}

function Onboarding({ refresh }: { refresh: () => Promise<void> }) {
  const [resume, setResume] = useState<File | null>(null);
  const [history, setHistory] = useState<File | null>(null);
  const [linkedInProfileUrl, setLinkedInProfileUrl] = useState("");
  const [hostType, setHostType] = useState<HostType>("ollama");
  const [baseUrl, setBaseUrl] = useState(hostDefaults("ollama").baseUrl);
  const [apiKey, setApiKey] = useState("");
  const [llmStatus, setLlmStatus] = useState<LlmStatus | null>(null);
  const [selectedModel, setSelectedModel] = useState(hostDefaults("ollama").model);
  const [pullModelName, setPullModelName] = useState(recommendedPulls[0]);
  const [statusMessage, setStatusMessage] = useState("");
  const [enabledSites, setEnabledSites] = useState<string[]>(["linkedin", "indeed", "dice"]);
  const [credentials, setCredentials] = useState({
    linkedin: { username: "", password: "" },
    indeed: { username: "", password: "" },
    dice: { username: "", password: "" }
  });

  function switchHostType(nextHostType: HostType) {
    const defaults = hostDefaults(nextHostType);
    setHostType(nextHostType);
    setBaseUrl(defaults.baseUrl);
    setSelectedModel(defaults.model);
    setLlmStatus(null);
    setStatusMessage("");
  }

  async function validateEndpoint() {
    const status = await api.validateLlm({
      hostType,
      baseUrl,
      authMode: apiKey ? "bearer" : "none",
      apiKey: apiKey || undefined,
      selectedModel: selectedModel || undefined
    });
    setLlmStatus(status);
    if (!selectedModel && status.availableModels.length > 0) {
      const recommended = status.availableModels.find((model) => model.recommended) ?? status.availableModels[0];
      setSelectedModel(recommended.name);
    }
    setStatusMessage(status.blockingError ?? "Endpoint validation succeeded.");
  }

  async function pullRecommendedModel() {
    const status = await api.pullLlmModel({
      hostType,
      baseUrl,
      authMode: apiKey ? "bearer" : "none",
      apiKey: apiKey || undefined,
      model: pullModelName
    });
    setLlmStatus(status);
    setSelectedModel(pullModelName);
    setStatusMessage(`Pulled ${pullModelName}.`);
  }

  async function submit() {
    if (!llmStatus?.reachable || !selectedModel) {
      throw new Error("Validate the endpoint and select a model before completing setup.");
    }
    if (llmStatus.blockingError && !llmStatus.availableModels.some((model) => model.name === selectedModel)) {
      throw new Error(llmStatus.blockingError);
    }

    const formData = new FormData();
    if (resume) {
      formData.append("resume", resume);
    }
    if (history) {
      formData.append("history", history);
    }
    formData.append("payload", JSON.stringify({
      linkedInProfileUrl,
      enabledSites,
      llmHostType: hostType,
      llmBaseUrl: baseUrl,
      llmModel: selectedModel,
      llmApiKey: apiKey || undefined,
      credentials: Object.entries(credentials)
        .filter(([siteKey]) => enabledSites.includes(siteKey))
        .map(([siteKey, value]) => ({ siteKey, ...value }))
    }));
    await api.completeOnboarding(formData);
    await refresh();
  }

  return (
    <div className="onboarding">
      <section className="panel wide">
        <p className="eyebrow">First Run</p>
        <h1>Seed your search agent with a compatible LLM host.</h1>
        <label>Resume file</label>
        <input type="file" onChange={(event) => setResume(event.target.files?.[0] ?? null)} />
        <label>Applied jobs spreadsheet (optional)</label>
        <input type="file" onChange={(event) => setHistory(event.target.files?.[0] ?? null)} />
        <label>LinkedIn profile URL</label>
        <input value={linkedInProfileUrl} onChange={(event) => setLinkedInProfileUrl(event.target.value)} />
        <label>Server type</label>
        <select value={hostType} onChange={(event) => switchHostType(event.target.value as HostType)}>
          <option value="ollama">Ollama</option>
          <option value="lmstudio">LM Studio</option>
        </select>
        <label>OpenAI-compatible base URL</label>
        <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} />
        <label>Bearer/API key</label>
        <input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="Optional for hosted providers" />
        <div className="row">
          <button className="secondary" onClick={() => void validateEndpoint()}>Validate Endpoint</button>
          {hostType === "ollama" ? <button className="secondary" onClick={() => void pullRecommendedModel()}>Pull Recommended Model</button> : null}
        </div>
        {statusMessage ? <p>{statusMessage}</p> : null}
        {llmStatus ? (
          <>
            <p>{hostTitle(llmStatus.hostType)} · {endpointLabel(llmStatus.baseUrl)} · {llmStatus.reachable ? "reachable" : "unreachable"}</p>
            <label>Available models</label>
            <select value={selectedModel} onChange={(event) => setSelectedModel(event.target.value)}>
              <option value="">Select a model</option>
              {llmStatus.availableModels.map((model) => (
                <option key={model.name} value={model.name}>{modelSummary(model)}</option>
              ))}
            </select>
            {hostType === "ollama" ? (
              <>
                <label>Recommended pull target</label>
                <select value={pullModelName} onChange={(event) => setPullModelName(event.target.value)}>
                  {recommendedPulls.map((model) => (
                    <option key={model} value={model}>{model}</option>
                  ))}
                </select>
              </>
            ) : (
              <p>LM Studio exposes the models it already has loaded through its OpenAI-compatible endpoint.</p>
            )}
          </>
        ) : null}
        <label>Sites to enable</label>
        <div className="checkbox-row">
          {["linkedin", "indeed", "dice"].map((site) => (
            <label key={site}>
              <input
                type="checkbox"
                checked={enabledSites.includes(site)}
                onChange={(event) => setEnabledSites((current) => event.target.checked ? [...current, site] : current.filter((item) => item !== site))}
              />
              {site}
            </label>
          ))}
        </div>
        {enabledSites.map((site) => (
          <div key={site} className="credential-grid">
            <label>{site} username</label>
            <input value={credentials[site as keyof typeof credentials].username} onChange={(event) => setCredentials({ ...credentials, [site]: { ...credentials[site as keyof typeof credentials], username: event.target.value } })} />
            <label>{site} password</label>
            <input type="password" value={credentials[site as keyof typeof credentials].password} onChange={(event) => setCredentials({ ...credentials, [site]: { ...credentials[site as keyof typeof credentials], password: event.target.value } })} />
          </div>
        ))}
        <button onClick={() => void submit()}>Complete Setup</button>
      </section>
    </div>
  );
}

export function App() {
  const { data, loading, error, refresh } = useBootstrap();

  if (loading) {
    return <div className="empty-state">Loading application…</div>;
  }

  if (error || !data) {
    return <div className="empty-state">{error ?? "Application failed to load."}</div>;
  }

  if (!data.settings.onboardingCompleted) {
    return <Onboarding refresh={refresh} />;
  }

  return <AppShell data={data} refresh={refresh} />;
}
