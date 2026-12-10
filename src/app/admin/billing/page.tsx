"use client";

import Link from "next/link";
import RequireOnboarding from "../../../components/auth/RequireOnboarding";
import AppShell from "../../../components/layout/AppShell";
import AdminTabs from "../../../components/admin/AdminTabs";
import { useProfile } from "../../../lib/useProfile";

export default function AdminBillingPage() {
  return <RequireOnboarding><BillingLinks /></RequireOnboarding>;
}

function BillingLinks() {
  const { profile, loading } = useProfile();
  const isAdmin = profile?.role === "owner" || profile?.role === "admin";
  return (
    <AppShell title="Billing" subtitle="Client invoices and workspace billing">
      {loading ? <div role="status">Loading billing…</div> : !isAdmin ? (
        <div className="card cardPad">Only owners and workspace admins can access billing.</div>
      ) : (
        <>
          <AdminTabs active="billing" />
          <section className="card cardPad" style={{ maxWidth: 980 }}>
            <h2>Client billing</h2>
            <p className="muted">Prepare and review client invoices from approved project time.</p>
            <Link className="btn" href="/reports/client-billing">Open client billing</Link>
            <p className="muted">Workspace subscription management is not available in the app.</p>
          </section>
        </>
      )}
    </AppShell>
  );
}
