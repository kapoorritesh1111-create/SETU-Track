"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import RequireOnboarding from "../../components/auth/RequireOnboarding";
import AppShell from "../../components/layout/AppShell";
import Button from "../../components/ui/Button";
import { supabase } from "../../lib/supabaseBrowser";
import { useProfile } from "../../lib/useProfile";
import { addDays, formatShort, parseISODate, startOfWeekSunday, toISODate, weekRangeLabel } from "../../lib/date";
import {
  blankDetails, businessToday, durationInput, emptySlots, entryKey, formatHours,
  hoursWorked, isReadOnly, readDuration, reviewEntries, type EntryStatus, type WeekEntry, type WorkDetails,
} from "./weekModel";
import styles from "./week.module.css";

const columns = "id,entry_date,project_id,duration_minutes,time_in,time_out,lunch_hours,mileage,notes,status,rejection_reason,updated_at";
type Project = { id: string; name: string; parent_id?: string | null; is_active?: boolean | null };
type Lock = { period_start: string; period_end: string };
type Template = { name: string; isDefault?: boolean; rows: Array<Omit<WorkDetails, "duration_minutes"> & { duration_minutes?: number | null; project_id: string; dayOffset: number }> };
type DatabaseEntry = Omit<WeekEntry, "key" | "time_in" | "time_out" | "lunch_hours" | "mileage" | "notes"> & {
  time_in: string | null; time_out: string | null; lunch_hours: number | null; mileage: number | null; notes: string | null;
};
type Editor = WorkDetails & { project: string; date: string; hours: string; mode: "duration" | "clock" };
const labels: Record<EntryStatus, string> = { draft: "Draft", submitted: "Submitted", approved: "Approved", rejected: "Returned", locked: "Locked" };

function fromDb(row: DatabaseEntry): WeekEntry {
  return {
    ...row, key: entryKey(row.project_id, row.entry_date), duration_minutes: row.duration_minutes ?? null,
    time_in: row.time_in ?? "", time_out: row.time_out ?? "",
    lunch_hours: Number(row.lunch_hours ?? 0), mileage: Number(row.mileage ?? 0), notes: row.notes ?? "",
  };
}
function forDay(source: WorkDetails & { project_id: string }, date: string): WeekEntry {
  return {
    key: entryKey(source.project_id, date), project_id: source.project_id, entry_date: date,
    duration_minutes: source.duration_minutes ?? null, time_in: source.time_in, time_out: source.time_out,
    lunch_hours: source.lunch_hours, mileage: source.mileage, notes: source.notes, status: "draft",
  };
}
function validIso(value: string | null): value is string {
  return !!value && /^20\d{2}-\d{2}-\d{2}$/.test(value) && toISODate(parseISODate(value)) === value;
}
function storageKey(key: string, uid: string) { return `setu-track-${key}:${uid}`; }
function restore<T>(key: string, fallback: T): T {
  try {
    const data = window.localStorage.getItem(key);
    return data ? JSON.parse(data) as T : fallback;
  } catch { return fallback; }
}
function persist(key: string, value: unknown) { try { window.localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function toEditor(row: WeekEntry | undefined, project: string, date: string): Editor {
  const mode = row && row.duration_minutes == null && (row.time_in || row.time_out) ? "clock" : "duration";
  return { ...(row ?? blankDetails), project, date, mode, hours: row?.duration_minutes != null ? durationInput(row.duration_minutes) : "" };
}

function SetuTrackInner() {
  const { loading: profileLoading, profile, userId } = useProfile();
  const [weekStart, setWeekStart] = useState<Date | null>(null);
  const [focusDate, setFocusDate] = useState("");
  const [intent, setIntent] = useState("");
  const [view, setView] = useState<"grid" | "days">("grid");
  const [projects, setProjects] = useState<Project[]>([]);
  const [entries, setEntries] = useState<WeekEntry[]>([]);
  const [periodLocks, setPeriodLocks] = useState<Lock[]>([]);
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editorDirty, setEditorDirty] = useState(false);
  const [details, setDetails] = useState(false);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [refresh, setRefresh] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentProject, setRecentProject] = useState("");
  const [showTools, setShowTools] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const reviewRef = useRef<HTMLElement>(null);
  const openingControl = useRef<HTMLElement | null>(null);
  const today = businessToday();
  const dates = useMemo(() => weekStart ? Array.from({ length: 7 }, (_, i) => toISODate(addDays(weekStart, i))) : [], [weekStart]);
  const start = dates[0], end = dates[6];
  const role = profile?.role;
  const orgId = profile?.org_id;
  const editEnabled = !!userId && !!orgId && loadState === "ready" && !busy;
  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const allowedProjectIds = useMemo(() => new Set(projectNames.keys()), [projectNames]);
  const lockedDates = useMemo(() => new Set(dates.filter((day) => periodLocks.some((l) => l.period_start <= day && l.period_end >= day))), [dates, periodLocks]);
  const rowsIndex = useMemo(() => new Map(entries.map((row) => [row.key, row])), [entries]);
  const totals = useMemo(() => Object.fromEntries(dates.map((d) => [d, entries.filter((r) => r.entry_date === d).reduce((h, r) => h + hoursWorked(r), 0)])), [dates, entries]);
  const weekHours = Object.values(totals).reduce((a, b) => a + b, 0);
  const futureHours = entries.filter((r) => r.entry_date > today && (r.status === "draft" || r.status === "rejected")).reduce((sum, r) => sum + hoursWorked(r), 0);
  const staged = entries.filter((e) => !e.id);
  const draftCount = entries.filter((e) => e.status === "draft").length;
  const returned = entries.filter((e) => e.status === "rejected").length;
  const submitted = entries.filter((e) => e.status === "submitted").length;
  const approved = entries.filter((e) => e.status === "approved" || e.status === "locked").length;
  const reviewSet = reviewEntries(entries, today, lockedDates);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const date = query.get("date"), month = query.get("month");
    const businessDate = businessToday();
    const anchor = validIso(date) ? date : /^\d{4}-\d{2}$/.test(month ?? "") && validIso(`${month}-01`) && month !== businessDate.slice(0, 7) ? `${month}-01` : businessDate;
    setWeekStart(startOfWeekSunday(parseISODate(anchor)));
    setFocusDate(anchor);
    setIntent(query.get("action") ?? (query.get("log") === "1" ? "log" : ""));
  }, []);

  useEffect(() => {
    if (!userId) return;
    setTemplates(restore<Template[]>(storageKey("week-templates", userId), []));
    setFavorites(restore<string[]>(storageKey("favorite-projects", userId), []));
    setRecentProject(restore<string>(storageKey("recent-project", userId), ""));
  }, [userId]);

  useEffect(() => {
    if (!start || !end || !userId || !orgId) return;
    let current = true;
    setLoadState("loading");
    setError("");
    async function load() {
      const projectQuery = role === "admin" || role === "manager"
        ? supabase.from("projects").select("id,name,parent_id,is_active").eq("org_id", orgId!).eq("is_active", true).order("name")
        : supabase.from("project_members").select("project_id,projects:project_id(id,name,parent_id,is_active)").eq("org_id", orgId!).eq("profile_id", userId!).eq("is_active", true);
      try {
        const [pr, logs, locks] = await Promise.all([
          projectQuery,
          supabase.from("time_entries").select(columns).eq("org_id", orgId!).eq("user_id", userId!).gte("entry_date", start).lte("entry_date", end).order("entry_date"),
          supabase.from("pay_periods").select("period_start,period_end").eq("org_id", orgId!).eq("locked", true).lte("period_start", end).gte("period_end", start),
        ]);
        if (!current) return;
        if (pr.error || logs.error || locks.error) throw new Error("Could not load time or payroll lock status. Try reloading the week.");
        const available = (role === "admin" || role === "manager"
          ? pr.data
          : (pr.data as unknown as Array<{ projects: Project | null }> | null)?.map((p) => p.projects).filter(Boolean)) as Project[] | null;
        setProjects(Array.from(new Map((available ?? []).filter((p) => p.is_active !== false).map((p) => [p.id, p])).values()).sort((a, b) => a.name.localeCompare(b.name)));
        setEntries(((logs.data ?? []) as unknown as DatabaseEntry[]).map(fromDb));
        setPeriodLocks((locks.data ?? []) as Lock[]);
        setLoadState("ready");
      } catch (ex) {
        if (!current) return;
        setEntries([]); setProjects([]); setPeriodLocks([]);
        setLoadState("error");
        setError(ex instanceof Error ? ex.message : "Could not load this week.");
      }
    }
    void load();
    return () => { current = false; };
  }, [start, end, userId, orgId, role, refresh]);

  useEffect(() => {
    if (!intent || loadState !== "ready" || !dates.length) return;
    setIntent("");
    if (intent === "review") {
      setReview(true);
    } else if (intent === "log" && projects.length) {
      const date = dates.includes(focusDate) ? focusDate : dates[0];
      const project = allowedProjectIds.has(recentProject) ? recentProject : "";
      const row = rowsIndex.get(entryKey(project, date));
      setEditor(toEditor(row, project, date));
      setDetails(!!(row?.time_in || row?.time_out));
    }
  }, [intent, loadState, dates, focusDate, projects.length, allowedProjectIds, recentProject, rowsIndex]);

  useEffect(() => {
    if (!editor?.date) return;
    const id = window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
      formRef.current?.querySelector<HTMLElement>("[data-first]")?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [editor?.date]);

  useEffect(() => {
    if (review) reviewRef.current?.focus();
  }, [review]);

  function resetMessages() { setNotice(""); setError(""); }
  function askDiscard() {
    if (!editorDirty && !staged.length) return true;
    return window.confirm("Discard unsaved changes? Saved drafts will remain.");
  }
  function openEditor(date: string, project = "") {
    if (!editEnabled || (editorDirty && !window.confirm("Discard this unsaved edit?"))) return;
    openingControl.current = document.activeElement as HTMLElement | null;
    resetMessages();
    setReview(false);
    setFocusDate(date);
    const row = rowsIndex.get(entryKey(project, date));
    setEditor(toEditor(row, project, date));
    setEditorDirty(false);
    setDetails(!!(row?.time_in || row?.time_out));
  }
  function closeEditor(force = false) {
    if (!force && editorDirty && !window.confirm("Discard this unsaved edit?")) return;
    setEditor(null); setEditorDirty(false);
    window.requestAnimationFrame(() => openingControl.current?.focus());
  }
  function changeSlot(date: string, project: string) {
    const row = rowsIndex.get(entryKey(project, date));
    setFocusDate(date);
    setEditor(toEditor(row, project, date));
    setEditorDirty(false);
    setDetails(!!(row?.time_in || row?.time_out));
    resetMessages();
  }
  function changeEditor(patch: Partial<Editor>) {
    setEditorDirty(true);
    setEditor((prev) => prev ? { ...prev, ...patch } : null);
  }
  function navigateWeek(date: string) {
    if (busy || !askDiscard()) return;
    closeEditor(true);
    resetMessages();
    setReview(false); setExtraIds([]); setSearch("");
    setFocusDate(date);
    setLoadState("loading");
    const next = startOfWeekSunday(parseISODate(date));
    if (weekStart && toISODate(weekStart) === toISODate(next)) setRefresh((v) => v + 1);
    setWeekStart(next);
  }

  async function persistEntry(row: WeekEntry) {
    if (!orgId || !userId || !allowedProjectIds.has(row.project_id) || !dates.includes(row.entry_date) || lockedDates.has(row.entry_date) || isReadOnly(row.status)) {
      throw new Error("This entry can’t be edited. Check project access or the payroll period.");
    }
    if (hoursWorked(row) <= 0 || !Number.isFinite(row.mileage) || row.mileage < 0) throw new Error("Enter valid hours and mileage before saving.");
    const write = {
      duration_minutes: row.duration_minutes, time_in: row.time_in || null, time_out: row.time_out || null,
      lunch_hours: row.lunch_hours, mileage: row.mileage, notes: row.notes.trim() || null, status: "draft" as const,
    };
    let result;
    if (row.id) {
      let q = supabase.from("time_entries").update(write).eq("org_id", orgId).eq("user_id", userId).eq("id", row.id).in("status", ["draft", "rejected"]);
      if (row.updated_at) q = q.eq("updated_at", row.updated_at);
      result = await q.select(columns).maybeSingle();
    } else {
      result = await supabase.from("time_entries").insert({ ...write, org_id: orgId, user_id: userId, project_id: row.project_id, entry_date: row.entry_date }).select(columns).single();
    }
    if (result.error?.code === "23505" || (!result.error && !result.data)) throw new Error("This project and date changed elsewhere. Reload the week before editing it again.");
    if (result.error || !result.data) throw new Error(/lock/i.test(result.error?.message ?? "") ? "Payroll for this date just closed. Your change wasn’t saved." : "Couldn’t save this entry. Check your project and try again.");
    return fromDb(result.data as unknown as DatabaseEntry);
  }

  async function saveEditor(event: FormEvent) {
    event.preventDefault();
    if (!editor || !editEnabled) return;
    resetMessages();
    const key = entryKey(editor.project, editor.date), current = rowsIndex.get(key);
    const minutes = editor.mode === "duration" ? readDuration(editor.hours) : null;
    if (editor.mode === "duration" && minutes == null) { setError("Enter hours between 1 minute and 24 hours, such as 2.5 or 2:30."); return; }
    if (editor.mode === "clock" && (!Number.isFinite(editor.lunch_hours) || editor.lunch_hours < 0)) { setError("Enter a valid break length."); return; }
    const row: WeekEntry = {
      ...current, key, entry_date: editor.date, project_id: editor.project,
      duration_minutes: minutes, time_in: editor.mode === "clock" ? editor.time_in : "",
      time_out: editor.mode === "clock" ? editor.time_out : "", lunch_hours: editor.mode === "clock" ? editor.lunch_hours : 0,
      mileage: editor.mileage, notes: editor.notes, status: current?.status ?? "draft",
    };
    setBusy(true);
    try {
      const saved = await persistEntry(row);
      setEntries((prev) => [...prev.filter((r) => r.key !== key), saved]);
      setRecentProject(row.project_id);
      if (userId) persist(storageKey("recent-project", userId), row.project_id);
      setNotice(`Draft saved: ${formatHours(hoursWorked(saved))} h for ${projectNames.get(row.project_id) ?? "project"} on ${formatShort(parseISODate(row.entry_date))}.`);
      closeEditor(true);
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : "Couldn’t save this entry.");
    } finally { setBusy(false); }
  }

  async function submitWeek() {
    if (!editEnabled || !reviewSet.ready.length || reviewSet.staged.length || reviewSet.incomplete.length || editorDirty || !review) return;
    setBusy(true); resetMessages();
    try {
      const ready = reviewSet.ready;
      // Only submit the explicit reviewed records. An entry edited elsewhere no longer matches.
      const snapshots = ready.map((row) => row.updated_at
        ? `and(id.eq.${row.id},updated_at.eq."${row.updated_at}")` : `id.eq.${row.id}`);
      const { data, error: writeError } = await supabase.from("time_entries").update({ status: "submitted" })
        .eq("org_id", orgId!).eq("user_id", userId!).gte("entry_date", start).lte("entry_date", end)
        .lte("entry_date", today).in("status", ["draft", "rejected"]).or(snapshots.join(",")).select(columns);
      if (writeError) throw new Error("Couldn’t submit the week. Check whether payroll was closed and try again.");
      const done = ((data ?? []) as unknown as DatabaseEntry[]).map(fromDb);
      const byKey = new Map(done.map((r) => [r.key, r]));
      setEntries((prev) => prev.map((r) => byKey.get(r.key) ?? r));
      if (done.length !== ready.length) setError(`Submitted ${done.length} of ${ready.length} entries. The other entries changed elsewhere; reload the week before submitting them.`);
      else { setNotice(`Submitted ${done.length} ${done.length === 1 ? "entry" : "entries"} for approval.`); setReview(false); }
    } catch (ex) { setError(ex instanceof Error ? ex.message : "Couldn’t submit the week."); }
    finally { setBusy(false); }
  }

  function chooseReview() {
    if (editorDirty && !window.confirm("Discard this unsaved edit before reviewing?")) return;
    closeEditor(true);
    resetMessages();
    setReview(true);
  }

  function copyCandidates(candidates: WeekEntry[]) {
    resetMessages();
    const add = emptySlots(entries, candidates, allowedProjectIds, lockedDates);
    if (!add.length) { setNotice("No empty, editable project/date slots were available."); return; }
    setEntries((prev) => [...prev, ...add]);
    setNotice(`Added ${add.length} unsaved ${add.length === 1 ? "entry" : "entries"} to empty slots. Review them, then choose Save copied drafts.`);
  }
  async function copyLastWeek() {
    if (!editEnabled || !weekStart) return;
    setBusy(true); resetMessages();
    try {
      const { data, error: readError } = await supabase.from("time_entries").select(columns).eq("org_id", orgId!).eq("user_id", userId!)
        .gte("entry_date", toISODate(addDays(weekStart, -7))).lte("entry_date", toISODate(addDays(weekStart, -1))).neq("status", "rejected");
      if (readError) throw new Error("Couldn’t load the previous week.");
      copyCandidates(((data ?? []) as unknown as DatabaseEntry[]).map(fromDb).map((r) => forDay(r, toISODate(addDays(parseISODate(r.entry_date), 7)))));
    } catch (ex) { setError(ex instanceof Error ? ex.message : "Couldn’t copy the previous week."); }
    finally { setBusy(false); }
  }
  function copyPreviousDay(date: string) {
    const prevDay = toISODate(addDays(parseISODate(date), -1));
    copyCandidates(entries.filter((r) => r.entry_date === prevDay && r.status !== "rejected").map((r) => forDay(r, date)));
  }
  function copyFirstDay() {
    const first = entries.filter((r) => r.entry_date === start && !isReadOnly(r.status));
    copyCandidates(dates.slice(1).flatMap((date) => first.map((r) => forDay(r, date))));
  }
  async function saveCopied() {
    if (!editEnabled || !staged.length) return;
    setBusy(true); resetMessages();
    try {
      let count = 0;
      for (const row of staged) {
        try {
          const saved = await persistEntry(row);
          setEntries((prev) => prev.map((e) => e.key === saved.key ? saved : e));
          count += 1;
        } catch { /* Keep unsaved row visible and editable for retry. */ }
      }
      setNotice(`Saved ${count} of ${staged.length} copied drafts.`);
      if (count !== staged.length) setError("Open any unsaved entry to check its hours and project access.");
    } finally { setBusy(false); }
  }
  function keepTemplates(next: Template[]) {
    setTemplates(next);
    if (userId) persist(storageKey("week-templates", userId), next);
  }
  function saveTemplate() {
    if (!entries.length) { setNotice("Add a time entry first."); return; }
    const name = window.prompt("Template name", `Week template ${templates.length + 1}`)?.trim().slice(0, 80);
    if (!name) return;
    if (templates.some((t) => t.name === name) && !window.confirm(`Replace the “${name}” template?`)) return;
    const next: Template = {
      name, isDefault: templates.find((t) => t.name === name)?.isDefault,
      rows: entries.filter((r) => allowedProjectIds.has(r.project_id)).map((r) => ({
        dayOffset: dates.indexOf(r.entry_date), project_id: r.project_id, duration_minutes: r.duration_minutes,
        time_in: r.time_in, time_out: r.time_out, lunch_hours: r.lunch_hours, mileage: r.mileage, notes: r.notes,
      })),
    };
    keepTemplates([...templates.filter((t) => t.name !== name), next]);
    setSelectedTemplate(name); setNotice("Template saved on this device.");
  }
  function applyWeekTemplate(name: string) {
    const t = templates.find((tpl) => tpl.name === name);
    if (t) copyCandidates(t.rows.filter((r) => dates[r.dayOffset]).map((r) => forDay({ ...blankDetails, ...r, duration_minutes: r.duration_minutes ?? null }, dates[r.dayOffset])));
  }
  function toggleFavorite(project: string) {
    if (!allowedProjectIds.has(project)) return;
    const next = favorites.includes(project) ? favorites.filter((id) => id !== project) : [...favorites, project];
    setFavorites(next);
    if (userId) persist(storageKey("favorite-projects", userId), next);
  }

  const searchText = search.trim().toLowerCase();
  const matching = searchText ? projects.filter((p) => p.name.toLowerCase().includes(searchText)).sort((a, b) => Number(favorites.includes(b.id) || b.id === recentProject) - Number(favorites.includes(a.id) || a.id === recentProject)) : [];
  const assignedVisible = new Set([...favoriteProjectIdsInOrg(), ...entries.map((r) => r.project_id), ...extraIds]);
  function favoriteProjectIdsInOrg() { return favorites.filter((id) => allowedProjectIds.has(id)); }
  const gridProjects = Array.from(assignedVisible).sort((a, b) => Number(favorites.includes(b)) - Number(favorites.includes(a)) || (projectNames.get(a) ?? "").localeCompare(projectNames.get(b) ?? ""));
  const weekLabel = weekStart ? weekRangeLabel(weekStart) : "Checking your week";
  const currentEdit = editor ? rowsIndex.get(entryKey(editor.project, editor.date)) : undefined;
  const editorReadOnly = !!editor && (lockedDates.has(editor.date) || (currentEdit ? isReadOnly(currentEdit.status) || !allowedProjectIds.has(currentEdit.project_id) : false));
  const editorValidProject = !!editor && allowedProjectIds.has(editor.project);
  const mainDate = dates.includes(focusDate) ? focusDate : start;
  const defaultTemplate = templates.find((t) => t.isDefault)?.name ?? "";

  const header = (
    <nav className={styles.navigation} aria-label="Select timesheet week">
      <Button variant="secondary" size="sm" type="button" aria-label="Previous week" disabled={busy || !start} onClick={() => navigateWeek(toISODate(addDays(parseISODate(start), -7)))}>‹ Previous</Button>
      <Button variant="secondary" size="sm" type="button" disabled={busy || !start} onClick={() => navigateWeek(today)}>This week</Button>
      <Button variant="secondary" size="sm" type="button" aria-label="Next week" disabled={busy || !start} onClick={() => navigateWeek(toISODate(addDays(parseISODate(start), 7)))}>Next ›</Button>
    </nav>
  );

  if (profileLoading) return <AppShell title="My week" subtitle="Loading weekly workspace…"><p>Loading…</p></AppShell>;
  if (!profile || !userId) return null;
  return (
    <AppShell title="My week" subtitle={weekLabel} right={header}>
      <div className={styles.workspace}>
        {loadState === "loading" ? <p role="status">Loading week…</p> : null}
        {error && !editor && !review ? <p role="alert" className={styles.error} style={{padding:"10px 12px"}}>{error}</p> : null}
        {notice ? <p role="status" className={styles.message} style={{padding:"10px 12px"}}>{notice}</p> : null}
        {loadState === "error" ? <div><Button type="button" onClick={() => setRefresh((n) => n + 1)}>Reload week</Button></div> : null}
        {loadState === "ready" && <>
          <section className={styles.summary} aria-label="Week status">
            <div>
              <strong>{formatHours(weekHours - futureHours)} h logged</strong>
              {futureHours > 0 && <p className={styles.hint}>Plus {formatHours(futureHours)} h in future-dated drafts</p>}
              <div className={styles.weekStats}>{draftCount} drafts · {submitted} submitted · {approved} approved · {returned} returned</div>
            </div>
            <div className={styles.actions}>
              <Button className={styles.primary} type="button" disabled={!editEnabled || !projects.length} onClick={() => openEditor(mainDate, allowedProjectIds.has(recentProject) ? recentProject : "")}>+ Log time</Button>
              <Button variant="secondary" type="button" disabled={busy} onClick={chooseReview}>Review week</Button>
            </div>
          </section>
          {!projects.length && <div className={styles.empty}>No active projects are assigned to you. Ask your workspace admin for access. You can still review your existing entries.</div>}
          {review && (
            <section className={styles.review} ref={reviewRef} tabIndex={-1} aria-labelledby="week-review">
              <div className={styles.sectionHeading}><h2 id="week-review">Review week</h2><Button variant="ghost" size="sm" type="button" onClick={() => setReview(false)}>Close review</Button></div>
              {error && <p role="alert" className={styles.error}>{error}</p>}
              <p className={styles.hint}>Only saved, eligible entries below will be sent for approval. This does not run payroll or create an invoice.</p>
              {reviewSet.ready.length ? <ul>{reviewSet.ready.map((r) => <li key={r.key}><span>{formatShort(parseISODate(r.entry_date))} · {projectNames.get(r.project_id) ?? "Previous project"}</span><strong>{formatHours(hoursWorked(r))} h</strong></li>)}</ul> : <p>No saved entries are ready to submit.</p>}
              {reviewSet.staged.length > 0 && <p role="status">Save or discard the {reviewSet.staged.length} copied drafts before submitting.</p>}
              {reviewSet.incomplete.length > 0 && <p role="status">{reviewSet.incomplete.length} saved entries need valid hours before you can submit.</p>}
              {reviewSet.future.length > 0 && <p>{reviewSet.future.length} future-dated {reviewSet.future.length === 1 ? "entry" : "entries"} will remain in draft.</p>}
              <div className={styles.actions}><Button className={styles.primary} type="button" disabled={!editEnabled || !reviewSet.ready.length || !!reviewSet.staged.length || !!reviewSet.incomplete.length || editorDirty} onClick={() => void submitWeek()}>Submit week</Button></div>
            </section>
          )}
          <div className={styles.toolbar}>
            <div className={styles.search}>
              <label htmlFor="week-project-search">Find or add a project</label>
              <input id="week-project-search" className="input" type="search" placeholder="Search projects" value={search} disabled={!projects.length || busy} onChange={(e) => setSearch(e.target.value)} />
              {searchText && <ul className={styles.results} aria-label="Matching projects">
                {matching.slice(0, 12).map((project) => <li key={project.id}><button type="button" onClick={() => { setExtraIds((old) => [...new Set([...old, project.id])]); setSearch(""); openEditor(mainDate, project.id); }}>{project.name}</button></li>)}
                {!matching.length && <li className={styles.hint}>No matching assigned projects.</li>}
                {matching.length > 12 && <li className={styles.hint}>Type more of the project name to narrow the list.</li>}
              </ul>}
            </div>
            <div className={`${styles.actions} ${styles.viewControls}`} aria-label="Timesheet layout">
              <Button type="button" variant={view === "grid" ? "secondary" : "ghost"} aria-pressed={view === "grid"} onClick={() => setView("grid")}>Grid</Button>
              <Button type="button" variant={view === "days" ? "secondary" : "ghost"} aria-pressed={view === "days"} onClick={() => setView("days")}>Day list</Button>
            </div>
          </div>
          {view === "grid" && <div className={styles.grid} role="region" aria-label="Weekly timesheet" tabIndex={0}>
            <table>
              <thead><tr><th scope="col">Project</th>
                {dates.map((d) => <th key={d} scope="col" data-today={d === today}><strong>{parseISODate(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}</strong>{lockedDates.has(d) ? <small>Locked</small> : d === today ? <small>Today</small> : null}</th>)}
                <th scope="col">Total</th></tr></thead>
              <tbody>
                {gridProjects.map((id) => {
                  const name = projectNames.get(id) ?? "Previous project";
                  return <tr key={id}><th scope="row"><div className={styles.projectActions}><span>{name}</span>
                    {allowedProjectIds.has(id) && <button type="button" aria-label={favorites.includes(id) ? `Remove ${name} from favorites` : `Favorite ${name}`} aria-pressed={favorites.includes(id)} onClick={() => toggleFavorite(id)}>{favorites.includes(id) ? "★" : "☆"}</button>}
                  </div></th>
                    {dates.map((d) => {
                      const row = rowsIndex.get(entryKey(id, d)), lock = lockedDates.has(d), isOpen = editor?.date === d && editor.project === id;
                      const desc = row ? `${formatHours(hoursWorked(row))} hours, ${row.id ? labels[row.status] : "unsaved draft"}` : lock ? "Payroll locked" : "Log time";
                      return <td key={d}><button type="button" aria-label={`${name}, ${formatShort(parseISODate(d))}: ${desc}`} aria-expanded={isOpen}
                        data-empty={!row} data-status={row?.status} disabled={busy || (!row && (lock || !allowedProjectIds.has(id)))} onClick={() => openEditor(d, id)}>
                        {row ? <>{formatHours(hoursWorked(row))}<small>{row.id ? labels[row.status] : "Unsaved"}</small></> : lock ? <small>Locked</small> : <span>+ Log</span>}
                      </button></td>;
                    })}
                    <td>{formatHours(entries.filter((r) => r.project_id === id).reduce((sum, r) => sum + hoursWorked(r), 0))} h</td>
                  </tr>;
                })}
                {!gridProjects.length && <tr><td colSpan={9}>No time logged yet. Find a project above, or choose Log time.</td></tr>}
              </tbody>
              <tfoot><tr><th scope="row">Day total</th>{dates.map((d) => <td key={d}>{formatHours(totals[d] ?? 0)}</td>)}<td>{formatHours(weekHours)} h{futureHours > 0 && <small>Includes future drafts</small>}</td></tr></tfoot>
            </table>
          </div>}
          <div className={view === "days" ? styles.dayList : `${styles.mobileList} ${styles.dayList}`}>
            {dates.map((d) => {
              const todayLabel = d === today ? " · Today" : "", lock = lockedDates.has(d), list = entries.filter((r) => r.entry_date === d);
              return <details className={styles.day} key={d} open={d === focusDate || undefined}>
                <summary><span className={styles.dayHead}><span>{formatShort(parseISODate(d))}{todayLabel}</span><strong>{formatHours(totals[d] ?? 0)} h</strong></span></summary>
                <div className={styles.dayBody}>
                  {lock && <p className={styles.hint}>Payroll is closed for this day.</p>}
                  {d > today && !lock && <p className={styles.hint}>Future date. Drafts only.</p>}
                  {list.map((r) => <div className={styles.dayRow} key={r.key}>
                    <button type="button" disabled={busy} onClick={() => openEditor(d, r.project_id)}>{projectNames.get(r.project_id) ?? "Previous project"}<small>{r.id ? labels[r.status] : "Unsaved draft"}</small></button><strong>{formatHours(hoursWorked(r))} h</strong>
                  </div>)}
                  {!list.length && !lock && <p className={styles.hint}>No entries for this day.</p>}
                  {!lock && <div className={styles.actions}><Button variant="secondary" size="sm" type="button" disabled={!editEnabled || !projects.length} onClick={() => openEditor(d, allowedProjectIds.has(recentProject) ? recentProject : "")}>+ Log time</Button><Button variant="ghost" size="sm" type="button" disabled={!editEnabled || d === start} onClick={() => copyPreviousDay(d)}>Copy previous day</Button></div>}
                </div>
              </details>;
            })}
          </div>
          {editor && (
            <form className={styles.form} aria-labelledby="week-editor" ref={formRef} onSubmit={saveEditor}>
              <div className={styles.sectionHeading}><h2 id="week-editor">{editorReadOnly ? "Time entry" : "Log time"}</h2><Button variant="ghost" size="sm" type="button" disabled={busy} onClick={() => closeEditor()}>{editorReadOnly ? "Close" : "Cancel"}</Button></div>
              {error && <p role="alert" className={styles.error}>{error}</p>}
              {editorReadOnly && <p>{lockedDates.has(editor.date) ? "Payroll is closed for this date." : "This entry is locked or the project is no longer assigned."}{currentEdit ? ` ${labels[currentEdit.status]} · ${formatHours(hoursWorked(currentEdit))} h.` : ""}</p>}
              {currentEdit?.status === "rejected" && currentEdit.rejection_reason ? <p className={styles.warning}>Returned: {currentEdit.rejection_reason}</p> : null}
              <div className={styles.formFields}>
                <label>Project
                  <select className="select" data-first={editor.project ? undefined : ""} value={editor.project} disabled={busy} onChange={(e) => { if (!editorDirty || window.confirm("Discard unsaved edits for this project and date?")) changeSlot(editor.date, e.target.value); }}>
                    <option value="">Choose a project</option>
                    {editor.project && !editorValidProject && <option value={editor.project}>Previous project</option>}
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.parent_id && projectNames.has(p.parent_id) ? ` · ${projectNames.get(p.parent_id)}` : ""}</option>)}
                  </select>
                </label>
                <label>Date
                  <select className="select" value={editor.date} disabled={busy} onChange={(e) => { if (!editorDirty || window.confirm("Discard unsaved edits for this project and date?")) changeSlot(e.target.value, editor.project); }}>
                    {dates.map((date) => <option key={date} value={date}>{formatShort(parseISODate(date))}{lockedDates.has(date) ? " (locked)" : ""}</option>)}
                  </select>
                </label>
                {editor.mode === "duration" ? (
                  <label>Hours <input className="input" data-first={editor.project && !editorReadOnly ? "" : undefined} autoComplete="off" inputMode="decimal" placeholder="2.5" value={editor.hours} disabled={busy || editorReadOnly} aria-describedby="hour-hint" onChange={(e) => changeEditor({ hours: e.target.value })} /></label>
                ) : <div><strong>{formatHours(hoursWorked({ ...editor, duration_minutes: null }))} h</strong><p className={styles.hint}>Calculated from clock times</p></div>}
              </div>
              {editor.mode === "duration" && <p className={styles.hint} id="hour-hint">Use decimal hours or hours:minutes, for example 2.5 or 2:30.</p>}
              {editor.date > today && !editorReadOnly && <p className={styles.hint}>Future date. You can save a draft; it won’t be submitted until that date.</p>}
              <details open={details} onToggle={(e) => setDetails(e.currentTarget.open)}>
                <summary>More details</summary>
                <div className={styles.formDetails}>
                  <label>Time format <select className="select" value={editor.mode} disabled={editorReadOnly || busy} onChange={(e) => {
                    const next = e.target.value as Editor["mode"];
                    if (next === "duration") {
                      const m = Math.round(hoursWorked({ ...editor, duration_minutes: null }) * 60);
                      changeEditor({ mode: next, hours: m > 0 ? durationInput(m) : editor.hours });
                    } else changeEditor({ mode: next });
                  }}><option value="duration">Hours worked</option><option value="clock">Start, end and break</option></select></label>
                  {editor.mode === "clock" && <div className={styles.formFields}>
                    <label>Start time<input className="input" type="time" step="1" disabled={editorReadOnly || busy} value={editor.time_in} onChange={(e) => changeEditor({ time_in: e.target.value })} /></label>
                    <label>End time<input className="input" type="time" step="1" disabled={editorReadOnly || busy} value={editor.time_out} onChange={(e) => changeEditor({ time_out: e.target.value })} /></label>
                    <label>Break hours<input className="input" type="number" min="0" step="any" disabled={editorReadOnly || busy} value={editor.lunch_hours} onChange={(e) => changeEditor({ lunch_hours: Number(e.target.value) })} /></label>
                  </div>}
                  <label>Notes <textarea className="input" rows={2} maxLength={5000} disabled={editorReadOnly || busy} value={editor.notes} onChange={(e) => changeEditor({ notes: e.target.value })} /></label>
                  <label>Mileage <input className="input" type="number" min="0" step="any" disabled={editorReadOnly || busy} value={editor.mileage} onChange={(e) => changeEditor({ mileage: Number(e.target.value) })} /></label>
                </div>
              </details>
              {!editorReadOnly && <div className={styles.actions}><Button className={styles.primary} type="submit" disabled={busy || !editorValidProject}>{busy ? "Saving…" : "Save draft"}</Button></div>}
            </form>
          )}
          {!!staged.length && <div className={styles.actions}>
            <Button type="button" className={styles.primary} disabled={!editEnabled} onClick={() => void saveCopied()}>Save copied drafts ({staged.length})</Button>
            <Button variant="ghost" type="button" disabled={busy} onClick={() => { if (editorDirty && !window.confirm("Discard the current unsaved edit too?")) return; closeEditor(true); setEntries((old) => old.filter((e) => e.id)); setNotice("Discarded unsaved copies. Saved entries were not changed."); }}>Discard unsaved copies</Button>
          </div>}
          <details className={styles.tools} open={showTools} onToggle={(e) => setShowTools(e.currentTarget.open)}><summary>Week tools</summary>
            <div className={styles.actions}>
              <Button variant="secondary" size="sm" type="button" disabled={!editEnabled} onClick={() => void copyLastWeek()}>Copy last week</Button>
              <Button variant="secondary" size="sm" type="button" disabled={!editEnabled} onClick={copyFirstDay}>Copy first day across week</Button>
              <Button variant="secondary" size="sm" type="button" disabled={!editEnabled || !defaultTemplate} onClick={() => applyWeekTemplate(defaultTemplate)}>Apply default</Button>
              <Button variant="secondary" size="sm" type="button" disabled={!editEnabled} onClick={saveTemplate}>Save as template</Button>
            </div>
            <div className={styles.actions}>
              <select className="select" aria-label="Week template" value={selectedTemplate} onChange={(e) => setSelectedTemplate(e.target.value)}>
                <option value="">Choose weekly template</option>{templates.map((t) => <option key={t.name} value={t.name}>{t.name}{t.isDefault ? " · Default" : ""}</option>)}
              </select>
              <Button variant="ghost" size="sm" type="button" disabled={!selectedTemplate || !editEnabled} onClick={() => applyWeekTemplate(selectedTemplate)}>Apply</Button>
              <Button variant="ghost" size="sm" type="button" disabled={!selectedTemplate || !editEnabled} onClick={() => keepTemplates(templates.map((t) => ({ ...t, isDefault: t.name === selectedTemplate })))}>Set default</Button>
              <Button variant="ghost" size="sm" type="button" disabled={!selectedTemplate || busy} onClick={() => { if (window.confirm("Delete this template from this device?")) { keepTemplates(templates.filter((t) => t.name !== selectedTemplate)); setSelectedTemplate(""); } }}>Delete template</Button>
            </div>
            {favorites.some((id) => allowedProjectIds.has(id)) && <div className={styles.actions} aria-label="Favorite projects">{favoriteProjectIdsInOrg().map((id) => <Button type="button" key={id} variant="secondary" size="sm" disabled={busy} onClick={() => openEditor(mainDate, id)}>★ {projectNames.get(id)}</Button>)}</div>}
            <div className={styles.hint}>Copy and template tools only fill empty, editable slots. Existing entries and closed payroll periods stay unchanged.</div>
          </details>
        </>}
      </div>
    </AppShell>
  );
}

export default function SetuTrackPage() {
  return <RequireOnboarding><SetuTrackInner /></RequireOnboarding>;
}
