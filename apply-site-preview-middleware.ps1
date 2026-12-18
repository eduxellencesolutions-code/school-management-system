$p = (Resolve-Path src\middleware.ts).Path
$t = [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8)
if ($t.Contains("pathname.startsWith('/site/')")) { Write-Host 'Already applied.'; return }
$pattern = "(?m)^(\s*)pathname\.startsWith\('/o/'\) \|\|"
if ([regex]::Matches($t, $pattern).Count -ne 1) { Write-Host "NO MATCH: the '/o/' line was not found exactly once. Nothing changed."; return }
$t = [regex]::Replace($t, $pattern, { param($m) $m.Value + "`n" + $m.Groups[1].Value + "pathname.startsWith('/site/') ||" })
[IO.File]::WriteAllText($p, $t, (New-Object Text.UTF8Encoding $false))
Write-Host 'Middleware updated.'
