"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import { FileText } from "lucide-react";
import RequireOnboarding from "../../../components/auth/RequireOnboarding";
import SetuPage from "../../../components/layout/SetuPage";
import Button from "../../../components/ui/Button";
import { supabase } from "../../../lib/supabaseBrowser";
import { hasSetuInvoiceBrand, money, type InvoiceDraft } from "../../../lib/clientInvoice";
import type { InvoiceReadiness } from "../../../lib/financeReadiness";
import styles from "./invoice.module.css";

type VisibleInvoice = Omit<InvoiceDraft, "profile"> & { issuer: string; client: string; recipient: string };
type Data = { invoice: VisibleInvoice; issued: boolean; confirmation?: string; readiness?: InvoiceReadiness };
const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/;
const endpoint = "/api/reports/client-invoice";
const utcMonth = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const utcDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const hours = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const date = (value: string) => new Date(value + "T00:00:00Z");

function currentMonth() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit",
  }).formatToParts(new Date());
  return `${parts.find(p => p.type === "year")?.value}-${parts.find(p => p.type === "month")?.value}`;
}

async function request(url: string, init: RequestInit = {}) {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw Error("Sign in to open client invoicing.");
  const result = await fetch(url, {
    ...init, cache: "no-store", headers: { ...init.headers, Authorization: "Bearer " + token },
  });
  if (!result.ok) throw Error((await result.json().catch(() => ({}))).error || "Could not load invoice.");
  return result;
}

function Invoice() {
  const search = useSearchParams();
  const project = search.get("project") || "";
  const initialMonth = search.get("month") || "";
  const [month, setMonth] = useState(MONTH.test(initialMonth) ? initialMonth : currentMonth);
  const [data, setData] = useState<Data | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [preview, setPreview] = useState("");
  const sequence = useRef(0);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const refresh = useCallback(async () => {
    const key = ++sequence.current;
    setBusy(true);
    setData(null); setConfirm(false); setPreview(""); setError(""); setMessage("");
    try {
      const response = await request(endpoint + "?" + new URLSearchParams({ project, month }));
      const value = await response.json() as Data;
      if (key === sequence.current) setData(value);
    } catch (e) {
      if (key === sequence.current) setError((e as Error).message);
    } finally {
      if (key === sequence.current) setBusy(false);
    }
  }, [project, month]);

  useEffect(() => {
    if (project && MONTH.test(month)) void refresh();
    else { setData(null); setBusy(false); }
    return () => { sequence.current++; };
  }, [project, month, refresh]);

  async function issue() {
    if (!data?.confirmation || !confirm || busy || pdfBusy || data.invoice.blockers.length) return;
    const key = sequence.current;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await request(endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project, month, confirmation: data.confirmation }),
      });
      const value = await response.json() as Data;
      if (key !== sequence.current) return;
      setData(value); setConfirm(false); setPreview(""); setMessage("Invoice saved as outstanding. No email was sent.");
    } catch (e) {
      if (key === sequence.current) setError((e as Error).message);
    } finally {
      if (key === sequence.current) setBusy(false);
    }
  }

  async function download(view = false) {
    if (!data || busy || pdfBusy) return;
    const key = sequence.current;
    setPdfBusy(true); setError("");
    try {
      const response = await request(endpoint + "?" + new URLSearchParams({ project, month, format: "pdf" }));
      const blob = await response.blob();
      if (key !== sequence.current) return;
      const url = URL.createObjectURL(blob);
      if (view) { setPreview(url); return; }
      const link = document.createElement("a");
      link.href = url;
      const pdfName = /filename="([A-Za-z0-9-]+\.pdf)"/.exec(response.headers.get("Content-Disposition") || "")?.[1];
      link.download = pdfName || ((data.issued ? "" : "DRAFT-") + data.invoice.number + ".pdf");
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (key === sequence.current) setError((e as Error).message);
    } finally {
      // View changes can supersede an in-flight preview but must never strand the controls.
      setPdfBusy(false);
    }
  }

  const d = data?.invoice;
  const label = d ? utcMonth.format(date(d.start)) : "";
  const monthName = label.split(" ")[0];
  const ready = Boolean(data && !data.issued && !data.invoice.blockers.length);
  const readiness = data?.readiness;
  const timeLink = readiness?.firstDraftDate
    ? "/timesheet?" + new URLSearchParams({ date: readiness.firstDraftDate, action: "review" })
    : "/timesheet?" + new URLSearchParams({ month, action: "review" });
  const future = readiness?.futureDates.map(x => utcDay.format(date(x))) || [];
  const futureLabel = future.length === 1 ? future[0] : `${future[0]} to ${future[future.length - 1]}`;
  const mail = d && data.issued ? "mailto:" + encodeURIComponent(d.recipient) + "?" + new URLSearchParams({
    subject: `SETU Groups LLC invoice ${d.number}`,
    body: `Hello,\n\nPlease find attached invoice ${d.number} for technology consulting services from ${d.start} through ${d.end}. The total is ${money(d.amount)} USD, due ${d.due}.\n\nThank you,\nSETU Groups LLC`,
  }).toString().replace(/\+/g, "%20") : null;

  return (
    <RequireOnboarding>
      <SetuPage title="Client invoice" subtitle="Review approved time, then issue the invoice. Email is a separate step.">
        <section className={styles.controls} aria-label="Invoice period">
          <a className={styles.textLink} href={`/reports/client-billing?project=${encodeURIComponent(project)}`}>Back to Client Billing</a>
          <label>Billing month <input type="month" value={month} disabled={busy || pdfBusy} onChange={e => setMonth(e.target.value)} /></label>
          <Button variant="secondary" disabled={busy || pdfBusy || !project || !MONTH.test(month)} onClick={() => void refresh()}>Refresh</Button>
        </section>
        {!project && <p>Select a project in Client Billing first.</p>}
        {busy && <p role="status">Working on the invoice…</p>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        {d && data && <div className={styles.split}>
          <section className={styles.summary} aria-labelledby="invoice-summary">
            <p className={styles.eyebrow}>CLIENT BILLING</p>
            <h2 id="invoice-summary">{d.client}</h2>
            <p className={styles.meta}>{label} · {d.number}{!data.issued ? " (proposed)" : ""}</p>

            {data.issued ? <div className={styles.ready}><strong>Issued invoice</strong><p>Payment status is tracked in Client Billing.</p></div> :
              <div className={ready ? styles.ready : styles.blocked}>
                <strong>{ready ? "Ready to review for issue" : "Not ready to issue"}</strong>
                <p className={styles.readinessLine}>{[
                  readiness?.periodOpen ? "Period open" : "",
                  readiness?.drafts ? `${hours.format(readiness.draftHours)} h in draft` : "",
                  readiness?.submissions ? `${hours.format(readiness.submittedHours)} h submitted` : "",
                  `${hours.format(d.hours)} h approved`,
                ].filter(Boolean).join(" · ")}</p>
                {readiness && readiness.futureHours > 0 && <p>{hours.format(readiness.futureHours)} h are future-dated ({futureLabel}); review separately.</p>}
                {!readiness && d.pendingHours > 0 && <p>{hours.format(d.pendingHours)} h in draft or submitted time.</p>}
                {!ready && <details className={styles.reasons}>
                  <summary>Why can’t I issue this yet?</summary>
                  <ul>{d.blockers.map(blocker => <li key={blocker}>{blocker}</li>)}</ul>
                </details>}
              </div>}

            {!data.issued && !ready && <div className={styles.nextStep}>
              {readiness?.drafts || (!readiness && d.pendingHours > 0) ? <>
                <a className={styles.primaryLink} href={timeLink}>Review {monthName} time</a>
                <p>Review and submit completed drafts, then check approvals.</p>
              </> : readiness?.submissions ? <>
                <a className={styles.primaryLink} href="/approvals?scope=all">Review approvals</a>
                <p>Submitted time isn’t included until it is approved.</p>
              </> : readiness?.periodOpen ? <p>Come back on or after {utcDay.format(date(d.end))} to issue.</p> :
                <a className={styles.primaryLink} href={timeLink}>Review {monthName} time</a>}
            </div>}

            <dl className={styles.details}>
              <div><dt>Service period</dt><dd>{d.start} to {d.end}</dd></div>
              <div><dt>{data.issued ? "Issue date" : "Proposed issue date"}</dt><dd>{d.issue}</dd></div>
              <div><dt>{data.issued ? "Payment due" : "Estimated payment due"}</dt><dd>{d.due}</dd></div>
              <div><dt>Contract rate</dt><dd>{d.rate > 0 ? money(d.rate) + " / hour" : "Not available"}</dd></div>
            </dl>
            <div className={styles.total}><span>{data.issued ? "Invoice total" : "Approved amount only"}</span><strong>{money(d.amount)} USD</strong></div>

            {ready && <div className={styles.actions}>
              {!confirm ? <Button disabled={busy || pdfBusy || !data.confirmation} onClick={() => setConfirm(true)}>Review to issue</Button> :
                <div className={styles.confirm}>
                  <p role="alert">Issue {d.number} for {money(d.amount)} USD? This locks the invoice document. No email will be sent.</p>
                  <div className={styles.actions}>
                    <Button disabled={busy || pdfBusy} onClick={() => void issue()}>Confirm issue</Button>
                    <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Cancel</Button>
                  </div>
                </div>}
            </div>}
            {mail && <div className={styles.nextStep}>
              <a className={styles.primaryLink} href={mail}>Draft email to client</a>
              <p>Attach the downloaded PDF, check the recipient, and send from your SETU Groups mailbox.</p>
            </div>}
          </section>

          <section className={styles.pdfPanel} aria-labelledby="invoice-pdf" aria-busy={pdfBusy}>
            <div className={styles.pdfHeading}>
              <div><p className={styles.eyebrow}>DOCUMENT</p><h2 id="invoice-pdf">Invoice PDF</h2></div>
              <span className={data.issued ? styles.issuedLabel : styles.draftLabel}>{data.issued ? "Issued" : "Draft · not for payment"}</span>
            </div>
            {preview ? <iframe className={styles.pdfFrame} title="SETU Track generated invoice PDF" src={preview} /> :
              <div className={styles.emptyPreview}>
                {hasSetuInvoiceBrand(d.issuer) ? <Image src="/brand/setu-groups-invoice.jpg" alt="SETU Groups" width={160} height={40} unoptimized /> : <FileText size={32} aria-hidden="true" />}
                <p>Preview the PDF generated by SETU Track.</p>
                {!data.issued && <p>Drafts exclude unapproved time.</p>}
              </div>}
            <div className={styles.actions}>
              <Button variant="secondary" disabled={busy || pdfBusy} onClick={() => preview ? setPreview("") : void download(true)}>{preview ? "Close PDF preview" : pdfBusy ? "Preparing PDF…" : "View PDF"}</Button>
              <Button variant="secondary" disabled={busy || pdfBusy} onClick={() => void download()}>{data.issued ? "Download invoice PDF" : "Download draft PDF"}</Button>
            </div>
            {preview && <p className={styles.meta}>If the inline viewer is unavailable, use the download button above.</p>}
          </section>
        </div>}
      </SetuPage>
    </RequireOnboarding>
  );
}

export default function Page() {
  return <Suspense fallback={<p>Loading invoice…</p>}><Invoice /></Suspense>;
}
