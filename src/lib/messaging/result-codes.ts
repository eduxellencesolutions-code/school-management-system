// Server-only. Result notices are queued with a placeholder instead of the access code, so the code never sits in
// message history. The real code waits in parent_code_outbox and is swapped in at the moment of sending.
export const ACCESS_CODE_TOKEN = '{access_code}'

export type FilledBody = { ok: true; body: string } | { ok: false; reason: string }

export async function fillAccessCode(admin: any, messageId: string, body: string): Promise<FilledBody> {
  if (!body.includes(ACCESS_CODE_TOKEN)) return { ok: true, body }
  const { data, error } = await admin.from('parent_code_outbox').select('code').eq('message_id', messageId).maybeSingle()
  if (error || !data?.code) return { ok: false, reason: 'Access code unavailable' }
  return { ok: true, body: body.split(ACCESS_CODE_TOKEN).join(String(data.code)) }
}
