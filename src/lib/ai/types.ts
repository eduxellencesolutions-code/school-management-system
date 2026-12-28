export type AiMessage = { role: 'user' | 'assistant'; content: string }

export type AiUsage = {
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
}

export type AiRequest = {
  system?: string
  messages: AiMessage[]
  json?: boolean
  temperature?: number
  maxOutputTokens?: number
  timeoutMs?: number
}

export type AiErrorCode =
  | 'rate_limited'
  | 'timeout'
  | 'auth'
  | 'bad_request'
  | 'server'
  | 'blocked'
  | 'invalid_output'
  | 'config'

export class AiError extends Error {
  code: AiErrorCode
  retryable: boolean
  status?: number
  constructor(message: string, code: AiErrorCode, retryable = false, status?: number) {
    super(message)
    this.name = 'AiError'
    this.code = code
    this.retryable = retryable
    this.status = status
  }
}

export type AiRawResult = {
  text: string
  usage: AiUsage
  provider: string
  model: string
}

export type AiResponse = AiRawResult & {
  latencyMs: number
  attempts: number
  fallbackUsed: boolean
}

export interface AiProvider {
  readonly name: string
  readonly model: string
  generate(req: AiRequest, signal: AbortSignal): Promise<AiRawResult>
}

export type SchemaLike<T> = {
  safeParse(value: unknown):
    | { success: true; data: T }
    | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }
}