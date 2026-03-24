import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { api } from "./api";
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
};
const recommendedPulls = ["llama3.2:3b", "qwen2.5:3b", "phi3:mini", "mistral:7b"];
function groupByStatus(jobs) {
    return {
        saved: jobs.filter((job) => job.status === "saved"),
        applied: jobs.filter((job) => job.status === "applied"),
        rejected: jobs.filter((job) => job.status === "rejected"),
        interviewing: jobs.filter((job) => job.status === "interviewing")
    };
}
function useBootstrap() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    async function refresh() {
        try {
            setLoading(true);
            setData(await api.bootstrap());
            setError(null);
        }
        catch (requestError) {
            setError(requestError instanceof Error ? requestError.message : "Failed to load app");
        }
        finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        void refresh();
    }, []);
    return { data, loading, error, refresh };
}
function endpointLabel(baseUrl) {
    return /localhost|127\.0\.0\.1/i.test(baseUrl) ? "Local endpoint" : "Remote endpoint";
}
function hostDefaults(hostType) {
    return hostType === "ollama"
        ? { baseUrl: "http://localhost:11434/v1", model: "llama3.2:3b" }
        : { baseUrl: "http://localhost:1234/v1", model: "" };
}
function modelSummary(model) {
    return [model.name, model.parameterSize, model.recommended ? "recommended" : undefined].filter(Boolean).join(" · ");
}
function hostTitle(hostType) {
    return hostType === "ollama" ? "Ollama" : "LM Studio";
}
function AppShell({ data, refresh }) {
    const [tab, setTab] = useState("board");
    const [selectedIds, setSelectedIds] = useState([]);
    const [draggingId, setDraggingId] = useState(null);
    const grouped = useMemo(() => groupByStatus(data.jobs), [data.jobs]);
    async function bulkMove(status) {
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
    async function runNow(profileId) {
        await api.runSearch(profileId);
        await refresh();
    }
    return (_jsxs("div", { className: "app-shell", children: [_jsxs("header", { className: "hero", children: [_jsxs("div", { children: [_jsxs("p", { className: "eyebrow", children: [hostTitle(data.llm.hostType), "-Backed Job Search Assistant"] }), _jsx("h1", { children: "Search, score, and track roles through a configurable OpenAI-compatible endpoint." })] }), _jsxs("div", { className: "hero-meta", children: [_jsxs("div", { className: "stat", children: [_jsx("span", { children: data.jobs.length }), _jsx("label", { children: "Tracked Jobs" })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { children: data.investigations.filter((item) => item.status === "open").length }), _jsx("label", { children: "Needs Review" })] }), _jsxs("div", { className: "stat", children: [_jsx("span", { children: data.llm.reachable ? "Online" : "Offline" }), _jsx("label", { children: hostTitle(data.llm.hostType) })] })] })] }), _jsxs("div", { className: "toolbar", children: [_jsx("div", { className: "tabs", children: ["board", "investigations", "settings"].map((item) => (_jsx("button", { className: tab === item ? "tab active" : "tab", onClick: () => setTab(item), children: item }, item))) }), _jsxs("div", { className: "actions", children: [data.profiles[0] ? _jsx("button", { onClick: () => void runNow(data.profiles[0].id), children: "Run Search Now" }) : null, _jsx("button", { className: "secondary", onClick: () => void refresh(), children: "Refresh" })] })] }), tab === "board" ? (_jsxs("section", { children: [_jsxs("div", { className: "bulk-bar", children: [_jsxs("span", { children: [selectedIds.length, " selected"] }), _jsxs("div", { children: [_jsx("button", { className: "secondary", onClick: () => void bulkMove("saved"), children: "Move to Saved" }), _jsx("button", { className: "secondary", onClick: () => void bulkMove("applied"), children: "Move to Applied" }), _jsx("button", { className: "secondary", onClick: () => void bulkMove("interviewing"), children: "Move to Interviewing" }), _jsx("button", { className: "secondary", onClick: () => void bulkMove("rejected"), children: "Move to Rejected" }), _jsx("button", { className: "danger", onClick: () => void deleteSelected(), children: "Delete" })] })] }), _jsx("div", { className: "board", children: Object.keys(grouped).map((status) => (_jsxs("div", { className: "column", onDragOver: (event) => event.preventDefault(), onDrop: async () => {
                                const ids = draggingId ? [draggingId] : selectedIds;
                                if (ids.length > 0) {
                                    await api.updateJobStatus(ids, status);
                                    setDraggingId(null);
                                    setSelectedIds([]);
                                    await refresh();
                                }
                            }, children: [_jsxs("div", { className: "column-head", children: [_jsx("h2", { children: status }), _jsx("span", { children: grouped[status].length })] }), grouped[status].map((job) => (_jsxs("article", { className: selectedIds.includes(job.id) ? "card selected" : "card", draggable: true, onDragStart: () => setDraggingId(job.id), onClick: () => setSelectedIds((current) => current.includes(job.id) ? current.filter((id) => id !== job.id) : [...current, job.id]), children: [_jsxs("header", { children: [_jsx("h3", { children: job.title }), _jsx("a", { href: job.postingUrl, target: "_blank", rel: "noreferrer", children: "Open" })] }), _jsx("p", { children: job.company }), _jsxs("small", { children: [job.location, " \u00B7 ", job.workMode] }), job.salary ? _jsx("small", { children: job.salary }) : null, _jsx("p", { className: "reason", children: job.fitReason ?? "Awaiting explanation" })] }, job.id)))] }, status))) })] })) : null, tab === "investigations" ? _jsx(InvestigationView, { items: data.investigations, refresh: refresh }) : null, tab === "settings" ? _jsx(SettingsView, { data: data, refresh: refresh }) : null] }));
}
function InvestigationView({ items, refresh }) {
    return (_jsx("section", { className: "panel-list", children: items.map((item) => (_jsxs("article", { className: "panel", children: [_jsxs("div", { children: [_jsx("h3", { children: item.title }), _jsx("p", { children: item.reasonToReview }), _jsx("a", { href: item.postingUrl, target: "_blank", rel: "noreferrer", children: item.postingUrl })] }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "secondary", onClick: async () => { await api.updateInvestigation(item.id, "promoted"); await refresh(); }, children: "Promote" }), _jsx("button", { className: "secondary", onClick: async () => { await api.updateInvestigation(item.id, "dismissed"); await refresh(); }, children: "Dismiss" })] })] }, item.id))) }));
}
function SettingsView({ data, refresh }) {
    const [profile, setProfile] = useState(data.profiles[0]);
    const [customSite, setCustomSite] = useState({ name: "", url: "", username: "", password: "", notes: "" });
    const [serviceCommand, setServiceCommand] = useState("");
    const [hostType, setHostType] = useState(data.settings.llmHostType);
    const [baseUrl, setBaseUrl] = useState(data.settings.llmBaseUrl);
    const [apiKey, setApiKey] = useState("");
    const [llmStatus, setLlmStatus] = useState(data.llm);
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
    function handleHostTypeChange(nextHostType) {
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
    return (_jsxs("div", { className: "settings-grid", children: [_jsxs("section", { className: "panel", children: [_jsx("h2", { children: "Search Profile" }), profile ? (_jsxs(_Fragment, { children: [_jsx("label", { children: "Keywords" }), _jsx("textarea", { value: profile.keywords.join(", "), onChange: (event) => setProfile({ ...profile, keywords: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) }) }), _jsx("label", { children: "Boolean Search" }), _jsx("input", { value: profile.booleanQuery ?? "", onChange: (event) => setProfile({ ...profile, booleanQuery: event.target.value }) }), _jsx("label", { children: "Cron Schedule" }), _jsx("input", { value: profile.schedule.cron, onChange: (event) => setProfile({ ...profile, schedule: { ...profile.schedule, cron: event.target.value } }) }), _jsx("button", { onClick: async () => { await api.saveProfile(profile); await refresh(); }, children: "Save Profile" })] })) : (_jsx("button", { onClick: async () => { await api.saveProfile(defaultProfile); await refresh(); }, children: "Create Default Profile" }))] }), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: "LLM Host" }), _jsx("label", { children: "Server type" }), _jsxs("select", { value: hostType, onChange: (event) => handleHostTypeChange(event.target.value), children: [_jsx("option", { value: "ollama", children: "Ollama" }), _jsx("option", { value: "lmstudio", children: "LM Studio" })] }), _jsx("label", { children: "OpenAI-compatible base URL" }), _jsx("input", { value: baseUrl, onChange: (event) => setBaseUrl(event.target.value) }), _jsx("label", { children: "Bearer/API key" }), _jsx("input", { type: "password", value: apiKey, onChange: (event) => setApiKey(event.target.value), placeholder: "Optional for hosted providers" }), _jsx("label", { children: "Active model" }), _jsxs("select", { value: selectedModel, onChange: (event) => setSelectedModel(event.target.value), children: [_jsx("option", { value: "", children: "Select a model" }), llmStatus.availableModels.map((model) => (_jsx("option", { value: model.name, children: modelSummary(model) }, model.name)))] }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "secondary", onClick: () => void validateEndpoint(), children: "Validate Endpoint" }), _jsx("button", { onClick: () => void saveEndpointSettings(), children: "Save Endpoint" }), _jsx("button", { className: "secondary", onClick: () => void refresh(), children: "Reload Saved State" })] }), _jsxs("p", { children: [hostTitle(llmStatus.hostType), " \u00B7 ", endpointLabel(llmStatus.baseUrl), " \u00B7 ", llmStatus.reachable ? "reachable" : "unreachable"] }), _jsxs("p", { children: ["Selected model: ", (llmStatus.selectedModel ?? selectedModel) || "None"] }), _jsx("p", { children: llmStatus.blockingError ?? "Endpoint and model are ready." }), llmMessage ? _jsx("p", { children: llmMessage }) : null, hostType === "ollama" ? (_jsxs(_Fragment, { children: [_jsx("label", { children: "Pull recommended model" }), _jsx("select", { value: pullModelName, onChange: (event) => setPullModelName(event.target.value), children: recommendedPulls.map((model) => (_jsx("option", { value: model, children: model }, model))) }), _jsx("button", { className: "secondary", onClick: () => void pullModel(), children: "Pull Model" })] })) : (_jsx("p", { children: "LM Studio uses the models already exposed by its OpenAI-compatible endpoint. Pull/download models from LM Studio itself." }))] }), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: "Custom Site" }), _jsx("label", { children: "Name" }), _jsx("input", { value: customSite.name, onChange: (event) => setCustomSite({ ...customSite, name: event.target.value }) }), _jsx("label", { children: "URL" }), _jsx("input", { value: customSite.url, onChange: (event) => setCustomSite({ ...customSite, url: event.target.value }) }), _jsx("label", { children: "Username" }), _jsx("input", { value: customSite.username, onChange: (event) => setCustomSite({ ...customSite, username: event.target.value }) }), _jsx("label", { children: "Password" }), _jsx("input", { type: "password", value: customSite.password, onChange: (event) => setCustomSite({ ...customSite, password: event.target.value }) }), _jsx("label", { children: "Notes" }), _jsx("textarea", { value: customSite.notes, onChange: (event) => setCustomSite({ ...customSite, notes: event.target.value }) }), _jsx("button", { onClick: async () => {
                            await api.saveCustomSite({ ...customSite, enabled: true });
                            setCustomSite({ name: "", url: "", username: "", password: "", notes: "" });
                            await refresh();
                        }, children: "Add Site" })] }), _jsxs("section", { className: "panel", children: [_jsx("h2", { children: "Service Health" }), _jsxs("p", { children: ["Running: ", String(data.serviceHealth.running)] }), _jsxs("p", { children: ["Last run: ", data.serviceHealth.lastRunAt ?? "Never"] }), _jsxs("p", { children: ["Last success: ", data.serviceHealth.lastSuccessAt ?? "Never"] }), _jsxs("p", { children: ["Error: ", data.serviceHealth.lastError ?? "None"] }), _jsx("button", { className: "secondary", onClick: async () => setServiceCommand((await api.getServiceCommand()).command), children: "Show Install Command" }), serviceCommand ? _jsx("code", { className: "code", children: serviceCommand }) : null] })] }));
}
function Onboarding({ refresh }) {
    const [resume, setResume] = useState(null);
    const [history, setHistory] = useState(null);
    const [linkedInProfileUrl, setLinkedInProfileUrl] = useState("");
    const [hostType, setHostType] = useState("ollama");
    const [baseUrl, setBaseUrl] = useState(hostDefaults("ollama").baseUrl);
    const [apiKey, setApiKey] = useState("");
    const [llmStatus, setLlmStatus] = useState(null);
    const [selectedModel, setSelectedModel] = useState(hostDefaults("ollama").model);
    const [pullModelName, setPullModelName] = useState(recommendedPulls[0]);
    const [statusMessage, setStatusMessage] = useState("");
    const [enabledSites, setEnabledSites] = useState(["linkedin", "indeed", "dice"]);
    const [credentials, setCredentials] = useState({
        linkedin: { username: "", password: "" },
        indeed: { username: "", password: "" },
        dice: { username: "", password: "" }
    });
    function switchHostType(nextHostType) {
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
    return (_jsx("div", { className: "onboarding", children: _jsxs("section", { className: "panel wide", children: [_jsx("p", { className: "eyebrow", children: "First Run" }), _jsx("h1", { children: "Seed your search agent with a compatible LLM host." }), _jsx("label", { children: "Resume file" }), _jsx("input", { type: "file", onChange: (event) => setResume(event.target.files?.[0] ?? null) }), _jsx("label", { children: "Applied jobs spreadsheet (optional)" }), _jsx("input", { type: "file", onChange: (event) => setHistory(event.target.files?.[0] ?? null) }), _jsx("label", { children: "LinkedIn profile URL" }), _jsx("input", { value: linkedInProfileUrl, onChange: (event) => setLinkedInProfileUrl(event.target.value) }), _jsx("label", { children: "Server type" }), _jsxs("select", { value: hostType, onChange: (event) => switchHostType(event.target.value), children: [_jsx("option", { value: "ollama", children: "Ollama" }), _jsx("option", { value: "lmstudio", children: "LM Studio" })] }), _jsx("label", { children: "OpenAI-compatible base URL" }), _jsx("input", { value: baseUrl, onChange: (event) => setBaseUrl(event.target.value) }), _jsx("label", { children: "Bearer/API key" }), _jsx("input", { type: "password", value: apiKey, onChange: (event) => setApiKey(event.target.value), placeholder: "Optional for hosted providers" }), _jsxs("div", { className: "row", children: [_jsx("button", { className: "secondary", onClick: () => void validateEndpoint(), children: "Validate Endpoint" }), hostType === "ollama" ? _jsx("button", { className: "secondary", onClick: () => void pullRecommendedModel(), children: "Pull Recommended Model" }) : null] }), statusMessage ? _jsx("p", { children: statusMessage }) : null, llmStatus ? (_jsxs(_Fragment, { children: [_jsxs("p", { children: [hostTitle(llmStatus.hostType), " \u00B7 ", endpointLabel(llmStatus.baseUrl), " \u00B7 ", llmStatus.reachable ? "reachable" : "unreachable"] }), _jsx("label", { children: "Available models" }), _jsxs("select", { value: selectedModel, onChange: (event) => setSelectedModel(event.target.value), children: [_jsx("option", { value: "", children: "Select a model" }), llmStatus.availableModels.map((model) => (_jsx("option", { value: model.name, children: modelSummary(model) }, model.name)))] }), hostType === "ollama" ? (_jsxs(_Fragment, { children: [_jsx("label", { children: "Recommended pull target" }), _jsx("select", { value: pullModelName, onChange: (event) => setPullModelName(event.target.value), children: recommendedPulls.map((model) => (_jsx("option", { value: model, children: model }, model))) })] })) : (_jsx("p", { children: "LM Studio exposes the models it already has loaded through its OpenAI-compatible endpoint." }))] })) : null, _jsx("label", { children: "Sites to enable" }), _jsx("div", { className: "checkbox-row", children: ["linkedin", "indeed", "dice"].map((site) => (_jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: enabledSites.includes(site), onChange: (event) => setEnabledSites((current) => event.target.checked ? [...current, site] : current.filter((item) => item !== site)) }), site] }, site))) }), enabledSites.map((site) => (_jsxs("div", { className: "credential-grid", children: [_jsxs("label", { children: [site, " username"] }), _jsx("input", { value: credentials[site].username, onChange: (event) => setCredentials({ ...credentials, [site]: { ...credentials[site], username: event.target.value } }) }), _jsxs("label", { children: [site, " password"] }), _jsx("input", { type: "password", value: credentials[site].password, onChange: (event) => setCredentials({ ...credentials, [site]: { ...credentials[site], password: event.target.value } }) })] }, site))), _jsx("button", { onClick: () => void submit(), children: "Complete Setup" })] }) }));
}
export function App() {
    const { data, loading, error, refresh } = useBootstrap();
    if (loading) {
        return _jsx("div", { className: "empty-state", children: "Loading application\u2026" });
    }
    if (error || !data) {
        return _jsx("div", { className: "empty-state", children: error ?? "Application failed to load." });
    }
    if (!data.settings.onboardingCompleted) {
        return _jsx(Onboarding, { refresh: refresh });
    }
    return _jsx(AppShell, { data: data, refresh: refresh });
}
