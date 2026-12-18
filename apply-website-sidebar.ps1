$p = (Resolve-Path src\components\settings\SettingsSidebar.tsx).Path
$t = [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8)
if ($t.Contains("'/settings/website'")) { Write-Host 'Already applied.'; return }
$imp = 'Calendar, Globe, Palette'
$line = "{ key: 'branding', href: '/settings/branding', icon: Palette },"
if (([regex]::Matches($t, [regex]::Escape($imp)).Count -ne 1) -or ([regex]::Matches($t, [regex]::Escape($line)).Count -ne 1)) {
  Write-Host 'NO MATCH: expected lines not found exactly once. Nothing changed.'; return
}
$t = $t.Replace($imp, 'Calendar, Globe, Palette, Newspaper')
$t = $t.Replace($line, $line + "`n      { key: 'website', href: '/settings/website', icon: Newspaper },")
[IO.File]::WriteAllText($p, $t, (New-Object Text.UTF8Encoding $false))
Write-Host 'Sidebar updated.'
