export type InvoiceReadinessRow = {
  status: string;
  hours_worked: number | string | null;
  entry_date?: string | null;
};

export function buildInvoiceReadiness(rows: readonly InvoiceReadinessRow[], today: string, end: string) {
  let draft = 0;
  let submitted = 0;
  let drafts = 0;
  let submissions = 0;
  let future = 0;
  let firstDraftDate: string | null = null;
  const futureDates = new Set<string>();
  for (const row of rows) {
    if (row.status !== "draft" && row.status !== "submitted") continue;
    const hours = Number(row.hours_worked);
    const hundredths = Number.isFinite(hours) && hours > 0 ? Math.round(hours * 100) : 0;
    const date = row.entry_date || "";
    if (row.status === "draft") {
      draft += hundredths;
      drafts++;
      if (date && date <= today && (!firstDraftDate || date < firstDraftDate)) firstDraftDate = date;
    } else {
      submitted += hundredths;
      submissions++;
    }
    if (hundredths && date > today) {
      future += hundredths;
      futureDates.add(date);
    }
  }
  return {
    periodOpen: today < end,
    draftHours: draft / 100,
    submittedHours: submitted / 100,
    drafts,
    submissions,
    futureHours: future / 100,
    futureDates: Array.from(futureDates).sort(),
    firstDraftDate,
  };
}

export type InvoiceReadiness = ReturnType<typeof buildInvoiceReadiness>;

export function payrollPaymentRecorded(status: string | null | undefined) {
  return status?.toLowerCase() === "paid";
}

export function payrollPeriodStatus(status: string | null | undefined): "Paid" | "Closed" | null {
  if (payrollPaymentRecorded(status)) return "Paid";
  if (status === "closed" || status === "locked") return "Closed";
  return null;
}
