import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedUser } from "@/lib/supabase/authHelpers";

export async function requireSuperAdmin(): Promise<{ userId: string } | null> {
  const supabase = await createClient();
  const { user } = await getAuthenticatedUser(supabase);
  if (!user) return null;
  const { data } = await supabase.rpc("is_super_admin");
  return data === true ? { userId: user.id } : null;
}