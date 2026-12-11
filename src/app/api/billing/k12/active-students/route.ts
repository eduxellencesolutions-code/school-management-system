// src/app/api/billing/k12/active-students/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getBillableActiveStudents } from "@/lib/billing/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  const userClient = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: profile } = await admin
    .from("users")
    .select("id, organization_id, role")
    .eq("id", userData.user.id)
    .single();

  if (!profile?.organization_id) {
    return NextResponse.json({ error: "User not linked to organization" }, { status: 400 });
  }
  if (!["proprietor", "admin", "school_admin", "principal"].includes(profile.role)) {
    return NextResponse.json({ error: "Insufficient role" }, { status: 403 });
  }

  try {
    // 1. Get billable IDs + exclusions from the engine
    const billable = await getBillableActiveStudents(profile.organization_id);

    // 2. Fetch full learner details for the included IDs
    let includedStudents: Array<{
      id: string;
      first_name: string;
      last_name: string;
      other_names: string | null;
      admission_number: string | null;
      group_id: string;
      is_active: boolean;
    }> = [];

    if (billable.billable_ids.length > 0) {
      const { data: learners, error: learnersError } = await admin
        .from("learners")
        .select("id, first_name, last_name, other_names, admission_number, group_id, is_active")
        .in("id", billable.billable_ids)
        .eq("organization_id", profile.organization_id);

      if (learnersError) {
        return NextResponse.json(
          { error: "Could not fetch learner details", detail: learnersError.message },
          { status: 500 },
        );
      }

      includedStudents = learners ?? [];
    }

    // 3. Fetch class names for display
    const groupIds = Array.from(new Set(includedStudents.map((s) => s.group_id)));
    let groupNames: Record<string, string> = {};
    if (groupIds.length > 0) {
      const { data: groups } = await admin
        .from("groups")
        .select("id, name")
        .in("id", groupIds);
      if (groups) {
        groupNames = Object.fromEntries(groups.map((g) => [g.id, g.name]));
      }
    }

    // 4. Build response
    return NextResponse.json({
      total_billable: billable.total_billable,
      excluded_breakdown: billable.excluded_breakdown,
      students: includedStudents.map((s) => ({
        id: s.id,
        full_name: [s.first_name, s.other_names, s.last_name].filter(Boolean).join(" "),
        admission_number: s.admission_number,
        group_id: s.group_id,
        group_name: groupNames[s.group_id] ?? "Unknown",
        is_active: s.is_active,
      })),
    });
  } catch (error) {
    console.error("[active-students] failed:", error);
    return NextResponse.json(
      { error: "Could not fetch students", detail: String(error) },
      { status: 500 },
    );
  }
}