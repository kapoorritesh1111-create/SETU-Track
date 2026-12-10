"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useProfile } from "../lib/useProfile";
import { isProfileComplete } from "../lib/profileCompletion";

export default function TrackWorkspaceRedirect() {
  const router = useRouter();
  const { loading, userId, profile } = useProfile();

  useEffect(() => {
    // Preserve the previous workspace entry for returning users. Visitors without
    // a session now stay on the public product page instead of being sent to login.
    if (loading || !userId) return;
    router.replace(isProfileComplete(profile) ? "/dashboard" : "/onboarding");
  }, [loading, userId, profile, router]);

  return null;
}
