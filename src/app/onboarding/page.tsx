"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AppShell from "../../components/layout/AppShell";
import Button from "../../components/ui/Button";
import { apiJson } from "../../lib/api/client";
import { useProfile } from "../../lib/useProfile";
import { isProfileComplete } from "../../lib/profileCompletion";
import styles from "./onboarding.module.css";

export default function OnboardingPage() {
  const router = useRouter();
  const { loading, userId, profile, error } = useProfile();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [photo, setPhoto] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const contractor = profile?.role === "contractor";

  useEffect(() => {
    if (!profile) return;
    setName(profile.full_name || "");
    setPhone(profile.phone || "");
    setAddress(profile.address || "");
    setPhoto(profile.avatar_url || "");
  }, [profile]);

  useEffect(() => {
    if (loading || error) return;
    if (!userId) router.replace("/login");
    else if (profile && isProfileComplete(profile)) router.replace("/dashboard");
  }, [loading, error, userId, profile, router]);

  const storedRate = Number(profile?.hourly_rate ?? 0);
  const validName = name.trim().length >= 2 && name.trim().length <= 120;
  const missingRate = contractor && (!Number.isFinite(storedRate) || storedRate <= 0);
  const blocked = !profile?.is_active || !validName || missingRate;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || busy) return;
    setMsg("");
    setBusy(true);
    try {
      await apiJson<{ ok: true }>("/api/onboarding", {
        method: "POST",
        body: {
          ...(!contractor && { full_name: name.trim() }),
          ...(phone !== (profile?.phone || "") && { phone: phone.trim() }),
          ...(address !== (profile?.address || "") && { address: address.trim() }),
          ...(photo !== (profile?.avatar_url || "") && { avatar_url: photo.trim() }),
        },
      });
      router.replace(contractor ? "/timesheet?action=log" : "/dashboard");
    } catch (failure) {
      setMsg(failure instanceof Error ? failure.message : "Could not finish setup.");
      setBusy(false);
    }
  }

  return <AppShell title="Welcome to SETU Track" subtitle="Confirm your profile before opening your workspace.">
    <section className={styles.setup} aria-labelledby="setup-heading">
      <h2 id="setup-heading" className={styles.title}>Confirm your profile</h2>
      {loading ? <p role="status">Getting your account ready…</p> : error || !profile ? <div role="alert">Couldn’t load your profile. <Button type="button" variant="secondary" onClick={() => window.location.reload()}>Try again</Button></div> : <form onSubmit={save} className={styles.form}>
        <p className={styles.hint}>{contractor ? "Your company sets your name and hourly rate. Contact your workspace admin if either needs to change." : "Only your full name is required. You can add contact details later."}</p>
        {contractor && <p className={styles.nextStep}><strong>Next: Log your first hours.</strong> Open an assigned project in My week, save a draft and submit it when you’re ready. If no project is listed, ask your workspace admin to assign one.</p>}
        {!profile.is_active && <p role="alert">Ask your workspace administrator to activate your account.</p>}
        {missingRate && <p role="alert">Your hourly rate is not set. Ask your workspace administrator to add it so you can continue.</p>}
        {contractor && !validName && <p role="alert">Ask your workspace administrator to verify your name before continuing.</p>}
        {msg && <p role="alert">{msg}</p>}
        <label className={styles.field}>Full name <input required={!contractor} readOnly={contractor} autoComplete="name" className="input" maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
        {contractor && <div className={styles.rate}><span>Hourly rate</span> <strong>{missingRate ? "Not yet set" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(storedRate) + " / hour"}</strong></div>}
        <details className={styles.details}>
          <summary>Optional contact details</summary>
          <div className={styles.optionalFields}>
            <label className={styles.field}>Phone<input className="input" type="tel" maxLength={40} autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
            <label className={styles.field}>Address<input className="input" maxLength={300} autoComplete="street-address" value={address} onChange={(event) => setAddress(event.target.value)} /></label>
            <label className={styles.field}>Photo URL<input className="input" type="url" maxLength={2000} value={photo} placeholder="https://" onChange={(event) => setPhoto(event.target.value)} /></label>
          </div>
        </details>
        <Button type="submit" disabled={blocked || busy}>{busy ? "Saving…" : contractor ? "Continue to My week" : "Continue to Home"}</Button>
      </form>}
    </section>
  </AppShell>;
}
