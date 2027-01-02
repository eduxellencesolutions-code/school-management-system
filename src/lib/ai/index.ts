import { AiError, type AiProvider, type AiRequest, type AiResponse, type SchemaLike } from './types'
import { createGeminiProvider } from './providers/gemini'

export * from './types'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function build(name: string, model: string): AiProvider {
  if (name === 'gemini') {
    const key = process.env.GEMINI_API_KEY
    if (!key) throw new AiError('GEMINI_API_KEY is not set.', 'config')
    return createGeminiProvider(model, key)
  }
  throw new AiError(`Unknown AI provider "${name}".`, 'config')
}

export function getProviderChain(): AiProvider[] {
  const name = process.env.AI_PROVIDER || 'gemini'
  const model = process.env.AI_MODEL
  if (!model) throw new AiError('AI_MODEL is not set.', 'config')
  const chain = [build(name, model)]
  const fbName = process.env.AI_FALLBACK_PROVIDER
  const fbModel = process.env.AI_FALLBACK_MODEL
  if (fbName && fbModel) chain.push(build(fbName, fbModel))
  return chain
}

async function callOnce(p: AiProvider, req: AiRequest) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 30000)
  try {
    return await p.generate(req, controller.signal)
  } catch (e: any) {
    if (e instanceof AiError) throw e
    if (e?.name === 'AbortError') throw new AiError('The AI provider took too long to respond.', 'timeout', true)
    throw new AiError('Could not reach the AI provider.', 'server', true)
  } finally {
    clearTimeout(timer)
  }
}

export async function aiGenerate(req: AiRequest, maxAttempts = 3): Promise<AiResponse> {
  const chain = getProviderChain()
  const started = Date.now()
  let attempts = 0
  let lastErr: AiError | null = null

  for (let pi = 0; pi < chain.length; pi++) {
    const p = chain[pi]
    for (let i = 0; i < maxAttempts; i++) {
      attempts++
      try {
        const r = await callOnce(p, req)
        const out: AiResponse = { ...r, latencyMs: Date.now() - started, attempts, fallbackUsed: pi > 0 }
        console.info(JSON.stringify({ ai: { provider: r.provider, model: r.model, latencyMs: out.latencyMs, attempts, fallbackUsed: out.fallbackUsed, usage: r.usage } }))
        return out
      } catch (e) {
        const err = e as AiError
        lastErr = err
        console.warn(JSON.stringify({ ai_error: { provider: p.name, model: p.model, code: err.code, status: err.status ?? null } }))
        if (err.code === 'bad_request' || err.code === 'blocked') throw err
        if (!err.retryable) break
        if (i < maxAttempts - 1) await sleep(600 * 2 ** i + Math.floor(Math.random() * 250))
      }
    }
  }
  throw lastErr ?? new AiError('The AI request failed.', 'server')
}

function tryParse(text: string): { ok: true; value: unknown } | { ok: false } {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  try {
    return { ok: true, value: JSON.parse(cleaned) }
  } catch {
    return { ok: false }
  }
}

export async function aiGenerateJson<T>(req: AiRequest, schema: SchemaLike<T>): Promise<{ data: T; response: AiResponse }> {
  let messages = req.messages
  for (let round = 0; round < 2; round++) {
    const response = await aiGenerate({ ...req, messages, json: true })
    const parsed = tryParse(response.text)
    let problem = 'the reply was not valid JSON'
    if (parsed.ok) {
      const v = schema.safeParse(parsed.value)
      if (v.success) return { data: v.data, response }
      problem = v.error.issues.slice(0, 6).map((i) => `${i.path.map(String).join('.')} ${i.message}`.trim()).join('; ')
    }
    messages = [
      ...req.messages,
      { role: 'assistant', content: response.text.slice(0, 4000) },
      { role: 'user', content: `Your previous reply was rejected: ${problem}. Reply again with only the corrected JSON.` },
    ]
  }
  throw new AiError('The model did not return a valid structured result.', 'invalid_output')
}