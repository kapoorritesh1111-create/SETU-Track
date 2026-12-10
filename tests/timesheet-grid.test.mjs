import { test } from "node:test";
import assert from "node:assert/strict";
import { blankDetails, durationInput, emptySlots, entryKey, hoursWorked, readDuration, reviewEntries } from "../src/app/timesheet/weekModel.ts";

const sample = (project_id, entry_date, options = {}) => ({
  ...blankDetails, project_id, entry_date, key: entryKey(project_id, entry_date), duration_minutes: 120, status: "draft", ...options,
});

test("accept duration in hours or hour:minute notation, and reject empty, zero, negative, malformed or greater than day", () => {
  assert.equal(readDuration("2"), 120);
  assert.equal(readDuration("2.5"), 150);
  assert.equal(readDuration("2:30"), 150);
  assert.equal(readDuration(".25"), 15);
  assert.equal(readDuration(" 0:01 "), 1);
  assert.equal(readDuration("24"), 1440);
  for (const invalid of ["", ".", "0", "-1", "24.5", "24:01", "1:60", "zz", "0.001", "25", "1e1"]) {
    assert.equal(readDuration(invalid), null, `reject ${invalid}`);
  }
  for (const minute of [1, 45, 59, 60, 75, 113, 1440]) assert.equal(readDuration(durationInput(minute)), minute);
});

test("duration and shift totals match the database rule, including legacy zero for an overnight row", () => {
  assert.equal(hoursWorked({ ...blankDetails, duration_minutes: 153 }), 2.55);
  assert.equal(hoursWorked({ ...blankDetails, time_in: "09:00:30", time_out: "17:00:30", lunch_hours: 0.5 }), 7.5);
  assert.equal(hoursWorked({ ...blankDetails, time_in: "22:00:00", time_out: "02:00:00" }), 0);
  assert.equal(hoursWorked({ ...blankDetails, time_in: "09:00", time_out: "" }), 0);
  assert.equal(hoursWorked({ ...blankDetails, time_in: "09:00", time_out: "10:00", lunch_hours: 2 }), 0);
});

test("copy and templates fill only empty authorized slots, preserve existing entries and deduplicate candidates", () => {
  const occupied = sample("a", "2026-12-07", { id: "old", status: "approved" });
  const accepted = sample("a", "2026-12-10");
  assert.deepEqual(emptySlots([occupied], [occupied, sample("b", "2026-12-08"), sample("a", "2026-12-09"), accepted, accepted], new Set(["a"]), new Set(["2026-12-09"])), [accepted]);
});

test("review submits saved valid past or same-day drafts and revisions only", () => {
  const ready = sample("a", "2026-12-07", { id: "draft" });
  const returned = sample("b", "2026-12-10", { id: "rejected", status: "rejected" });
  const staged = sample("c", "2026-12-10");
  const incomplete = sample("d", "2026-12-10", { id: "empty", duration_minutes: null });
  const future = sample("e", "2026-12-11", { id: "future" });
  const locked = sample("f", "2026-12-09", { id: "locked" });
  const sent = sample("g", "2026-12-08", { id: "sent", status: "submitted" });
  const approved = sample("h", "2026-12-10", { id: "approved", status: "approved" });
  assert.deepEqual(reviewEntries([ready, returned, staged, incomplete, future, locked, sent, approved], "2026-12-10", new Set(["2026-12-09"])),
    {ready: [ready, returned], staged: [staged], incomplete: [incomplete], future: [future]});
});
