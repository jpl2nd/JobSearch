$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "Building application..."
npm run build

Write-Host "Installing Windows service..."
node scripts/install-service.mjs

Write-Host "Service install completed."

