# ============================================================
#  EDUXELLENCE PHASE 1 AUDIT - ASCII-ONLY, INTERACTIVE, NOTEPAD OUT
#  Read-only. Safe. No writes outside the output folder.
# ============================================================

param(
    [string]$RepoRoot = (Get-Location).Path
)

$ErrorActionPreference = "Continue"
$OutputEncoding = [System.Text.Encoding]::ASCII

# ---------- Setup output folder ----------
$Stamp    = Get-Date -Format "yyyyMMdd_HHmmss"
$OutDir   = Join-Path $RepoRoot ("_audit_" + $Stamp)
$RawDir   = Join-Path $OutDir "raw"
$RepDir   = Join-Path $OutDir "reports"
New-Item -ItemType Directory -Path $OutDir, $RawDir, $RepDir -Force | Out-Null

$OutFile  = Join-Path $OutDir "AUDIT_REPORT.txt"
"" | Out-File $OutFile -Encoding ASCII

function Add-Line {
    param([string]$Text = "")
    $Text | Out-File $OutFile -Append -Encoding ASCII
}
function Add-Section {
    param([string]$Title)
    Add-Line ""
    Add-Line ("=" * 70)
    Add-Line ("  " + $Title)
    Add-Line ("=" * 70)
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  EDUXELLENCE PHASE 1 AUDIT" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Repo root : $RepoRoot"
Write-Host "  Output    : $OutFile"
Write-Host ""

# ---------- Prompt 1: Git remote (optional) ----------
Add-Section "1. REPOSITORY IDENTITY"
Add-Line ("Generated : " + (Get-Date -Format "yyyy-MM-dd HH:mm:ss"))
Add-Line ("RepoRoot  : " + $RepoRoot)

$gitRemote = ""
try { $gitRemote = (git remote get-url origin 2>$null) } catch {}
if ($gitRemote) { Add-Line ("Git remote: " + $gitRemote) } else { Add-Line "Git remote: (none detected)" }

$gitBranch = ""
try { $gitBranch = (git rev-parse --abbrev-ref HEAD 2>$null) } catch {}
if ($gitBranch) { Add-Line ("Git branch: " + $gitBranch) }

$gitCommit = ""
try { $gitCommit = (git rev-parse --short HEAD 2>$null) } catch {}
if ($gitCommit) { Add-Line ("Git commit: " + $gitCommit) }

# ---------- Exclusions ----------
$ExcludeDirs = @("node_modules",".git","dist","build",".next","coverage",".turbo","vendor","__pycache__",".venv","venv")

# ---------- 2. File inventory ----------
Add-Section "2. FILE INVENTORY"
$allFiles = Get-ChildItem -Path $RepoRoot -Recurse -File -ErrorAction SilentlyContinue | Where-Object {
    $rel   = $_.FullName.Substring($RepoRoot.Length).TrimStart('\','/')
    $parts = $rel -split '[\\/]'
    $skip  = $false
    foreach ($p in $parts) { if ($ExcludeDirs -contains $p) { $skip = $true; break } }
    if ($rel -like "_audit_*") { $skip = $true }
    -not $skip
}
Add-Line ("Total files scanned (excluding node_modules, .git, etc.): " + $allFiles.Count)
Add-Line ""
Add-Line "By extension (top 25):"
$allFiles | Group-Object { $_.Extension.ToLower() } |
    Sort-Object Count -Descending | Select-Object -First 25 | ForEach-Object {
        Add-Line ("  " + $_.Name.PadRight(12) + " " + $_.Count + " files")
    }

# ---------- 3. Stack detection ----------
Add-Section "3. STACK AND FRAMEWORK DETECTION"
$markers = @(
    "package.json","package-lock.json","yarn.lock","pnpm-lock.yaml","tsconfig.json",
    "next.config.js","next.config.mjs","next.config.ts","vite.config.js","vite.config.ts",
    "nuxt.config.ts","composer.json","artisan","requirements.txt","pyproject.toml",
    "Pipfile","manage.py","pom.xml","build.gradle","go.mod","Cargo.toml",
    "Dockerfile","docker-compose.yml","docker-compose.yaml",".env.example",
    "knexfile.js","ormconfig.json","drizzle.config.ts","tailwind.config.js","tailwind.config.ts"
)
$found = @{}
foreach ($m in $markers) {
    $hit = Get-ChildItem -Path $RepoRoot -Recurse -Filter $m -File -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($hit) { $found[$m] = $hit.FullName.Substring($RepoRoot.Length).TrimStart('\','/') }
}
$foundDirMarkers = @("prisma","supabase","migrations","alembic","src","app","pages","api")
foreach ($d in $foundDirMarkers) {
    $hit = Get-ChildItem -Path $RepoRoot -Directory -Filter $d -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($hit) { $found[$d + "/ (dir)"] = $hit.FullName.Substring($RepoRoot.Length).TrimStart('\','/') }
}
if ($found.Count -eq 0) { Add-Line "  (no stack markers found)" }
else {
    foreach ($k in $found.Keys | Sort-Object) {
        Add-Line ("  " + $k.PadRight(28) + " -> " + $found[$k])
    }
}

if (Test-Path (Join-Path $RepoRoot "package.json")) {
    Add-Line ""
    Add-Line "package.json summary:"
    try {
        $pkg = Get-Content (Join-Path $RepoRoot "package.json") -Raw | ConvertFrom-Json
        Add-Line ("  name    : " + $pkg.name)
        Add-Line ("  version : " + $pkg.version)
        if ($pkg.dependencies)    { Add-Line ("  deps    : " + (($pkg.dependencies.PSObject.Properties.Name) -join ", ")) }
        if ($pkg.devDependencies) { Add-Line ("  devDeps : " + (($pkg.devDependencies.PSObject.Properties.Name) -join ", ")) }
        if ($pkg.scripts) {
            Add-Line "  scripts :"
            $pkg.scripts.PSObject.Properties | ForEach-Object {
                Add-Line ("    " + $_.Name + " = " + $_.Value)
            }
        }
    } catch { Add-Line ("  (parse failed: " + $_.Exception.Message + ")") }
}

# ---------- 4. Domain-code map ----------
Add-Section "4. DOMAIN CODE MAP (files touching key domains)"
$patterns = [ordered]@{
    "subscription" = "subscription|pricing|plan|tier|billing"
    "payment"      = "paystack|flutterwave|stripe|polar|webhook|payment|invoice|receipt"
    "student"      = "student|enrol|enroll|pupil|learner|graduat|withdraw|transfer"
    "contact"      = "contact|parent|guardian|staff|messag|sms|whatsapp|recipient"
    "wallet"       = "wallet|credit|debit|ledger|balance|topup|top-up"
    "auth"         = "auth|permission|role|rls|policy|session|jwt"
    "fx"           = "exchange|currency|forex|conversion|ngn|usd"
    "tertiary"     = "tertiary|university|polytechnic|college|institution"
}
$codeExt = @(".js",".jsx",".ts",".tsx",".mjs",".cjs",".vue",".svelte",".py",".php",".rb",".go",".java",".kt",".cs",".sql",".prisma",".graphql",".gql")
$scanFiles = $allFiles | Where-Object { $codeExt -contains $_.Extension.ToLower() }

Add-Line ("Scanned code files: " + $scanFiles.Count)
foreach ($domain in $patterns.Keys) {
    $pat = $patterns[$domain]
    $matched = @()
    foreach ($f in $scanFiles) {
        try {
            $txt = Get-Content $f.FullName -Raw -ErrorAction Stop
            if ($txt -and ($txt -match $pat)) {
                $matched += $f.FullName.Substring($RepoRoot.Length).TrimStart('\','/')
            }
        } catch {}
    }
    Add-Line ""
    Add-Line ("  [" + $domain.ToUpper() + "] " + $matched.Count + " files")
    $matched | Sort-Object | Select-Object -First 30 | ForEach-Object { Add-Line ("    " + $_) }
    if ($matched.Count -gt 30) { Add-Line ("    ... and " + ($matched.Count - 30) + " more") }
}

# ---------- 5. Hardcoded-value scan ----------
Add-Section "5. HARDCODED FINANCIAL VALUE SCAN"
Add-Line "Patterns checked: 350, 12000, 5000, 15000, 25000, 50000, 0.35, 0.25, 1.00, exchange_rate, minimum, discount, expiry"
$hardPatterns = @(
    @{ N="NGN_350";     R="(^|[^0-9])350([^0-9]|$)" },
    @{ N="NGN_12000";   R="(^|[^0-9])12[ ,]*000([^0-9]|$)" },
    @{ N="NGN_5000";    R="(^|[^0-9])5[ ,]*000([^0-9]|$)" },
    @{ N="NGN_15000";   R="(^|[^0-9])15[ ,]*000([^0-9]|$)" },
    @{ N="NGN_25000";   R="(^|[^0-9])25[ ,]*000([^0-9]|$)" },
    @{ N="NGN_50000";   R="(^|[^0-9])50[ ,]*000([^0-9]|$)" },
    @{ N="USD_0_35";    R="0\.35" },
    @{ N="USD_0_25";    R="0\.25" },
    @{ N="USD_1_00";    R="(^|[^0-9])1\.00([^0-9]|$)" },
    @{ N="EXCHANGE";    R="(exchange|forex|fx)[-_ ]?rate" },
    @{ N="MINIMUM";     R="(minimum|min)[-_ ]?(charge|amount|fee)" },
    @{ N="DISCOUNT";    R="discount" },
    @{ N="EXPIRY";      R="expir" }
)
$totalHits = 0
$hitReport = @()
foreach ($f in $scanFiles) {
    try {
        $lines = Get-Content $f.FullName -ErrorAction Stop
        if (-not $lines) { continue }
        for ($i=0; $i -lt $lines.Count; $i++) {
            foreach ($p in $hardPatterns) {
                if ($lines[$i] -match $p.R) {
                    $totalHits++
                    $snip = $lines[$i].Trim()
                    if ($snip.Length -gt 160) { $snip = $snip.Substring(0,160) + "..." }
                    $hitReport += ("  [" + $p.N + "] " + $f.FullName.Substring($RepoRoot.Length).TrimStart('\','/') + ":" + ($i+1) + "  |  " + $snip)
                }
            }
        }
    } catch {}
}
Add-Line ("Total hardcoded hits: " + $totalHits)
$hitReport | Select-Object -First 120 | ForEach-Object { Add-Line $_ }
if ($hitReport.Count -gt 120) { Add-Line ("  ... and " + ($hitReport.Count - 120) + " more (open raw/hardcoded-hits.csv for full list)") }
$hitReport | Out-File (Join-Path $RawDir "hardcoded-hits.txt") -Encoding ASCII

# ---------- 6. Schema / migration map ----------
Add-Section "6. SCHEMA AND MIGRATION FILES"
$migDirs = @("migrations","migrate","db/migrate","database/migrations","prisma/migrations","supabase/migrations","alembic","sql")
$migFiles = @()
foreach ($d in $migDirs) {
    $p = Join-Path $RepoRoot $d
    if (Test-Path $p) {
        $migFiles += Get-ChildItem $p -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -in ".sql",".js",".ts",".py",".php" }
    }
}
Add-Line ("Migration files found: " + $migFiles.Count)
$migFiles | ForEach-Object { Add-Line ("  " + $_.FullName.Substring($RepoRoot.Length).TrimStart('\','/')) }

$schemaFiles = $allFiles | Where-Object { $_.Name -match "schema\.(sql|prisma|ts|js)$" }
Add-Line ""
Add-Line ("Schema definition files found: " + $schemaFiles.Count)
$schemaFiles | ForEach-Object { Add-Line ("  " + $_.FullName.Substring($RepoRoot.Length).TrimStart('\','/')) }

# ---------- 7. SQL schema files (inline preview) ----------
Add-Section "7. INLINE SQL / PRISMA PREVIEW (CREATE TABLE statements)"
$previewCount = 0
foreach ($sf in $schemaFiles) {
    if ($previewCount -ge 5) { break }
    if ($sf.Extension -notin ".sql",".prisma") { continue }
    Add-Line ""
    Add-Line ("--- " + $sf.FullName.Substring($RepoRoot.Length).TrimStart('\','/') + " ---")
    try {
        $txt = Get-Content $sf.FullName -Raw -ErrorAction Stop
        $matches2 = [regex]::Matches($txt, "(?is)create\s+table[^;]+;")
        foreach ($m in $matches2) {
            Add-Line $m.Value
            Add-Line ""
        }
        $models = [regex]::Matches($txt, "(?is)model\s+\w+\s*\{[^}]+\}")
        foreach ($m in $models) {
            Add-Line $m.Value
            Add-Line ""
        }
        $previewCount++
    } catch { Add-Line ("  (could not read: " + $_.Exception.Message + ")") }
}
if ($previewCount -eq 0) { Add-Line "  (no inline SQL/Prisma schema preview available)" }

# ---------- 8. Env template ----------
Add-Section "8. ENV VARIABLE NAMES (keys only, values hidden)"
$envFiles = @(".env.example",".env.sample",".env.local.example",".env.template")
foreach ($ef in $envFiles) {
    $p = Join-Path $RepoRoot $ef
    if (Test-Path $p) {
        Add-Line ("--- " + $ef + " ---")
        Get-Content $p | ForEach-Object {
            $line = $_.Trim()
            if ($line -and -not $line.StartsWith("#")) {
                $key = ($line -split "=",2)[0]
                Add-Line ("  " + $key)
            }
        }
    }
}
# If no .env.example, list any env files by name only
$anyEnv = Get-ChildItem $RepoRoot -Filter ".env*" -File -ErrorAction SilentlyContinue
if ($anyEnv) {
    Add-Line ""
    Add-Line "Env files present (names only):"
    $anyEnv | ForEach-Object { Add-Line ("  " + $_.Name) }
}

# ---------- 9. README / docs ----------
Add-Section "9. README / DOC FILES PRESENT"
$docFiles = $allFiles | Where-Object { $_.Name -match "(?i)readme|\.md$" } | Select-Object -First 40
$docFiles | ForEach-Object { Add-Line ("  " + $_.FullName.Substring($RepoRoot.Length).TrimStart('\','/')) }

# ---------- 10. Top-level tree ----------
Add-Section "10. TOP-LEVEL STRUCTURE (depth 2)"
Get-ChildItem $RepoRoot -Directory -ErrorAction SilentlyContinue | Where-Object { $ExcludeDirs -notcontains $_.Name -and $_.Name -notlike "_audit_*" } | ForEach-Object {
    Add-Line ("  [" + $_.Name + "]/")
    Get-ChildItem $_.FullName -ErrorAction SilentlyContinue | Where-Object { $ExcludeDirs -notcontains $_.Name } | Select-Object -First 15 | ForEach-Object {
        $tag = if ($_.PSIsContainer) { "/" } else { "" }
        Add-Line ("    - " + $_.Name + $tag)
    }
}

# ---------- Final ----------
Add-Section "END OF AUDIT"
Add-Line ("Output file: " + $OutFile)
Add-Line ""
Add-Line "NEXT STEPS FOR THE REVIEWER:"
Add-Line "1. Copy EVERYTHING from this Notepad into the chat."
Add-Line "2. Also answer these 6 short questions in the chat:"
Add-Line "   Q1. Which payment gateway is LIVE today? (Paystack / Flutterwave / Stripe / Polar / none / other)"
Add-Line "   Q2. Which SMS/WhatsApp provider is integrated today? (Termii / Twilio / Africa's Talking / Meta WhatsApp / none / other)"
Add-Line "   Q3. Where is the DB hosted? (Supabase / AWS RDS / Heroku Postgres / self-hosted / other)"
Add-Line "   Q4. Approximate current active schools count? (1-10 / 11-50 / 51-200 / 200+)"
Add-Line "   Q5. Approximate current active students across all schools? (0-500 / 501-2000 / 2001-10000 / 10000+)"
Add-Line "   Q6. Is there ANY existing wallet or contact management feature? (yes / no / partial)"

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host "  AUDIT COMPLETE" -ForegroundColor Green
Write-Host "  File: $OutFile" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Opening in Notepad..." -ForegroundColor Yellow
Start-Process notepad.exe $OutFile