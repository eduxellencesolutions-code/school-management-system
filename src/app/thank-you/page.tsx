import Link from 'next/link'

function sanitizeNext(nextParam?: string) {
  if (!nextParam || !nextParam.startsWith('/') || nextParam.startsWith('//')) {
    return '/getting-started'
  }
  return nextParam
}

export default async function ThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; next?: string; school?: string; confirm?: string; code?: string }>
}) {
  const params = await searchParams
  const nextHref = sanitizeNext(params.next)
  const needsConfirm = params.confirm === '1'

  return (
    <main className="max-w-xl mx-auto px-4 py-16">
      <div className="card p-8 text-center flex flex-col gap-4">
        <h1 className="text-2xl font-semibold text-ink">
          {params.school ? `Welcome, ${params.school}` : 'Thank you for signing up'}
        </h1>
        <p className="text-sm text-ink-muted">
          {needsConfirm
            ? 'Your account was created. Check your inbox (and spam folder) to verify your email before signing in.'
            : 'Your Eduxellence Results account is ready. Continue to set up your workspace.'}
        </p>
        {params.code && (
          <p className="text-xs text-brand-700 bg-brand-50 border border-brand-200 rounded px-3 py-2">
            Referral code: <span className="font-mono font-semibold">{params.code}</span>
          </p>
        )}
        <div className="pt-2">
          <Link href={nextHref} className="btn-primary btn inline-flex justify-center">
            {needsConfirm ? 'Go to sign in' : 'Continue setup'}
          </Link>
        </div>
      </div>
    </main>
  )
}
