export type EntryStatus = "draft" | "submitted" | "approved" | "rejected" | "locked";

export type WorkDetails = {
  duration_minutes: number | null;
  time_in: string;
  time_out: string;
  lunch_hours: number;
  mileage: number;
  notes: string;
};

export type WeekEntry = WorkDetails & {
  id?: string;
  updated_at?: string | null;
  key: string;
  entry_date: string;
  project_id: string;
  status: EntryStatus;
  rejection_reason?: string | null;
};

export const entryKey = (project: string, date: string) => project + ":" + date;

export const blankDetails: WorkDetails = {
  duration_minutes: null, time_in: "", time_out: "", lunch_hours: 0, mileage: 0, notes: "",
};

export function readDuration(raw: string): number | null {
  const input = raw.trim();
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(input);
  const decimal = /^(?:\d{1,2}(?:\.\d{1,4})?|\.\d{1,4})$/.test(input);
  const n = clock ? Number(clock[1]) * 60 + Number(clock[2]) : decimal ? Math.round(Number(input) * 60) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 1440 ? n : null;
}

export const durationInput = (minutes: number) =>
  minutes % 60 === 0 ? String(minutes / 60) : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

function toSeconds(value: string): number | null {
  const match = /^(\d{2}):([0-5]\d)(?::([0-5]\d(?:\.\d+)?))?$/.exec(value);
  if (!match || Number(match[1]) > 23) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0);
}

export function hoursWorked(row: Pick<WorkDetails, "duration_minutes" | "time_in" | "time_out" | "lunch_hours">): number {
  if (row.duration_minutes != null) return row.duration_minutes / 60;
  const start = toSeconds(row.time_in), end = toSeconds(row.time_out);
  return start == null || end == null ? 0 : Math.max((end - start) / 3600 - (row.lunch_hours || 0), 0);
}

export function formatHours(value: number): string {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value);
}

export function isReadOnly(status: EntryStatus): boolean {
  return status === "submitted" || status === "approved" || status === "locked";
}

export function businessToday(): string {
  // Use the business day used for invoice readiness, not the browser UTC date.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map((name) => parts.find((part) => part.type === name)?.value).join("-");
}

export type WeeklyReview = { ready: WeekEntry[]; staged: WeekEntry[]; incomplete: WeekEntry[]; future: WeekEntry[] };

export function reviewEntries(rows: WeekEntry[], today: string, lockedDates: Set<string>): WeeklyReview {
  const out: WeeklyReview = { ready: [], staged: [], incomplete: [], future: [] };
  for (const row of rows) {
    if (isReadOnly(row.status) || lockedDates.has(row.entry_date)) continue;
    if (row.entry_date > today) out.future.push(row);
    else if (!row.id) out.staged.push(row);
    else if (hoursWorked(row) <= 0) out.incomplete.push(row);
    else out.ready.push(row);
  }
  return out;
}

export function emptySlots(
  rows: WeekEntry[], candidate: WeekEntry[], projectIds: Set<string>, lockedDates: Set<string>,
): WeekEntry[] {
  const occupied = new Set(rows.map((row) => row.key));
  const add: WeekEntry[] = [];
  for (const row of candidate) {
    if (!projectIds.has(row.project_id) || lockedDates.has(row.entry_date) || occupied.has(row.key)) continue;
    add.push(row);
    occupied.add(row.key);
  }
  return add;
}
