param()
$ErrorActionPreference = 'Stop'
$root = (Get-Location).Path
if (-not (Test-Path (Join-Path $root 'package.json'))) { throw 'Run this from the project root (the folder that contains package.json).' }
$utf8 = New-Object System.Text.UTF8Encoding($false)

$pkg = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$nv = $null
if ($pkg.dependencies -and $pkg.dependencies.next) { $nv = [string]$pkg.dependencies.next }
elseif ($pkg.devDependencies -and $pkg.devDependencies.next) { $nv = [string]$pkg.devDependencies.next }
$major = 15
if ($nv -and ($nv -match '(\d+)')) { $major = [int]$Matches[1] }
Write-Host "Next.js major version detected: $major"

function Write-ProjectFile([string]$rel, [string]$content) {
  if ($major -lt 15) {
    $content = $content.Replace('searchParams: Promise<Record<string, string | string[] | undefined>>', 'searchParams: Record<string, string | string[] | undefined>').Replace('params: Promise<{ id: string }>', 'params: { id: string }')
  }
  $dest = Join-Path $root ($rel -replace '/', '\')
  $dir = [System.IO.Path]::GetDirectoryName($dest)
  [System.IO.Directory]::CreateDirectory($dir) | Out-Null
  if ([System.IO.File]::Exists($dest)) { [System.IO.File]::Copy($dest, "$dest.bak", $true) }
  [System.IO.File]::WriteAllText($dest, $content, $utf8)
  Write-Host "Placed $rel"
}

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
  $n = $text.Split([string[]]@($old), [System.StringSplitOptions]::None).Count - 1
  if ($n -ne 1) { Write-Host "  skipped ($label): found $n times" -ForegroundColor Yellow; return $text }
  Write-Host "  patched: $label"
  return $text.Replace($old, $new)
}


function Write-NewFile([string]$rel, [string]$content) {
  $p = Join-Path (Get-Location).Path ($rel -replace '/', '\')
  [System.IO.Directory]::CreateDirectory((Split-Path -Parent $p)) | Out-Null
  if (Test-Path -LiteralPath $p) { [System.IO.File]::Copy($p, "$p.bak", $true) }
  $c = $content -replace "`r?`n", "`r`n"
  [System.IO.File]::WriteAllText($p, $c, (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "WROTE: $rel"
}
function Patch-Edits([string]$rel, [object[]]$edits) {
  $p = Join-Path (Get-Location).Path ($rel -replace '/', '\')
  if (-not (Test-Path -LiteralPath $p)) { Write-Host "  skipped (missing): $rel" -ForegroundColor Yellow; return }
  $t = [System.IO.File]::ReadAllText($p); $orig = $t
  foreach ($e in $edits) { $t = Replace-Once $t $e[0].TrimEnd("`r", "`n") $e[1].TrimEnd("`r", "`n") $e[2] }
  if ($t -ne $orig) {
    [System.IO.File]::Copy($p, "$p.bak", $true)
    [System.IO.File]::WriteAllText($p, $t, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "PATCHED: $rel"
  }
}
Patch-Edits 'src/components/dashboard/OnboardingBanner.tsx' @(, @(@'
href="/setup-guide"
'@, @'
href="/setup/next"
'@, 'banner resumes guide'))
Patch-Edits 'src/app/(dashboard)/settings/academic/actions.ts' @(, @(@'
console.log('Term created successfully')
'@, @'
console.log('Term created successfully')
    if (orgId) {
      try {
        const { data: orgRow } = await supabase.from('organizations').select('current_term_id').eq('id', orgId).single()
        if (!orgRow?.current_term_id) {
          const { data: made } = await supabase.from('terms').select('id').eq('organization_id', orgId).eq('session_id', sessionId).eq('name', name).order('created_at', { ascending: false }).limit(1).maybeSingle()
          if (made?.id) await supabase.rpc('set_current_term', { p_term_id: made.id })
        }
      } catch (e) { console.error('Auto-set current term failed:', e) }
    }
'@, 'first term becomes current for institutions'))

Write-Host ''
Write-Host 'Running type check...'
npx tsc --noEmit
if ($LASTEXITCODE -eq 0) {
  Write-Host 'Type check passed.' -ForegroundColor Green
} else {
  Write-Host 'Type check FAILED. Paste the errors here. Replaced files have .bak copies next to them.' -ForegroundColor Red
  exit 1
}
