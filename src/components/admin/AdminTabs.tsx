"use client";

import Link from "next/link";
import styles from "./admin.module.css";

const sections = [
  { key: "invite", href: "/admin", label: "Overview" },
  { key: "users", href: "/admin/users", label: "Members" },
  { key: "invitations", href: "/admin/invitations", label: "Invitations" },
  { key: "activity", href: "/admin/activity", label: "Activity" },
  { key: "exports", href: "/admin/exports", label: "Exports" },
  { key: "org-settings", href: "/admin/org-settings", label: "Settings" },
] as const;

export default function AdminTabs({
  active,
}: {
  active: (typeof sections)[number]["key"] | "billing";
}) {
  return (
    <nav aria-label="Workspace administration" className={styles.tabs}>
      {sections.map(({ key, href, label }) => (
        <Link key={key} href={href} aria-current={active === key ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
