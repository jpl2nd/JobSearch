const API_BASE = "http://localhost:4010/api";
async function request(path, init) {
    const response = await fetch(`${API_BASE}${path}`, {
        headers: {
            ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
            ...init?.headers
        },
        ...init
    });
    if (!response.ok) {
        const body = await response.json().catch(() => ({ message: "Request failed" }));
        throw new Error(body.message ?? "Request failed");
    }
    return response.json();
}
export const api = {
    bootstrap: () => request("/bootstrap"),
    completeOnboarding: (payload) => request("/onboarding/complete", { method: "POST", body: payload }),
    saveProfile: (profile) => request("/profiles", { method: "POST", body: JSON.stringify(profile) }),
    runSearch: (profileId) => request("/search/run", {
        method: "POST",
        body: JSON.stringify({ profileId })
    }),
    updateJobStatus: (ids, status) => request("/jobs/status", {
        method: "POST",
        body: JSON.stringify({ ids, status })
    }),
    deleteJobs: (ids) => request("/jobs", {
        method: "DELETE",
        body: JSON.stringify({ ids })
    }),
    updateInvestigation: (id, status) => request(`/investigations/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
    }),
    saveCustomSite: (payload) => request("/custom-sites", {
        method: "POST",
        body: JSON.stringify(payload)
    }),
    getServiceCommand: () => request("/service/install-command"),
    validateLlm: (payload) => request("/llm/validate", { method: "POST", body: JSON.stringify(payload) }),
    pullLlmModel: (payload) => request("/llm/pull", { method: "POST", body: JSON.stringify(payload) }),
    saveLlmSettings: (payload) => request("/settings/llm", { method: "POST", body: JSON.stringify(payload) })
};
