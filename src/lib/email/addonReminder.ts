const LABEL: Record<string, string> = { custom_domain: 'Custom Domain', white_label: 'White-Label' }

const FALLBACK: Record<string, string> = {
  custom_domain: 'Your portal will return to your free Eduxellence address (schoolname.eduxellence.org).',
  white_label: 'Eduxellence branding will return to your portal and reports.',
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface AddonReminderInput {
  stage: string
  addon: string
  orgName: string
  recipientName: string | null
  expiresAt: string
  graceEndsAt: string
}

export function addonReminderEmail(i: AddonReminderInput): { subject: string; html: string } {
  const label = LABEL[i.addon] ?? i.addon
  const expires = fmt(i.expiresAt)
  const graceEnds = fmt(i.graceEndsAt)
  const link = `${process.env.NEXT_PUBLIC_APP_URL || 'https://results.eduxellence.org'}/settings/billing/addons`

  let subject: string
  let lead: string
  if (i.stage === 'pre_30' || i.stage === 'pre_14' || i.stage === 'pre_7') {
    const days = i.stage === 'pre_30' ? '30 days' : i.stage === 'pre_14' ? '14 days' : '7 days'
    subject = `Your ${label} add-on expires in ${days}`
    lead = `Your ${label} add-on for ${esc(i.orgName)} expires on <strong>${expires}</strong>. Renew before then to keep it running without a break.`
  } else if (i.stage === 'expired') {
    subject = `Your ${label} add-on has expired`
    lead = `Your ${label} add-on for ${esc(i.orgName)} expired on <strong>${expires}</strong>. It stays active until <strong>${graceEnds}</strong> so you have time to renew.`
  } else if (i.stage === 'grace_mid') {
    subject = `Your ${label} add-on switches off on ${graceEnds}`
    lead = `Your ${label} add-on for ${esc(i.orgName)} is in its grace period and switches off on <strong>${graceEnds}</strong> unless you renew.`
  } else {
    subject = `Final reminder: ${label} switches off on ${graceEnds}`
    lead = `This is the last reminder. Your ${label} add-on for ${esc(i.orgName)} switches off on <strong>${graceEnds}</strong> unless you renew.`
  }

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">
      <p>Hello${i.recipientName ? ` ${esc(i.recipientName)}` : ''},</p>
      <p>${lead}</p>
      <p>If it switches off: ${FALLBACK[i.addon] ?? ''} Nothing you have set up is deleted. Your logo, colours and domain settings are kept and return as soon as you renew.</p>
      <p><a href="${link}" style="display:inline-block;background:#1a56db;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none">Renew your add-on</a></p>
      <p style="font-size:12px;color:#6b7280">Renewals are never automatic. You choose when to pay.</p>
    </div>`
  return { subject, html }
}
