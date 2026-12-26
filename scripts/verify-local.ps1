# KRIKBUZZ LIVE 2.0 — Windows Local Connectivity & Test Verifier
# Run after starting FastAPI (port 8000) and Vite (port 3000):
#   powershell -ExecutionPolicy Bypass -File scripts\verify-local.ps1

$ErrorActionPreference = "Continue"
Write-Host "`n=== KRIKBUZZ LIVE 2.0 Verification ===" -ForegroundColor Cyan

$endpoints = @(
  "http://127.0.0.1:8000/api/health",
  "http://127.0.0.1:8000/api/health/services",
  "http://127.0.0.1:8000/api/matches",
  "http://127.0.0.1:8000/api/video-config?matchId=ecn-2024-finals",
  "http://127.0.0.1:8000/api/video-config?matchId=demo",
  "http://127.0.0.1:8000/api/live/cricket",
  "http://127.0.0.1:3000/"
)

foreach ($url in $endpoints) {
  try {
    $resp = Invoke-WebRequest -Uri $url -TimeoutSec 8 -UseBasicParsing
    Write-Host "[OK] $($resp.StatusCode) $url" -ForegroundColor Green
  } catch {
    Write-Host "[FAIL] $url -> $($_.Exception.Message)" -ForegroundColor Red
  }
}

Write-Host "`nRunning backend unit tests..." -ForegroundColor Cyan
$env:PYTHONPATH = "backend"
if (Test-Path "backend\.venv\Scripts\python.exe") {
  & "backend\.venv\Scripts\python.exe" -m unittest backend/tests/test_core_stdlib.py backend/tests/test_hackathon_runtime.py -v
} else {
  python -m unittest backend/tests/test_core_stdlib.py backend/tests/test_hackathon_runtime.py -v
}

Write-Host "`nRunning frontend TypeScript & Vitest checks..." -ForegroundColor Cyan
npx tsc --noEmit
npm test

Write-Host "`nTo run the 50-client WebSocket fan-out load test:" -ForegroundColor White
Write-Host "  backend\.venv\Scripts\python.exe backend\scripts\ws_load_test.py --clients 50 --duration 12"
