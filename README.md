# JobSearch AI Assistant

Local-first AI-assisted job search software for Windows. It runs as a React web app plus a local Node API, stores data in SQLite, keeps secrets in the Windows credential vault through `keytar`, and can install the scheduler backend as a Windows service. LLM features run through a configurable OpenAI-compatible endpoint hosted by either Ollama or LM Studio.

## What is implemented
- First-run onboarding with resume upload, optional spreadsheet import, LinkedIn profile URL, host selection between Ollama and LM Studio, OpenAI-compatible endpoint URL, optional bearer/API key, model validation, site selection, and credentials.
- Local SQLite persistence for jobs, investigations, profiles, service health, custom sites, and credential metadata.
- Kanban board with `Saved`, `Applied`, `Rejected`, and `Interviewing` columns plus multi-select move/delete.
- Investigation queue for incomplete leads.
- Search profile editing, manual run, custom site onboarding, and service install command display.
- Best-effort search adapters for LinkedIn, Indeed, Dice, and generic custom sites using Playwright.
- Resume-aware LLM query expansion and ranking through a validated OpenAI-compatible endpoint, with deterministic fallback scoring for per-request inference failures.

## Quick start
1. Open the repo in VS Code.
2. Run `powershell -ExecutionPolicy Bypass -File .\scripts\bootstrap.ps1`
3. Run `npm run dev`
4. Open `http://localhost:5173`

The API runs on `http://localhost:4010` and the UI runs on `http://localhost:5173`.

During onboarding, choose either Ollama or LM Studio, then configure the corresponding OpenAI-compatible base URL such as `http://localhost:11434/v1` or `http://localhost:1234/v1`. If the provider requires auth, enter its bearer/API key in the app.

## Windows service mode
1. Run `powershell -ExecutionPolicy Bypass -File .\scripts\install-service.ps1`
2. Open the UI normally with `npm --workspace @jobsearch/web run dev` or serve the built frontend separately.

To remove the service:

```powershell
node .\scripts\uninstall-service.mjs
```

## Notes
- Search adapters are intentionally best-effort because job boards change markup and anti-bot behavior frequently.
- Custom sites currently enter through a generic crawler path and may produce investigation items when required job fields are incomplete.
- Resume parsing is currently plain text file ingestion. PDF parsing should be upgraded if the uploaded resume remains binary-only.
- Model pull support is only available when the selected host type is Ollama. LM Studio model management remains outside the app; the app reads whichever models its OpenAI-compatible endpoint exposes.
