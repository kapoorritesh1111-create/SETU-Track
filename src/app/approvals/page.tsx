// src/app/approvals/page.tsx
"use client";

import RequireOnboarding from "../../components/auth/RequireOnboarding";
import AppShell from "../../components/layout/AppShell";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "../../lib/supabaseBrowser";
import { useProfile } from "../../lib/useProfile";
import { addDays, parseISODate, startOfWeekSunday, toISODate, weekRangeLabel } from "../../lib/date";
import { validDateRange } from "../../lib/dateRanges";
import { formatDateRange } from "../../lib/format";
import Drawer from "../../components/ui/Drawer";
import { StatusChip } from "../../components/ui/StatusChip";
import ActionMenu from "../../components/ui/ActionMenu";
import { summarizeApprovalSignals } from "../../lib/opsNotifications";

type EntryStatus = "draft" | "submitted" | "approved" | "rejected";

type EntryRow = {
  id: string;
  user_id: string;
  entry_date: string; // YYYY-MM-DD
  project_id: string;
  notes: string | null;
  status: EntryStatus;

  hours_worked: number | null; // from v_time_entries
  full_name?: string | null; // optional from v_time_entries
  project_name?: string | null; // optional from v_time_entries
};

type ProfileRow = { id: string; full_name: string | null; role: string | null; manager_id?: string | null };
type ProjectRow = { id: string; name: string };

type GroupKey = string;
type Group = {
  key: GroupKey;
  user_id: string;
  week_start: string; // YYYY-MM-DD
  week_end: string;   // YYYY-MM-DD
  entries: EntryRow[];
};

// Use unified StatusChip instead of page-local pills.

function ApprovalsLoading() {
  return (
    <AppShell title="Approvals" subtitle="Submitted timesheets">
      <div className="card cardPad" style={{ maxWidth: 1100 }}>
        <div style={{ display: "grid", gap: 10 }}>
          <div className="skeleton" style={{ height: 16, width: 220 }} />
          <div className="skeleton" style={{ height: 44, width: "100%" }} />
          <div className="skeleton" style={{ height: 280, width: "100%" }} />
        </div>
      </div>
    </AppShell>
  );
}

function normalize(s: string) {
  return (s || "").trim().toLowerCase();
}


type ApprovalPrimaryState = "blocked" | "high_review" | "needs_context" | "ready";

function approvalPrimaryState(flags: { stale: boolean; overtime: boolean; missingNotes: number }, isLocked: boolean): ApprovalPrimaryState {
  if (isLocked) return "blocked";
  if (flags.stale || flags.overtime) return "high_review";
  if (flags.missingNotes > 0) return "needs_context";
  return "ready";
}

function approvalStateLabel(state: ApprovalPrimaryState) {
  if (state === "blocked") return "Blocked";
  if (state === "high_review") return "High review";
  if (state === "needs_context") return "Needs context";
  return "Ready";
}

function approvalRecommendation(flags: { stale: boolean; overtime: boolean; missingNotes: number }, isLocked: boolean) {
  if (isLocked) return "Locked pay period. Review for context only.";
  if (flags.stale) return "Stale submitted entries need review before payroll close.";
  if (flags.overtime) return "One or more days exceed the expected hours threshold.";
  if (flags.missingNotes > 0) return `${flags.missingNotes} line${flags.missingNotes === 1 ? "" : "s"} missing notes.`;
  return "Ready to approve.";
}

async function getAccessToken() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token) throw new Error("Not authenticated");
  return token;
}

async function fetchPayPeriodStatus(period_start: string, period_end: string) {
  const token = await getAccessToken();
  const qs = new URLSearchParams({ period_start, period_end });
  const res = await fetch(`/api/pay-period/status?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.error || `Request failed (${res.status})`);
  return data as { ok: boolean; locked: boolean; locked_at: string | null; locked_by: string | null };
}

function ApprovalsInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const scope = searchParams.get("scope") || "all";
  const { loading: profLoading, profile, userId, error: profErr } = useProfile();

  const isAdmin = profile?.role === "owner" || profile?.role === "admin";
  const isManager = profile?.role === "manager";
  const isManagerOrAdmin = isAdmin || isManager;

  const [periodStart, periodEnd] = [searchParams.get("start") || "", searchParams.get("end") || ""];
  const viewedPeriod = searchParams.get("preset") === "custom" && validDateRange(periodStart, periodEnd);
  const through = searchParams.get("through") || "";
  const queryEnd = viewedPeriod && validDateRange(periodStart, through) && through < periodEnd ? through : periodEnd;

  // Focus week (used when not in "all pending" mode)
  const [weekStart, setWeekStart] = useState<Date>(() => startOfWeekSunday(new Date()));
  const weekStartISO = useMemo(() => toISODate(weekStart), [weekStart]);
  const weekEndISO = useMemo(() => toISODate(addDays(weekStart, 6)), [weekStart]);

  // View controls
  const [showAllPending, setShowAllPending] = useState(() => searchParams.get("scope") === "all"); // last N weeks of submitted entries
  const groupByWeek = viewedPeriod || showAllPending;
  const [selectedGroups, setSelectedGroups] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const viewKey = JSON.stringify([userId,profile?.org_id,viewedPeriod,periodStart,queryEnd,showAllPending,weekStartISO]);
  const [loadedView,setLoadedView]=useState("");
  const [entries, setEntries] = useState<EntryRow[]>([]);
  const [profiles, setProfiles] = useState<Record<string, ProfileRow>>({});
  const [projects, setProjects] = useState<Record<string, ProjectRow>>({});
  const [msg, setMsg] = useState("");
  const [busyKey, setBusyKey] = useState<string>("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const [lockByRange, setLockByRange] = useState<Record<string, { locked: boolean; locked_at: string | null; locked_by: string | null }>>({});

  // Reject drawer
  const [rejecting, setRejecting] = useState<Group | null>(null);
  const [rejectReason, setRejectReason] = useState<string>("");


  function goScope(nextScope: string) {
    const qs = new URLSearchParams(searchParams.toString());
    qs.set("scope", nextScope);
    router.push(`/approvals?${qs.toString()}`);
  }

  useEffect(() => {
    if (!userId || !profile || !isManagerOrAdmin) return;

    let cancelled = false;
    setSelectedGroups({});

    (async () => {
      setLoading(true);
      setMsg("");

      try {
        // 1) Profiles lookup
        let profRows: any[] = [];
        if (isAdmin) {
          const { data, error } = await supabase
            .from("profiles")
            .select("id, full_name, role, manager_id")
            .eq("org_id", profile.org_id);

          if (error) throw error;
          profRows = (data ?? []) as any[];
        } else {
          const { data, error } = await supabase
            .from("profiles")
            .select("id, full_name, role, manager_id")
            .eq("org_id", profile.org_id)
            .eq("manager_id", userId);

          if (error) throw error;
          profRows = (data ?? []) as any[];
        }

        const profMap: Record<string, ProfileRow> = {};
        for (const r of profRows) profMap[r.id] = r;

        // 2) Projects lookup (org scoped)
        const { data: projRows, error: projErr } = await supabase
          .from("projects")
          .select("id, name")
          .eq("org_id", profile.org_id);

        if (projErr) throw projErr;

        const projMap: Record<string, ProjectRow> = {};
        for (const p of (projRows ?? []) as any[]) projMap[p.id] = p;

        // 3) Build allowed user list for managers (direct reports)
        const allowedUserIds = !isAdmin ? Object.keys(profMap) : [];

        // 4) Entries query
        // - "This week": submitted entries for focused week
        // - "All pending": submitted entries for last 8 weeks (56d) and group by week on the client
        const fromISO = viewedPeriod ? periodStart : showAllPending ? toISODate(addDays(new Date(), -56)) : weekStartISO;
        const toISO = viewedPeriod ? queryEnd : showAllPending ? toISODate(addDays(new Date(), 1)) : weekEndISO; // inclusive-ish

        let q = supabase
          .from("v_time_entries")
          .select("id, user_id, entry_date, project_id, notes, status, hours_worked, full_name, project_name")
          .eq("org_id", profile.org_id)
          .eq("status", "submitted")
          .gte("entry_date", fromISO)
          .lte("entry_date", toISO)
          .order("user_id", { ascending: true })
          .order("entry_date", { ascending: true }).order("id");

        // Manager scoping at query time
        if (!isAdmin) {
          if (allowedUserIds.length === 0) {
            if (!cancelled) {
              setProfiles(profMap);
              setProjects(projMap);
              setEntries([]);
              setLoadedView(viewKey);
              setLoading(false);
            }
            return;
          }
          q = q.in("user_id", allowedUserIds);
        }

        const ent: EntryRow[] = [];
        for (let offset = 0; !cancelled; offset += 500) {
          const { data, error } = await q.range(offset, offset + 499);
          if (error) throw error;
          ent.push(...(data || []) as EntryRow[]);
          if (!data || data.length < 500) break;
        }

        if (!cancelled) {
          setProfiles(profMap);
          setProjects(projMap);
          setEntries(ent);
          setLoadedView(viewKey);
          setLoading(false);
        }
      } catch (e: any) {
        if (!cancelled) {
          setLoadedView(viewKey);
          setMsg(e?.message || "Failed to load approvals.");
          setEntries([]);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, profile, isAdmin, isManagerOrAdmin, weekStartISO, weekEndISO, showAllPending, viewedPeriod, periodStart, queryEnd, viewKey]);

  function displayName(uid: string, sample?: EntryRow) {
    return sample?.full_name || profiles[uid]?.full_name || uid.slice(0, 8);
  }

  function projectLabel(project_id: string, sample?: EntryRow) {
    return sample?.project_name || projects[project_id]?.name || project_id.slice(0, 8);
  }

  function groupTotalHours(g: Group) {
    return g.entries.reduce((acc, e) => acc + Number(e.hours_worked ?? 0), 0);
  }

  function groupDaysSummary(g: Group) {
    const byDate = new Map<string, number>();
    for (const e of g.entries) {
      byDate.set(e.entry_date, (byDate.get(e.entry_date) ?? 0) + Number(e.hours_worked ?? 0));
    }
    return Array.from(byDate.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }

  async function approveGroup(g: Group) {
    const rangeKey = `${g.week_start}__${g.week_end}`;
    if (lockByRange[rangeKey]?.locked) {
      setMsg("This pay period is locked. You can’t approve entries in this range.");
      return;
    }
    if (!profile || !confirm(`Approve the ${g.entries.length} displayed entries for ${displayName(g.user_id, g.entries[0])}?`)) return;

    setBusyKey(g.key);
    setMsg("");

    try {
      const { data, error } = await supabase
        .from("time_entries")
        .update({ status: "approved" })
        .eq("user_id", g.user_id)
        .eq("org_id", profile.org_id)
        .in("id", g.entries.map((entry) => entry.id))
        .eq("status", "submitted")
        .select("id");

      if (error) {
        setMsg(error.message);
        return;
      }

      const saved = new Set((data ?? []).map((row) => row.id));
      setEntries((prev) => prev.filter((entry) => !saved.has(entry.id)));
      setMsg(saved.size === g.entries.length ? "Approved." : `Approved ${saved.size} of ${g.entries.length} entries. Refresh the queue before trying again.`);
    } finally {
      setBusyKey("");
    }
  }

  async function rejectGroup(g: Group) {
    setRejecting(g);
    setRejectReason("");
  }

  async function confirmReject() {
    if (!rejecting || !profile) return;

    const g = rejecting;
    const rangeKey = `${g.week_start}__${g.week_end}`;
    if (lockByRange[rangeKey]?.locked) {
      setMsg("This pay period is locked. You can’t reject entries in this range.");
      return;
    }

    const name = displayName(g.user_id, g.entries[0]);
    const reason = rejectReason.trim();

    if (!reason) {
      setMsg("Reject reason is required.");
      return;
    }
    if (reason.length < 4) {
      setMsg("Reject reason is too short.");
      return;
    }

    setBusyKey(g.key);
    setMsg("");

    try {
      const { data, error } = await supabase
        .from("time_entries")
        .update({ status: "rejected", rejection_reason: reason })
        .eq("user_id", g.user_id)
        .eq("org_id", profile.org_id)
        .in("id", g.entries.map((entry) => entry.id))
        .eq("status", "submitted")
        .select("id");

      if (error) {
        setMsg(error.message);
        return;
      }

      const saved = new Set((data ?? []).map((row) => row.id));
      setEntries((prev) => prev.filter((entry) => !saved.has(entry.id)));
      setMsg(saved.size === g.entries.length ? `Returned to ${name}.` : `Returned ${saved.size} of ${g.entries.length} entries. Refresh the queue before trying again.`);
      setRejecting(null);
      setRejectReason("");
    } finally {
      setBusyKey("");
    }
  }

  const groups: Group[] = useMemo(() => {
    // Optional search filter (by user name or id)
    const s = normalize(search);

    if (loadedView !== viewKey) return [];
    const filtered = s
      ? entries.filter((e) => {
          const name = normalize(e.full_name || profiles[e.user_id]?.full_name || "");
          return name.includes(s) || normalize(e.user_id).includes(s);
        })
      : entries;

    const map = new Map<GroupKey, Group>();

    for (const e of filtered) {
      // Group week:
      // - this week mode: fixed weekStartISO/weekEndISO
      // - all pending: compute start-of-week from entry_date
      const ws = groupByWeek ? toISODate(startOfWeekSunday(parseISODate(e.entry_date))) : weekStartISO;
      const we = groupByWeek ? toISODate(addDays(startOfWeekSunday(parseISODate(e.entry_date)), 6)) : weekEndISO;

      const key = `${e.user_id}|${ws}`;
      if (!map.has(key)) map.set(key, { key, user_id: e.user_id, week_start: ws, week_end: we, entries: [] });
      map.get(key)!.entries.push(e);
    }

    return Array.from(map.values())
      .map((g) => ({ ...g, entries: g.entries.sort((a, b) => a.entry_date.localeCompare(b.entry_date)) }))
      .sort((a, b) => (a.week_start === b.week_start ? a.user_id.localeCompare(b.user_id) : b.week_start.localeCompare(a.week_start)));
  }, [entries, profiles, search, groupByWeek, weekStartISO, weekEndISO, loadedView, viewKey]);

  const approvalSignals = useMemo(() => {
    const contractors = Object.values(profiles)
      .filter((profile) => !!profile)
      .map((profile) => ({ id: profile.id, full_name: profile.full_name, is_active: true }));

    const rowsLite = entries.map((entry) => ({
      user_id: entry.user_id,
      full_name: entry.full_name || profiles[entry.user_id]?.full_name || null,
      entry_date: entry.entry_date,
      status: entry.status,
      hours_worked: entry.hours_worked,
      project_id: entry.project_id,
      project_name: entry.project_name || projects[entry.project_id]?.name || null,
    }));

    const missingNotesCount = groups.filter((group) => group.entries.some((entry) => !String(entry.notes || "").trim())).length;
    return summarizeApprovalSignals({ contractors, rows: rowsLite, missingNotesCount });
  }, [profiles, entries, groups, projects]);

  const exceptionSummary = useMemo(() => {
    const stale = groups.filter((group) => ((Date.now() - new Date(`${group.week_end}T00:00:00`).getTime()) / 86400000) > 2).length;
    const missingTimesheets = Object.values(profiles).filter((profile) => !!profile && !groups.some((group) => group.user_id === profile.id)).length;
    const overtime = groups.filter((group) => groupTotalHours(group) > 60 || groupDaysSummary(group).some(([, hours]) => hours > 10)).length;
    const locked = groups.filter((group) => lockByRange[`${group.week_start}__${group.week_end}`]?.locked).length;
    return { stale, missingTimesheets, overtime, locked };
  }, [groups, profiles, lockByRange]);


  function groupFlags(group: Group) {
    const stale = ((Date.now() - new Date(`${group.week_end}T00:00:00`).getTime()) / 86400000) > 2;
    const overtime = groupTotalHours(group) > 60 || groupDaysSummary(group).some(([, hours]) => hours > 10);
    const missingNotes = group.entries.filter((entry) => !String(entry.notes || "").trim()).length;
    return { stale, overtime, missingNotes };
  }

  const visibleGroups = useMemo(() => {
    if (scope === "stale") return groups.filter((group) => ((Date.now() - new Date(`${group.week_end}T00:00:00`).getTime()) / 86400000) > 2);
    if (scope === "overtime") return groups.filter((group) => groupTotalHours(group) > 60 || groupDaysSummary(group).some(([, hours]) => hours > 10));
    if (scope === "context") return groups.filter((group) => group.entries.some((entry) => !String(entry.notes || "").trim()));
    if (scope === "locked") return groups.filter((group) => !!lockByRange[`${group.week_start}__${group.week_end}`]?.locked);
    return groups;
  }, [groups, scope, lockByRange]);

const selectedEntryIds = useMemo(() => {
  const ids: string[] = [];
  for (const g of visibleGroups) {
    if (selectedGroups[g.key]) {
      for (const e of g.entries) ids.push(e.id);
    }
  }
  return ids;
}, [visibleGroups, selectedGroups]);

async function approveSelected() {
  if (!profile || !selectedEntryIds.length || !window.confirm(`Approve ${selectedEntryIds.length} selected entries?`)) return;
  const approved = new Set<string>();
  try {
    setBusyKey("batch");
    setMsg("");
    // Use the same row permissions and submitted-state guard as single approvals.
    for (let i = 0; i < selectedEntryIds.length; i += 50) {
      const { data, error } = await supabase.from("time_entries").update({ status: "approved" })
        .eq("org_id", profile.org_id).eq("status", "submitted")
        .in("id", selectedEntryIds.slice(i, i + 50)).select("id");
      if (error) throw error;
      for (const row of data ?? []) approved.add(row.id);
    }
    setMsg(approved.size === selectedEntryIds.length
      ? `Approved ${approved.size} entries.`
      : `Approved ${approved.size} of ${selectedEntryIds.length} entries. Refresh the queue before trying again.`);
  } catch (e: any) {
    setMsg(`Approved ${approved.size} of ${selectedEntryIds.length} entries. ${e?.message || "Try refreshing the queue."}`);
  } finally {
    setEntries((prev) => prev.filter((entry) => !approved.has(entry.id)));
    setSelectedGroups({});
    setBusyKey("");
  }
}

// Fetch lock status for the week ranges currently visible in the queue.
useEffect(() => {
  if (!profile || !userId) return;
  const uniqueRanges = Array.from(
    new Set(visibleGroups.map((g) => `${g.week_start}__${g.week_end}`))
  );

  if (uniqueRanges.length === 0) return;

  let cancelled = false;

  (async () => {
    try {
      const updates: Record<string, { locked: boolean; locked_at: string | null; locked_by: string | null }> = {};
      await Promise.all(
        uniqueRanges.slice(0, 30).map(async (k) => {
          const [period_start, period_end] = k.split("__");
          const r = await fetchPayPeriodStatus(period_start, period_end);
          updates[k] = { locked: !!r.locked, locked_at: r.locked_at ?? null, locked_by: r.locked_by ?? null };
        })
      );
      if (cancelled) return;
      setLockByRange((prev) => ({ ...prev, ...updates }));
    } catch (e) {
      // Ignore lock status failures; DB trigger will still enforce.
    }
  })();

  return () => {
    cancelled = true;
  };
}, [visibleGroups, profile, userId]);



  const queueSummary = useMemo(() => {
    const totalHours = visibleGroups.reduce((sum, group) => sum + group.entries.reduce((inner, entry) => inner + Number(entry.hours_worked || 0), 0), 0);
    const uniquePeople = new Set(visibleGroups.map((group) => group.user_id)).size;
    const lockedCount = visibleGroups.filter((group) => lockByRange[`${group.week_start}__${group.week_end}`]?.locked).length;
    return { totalHours, uniquePeople, lockedCount, totalGroups: visibleGroups.length };
  }, [visibleGroups, lockByRange]);

  const headerRight = (
    <div className="apHeaderRight">
      <div className="apToolbar">
        <a className="pill" href="/admin/notifications">Notifications</a>
        {viewedPeriod ? <button className="pill" disabled={!!busyKey || loading} onClick={()=>router.push("/approvals?scope=all")}>Clear date filter</button> : <><label className="apToggle">
          <input
            type="checkbox"
            checked={showAllPending}
            onChange={(e) => setShowAllPending(e.target.checked)}
            disabled={!!busyKey || loading}
          />
          <span>All pending (last 8 weeks)</span>
        </label>

        <div className="apWeekNav" aria-hidden={showAllPending}>
          <button
            className="pill"
            onClick={() => setWeekStart((d) => addDays(d, -7))}
            disabled={showAllPending || !!busyKey || loading}
            title="Previous week"
          >
            ← Prev
          </button>
          <button
            className="pill"
            onClick={() => setWeekStart(startOfWeekSunday(new Date()))}
            disabled={showAllPending || !!busyKey || loading}
            title="This week"
          >
            This week
          </button>
          <button
            className="pill"
            onClick={() => setWeekStart((d) => addDays(d, 7))}
            disabled={showAllPending || !!busyKey || loading}
            title="Next week"
          >
            Next →
          </button>
        </div>

        </>}
        <input
          aria-label="Search person"
          className="apSearch"
          placeholder="Search person…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={!!busyKey || loading}
        />

{selectedEntryIds.length ? (
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button
              className="pill"
              type="button"
              onClick={() => setSelectedGroups({})}
              disabled={!!busyKey || loading}
              title="Clear selection"
            >
              Clear selection
            </button>
            <button
              className="btn btnPrimary"
              type="button"
              onClick={approveSelected}
              disabled={busyKey === "batch" || loading}
              title="Approve selected entries"
            >
              {busyKey === "batch" ? "Approving…" : `Approve selected (${selectedEntryIds.length})`}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (profLoading) return <ApprovalsLoading />;

  if (!userId) {
    return (
      <AppShell title="Approvals" subtitle="Please log in">
        <div className="alert alertWarn">
          <div style={{ fontWeight: 950 }}>Session required</div>
          <div className="muted" style={{ marginTop: 6 }}>Please log in again.</div>
        </div>
      </AppShell>
    );
  }

  if (!profile) {
    return (
      <AppShell title="Approvals" subtitle="Profile missing">
        <div className="alert alertWarn">
          <div style={{ fontWeight: 950 }}>Logged in, but profile could not be loaded</div>
          <pre style={{ whiteSpace: "pre-wrap", marginTop: 8 }}>{profErr || "No details."}</pre>
        </div>
      </AppShell>
    );
  }

  if (!isManagerOrAdmin) {
    return (
      <AppShell title="Approvals" subtitle="Manager/Admin only">
        <div className="alert alertWarn">
          <div style={{ fontWeight: 950 }}>Access restricted</div>
          <div className="muted" style={{ marginTop: 6 }}>This page is only for managers and admins.</div>
        </div>
      </AppShell>
    );
  }

  const subtitle = viewedPeriod ? (formatDateRange(periodStart, queryEnd) + " • Submitted timesheets") : showAllPending ? "All pending submissions (last 8 weeks)" : `${weekRangeLabel(weekStart)} • Submitted timesheets`;

  return (
    <AppShell title="Approvals" subtitle={subtitle} right={headerRight}>
      <Drawer
        open={!!rejecting}
        onClose={() => {
          if (busyKey) return;
          setRejecting(null);
          setRejectReason("");
        }}
        title="Reject timesheet"
        subtitle={rejecting ? `${displayName(rejecting.user_id, rejecting.entries[0])} • ${rejecting.week_start} → ${rejecting.week_end}` : undefined}
        footer={
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button
              className="btn btnSecondary"
              onClick={() => {
                setRejecting(null);
                setRejectReason("");
              }}
              disabled={!!busyKey}
              type="button"
            >
              Cancel
            </button>
            <button className="btn btnDanger" onClick={confirmReject} disabled={!!busyKey} type="button">
              {busyKey ? "Working…" : "Reject"}
            </button>
          </div>
        }
      >
        <div className="field">
          <div className="label">Reason (required)</div>
          <textarea
            className="input"
            rows={5}
            placeholder="Explain what needs to be corrected (e.g., missing project, time-in/time-out mismatch, add notes, etc.)"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            disabled={!!busyKey}
          />
          <div className="hint">This reason will be shown to the contractor.</div>
        </div>
      </Drawer>

      <div className="setuQueueSummary">
        <div className="setuMetricCard"><div className="setuMetricLabel">Queue items</div><div className="setuMetricValue">{queueSummary.totalGroups}</div><div className="setuMetricHint">{queueSummary.uniquePeople} {queueSummary.uniquePeople === 1 ? "person" : "people"} across pending approvals</div></div>
        <div className="setuMetricCard"><div className="setuMetricLabel">Hours awaiting review</div><div className="setuMetricValue">{queueSummary.totalHours.toFixed(2)}</div><div className="setuMetricHint">Submitted work still pending manager signoff</div></div>
        <div className="setuMetricCard"><div className="setuMetricLabel">Locked ranges</div><div className="setuMetricValue">{queueSummary.lockedCount}</div><div className="setuMetricHint">Locked pay periods remain visible for context</div></div>
        <div className="setuMetricCard"><div className="setuMetricLabel">Review signals</div><div className="setuMetricValue">{approvalSignals.blockerCount}</div><div className="setuMetricHint">{approvalSignals.staleRows.length} stale rows • {approvalSignals.overtimeRows.length} long-hour days • {approvalSignals.missingTimesheets.length} missing</div></div>
      </div>

      <details className="card cardPad approvalsFilters" open={scope !== "all" ? true : undefined}>
        <summary>Filter review priorities</summary>
        <div className="setuActionRow">
          <button type="button" className="btn btnSecondary btnSm" aria-pressed={scope === "all"} onClick={() => goScope("all")}>All approvals</button>
          <button type="button" className="btn btnSecondary btnSm" aria-pressed={scope === "stale"} onClick={() => goScope("stale")}>Older submissions · {approvalSignals.staleRows.length}</button>
          <button type="button" className="btn btnSecondary btnSm" aria-pressed={scope === "overtime"} onClick={() => goScope("overtime")}>Long-hour entries · {approvalSignals.overtimeRows.length}</button>
          <button type="button" className="btn btnSecondary btnSm" aria-pressed={scope === "context"} onClick={() => goScope("context")}>Missing notes · {approvalSignals.missingNotesCount}</button>
          <button type="button" className="btn btnSecondary btnSm" aria-pressed={scope === "locked"} onClick={() => goScope("locked")}>Locked · {exceptionSummary.locked}</button>
        </div>
      </details>

      {msg ? (
        <div className="alert alertInfo" role="status">
          <p>{msg}</p>
        </div>
      ) : null}

      {loading || loadedView !== viewKey ? (
        <div className="card cardPad" style={{ marginTop: 14 }}>
          <div className="muted">Loading approvals…</div>
        </div>
      ) : visibleGroups.length === 0 ? (
        <div className="card cardPad" style={{ marginTop: 14 }}>
          <div style={{ fontWeight: 950 }}>Nothing to review right now</div>
          <div className="muted" style={{ marginTop: 6 }}>
            {!groups.length
              ? (isAdmin ? "No submitted entries are waiting in this date range." : "Your direct reports do not have submitted entries waiting in this date range.")
              : scope !== "all"
                ? "No approval groups match the current priority filter. Return to all approvals to see the full queue."
                : showAllPending
                  ? "The pending approval queue is clear across the last eight weeks."
                  : "The selected week is clear. Move to another week or switch to all pending if you need more history."}
          </div>
        </div>
      ) : (
        <div className="apGroups">
          {visibleGroups.map((g) => {
            const sample = g.entries[0];
            const rangeKey = `${g.week_start}__${g.week_end}`;
            const isLocked = !!lockByRange[rangeKey]?.locked;
            const total = groupTotalHours(g);
            const isOpen = !!expanded[g.key];
            const days = groupDaysSummary(g);
            const flags = groupFlags(g);
            const primaryState = approvalPrimaryState(flags, isLocked);
            const recommendation = approvalRecommendation(flags, isLocked);

            return (
              <section key={g.key} className="card cardPad apGroupCard">
                <div className="apGroupHeader">
                  <div>
                    <div className="apGroupTitle">{displayName(g.user_id, sample)}</div>
                    <div className="muted apGroupMeta">
                      <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <span>Week: {g.week_start} → {g.week_end} • {g.entries.length} entries</span>
                        {isLocked ? <span className="badge badgeLocked">Locked</span> : <span className="badge">Open</span>}
                        <span className={`pill ${primaryState === "blocked" || primaryState === "high_review" ? "warn" : primaryState === "ready" ? "ok" : ""}`}>{approvalStateLabel(primaryState)}</span>
                        {flags.missingNotes > 0 && primaryState !== "needs_context" ? <span className="pill">{flags.missingNotes} no-note</span> : null}
                      </span>
                    </div>
                    <div className="setuSectionHint" style={{ marginTop: 6 }}>{recommendation}</div>

                    <div className="apMini">
                      {days.map(([d, h]) => (
                        <div key={d} className="apMiniItem">
                          <div className="apMiniDate">{d}</div>
                          <div className="apMiniHours">{h.toFixed(2)}h</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="apGroupRight">
<label className="apSelectToggle">
                      <input
                        type="checkbox"
                        checked={!!selectedGroups[g.key]}
                        onChange={(e) => setSelectedGroups((p) => ({ ...p, [g.key]: e.target.checked }))}
                        disabled={!!busyKey || loading}
                      />
                      <span className="muted" style={{ fontWeight: 800 }}>Select</span>
                    </label>
                    <div className="apGroupTotal">
                      <div className="muted" style={{ fontWeight: 900 }}>Total</div>
                      <div style={{ fontWeight: 950, fontSize: 18 }}>{total.toFixed(2)} hrs</div>
                    </div>

                    <div className="apGroupActions">
                      <button className="btn btnSecondary btnSm" onClick={() => setExpanded((p) => ({ ...p, [g.key]: !p[g.key] }))} disabled={busyKey === g.key} type="button">
                        {isOpen ? "Hide details" : (primaryState === "ready" ? "View details" : "Review details")}
                      </button>
                      <button
                        className="btn btnPrimary"
                        onClick={() => approveGroup(g)}
                        disabled={busyKey === g.key || isLocked}
                        title={isLocked ? "Locked pay period" : primaryState === "ready" ? "Approve" : "Approve after review"}
                      >
                        {busyKey === g.key ? "Working…" : primaryState === "ready" ? "Approve" : "Approve after review"}
                      </button>
                      <ActionMenu
                        ariaLabel="Group actions"
                        items={[
                          {
                            label: "Reject (send back)",
                            onSelect: () => rejectGroup(g),
                            danger: true,
                            disabled: busyKey === g.key,
                          },
                        ]}
                      />
                    </div>
                  </div>
                </div>

                {isOpen ? (
                  <div className="apTable">
                    <div className="apHead">
                      <div>Date</div>
                      <div>Project</div>
                      <div>Hours</div>
                      <div>Notes</div>
                      <div>Status</div>
                    </div>

                    {g.entries.map((e) => (
                      <div key={e.id} className="apRow">
                        <div className="apCellMono">{e.entry_date}</div>
                        <div>{projectLabel(e.project_id, e)}</div>
                        <div className="apCellMono">{Number(e.hours_worked ?? 0).toFixed(2)}</div>
                        <div className="apNotes">{e.notes || <span className="muted">—</span>}</div>
                        <div>
                          <StatusChip status={e.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}

export default function ApprovalsPage() {
  return (
    <RequireOnboarding>
      <ApprovalsInner />
    </RequireOnboarding>
  );
}