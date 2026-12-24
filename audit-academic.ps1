# audit-academic.ps1 - reads the project and writes audit-academic.txt (no changes are made)
$out = Join-Path (Get-Location) 'audit-academic.txt'
Set-Content -Path $out -Value 'Academic modules audit' -Encoding UTF8
function Sec($t) { Add-Content -Path $out -Value ("`r`n=== " + $t + " ===") -Encoding UTF8 }
$root = (Get-Location).Path + '\'

Sec 'Page routes'
Get-ChildItem src\app -Recurse -File -Filter page.tsx | ForEach-Object { $_.FullName.Replace($root, '') } | Add-Content -Path $out -Encoding UTF8

Sec 'Sidebar and shell links'
foreach ($f in @('src\components\layout\Sidebar.tsx', 'src\components\personal\PersonalShell.tsx', 'src\components\student\StudentPortalShell.tsx')) {
  if (Test-Path -LiteralPath $f) {
    Add-Content -Path $out -Value ('-- ' + $f) -Encoding UTF8
    Select-String -LiteralPath $f -Pattern "href" | ForEach-Object { $_.Line.Trim() } | Select-Object -First 120 | Add-Content -Path $out -Encoding UTF8
  }
}

$files = Get-ChildItem src -Recurse -File -Include *.ts,*.tsx
foreach ($p in @('level_coordinator', 'coordinator', 'cgpa', 'gpa', 'transcript', 'certificate', 'head_of_department', 'consolidated', 'course_result', 'repeat')) {
  Sec ('Files mentioning: ' + $p)
  $files | Select-String -Pattern $p -SimpleMatch -List | ForEach-Object { $_.Path.Replace($root, '') } | Select-Object -First 45 | Add-Content -Path $out -Encoding UTF8
}

Sec 'Permission checks used in the app'
$files | Select-String -Pattern "has_permission|hasPermission|requirePermission|can\('" | ForEach-Object { $_.Line.Trim() } | Select-Object -Unique | Select-Object -First 60 | Add-Content -Path $out -Encoding UTF8

Write-Host ('Wrote ' + $out) -ForegroundColor Green
