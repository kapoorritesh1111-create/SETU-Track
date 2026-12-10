"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useProfile } from "../../lib/useProfile";
import { supabase } from "../../lib/supabaseBrowser";
import { darkenHex, isHexColor } from "../../lib/color";

/**
 * Theme prefs schema stored in profiles.ui_prefs (jsonb)
 * NOTE (Phase-3): Brand accent comes from org_settings (admin-managed).
 */
type Mode = "light" | "dark";
type Density = "comfortable" | "compact";
type Radius = "md" | "lg" | "xl";

// Accent presets supported by globals.css
type AccentPreset = "track" | "blue" | "indigo" | "emerald" | "rose" | "slate" | "custom";

export type UiPrefs = {
  theme: Mode;
  density: Density;
  radius: Radius;
  // legacy; kept for backward compatibility, but ignored for brand consistency
  accent?: string;
};

type OrgSettings = {
  org_id: string;
  company_name: string;
  legal_name: string;
  logo_url: string | null;
  accent_color: string; // preset key or hex
  invoice_header_json: any;
  invoice_footer_text: string;
  default_currency: string;
};

const DEFAULT_PREFS: UiPrefs = {
  theme: "light",
  density: "comfortable",
  radius: "lg",
};

function isMode(v: unknown): v is Mode {
  return v === "light" || v === "dark";
}
function isDensity(v: unknown): v is Density {
  return v === "comfortable" || v === "compact";
}
function isRadius(v: unknown): v is Radius {
  return v === "md" || v === "lg" || v === "xl";
}

function normalizePrefs(v: any): UiPrefs {
  const out: UiPrefs = { ...DEFAULT_PREFS };
  if (v && typeof v === "object") {
    if (isMode(v.theme)) out.theme = v.theme;
    if (isDensity(v.density)) out.density = v.density;
    if (isRadius(v.radius)) out.radius = v.radius;
    if (typeof v.accent === "string") out.accent = v.accent;
  }
  return out;
}

function normalizeOrgAccent(accentColor: string): { kind: AccentPreset; hex?: string } {
  const v = (accentColor || "").trim().toLowerCase();
  if (v === "blue" || v === "indigo" || v === "emerald" || v === "rose" || v === "slate") {
    return { kind: v };
  }
  if (isHexColor(v)) return { kind: "custom", hex: v.startsWith("#") ? v : `#${v}` };
  return { kind: "track" };
}

async function fetchOrgSettings(accessToken: string): Promise<OrgSettings | null> {
  const res = await fetch("/api/org-settings", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const json = await res.json().catch(() => null);
  return json?.settings ?? null;
}

export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { profile, refresh } = useProfile();
  const [org, setOrg] = useState<OrgSettings | null>(null);

  // Stay in sync after an organization settings save, and ignore late responses.
  useEffect(() => {
    let version = 0;
    let alive = true;
    setOrg(null);
    const refreshOrg = async () => {
      const current = ++version;
      try {
        if (!profile?.org_id) return;
        const session = (await supabase.auth.getSession()).data.session;
        if (!session?.access_token) return;
        const settings = await fetchOrgSettings(session.access_token);
        if (alive && current === version && settings?.org_id === profile.org_id) setOrg(settings);
      } catch {
        // Offline or interrupted requests retain the currently displayed accent.
      }
    };
    void refreshOrg();
    window.addEventListener("track:org-settings-saved", refreshOrg);
    return () => {
      alive = false;
      window.removeEventListener("track:org-settings-saved", refreshOrg);
    };
  }, [profile?.id, profile?.org_id]);

  useEffect(() => {
    const reload = () => { void refresh(); };
    window.addEventListener("track:appearance-saved", reload);
    return () => window.removeEventListener("track:appearance-saved", reload);
  }, [refresh]);

  const prefs = useMemo(() => normalizePrefs(profile?.ui_prefs), [profile?.ui_prefs]);

  useEffect(() => {
    const root = document.documentElement;

    // Theme + density + radius remain user prefs
    root.dataset.theme = prefs.theme;
    root.dataset.density = prefs.density;
    root.dataset.radius = prefs.radius;

    // Accent is org-controlled
    const orgAccent = normalizeOrgAccent(org?.accent_color || "track");
    root.dataset.accent = orgAccent.kind;

    const actionColor = (hex: string) => {
      // Check white-label contrast before using a custom accent on a button.
      const luminance = (value: string) => [1, 3, 5].map((i) => {
        const c = Number.parseInt(value.slice(i, i + 2), 16) / 255;
        return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
      }).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
      let color = hex;
      while (1.05 / (luminance(color) + .05) < 4.5) color = darkenHex(color, .12);
      return color;
    };
    if (orgAccent.kind === "custom" && orgAccent.hex) {
      const action = actionColor(orgAccent.hex);
      root.style.setProperty("--workspace-action", action);
      root.style.setProperty("--workspace-action-hover", darkenHex(action, .16));
    } else {
      root.style.removeProperty("--workspace-action");
      root.style.removeProperty("--workspace-action-hover");
    }
    if (org?.company_name) root.style.setProperty("--org-company", JSON.stringify(org.company_name));
    else root.style.removeProperty("--org-company");
  }, [prefs.theme, prefs.density, prefs.radius, org?.accent_color, org?.company_name]);

  return <>{children}</>;
}
