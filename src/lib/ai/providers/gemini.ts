import { AiError, type AiProvider, type AiRawResult, type AiRequest } from '../types'

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

async function toError(res: Response): Promise<AiError> {
  let detail = ''
  try {
    const j = await res.json()
    detail = String(j?.error?.message ?? '').slice(0, 300)
  } catch {
    detail = ''
  }
  const s = res.status
  if (s === 429) return new AiError(`Rate limit reached. ${detail}`.trim(), 'rate_limited', true, s)
  if (s >= 500) return new AiError(`Provider error (${s}). ${detail}`.trim(), 'server', true, s)
  if (s === 401 || s === 403) return new AiError(`Provider rejected the API key or permissions. ${detail}`.trim(), 'auth', false, s)
  if (s === 404) return new AiError(`Model not found. Check AI_MODEL. ${detail}`.trim(), 'config', false, s)
  return new AiError(`Provider rejected the request (${s}). ${detail}`.trim(), 'bad_request', false, s)
}

export function createGeminiProvider(model: string, apiKey: string): AiProvider {
  return {
    name: 'gemini',
    model,
    async generate(req: AiRequest, signal: AbortSignal): Promise<AiRawResult> {
      const body: Record<string, unknown> = {
        contents: req.messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          temperature: req.temperature ?? 0.2,
          maxOutputTokens: req.maxOutputTokens ?? 4096,
          ...(req.json ? { responseMimeType: 'application/json' } : {}),
        },
      }
      if (req.system) body.systemInstruction = { parts: [{ text: req.system }] }

      const res = await fetch(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal,
      })
      if (!res.ok) throw await toError(res)

      const data: any = await res.json()
      const blockReason = data?.promptFeedback?.blockReason
      if (blockReason) throw new AiError(`The provider blocked this request (${blockReason}).`, 'blocked', false)

      const cand = data?.candidates?.[0]
      const text = (cand?.content?.parts ?? []).map((p: any) => p?.text ?? '').join('')
      if (!text.trim()) {
        const fr = cand?.finishReason
        if (fr && fr !== 'STOP') throw new AiError(`The model returned no text (${fr}).`, 'invalid_output', false)
        throw new AiError('The model returned an empty response.', 'server', true)
      }

      const u = data?.usageMetadata ?? {}
      return {
        text,
        provider: 'gemini',
        model,
        usage: {
          inputTokens: u.promptTokenCount ?? null,
          outputTokens: u.candidatesTokenCount ?? null,
          totalTokens: u.totalTokenCount ?? null,
        },
      }
    },
  }
}