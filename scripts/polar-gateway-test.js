const fs = require('fs')
const fp = 'src/app/api/webhooks/polar/route.ts'
let s = fs.readFileSync(fp, 'utf8')
if (s.includes('record_gateway_test_result')) console.log('SKIP (done)')
else {
  const impA = 'import { handlePolarOrderRefunded } from "@/lib/billing/refunds";'
  const ordA = '      const order = event.data;'
  if (!s.includes(impA) || !s.includes(ordA)) console.log('anchors not found')
  else {
    s = s.replace(impA, impA + '\nimport { createClient as createAdminClient } from "@supabase/supabase-js";')
    s = s.replace(ordA, ordA + '\n' + [
      '      if (order.metadata?.type === "gateway_test" && order.metadata.runReference) {',
      '        const testCents = Number(order.net_amount ?? order.subtotal_amount ?? order.amount);',
      '        const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } });',
      '        const { error: testError } = await admin.rpc("record_gateway_test_result", {',
      '          p_reference: order.metadata.runReference, p_verified_amount: testCents / 100, p_verified_currency: order.currency.toUpperCase(),',
      '          p_gateway_status: "successful", p_payer_country: null, p_channel: null, p_from_webhook: true,',
      '        });',
      '        if (testError) throw new Error(testError.message);',
      '        return NextResponse.json({ received: true, gateway_test: true });',
      '      }'
    ].join('\n'))
    fs.writeFileSync(fp, s, 'utf8')
    console.log('polar webhook patched')
  }
}