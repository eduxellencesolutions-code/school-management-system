const fs = require('fs')
const rd = (p) => fs.readFileSync(p, 'utf8')
const wr = (p, s) => fs.writeFileSync(p, s, 'utf8')

const fp = 'src/components/billing/K12BillingPanel.tsx'
let s = rd(fp)
if (s.includes('payment-state')) console.log('SKIP panel (done)')
else {
  const a1 = 'const [founding, setFounding] = useState(false);'
  const a2 = 'useEffect(() => { loadQuote(); }, [loadQuote]);'
  const a3 = '<PaymentReturnBanner />'
  if (![a1, a2, a3].every((a) => s.includes(a))) console.log('  panel anchors not found')
  else {
    s = s.split(a1).join(a1 + `
  const [paidAccess, setPaidAccess] = useState<{ paid_at: string | null; access_until: string | null } | null>(null);`)
    s = s.split(a2).join(a2 + `

  const checkPaid = useCallback(async () => {
    try {
      const res = await fetch("/api/billing/payment-state", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      setPaidAccess(d.paid_access ?? null);
    } catch {}
  }, []);

  useEffect(() => {
    checkPaid();
    if (paidAccess) return;
    const id = setInterval(checkPaid, 15000);
    return () => clearInterval(id);
  }, [checkPaid, paidAccess]);`)
    s = s.split(a3).join(a3 + `
      {paidAccess && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          <p className="font-semibold">{t("paidTitle")}</p>
          <p className="mt-1">
            {paidAccess.access_until
              ? t("paidUntilDate", { date: new Date(paidAccess.access_until).toLocaleDateString(locale) })
              : t("paidGenerate")}
          </p>
        </div>
      )}`)
    wr(fp, s)
    console.log('panel patched')
  }
}

const mp = 'messages/en.json'
const m = JSON.parse(rd(mp).replace(/^\uFEFF/, ''))
if (!m.k12Bill) console.log('  k12Bill namespace not found')
else {
  m.k12Bill = { ...m.k12Bill,
    paidTitle: 'Payment received',
    paidUntilDate: 'You can generate results until {date}.',
    paidGenerate: 'You can now generate results.' }
  wr(mp, JSON.stringify(m, null, 2) + '\n')
  console.log('keys added')
}