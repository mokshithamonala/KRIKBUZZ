# KRIKBUZZ LIVE 2.0 — Windows Local Setup & Pre-Flight Checker
# Run from the repository root in PowerShell:
#   powershell -ExecutionPolicy Bypass -File scripts\setup-local.ps1

$ErrorActionPreference = "Continue"
Write-Host "`n=== KRIKBUZZ LIVE 2.0 Local Setup Check ===" -ForegroundColor Cyan

# 1. Check Python
$py = Get-Command python -ErrorAction SilentlyContinue
if (-not $py) { $py = Get-Command py -ErrorAction SilentlyContinue }
if ($py) {
  Write-Host "[OK] Python found: $(& $py.Name --version)" -ForegroundColor Green
} else {
  Write-Host "[MISSING] Python 3.11+ not found. Install from https://www.python.org/downloads/" -ForegroundColor Red
  exit 1
}

# 2. Check Node.js
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
  Write-Host "[OK] Node.js found: $(node --version)" -ForegroundColor Green
} else {
  Write-Host "[MISSING] Node.js 20+ not found. Install from https://nodejs.org/" -ForegroundColor Red
  exit 1
}

# 3. Ensure backend/.env exists from template (never overwrites existing .env)
if (-not (Test-Path "backend\.env")) {
  Copy-Item "backend\.env.example" "backend\.env"
  Write-Host "[CREATED] backend\.env from template — fill in your rotated credentials before starting." -ForegroundColor Yellow
} else {
  Write-Host "[OK] backend\.env exists (preserved untouched)." -ForegroundColor Green
}

# 4. Safe static hygiene check on backend/.env (NEVER prints secret values!)
$envLines = Get-Content "backend\.env"
foreach ($line in $envLines) {
  if ($line -match '^DATABASE_URL==') {
    Write-Host "[WARN] DATABASE_URL has a double '==' typo. Fix to a single '='." -ForegroundColor Yellow
  }
  if ($line -match '^REDIS_URL=.*redis-cli') {
    Write-Host "[WARN] REDIS_URL contains a 'redis-cli' command prefix. Keep only the rediss:// URI." -ForegroundColor Yellow
  }
  if ($line -match '^SUPABASE_ANON_KEY=sb_secret_') {
    Write-Host "[WARN] SUPABASE_ANON_KEY appears to hold a secret key (swapped with SERVICE_ROLE_KEY?)." -ForegroundColor Yellow
  }
  if ($line -match '^SUPABASE_SERVICE_ROLE_KEY=sb_publishable_') {
    Write-Host "[WARN] SUPABASE_SERVICE_ROLE_KEY appears to hold a publishable key (swapped with ANON_KEY?)." -ForegroundColor Yellow
  }
}

# 5. Ensure root .env.local exists for Vite
if (-not (Test-Path ".env.local")) {
  @"
VITE_API_BASE_URL=http://localhost:8000
VITE_WS_BASE_URL=ws://localhost:8000
"@ | Set-Content ".env.local" -Encoding UTF8
  Write-Host "[CREATED] .env.local with localhost:8000 API & WS URLs." -ForegroundColor Green
} else {
  Write-Host "[OK] .env.local exists (preserved untouched)." -ForegroundColor Green
}

# 6. Create Python venv & install backend dependencies
if (-not (Test-Path "backend\.venv")) {
  Write-Host "`nCreating Python virtual environment at backend\.venv..." -ForegroundColor Cyan
  & $py.Name -m venv backend\.venv
}
Write-Host "Installing backend Python packages..." -ForegroundColor Cyan
& "backend\.venv\Scripts\python.exe" -m pip install --upgrade pip
& "backend\.venv\Scripts\pip.exe" install -r backend\requirements.txt

# 7. Install frontend dependencies
Write-Host "`nInstalling frontend npm packages..." -ForegroundColor Cyan
npm install

Write-Host "`n=== Setup Complete ===" -ForegroundColor Green
Write-Host "Next steps:" -ForegroundColor White
Write-Host "  1. Fill rotated credentials in backend\.env"
Write-Host "  2. Run SQL migrations in Supabase SQL Editor (001_initial_schema.sql, then 002_rls_policies.sql)"
Write-Host "  3. Terminal 1 (Backend):  cd backend; .\.venv\Scripts\Activate.ps1; uvicorn app.main:app --reload --port 8000"
Write-Host "  4. Terminal 2 (Frontend): npm run dev"
Write-Host "  5. Verify & Load Test:    powershell -ExecutionPolicy Bypass -File scripts\verify-local.ps1"
