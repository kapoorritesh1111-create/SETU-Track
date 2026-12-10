"use client";

import { useEffect, useMemo, useState } from "react";
import RequireOnboarding from "../../../components/auth/RequireOnboarding";
import AppShell from "../../../components/layout/AppShell";
import AdminTabs from "../../../components/admin/AdminTabs";
import { supabase } from "../../../lib/supabaseBrowser";
import Button from "../../../components/ui/Button";
import { useProfile } from "../../../lib/useProfile";

type OrgSettings = {
  org_id: string;
  company_name: string;
  legal_name: string;
  logo_url: string | null;
  accent_color: string;
  invoice_header_json: Record<string, any>;
  invoice_footer_text: string;
  default_currency: string;
};

const DEFAULTS: OrgSettings = {
  org_id: "",
  company_name: "",
  legal_name: "",
  logo_url: null,
  accent_color: "track",
  invoice_header_json: {},
  invoice_footer_text: "",
  default_currency: "USD",
};

function toStr(v: any) {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

export default function AdminOrgSettingsPage() {
  const { profile, loading: profileLoading } = useProfile();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<OrgSettings>(DEFAULTS);

  const isAdmin = profile?.role === "owner" || profile?.role === "admin";

  useEffect(() => {
    if (!isAdmin || !profile?.org_id) return;
    let alive = true;

    (async () => {
      setLoading(true);
      setError(null);

      try {
        const session = (await supabase.auth.getSession()).data.session;
        if (!session?.access_token) throw new Error("Please sign in again.");

        const res = await fetch("/api/admin/org-settings", {
          headers: { authorization: `Bearer ${session.access_token}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.error || "Failed to load workspace settings.");

        if (alive) setSettings({ ...DEFAULTS, ...(json.settings || {}) });
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Failed to load workspace settings.");
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [isAdmin, profile?.org_id]);

  const header = settings.invoice_header_json || {};
  const headerFields = useMemo(() => {
    return {
      address: toStr(header.address),
      tax_id: toStr(header.tax_id),
      phone: toStr(header.phone),
      email: toStr(header.email),
      website: toStr(header.website),
    };
  }, [settings.invoice_header_json]);

  async function save() {
    setSaving(true);
    setSaved(false);
    setError(null);

    try {
      const session = (await supabase.auth.getSession()).data.session;
      if (!session?.access_token) throw new Error("Missing session.");

      const res = await fetch("/api/admin/org-settings", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ settings }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "Save failed.");

      setSettings((prev) => ({ ...prev, ...(json.settings || {}) }));
      setSaved(true);
      window.dispatchEvent(new CustomEvent("track:org-settings-saved"));
    } catch (e: any) {
      setError(e?.message || "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  if (profileLoading || (isAdmin && loading)) {
    return <RequireOnboarding><AppShell title="Workspace settings"><div role="status">Loading settings…</div></AppShell></RequireOnboarding>;
  }

  if (!isAdmin) {
    return (
      <RequireOnboarding>
        <AppShell title="Org Settings" subtitle="Admin only">
          <div className="card cardPad" style={{ maxWidth: 980 }}>
            <div className="h2">Access denied</div>
            <div className="muted">Only owners and workspace admins can edit organization settings.</div>
          </div>
        </AppShell>
      </RequireOnboarding>
    );
  }

  return (
    <RequireOnboarding>
      <AppShell title="Workspace settings" subtitle="Company details, branding and invoice defaults">
        <div onChange={() => setSaved(false)}>
        <AdminTabs active="org-settings" />

        {error && (
          <div role="alert" className="card cardPad" style={{ maxWidth: 980, borderColor: "var(--setu-danger)" }}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div className="h3">Error</div>
                <div className="muted">{error}</div>
              </div>
            </div>
          </div>
        )}

        <div className="card cardPad" style={{ maxWidth: 980 }}>
          <div className="h2">Company</div>
          <div className="muted" style={{ marginTop: 4 }}>
            Used for invoices and client-facing exports.
          </div>

          <div className="mwForm" style={{ marginTop: 14 }}>
            <div className="mwField">
              <label className="mwLabel" htmlFor="workspace-company-name">Company name</label>
              <input id="workspace-company-name"
                className="input"
                value={settings.company_name || ""}
                onChange={(e) => setSettings((s) => ({ ...s, company_name: e.target.value }))}
                placeholder="Your business name"
              />
            </div>

            <div className="mwField">
              <label className="mwLabel" htmlFor="workspace-legal-name">Legal name</label>
              <input id="workspace-legal-name"
                className="input"
                value={settings.legal_name || ""}
                onChange={(e) => setSettings((s) => ({ ...s, legal_name: e.target.value }))}
                placeholder="Registered business name"
              />
            </div>

            <div className="mwField">
              <label className="mwLabel" htmlFor="workspace-logo-url">Logo URL</label>
              <input id="workspace-logo-url"
                className="input"
                value={settings.logo_url || ""}
                onChange={(e) => setSettings((s) => ({ ...s, logo_url: e.target.value || null }))}
                placeholder="https://..."
              />
              {settings.logo_url && (
                <div style={{ marginTop: 10 }}>
                  <img
                    src={settings.logo_url}
                    alt="Logo preview"
                    style={{ maxHeight: 48, maxWidth: 240, objectFit: "contain" }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="card cardPad" style={{ maxWidth: 980, marginTop: 12 }}>
          <div className="h2">Branding</div>
          <div className="muted" style={{ marginTop: 4 }}>
            The workspace accent is shared by all members. It does not change the SETU Track logo.
          </div>

          <div className="mwForm" style={{ marginTop: 14 }}>
            <div className="mwField">
              <label className="mwLabel" htmlFor="workspace-accent-color">Accent color</label>
              <select id="workspace-accent-color"
                className="input"
                value={settings.accent_color || "track"}
                onChange={(e) => setSettings((s) => ({ ...s, accent_color: e.target.value }))}
              >
                <option value="track">SETU Track</option>
                <option value="#22C7BE">SETU teal</option>
                <option value="blue">Blue</option>
                <option value="indigo">Indigo</option>
                <option value="emerald">Emerald</option>
                <option value="rose">Rose</option>
                <option value="slate">Slate</option>
                <option value="#243B6B">Custom: #243B6B</option>
                <option value="#10B981">Custom: #10B981</option>
                {settings.accent_color && !["track", "#22C7BE", "blue", "indigo", "emerald", "rose", "slate", "#243B6B", "#10B981"].includes(settings.accent_color) ? (
                  <option value={settings.accent_color}>Current custom color ({settings.accent_color})</option>
                ) : null}
              </select>
            </div>

            <div className="mwField">
              <label className="mwLabel" htmlFor="workspace-default-currency">Default currency</label>
              <select id="workspace-default-currency"
                className="input"
                value={settings.default_currency || "USD"}
                onChange={(e) => setSettings((s) => ({ ...s, default_currency: e.target.value }))}
              >
                <option value="USD">USD ($)</option>
                <option value="CAD">CAD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="INR">INR (₹)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="card cardPad" style={{ maxWidth: 980, marginTop: 12 }}>
          <div className="h2">Invoice header fields</div>
          <div className="muted" style={{ marginTop: 4 }}>
            Business details displayed on applicable invoices and exports.
          </div>

          <div className="mwForm" style={{ marginTop: 14 }}>
            {(["address", "tax_id", "phone", "email", "website"] as const).map((k) => (
              <div key={k} className="mwField">
                <label className="mwLabel" htmlFor={`workspace-invoice-${k}`}>{{ address: "Address", tax_id: "Tax ID", phone: "Phone", email: "Email", website: "Website" }[k]}</label>
                <input
                  className="input"
                  id={`workspace-invoice-${k}`}
                  value={headerFields[k]}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      invoice_header_json: { ...(s.invoice_header_json || {}), [k]: e.target.value },
                    }))
                  }
                />
              </div>
            ))}
          </div>
        </div>

        <div className="card cardPad" style={{ maxWidth: 980, marginTop: 12 }}>
          <div className="h2">Invoice footer</div>
          <div className="mwForm" style={{ marginTop: 14 }}>
            <div className="mwField" style={{ gridColumn: "1 / -1" }}>
              <label className="mwLabel" htmlFor="workspace-footer-text">Footer text</label>
              <textarea id="workspace-footer-text"
                className="input"
                style={{ minHeight: 120, resize: "vertical" }}
                value={settings.invoice_footer_text || ""}
                onChange={(e) => setSettings((s) => ({ ...s, invoice_footer_text: e.target.value }))}
                placeholder="Thank you for your business..."
              />
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: 10, maxWidth: 980, marginTop: 12 }}>
          <Button variant="primary" disabled={loading || saving || settings.org_id !== profile?.org_id} onClick={save}>
            {saving ? "Saving..." : "Save changes"}
          </Button>
          <div className="muted" role="status" style={{ alignSelf: "center" }}>
            {saved ? "Settings saved." : "Changes apply to this workspace."}
          </div>
        </div>
        </div>
      </AppShell>
    </RequireOnboarding>
  );
}
