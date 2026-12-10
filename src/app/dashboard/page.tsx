"use client";

import { useEffect, useState } from "react";
import CompanyReporting from "../../components/dashboard/workspace/CompanyReporting";
import { useRouter } from "next/navigation";
import AppShell from "../../components/layout/AppShell";
import { useProfile } from "../../lib/useProfile";
import { isProfileComplete } from "../../lib/profileCompletion";
import AdminDashboard from "../../components/dashboard/admin/AdminDashboard";
import ManagerDashboard from "../../components/dashboard/manager/ManagerDashboard";
import WorkspaceHome from "../../components/dashboard/workspace/WorkspaceHome";
import styles from "../../components/dashboard/workspace/workspaceHome.module.css";

type OwnerView = "personal" | "company";

export default function DashboardPage() {
  const router = useRouter();
  const { loading, userId, profile, error } = useProfile();
  const [pref, setPref] = useState<{ key: string; view: OwnerView }>({ key: "", view: "personal" });
  const ownerAdmin = profile?.role === "owner" || profile?.role === "admin";
  const key = profile && userId ? `setu-track-home:${profile.org_id}:${userId}` : "";

  useEffect(() => {
    if (loading || error) return;
    if (!userId) router.replace("/login");
    else if (!isProfileComplete(profile)) router.replace("/onboarding");
  }, [loading, userId, profile, error, router]);

  useEffect(() => {
    if (!key || !ownerAdmin) return;
    let view: OwnerView = "personal";
    try { if (window.localStorage.getItem(key) === "company") view = "company"; } catch {}
    setPref({ key, view });
  }, [key, ownerAdmin]);

  if (loading) return <AppShell title="Home"><p role="status">Getting your workspace ready…</p></AppShell>;
  if (error) return <AppShell title="Home"><div className="alert alertWarn" role="alert">Couldn’t load your account. <button className="pill" type="button" onClick={() => window.location.reload()}>Try again</button></div></AppShell>;
  if (!userId || !profile || !isProfileComplete(profile)) return null;

  const view = ownerAdmin ? (pref.key === key ? pref.view : "personal") : profile.role === "manager" ? "team" : "personal";
  function choose(next: OwnerView) {
    try { window.localStorage.setItem(key, next); } catch {}
    setPref({ key, view: next });
  }

  return <AppShell title="Home" subtitle={`Welcome back, ${profile.full_name}.`}>
    {ownerAdmin && <div className={styles.switcher} role="group" aria-label="Home view">
      <button type="button" aria-pressed={view === "personal"} onClick={() => choose("personal")}>My week</button>
      <button type="button" aria-pressed={view === "company"} onClick={() => choose("company")}>Company</button>
    </div>}
    {view === "company" && ownerAdmin && profile.is_active && <CompanyReporting key={key} /> }
    <WorkspaceHome setupOrgId={ownerAdmin ? profile.org_id : undefined} key={key + ":" + view} view={view} contractor={profile.role === "contractor"} profileKey={key} detail={
      view === "company" ? <AdminDashboard orgId={profile.org_id} userId={userId} /> :
        view === "team" ? <ManagerDashboard orgId={profile.org_id} userId={userId} /> : null
    } />
  </AppShell>;
}
