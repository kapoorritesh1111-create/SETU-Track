import { NextResponse } from "next/server";
import { requireRole } from "../../../../lib/api/gates";

type WorkspaceProfile = { id: string; org_id: string; role: "owner" | "admin" | "manager" | "contractor"; is_active: boolean };
type WeekRow = { entry_date: string; user_id: string; status: string; hours_worked: number | string | null };
const ROLES = ["owner", "admin", "manager", "contractor"];
const PAGE = 500;
const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function businessMonth() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit" }).formatToParts(now);
  const year = Number(parts.find((field) => field.type === "year")?.value);
  const month = Number(parts.find((field) => field.type === "month")?.value);
  return { start: dateKey(new Date(Date.UTC(year, month - 1, 1))), end: dateKey(new Date(Date.UTC(year, month, 0))) };
}

export async function GET(req: Request) {
  try {
    const gate = await requireRole<WorkspaceProfile>(req, ROLES, "id,org_id,role,is_active");
    if (!gate.ok) return json({ ok: false, error: gate.status === 401 ? "Sign in to open your workspace." : "Workspace access is unavailable." }, gate.status);
    const { supa, profile } = gate;
    if (!profile.is_active) return json({ ok: false, error: "Your workspace is inactive." }, 403);
    const search = new URL(req.url).searchParams;
    const view = search.get("view");
    const week = search.get("week") || "";
    if (!["personal", "team", "company"].includes(view || "")) return json({ ok: false, error: "Choose a workspace view." }, 400);
    const ownerAdmin = profile.role === "owner" || profile.role === "admin";
    if ((view === "team" && profile.role !== "manager") || (view === "company" && !ownerAdmin)) return json({ ok: false, error: "This workspace view is not available for your role." }, 403);

    const from = new Date(`${week}T00:00:00.000Z`);
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(week) || !Number.isFinite(from.getTime()) || dateKey(from) !== week || from.getUTCDay() !== 0) {
      return json({ ok: false, error: "Select a valid week." }, 400);
    }
    const end = dateKey(new Date(from.getTime() + 6 * 86400000));
    const rows: WeekRow[] = [];
    const roster = new Set<string>();
    if (view !== "personal") {
      for (let i = 0; ; i += PAGE) {
        let query = supa.from("profiles").select("id").eq("org_id", profile.org_id).eq("is_active", true);
        query = view === "team" ? query.eq("manager_id", profile.id) : query.eq("role", "contractor");
        const { data, error } = await query.order("id").range(i, i + PAGE - 1);
        if (error || !data) throw error || new Error("Roster unavailable");
        for (const row of data) roster.add(row.id);
        if (data.length < PAGE) break;
      }
    }
    const managerScopes = [...roster];
    const chunks: Array<string[] | null> = view === "team"
      ? Array.from({ length: Math.ceil(managerScopes.length / 100) }, (_, i) => managerScopes.slice(i * 100, (i + 1) * 100))
      : [null];
    for (const allowedIds of chunks) {
      for (let i = 0; ; i += PAGE) {
        let query = supa.from("v_time_entries").select("id,entry_date,user_id,status,hours_worked").eq("org_id", profile.org_id).gte("entry_date", week).lte("entry_date", end);
        if (view === "personal") query = query.eq("user_id", profile.id);
        if (allowedIds) query = query.in("user_id", allowedIds);
        const { data, error } = await query.order("id").range(i, i + PAGE - 1);
        if (error || !data) throw error || new Error("Entries unavailable");
        rows.push(...(data as WeekRow[]));
        if (data.length < PAGE) break;
      }
    }
    const hours = (status?: string) => rows.reduce((sum, row) => sum + (!status || row.status === status ? Number(row.hours_worked || 0) : 0), 0);
    const logged = hours();
    const drafts = rows.filter((row) => row.status === "draft").length;
    const returned = rows.filter((row) => row.status === "rejected").length;
    const submitted = rows.filter((row) => row.status === "submitted").length;
    const hasSubmitted = new Set(rows.filter((row) => row.status === "approved" || row.status === "submitted").map((row) => row.user_id));
    const missing = [...roster].filter((id) => !hasSubmitted.has(id)).length;
    const base = { logged, drafts, returned, submitted, missing, activePeople: roster.size };

    if (view === "personal" && profile.role === "contractor") {
      // Use the same active membership rule as My week; don't expose another person's projects.
      const { data, error } = await supa.from("project_members").select("project_id,projects!inner(id,is_active)").eq("org_id", profile.org_id).eq("profile_id", profile.id).eq("is_active", true).eq("projects.is_active", true).limit(1);
      if (error) throw error;
      return json({ ok: true, ...base, hasProjects: !!data?.length });
    }
    if (view !== "company") return json({ ok: true, ...base, hasProjects: true });

    const month = businessMonth();
    const [run, lock, invoices] = await Promise.all([
      supa.from("payroll_runs").select("status").eq("org_id", profile.org_id).eq("period_start", month.start).eq("period_end", month.end).neq("status", "voided").order("created_at", { ascending: false }).limit(1),
      supa.from("pay_periods").select("locked").eq("org_id", profile.org_id).eq("period_start", month.start).eq("period_end", month.end).limit(1),
      supa.from("project_exports").select("id", { count: "exact" }).eq("org_id", profile.org_id).eq("export_type", "invoice").eq("is_paid", false).limit(1),
    ]);
    // Optional finance cards explicitly signal when unavailable, rather than claim zero or open.
    const rawState = run.data?.[0]?.status || (lock.data?.[0]?.locked ? "locked" : "open");
    const payrollState = run.error || lock.error ? null : ["open", "closed", "paid", "locked"].includes(rawState) ? rawState : null;
    // Without an exact total, do not claim zero or present a partial count as authoritative.
    const outstanding = invoices.error || invoices.count == null ? null : invoices.count;
    return json({ ok: true, ...base, payrollState, payrollMonth: month.start, outstanding });
  } catch {
    return json({ ok: false, error: "Could not load the workspace. Please try again." }, 500);
  }
}
