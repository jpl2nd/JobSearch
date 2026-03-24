$ErrorActionPreference = "Stop"

Write-Host "Installing workspace dependencies..."
npm install

Write-Host "Installing Playwright Chromium..."
npx playwright install chromium

Write-Host "Build shared package..."
npm run build:shared

Write-Host "Bootstrap complete."

