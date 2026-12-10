# SETU Track workspace redesign

## User workflow

- **My week:** find the project, pick its date, enter hours, save a draft. Desktop uses a project-by-day grid; phones use a day list. Clock fields remain available for a clock-based entry. Review and submit the week separately.
- **Company view:** owners and admins see timesheets, approvals, payroll and client billing. Managers see team work for their scope; contractors see their own work. Existing report routes remain available.
- **Client invoice:** missing approval and open-period blockers come before the amount, with one next action. Preview and download use the actual generated document. Issuing and sending are separate; the email action is a draft.
- Payroll run status and client invoice collection are separate. Confirmed payroll marked paid without a verified payment date must not borrow the client's receipt date.

## Persistence and rollout

Apply `0029_time_entry_duration_minutes.sql` before releasing the new UI. The change adds a nullable field in minutes; existing clock rows remain unchanged. Do not synthesize clock values for a duration entry. Use the existing `v_time_entries.hours_worked` as the reporting source, preserving its invoker security and permissions.

Verify historical time totals, closed payroll snapshots and issued invoice records are unchanged across schema rollout. Confirm existing clock entry flows, new duration entries, locked-period behavior, mobile and keyboard use, week copying and submission, role scope, payroll and invoice status separation, and PDF download. Use only synthetic records for write tests, and do not issue/send production invoices as part of QA.

If the application needs rollback, roll back the app first and retain the additive column and compatible view. Do not drop the duration column after users have saved duration-only entries. The prior app still renders its existing clock UI, so restore the redesigned app promptly if users have already created duration entries.
