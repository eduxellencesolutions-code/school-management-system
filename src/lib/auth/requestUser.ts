import { createClient as createJsClient } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { getAuthenticatedUser } from "@/lib/supabase/authHelpers";

export const BILLING_ROLES = ["proprietor", "admin", "school_admin", "principal"];

export async function getRequestUserId(request: Request): Promise<string | null> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (token) {
    const c = createJsClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await c.auth.getUser();
    return data.user?.id ?? null;
  }
  const supabase = await createServerSupabase();
  const { user } = await getAuthenticatedUser(supabase);
  return user?.id ?? null;
}

export function getServiceClient() {
  return createJsClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
