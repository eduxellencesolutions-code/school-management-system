export type RpcResult<T = any> = { data: T | null; error: { message: string } | null }

export async function archiveRpc<T = any>(
  supabase: unknown,
  fn: string,
  args?: Record<string, unknown>
): Promise<RpcResult<T>> {
  const client = supabase as {
    rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResult<T>>
  }
  return await client.rpc(fn, args)
}