import { createClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase/authHelpers'

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();

  const { user } = await getAuthenticatedUser(supabase);
  if (!user) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const { data: userRow } = await supabase
    .from('users')
    .select('organization_id, role')
    .eq('id', user.id)
    .single();

  if (!userRow?.organization_id || (userRow.role !== 'admin' && !(await supabase.rpc('has_permission', { p_user_id: user.id, p_permission_key: 'announcements.post' })).data)) {
    return NextResponse.json({ error: 'Only admins can delete announcements' }, { status: 403 });
  }

  const { error } = await supabase
    .from('announcements')
    .delete()
    .eq('id', id)
    .eq('organization_id', userRow.organization_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
