import { NextResponse } from "next/server";
import { requireRole } from "../../../lib/api/gates";

const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(req: Request) {
  try {
    const gate = await requireRole<{ id: string; org_id: string; is_active: boolean; full_name: string | null; role: string; hourly_rate: number | null; onboarding_completed_at: string | null }>(
      req, ["owner", "admin", "manager", "contractor"], "id,org_id,is_active,full_name,role,hourly_rate,onboarding_completed_at",
    );
    if (!gate.ok) return json({ ok: false, error: gate.status === 401 ? "Sign in to finish setup." : "Profile access is unavailable." }, gate.status);
    const { supa, profile } = gate;
    if (!profile.is_active) return json({ ok: false, error: "Ask your workspace administrator to activate your account." }, 403);
    if (profile.onboarding_completed_at) return json({ ok: false, error: "Setup is already complete. Use My profile to change your details." }, 409);
    if (profile.role === "contractor" && (!Number.isFinite(Number(profile.hourly_rate)) || Number(profile.hourly_rate) <= 0)) {
      return json({ ok: false, error: "Ask your workspace administrator to set your hourly rate before continuing." }, 409);
    }
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return json({ ok: false, error: "Enter your profile details." }, 400);
    const contractor = profile.role === "contractor";
    const full_name = contractor ? (profile.full_name || "").trim() : typeof body.full_name === "string" ? body.full_name.trim() : "";
    if (full_name.length < 2 || full_name.length > 120) return json({ ok: false, error: contractor ? "Ask your workspace administrator to verify your name before continuing." : "Enter a full name between 2 and 120 characters." }, 400);
    const patch: Record<string, string | null> = { onboarding_completed_at: new Date().toISOString() };
    if (!contractor) patch.full_name = full_name;
    for (const [field, max] of Object.entries({ phone: 40, address: 300, avatar_url: 2000 })) {
      if (!(field in body)) continue;
      const value = typeof body[field] === "string" ? body[field].trim() : body[field] === null ? "" : null;
      if (value === null || value.length > max) return json({ ok: false, error: "Check the optional profile details." }, 400);
      if (field === "avatar_url" && value) {
        try { if (new URL(value).protocol !== "https:") throw new Error(); }
        catch { return json({ ok: false, error: "Photo URL must start with https://." }, 400); }
      }
      patch[field] = value || null;
    }

    // Explicit allowlist above. Never accept identity, role, organization, activation, rate or completion time from the browser.
    let update = supa.from("profiles").update(patch).eq("id", profile.id).eq("org_id", profile.org_id).eq("role", profile.role)
      .eq("is_active", true).is("onboarding_completed_at", null);
    if (contractor) update = update.eq("hourly_rate", profile.hourly_rate).eq("full_name", profile.full_name);
    const { data, error } = await update.select("id");
    if (error) return json({ ok: false, error: "Could not save your profile. Please try again." }, 500);
    if (data?.length !== 1) return json({ ok: false, error: "Your profile changed. Refresh and try again." }, 409);
    return json({ ok: true });
  } catch {
    return json({ ok: false, error: "Could not finish setup. Please try again." }, 500);
  }
}
