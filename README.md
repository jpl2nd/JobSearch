# JobSearch AI Assistant

Local-first AI-assisted job search software for Windows. The project runs as:

- a React frontend in `apps/web`
- a Node/Express API in `apps/server`
- a local SQLite database under your Windows profile

The app can connect to any OpenAI-compatible LLM endpoint. That includes:

- a local model served from LM Studio
- the OpenAI API
- Ollama or other compatible providers

## Prerequisites

- Windows
- [Git](https://git-scm.com/)
- [VS Code](https://code.visualstudio.com/)
- [Node.js 20+](https://nodejs.org/)
- npm

Optional, depending on how you want to use the app:

- [LM Studio](https://lmstudio.ai/) for a local LLM
- an OpenAI API key for hosted models

## Clone the project

Open PowerShell and run:

```powershell
git clone <your-repo-url>
cd JobSearch
```

If you already have VS Code installed, open the folder with:

```powershell
code .
```

If the `code` command is not available, open VS Code manually and choose `File` -> `Open Folder...` -> `JobSearch`.

## Open and run in VS Code

### 1. Open the integrated terminal

In VS Code:

1. Open the project folder.
2. Select `Terminal` -> `New Terminal`.
3. Confirm the terminal path is the repo root:

```powershell
pwd
```

### 2. Install dependencies and bootstrap the workspace

Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\bootstrap.ps1
```

This script:

- runs `npm install`
- installs Playwright Chromium
- builds the shared package

### 3. Start the application

Run:

```powershell
npm run dev
```

This starts:

- the API at `http://localhost:4010`
- the web app at `http://localhost:5173`

Open the app in your browser:

```text
http://localhost:5173
```

## First-time app setup

On first launch, the app shows an onboarding screen. You can provide:

- your resume file
- an optional spreadsheet of previously applied jobs
- your LinkedIn profile URL
- LLM host details
- optional job-site credentials

The onboarding flow requires a reachable OpenAI-compatible endpoint and a selected model before setup can complete.

## Connect the app to a local LLM in LM Studio

### 1. Install and open LM Studio

Install LM Studio and launch it.

### 2. Download a model

Inside LM Studio:

1. Go to the model discovery/download area.
2. Download a chat model that your machine can run locally.
3. Wait for the model download to finish.

Small-to-medium instruct/chat models are the safest starting point for local use.

### 3. Start the local server in LM Studio

In LM Studio:

1. Open the local server section.
2. Load the model you downloaded.
3. Start the OpenAI-compatible server.

The default LM Studio local server URL is usually:

```text
http://localhost:1234/v1
```

### 4. Verify the model is exposed

LM Studio must expose the loaded model through its `/models` endpoint. In this app, the model list is pulled from that endpoint when you click `Validate Endpoint`.

### 5. Connect JobSearch AI Assistant to LM Studio

In the app onboarding screen or later in `Settings`:

1. Set `Server type` to `LM Studio`.
2. Set `OpenAI-compatible base URL` to:

```text
http://localhost:1234/v1
```

3. Leave `Bearer/API key` empty unless you configured LM Studio to require one.
4. Click `Validate Endpoint`.
5. Select one of the returned models.
6. Click `Complete Setup` during onboarding, or `Save Endpoint` from Settings.

If validation succeeds but no models appear, LM Studio is running but no model is currently loaded/exposed.

## Connect the app to OpenAI with an API key

The app accepts OpenAI-compatible endpoints. To use OpenAI:

### 1. Create an OpenAI API key

Create a key in your OpenAI account dashboard.

### 2. Configure the app

In the onboarding screen or in `Settings`:

1. Set `Server type` to `LM Studio`.

Use `LM Studio` here as the generic OpenAI-compatible host option. The current UI only exposes `Ollama` and `LM Studio`, but the backend accepts any OpenAI-compatible base URL.

2. Set `OpenAI-compatible base URL` to:

```text
https://api.openai.com/v1
```

3. Paste your OpenAI API key into `Bearer/API key`.
4. Click `Validate Endpoint`.
5. Choose a model returned by OpenAI.
6. Finish onboarding or click `Save Endpoint`.

The API key is stored by the application through Windows Credential Vault via `keytar`, not in source control.

## Optional environment variables

The server loads `.env` values with `dotenv`. You do not need these for a normal first run, but they can change the defaults:

```env
PORT=4010
UI_ORIGIN=http://localhost:5173
LLM_HOST_TYPE=ollama
LLM_BASE_URL=http://localhost:11434/v1
LLM_MODEL=llama3.2:3b
TZ=America/New_York
```

These are startup defaults only. After onboarding, the app saves the active LLM settings in its local data store.

## Local data and storage

The app creates local data under:

```text
C:\Users\<your-user>\AppData\Local\JobSearchAI
```

That folder contains:

- the SQLite database
- uploaded files
- logs
- crawl artifacts

## Useful commands

```powershell
npm run dev
npm run build
npm test
npm run lint
```

## Windows service mode

To install the backend as a Windows service:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-service.ps1
```

To remove it:

```powershell
node .\scripts\uninstall-service.mjs
```

## Troubleshooting

- If `npm install` fails, confirm Node.js and npm are installed and on your `PATH`.
- If Playwright setup fails during bootstrap, rerun `.\scripts\bootstrap.ps1`.
- If `Validate Endpoint` fails for LM Studio, confirm LM Studio's local server is running and the base URL is `http://localhost:1234/v1`.
- If OpenAI validation fails, confirm the base URL is `https://api.openai.com/v1` and the API key is valid.
- If the app loads but cannot complete onboarding, make sure a model is selected from the validated endpoint.
