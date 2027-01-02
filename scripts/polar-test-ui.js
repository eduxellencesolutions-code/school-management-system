const fs = require('fs')
function patch(fp, pairs) {
  let s = fs.readFileSync(fp, 'utf8')
  if (s.includes('polar')) { console.log('SKIP ' + fp); return }
  for (const [a, b] of pairs) {
    if (!s.includes(a)) { console.log('anchor missing in ' + fp + ': ' + a.slice(0, 50)); return }
    s = s.replace(a, b)
  }
  fs.writeFileSync(fp, s, 'utf8'); console.log('patched ' + fp)
}
patch('src/app/api/admin/gateway-test/route.ts', [
  ["import { initiatePaystackCheckout } from '@/lib/payments/paystack'",
   "import { initiatePaystackCheckout } from '@/lib/payments/paystack'\nimport { createPolarCheckout } from '@/lib/billing/polar'\nimport { createClient as createAdminClient } from '@supabase/supabase-js'"],
  ["['paystack', 'flutterwave'].includes(gateway)", "['paystack', 'flutterwave', 'polar'].includes(gateway)"],
  ["{ error: 'Currency must be NGN or USD' }, { status: 400 })",
   "{ error: 'Currency must be NGN or USD' }, { status: 400 })\n  if (gateway === 'polar' && currency !== 'USD') return NextResponse.json({ error: 'Polar tests are USD only' }, { status: 400 })"],
  ["const result = gateway === 'flutterwave'", [
   "if (gateway === 'polar') {",
   "    const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })",
   "    const { data: prow } = await admin.from('gateway_routing').select('metadata').eq('gateway', 'polar').in('country_code', ['*', 'NG']).eq('currency', 'USD').eq('payment_method', 'card').eq('is_active', true).limit(1).maybeSingle()",
   "    const productId = (prow?.metadata as { polar_product_id?: string } | null)?.polar_product_id",
   "    if (!productId) return NextResponse.json({ error: 'Polar product ID not configured' }, { status: 500 })",
   "    try {",
   "      const checkout = await createPolarCheckout({",
   "        productId, amountUsdCents: Math.round(amt * 100), organizationId: `gateway-test-${user.id}`,",
   "        successUrl: `${new URL(req.url).origin}/gateway-tests`,",
   "        metadata: { type: 'gateway_test', runReference: reference, platform_key: 'results', expected_amount: String(amt), expected_currency: currency },",
   "      })",
   "      return NextResponse.json({ paymentLink: checkout.url, reference })",
   "    } catch (e) { return NextResponse.json({ error: String(e) }, { status: 502 }) }",
   "  }",
   "  const result = gateway === 'flutterwave'"].join('\n')]
])
patch('src/components/super-admin/GatewayTestPanel.tsx', [
  ['<option value="flutterwave">Flutterwave</option></select>', '<option value="flutterwave">Flutterwave</option><option value="polar">Polar</option></select>'],
  ['onChange={e => setGateway(e.target.value)}', "onChange={e => { setGateway(e.target.value); if (e.target.value === 'polar') setCurrency('USD') }}"],
  ['<select className="input w-28" value={currency}', '<select className="input w-28" disabled={gateway === \'polar\'} value={currency}']
])