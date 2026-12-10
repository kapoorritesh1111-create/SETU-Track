# SETU Track: client and trade-show readiness

The workspace and its public walkthrough ship from the same release. The walkthrough uses synthetic app data only. The public video is silent, optional, and disabled at phone widths or when reduced motion is requested. The homepage still offers sign-in and the walkthrough inquiry link.

## What changed

- Shared workspace palette and legible action colors. Organization accent choices remain supported, while status colors retain distinct meaning. Personal theme, density and radius settings affect actual controls.
- Contractor's weekly grid identifies totals that include future drafts. Profile settings adapt to narrow screens. Approval filters sit above an accessible queue without crowding out work; single and bulk approvals only update the displayed/selected submitted rows, and success uses rows returned by the normal authenticated operation.
- Owner settings and project creation match the role's existing access. Admin links point to actual workflows. Invite failures and export failures are explicit, mobile drawer actions stay reachable, and cancellation verifies a pending, unused invitation without deleting time explicitly.
- Analytics separates elapsed, approved, pending and future-draft hours. Labor estimates no longer count submitted hours twice. Project budgets use all comparable projects rather than only the highest-spend sample. Payroll report columns match their values, and currency totals aren't combined into a single unsupported number where the UI has separate currency values.
- Client invoice and payroll status stay separate. No payment, invoice, migration, historical backfill or worklog is part of this release.

## Pilot acceptance checks

1. With an authorized pilot mailbox, verify receipt, link opening, password setup and entering the correct workspace. The synthetic test does not establish real delivery.
2. Run one synthetic weekly path on the client's actual mobile and desktop devices: assigned project → save → submit → review → approved hours → report export. Check that a locked record stays read-only.
3. Confirm the client's preferred pay-period, rate, currency, and invoice rounding practice before using a report for settlement, and reconcile invoice preview against approved source hours before issuing. This release does not change billing arithmetic or issued invoices.
4. Use the synthetic workspace for live demos. Keep a local copy of the silent clip for unreliable venue Wi-Fi.
