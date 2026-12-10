# Start the React + Vite web app (apps/web-vite). Demo sign-in needs the API on port 8000
# with HMORE_DEMO_AUTH=true and ENVIRONMENT=development (see docs/development/BOSS_MEETING_DEMO.md).
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Web = Join-Path $Root "apps\web-vite"

Push-Location $Web
try {
    if (-not (Test-Path "node_modules")) {
        Write-Host "Installing web dependencies..." -ForegroundColor Cyan
        npm.cmd ci
    }
    if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
        Copy-Item ".env.example" ".env"
    }
    Write-Host "Starting HMore web on http://localhost:5173 (API proxied to http://127.0.0.1:8000)" -ForegroundColor Cyan
    npm.cmd run dev
} finally {
    Pop-Location
}
