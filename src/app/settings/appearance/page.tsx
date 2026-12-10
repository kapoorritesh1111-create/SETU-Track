"use client";

import { useEffect, useMemo, useState } from "react";
import RequireOnboarding from "../../../components/auth/RequireOnboarding";
import AppShell from "../../../components/layout/AppShell";
import { useProfile } from "../../../lib/useProfile";
import { supabase } from "../../../lib/supabaseBrowser";

// Keep types narrow so UI stays consistent.
type ThemeMode = "light" | "dark";
type Density = "comfortable" | "compact";
type Radius = "md" | "lg" | "xl";

type UiPrefs = {
  theme: ThemeMode;
  density: Density;
  radius: Radius;
};

const DEFAULT_PREFS: UiPrefs = {
  theme: "light",
  density: "comfortable",
  radius: "lg",
};

function isThemeMode(v: unknown): v is ThemeMode {
  return v === "light" || v === "dark";
}

function isDensity(v: unknown): v is Density {
  return v === "comfortable" || v === "compact";
}
function isRadius(v: unknown): v is Radius {
  return v === "md" || v === "lg" || v === "xl";
}

function readPrefs(raw: any): UiPrefs {
  const base: UiPrefs = { ...DEFAULT_PREFS };
  const p = raw?.ui_prefs;

  if (p && typeof p === "object") {
    if (isThemeMode(p.theme)) base.theme = p.theme;
    if (isDensity(p.density)) base.density = p.density;
    if (isRadius(p.radius)) base.radius = p.radius;
    return base;
  }

  // fallback to localStorage if profile not ready yet
  try {
    const ls = localStorage.getItem("ts_theme_prefs");
    if (ls) {
      const parsed = JSON.parse(ls);
      if (isThemeMode(parsed.theme)) base.theme = parsed.theme;
      if (isDensity(parsed.density)) base.density = parsed.density;
      if (isRadius(parsed.radius)) base.radius = parsed.radius;
    }
  } catch {}

  return base;
}

export default function AppearanceSettingsPage() {
  const { profile, refresh, loading: profLoading, error } = useProfile() as any;
  const profileAny = profile as any;

  const initialPrefs = useMemo(() => readPrefs(profileAny), [profileAny?.id, profileAny?.ui_prefs]);

  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [density, setDensity] = useState<Density>(initialPrefs.density);
  const [radius, setRadius] = useState<Radius>(initialPrefs.radius);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null);

  // IMPORTANT: when ui_prefs changes, update local state (refresh-safe)
  useEffect(() => {
    setTheme(initialPrefs.theme);
    setDensity(initialPrefs.density);
    setRadius(initialPrefs.radius);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileAny?.id, profileAny?.ui_prefs]);

  // Apply visual effects immediately (CSS hooks)
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.density = density;
    document.documentElement.dataset.radius = radius;

    try {
      localStorage.setItem("ts_theme_prefs", JSON.stringify({ theme, density, radius }));
    } catch {}
  }, [theme, density, radius]);

  async function save() {
    if (!profileAny?.id) return;
    setSaving(true);
    setFeedback(null);
    try {
      const ui_prefs: UiPrefs = { theme, density, radius };
      const { data, error } = await supabase.from("profiles").update({ ui_prefs }).eq("id", profileAny.id).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your appearance settings were not saved.");
      window.dispatchEvent(new Event("track:appearance-saved"));
      await refresh?.();
      setFeedback({ error: false, text: "Appearance settings saved." });
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : "Could not save your appearance settings." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <RequireOnboarding>
      <AppShell title="Appearance" subtitle="Customize how SETU TRACK looks for you">
        <div className="card cardPad" style={{ maxWidth: 720 }}>
          {profLoading ? (
            <div className="alert alertInfo">Loading your profile…</div>
          ) : error ? (
            <div className="alert" style={{ borderColor: "rgba(220,38,38,0.35)" }}>
              {String(error)}
            </div>
          ) : null}

          <div className="muted" style={{ marginBottom: 10 }}>
            These settings are per-user.
          </div>

          <div style={{ marginBottom: 12 }}>
            <label htmlFor="appearance-theme" className="muted" style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
              Theme
            </label>
            <select id="appearance-theme" className="input" value={theme} onChange={(e) => setTheme(e.target.value as ThemeMode)}>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>

          <div className="alert alertInfo" style={{ marginTop: 12, marginBottom: 12 }}>
            Theme, density and corner radius apply to your workspace. Your organization’s action color stays the same.
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}>
            <div>
              <label htmlFor="appearance-density" className="muted" style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
                Density
            </label>
              <select id="appearance-density" className="input" value={density} onChange={(e) => setDensity(e.target.value as Density)}>
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <label htmlFor="appearance-radius" className="muted" style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
              Corner radius
            </label>
            <select id="appearance-radius" className="input" value={radius} onChange={(e) => setRadius(e.target.value as Radius)}>
              <option value="md">Medium</option>
              <option value="lg">Large</option>
              <option value="xl">Extra Large</option>
            </select>
          </div>

          {feedback && <div className={`alert ${feedback.error ? "alertError" : "alertInfo"}`} role={feedback.error ? "alert" : "status"} style={{ marginTop: 14 }}>{feedback.text}</div>}
          <div style={{ marginTop: 14, display: "flex", gap: 10 }}>
            <button className="btn btnPrimary" onClick={save} disabled={saving || profLoading || !profileAny?.id}>
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </AppShell>
    </RequireOnboarding>
  );
}
