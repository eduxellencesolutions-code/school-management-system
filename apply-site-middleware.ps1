$p = (Resolve-Path src\middleware.ts).Path
$t = [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8)
if ($t.Contains("siteUrl.pathname = '/site'")) { Write-Host 'Already applied.'; return }
$pattern = '(?m)^  if \(isPrefetch\) \{'
if ([regex]::Matches($t, $pattern).Count -ne 1) { Write-Host 'NO MATCH: the line "  if (isPrefetch) {" was not found exactly once. Nothing changed.'; return }
$insert = @'
  // School website: on a school hostname (not a platform host), "/" serves that school's public site.
  const isPlatformHostName =
    host === 'localhost' || host === 'eduxellence.org' || host === 'www.eduxellence.org' ||
    host === 'results.eduxellence.org' || host === 'admin.eduxellence.org' ||
    host.endsWith('.vercel.app') || host.endsWith('.localhost')
  if (pathname === '/' && !isPlatformHostName) {
    const siteUrl = request.nextUrl.clone()
    siteUrl.pathname = '/site'
    return NextResponse.rewrite(siteUrl)
  }

'@
$t = [regex]::Replace($t, $pattern, { param($m) $insert + $m.Value })
[IO.File]::WriteAllText($p, $t, (New-Object Text.UTF8Encoding $false))
Write-Host 'Middleware updated.'
