import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { hrServiceClient } from '@/lib/hr/serviceClient'

export const runtime = 'nodejs'
export const maxDuration = 60

type Db = { rpc: (n: string, a?: object) => Promise<{ data: any; error: { message: string } | null }> }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export async function GET(req: Request) {
  const auth = req.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse(null, { status: 401 })
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.PERSONAL_REMINDER_FROM
  if (!apiKey || !from) return NextResponse.json({ error: 'Set RESEND_API_KEY and PERSONAL_REMINDER_FROM (a sender address verified in Resend).' }, { status: 500 })

  const db = hrServiceClient() as unknown as Db
  const { data, error } = await db.rpc('personal_collect_reminders', { p_limit: 300 })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const rows = (data ?? []) as { id: string; email: string; name: string; subject: string; body: string }[]
  const base = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://results.eduxellence.org'
  const prefs = `${base.replace(/\/$/, '')}/reminder-settings`
  const resend = new Resend(apiKey)
  const sent: string[] = []
  let failed = 0
  for (const r of rows) {
    const footerText = `\n\nYou receive these reminders because of what you recorded in Eduxellence Results. Turn them off any time: ${prefs}`
    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#0D1117"><p>Hello ${esc(r.name || '')},</p>${r.body.split('\n').map(l => `<p>${esc(l)}</p>`).join('')}<p style="font-size:12px;color:#5A6472">You receive these reminders because of what you recorded in Eduxellence Results. <a href="${esc(prefs)}">Turn them off any time</a>.</p></div>`
    try {
      const res = await resend.emails.send({ from, to: r.email, subject: r.subject, text: `Hello ${r.name || ''},\n\n${r.body}${footerText}`, html })
      if (res.error) throw new Error(res.error.message)
      sent.push(r.id)
    } catch (e) {
      failed += 1
      await db.rpc('personal_mark_reminders', { p_ids: [r.id], p_status: 'failed', p_error: e instanceof Error ? e.message : 'send failed' })
    }
  }
  if (sent.length > 0) await db.rpc('personal_mark_reminders', { p_ids: sent, p_status: 'sent' })
  return NextResponse.json({ collected: rows.length, sent: sent.length, failed })
}