"use client";

import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseBrowser";
import { useProfile } from "../../lib/useProfile";
import {
  LayoutDashboard,
  Clock3,
  CheckCircle2,
  FolderKanban,
  Users,
  BadgeDollarSign,
  Menu,
  X,
  User,
  Palette,
  Shield,
  LogOut,
  FileText,
  Building2,
  ChartColumnBig,
  BellRing,
  ChevronDown,
} from "lucide-react";

type Props = {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
};

type NavItem = {
  label: string;
  href: string;
  icon: ReactNode;
  hideIf?: (role: string) => boolean;
};

type NavSection = {
  label: string;
  items: NavItem[];
};

function initials(name?: string) {
  const n = (name || "").trim();
  if (!n) return "U";
  const parts = n.split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() || "").join("") || "U";
}

function roleLabel(role?: string) {
  if (!role) return "User";
  if (role === "owner") return "Owner";
  if (role === "admin") return "Workspace admin";
  if (role === "manager") return "Manager";
  if (role === "contractor") return "Contractor";
  return role;
}

export default function AppShell({ title, subtitle, right, children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const { profile } = useProfile() as any;

  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    Work: true,
    Organization: false,
    Finance: false,
    Admin: false,
  });
  const menuRef = useRef<HTMLDivElement | null>(null);

  const role = profile?.role || "user";
  const fullName = profile?.full_name || "User";
  const orgName = profile?.org_name || "SETU GROUP";
  const isAdmin = role === "owner" || role === "admin";

  const navSections: NavSection[] = useMemo(() => {
    const sections: NavSection[] = [
      {
        label: "Work",
        items: [
          { label: "Home", href: "/dashboard", icon: <LayoutDashboard size={16} /> },
          { label: "My week", href: "/timesheet", icon: <Clock3 size={16} /> },
          { label: "My pay", href: "/pay/my-pay", icon: <BadgeDollarSign size={16} />, hideIf: (r: string) => r !== "contractor" },
          { label: "Approvals", href: "/approvals", icon: <CheckCircle2 size={16} />, hideIf: (r: string) => !["owner", "admin", "manager"].includes(r) },
        ],
      },
      {
        label: "Organization",
        items: [
          { label: "Projects", href: "/projects", icon: <FolderKanban size={16} /> },
          { label: "People", href: "/profiles", icon: <Users size={16} />, hideIf: (r: string) => !["owner", "admin", "manager"].includes(r) },
        ],
      },
      {
        label: "Finance",
        items: [
          { label: "Close the Month", href: "/reports/close", icon: <CheckCircle2 size={16} />, hideIf: (r: string) => r !== "admin" && r !== "owner" },
          { label: "Payroll", href: "/reports/payroll", icon: <BadgeDollarSign size={16} />, hideIf: (r: string) => !["owner", "admin", "manager"].includes(r) },
          { label: "Project Performance", href: "/analytics", icon: <ChartColumnBig size={16} />, hideIf: (r: string) => !["owner", "admin", "manager"].includes(r) },
          { label: "Client billing", href: "/reports/client-billing", icon: <FileText size={16} />, hideIf: (r: string) => r !== "admin" && r !== "owner" },
          { label: "Payroll runs", href: "/reports/payroll-runs", icon: <FileText size={16} />, hideIf: (r: string) => r !== "admin" && r !== "owner" },
        ],
      },
      {
        label: "Admin",
        items: [
          { label: "Notifications", href: "/admin/notifications", icon: <BellRing size={16} />, hideIf: (r: string) => !["owner", "admin", "manager"].includes(r) },
          { label: "Activity", href: "/admin/activity", icon: <Shield size={16} />, hideIf: (r: string) => r !== "admin" && r !== "owner" },
          { label: "Exports", href: "/admin/exports", icon: <Shield size={16} />, hideIf: (r: string) => r !== "admin" && r !== "owner" },
          { label: "Workspace settings", href: "/admin/org-settings", icon: <Building2 size={16} />, hideIf: (r: string) => r !== "admin" && r !== "owner" },
          { label: "Workspace admin", href: "/admin", icon: <Users size={16} />, hideIf: (r: string) => r !== "admin" && r !== "owner" },
        ],
      },
    ];
    return sections
      .map((section) => ({ ...section, items: section.items.filter((item) => !item.hideIf?.(role)) }))
      .filter((section) => section.items.length > 0);
  }, [role]);

  const navItems: NavItem[] = useMemo(() => navSections.flatMap((section) => section.items), [navSections]);

  function isActive(href: string) {
    if (!pathname) return false;
    if (href === "/dashboard" || href === "/admin") return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  function go(href: string) {
    setMobileOpen(false);
    setMenuOpen(false);
    router.push(href);
  }
  function toggleSection(label: string) {
    setExpandedSections((current) => ({ ...current, [label]: !current[label] }));
  }

  function sectionIsActive(section: NavSection) {
    return section.items.some((item) => isActive(item.href));
  }

  function sectionIsExpanded(section: NavSection) {
    return expandedSections[section.label] || sectionIsActive(section);
  }


  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (!menuOpen) return;
      const t = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(t)) setMenuOpen(false);
    }
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!pathname) return;
    const activeSection = navSections.find((section) => section.items.some((item) => isActive(item.href)));
    if (!activeSection) return;
    setExpandedSections((current) => ({ ...current, [activeSection.label]: true }));
  }, [pathname, navSections]);


  async function signOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <div className="mwShellTop appShell">
      <header className="mwTopInner">
        <div className="mwTopLeft">
          <button
            className="mwHamburger"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
            type="button"
          >
            <Menu size={18} />
          </button>

          <button
            type="button"
            className="mwBrandButton mwDesktopHidden mwHeaderBrand"
            onClick={() => go("/dashboard")}
            aria-label="Go to Home"
          >
            <span className="mwHeaderBrandMark">
              <picture>
                <img src="/brand/track-mark-v3.webp" alt="" aria-hidden="true" width={30} height={30} />
              </picture>
              <img className="mwHeaderBrandDark" src="/brand/track-mark-sage-v3.webp" alt="" aria-hidden="true" width={30} height={30} />
            </span>
            <span className="mwHeaderBrandText">
              <span className="mwHeaderBrandTitle">SETU Track</span>
            </span>
          </button>
        </div>

        <div className="mwTopRight" ref={menuRef}>
          <button type="button" className="mwProfileBtn" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
            <span className="mwAvatar">{initials(fullName)}</span>

            <span className="mwProfileMeta">
              <span className="mwProfileName">{fullName}</span>
              <span className="mwProfileRole">{roleLabel(role)}</span>
            </span>

            <span className="mwChevron">▾</span>
          </button>

          {menuOpen && (
            <div className="mwMenu">
              <div className="mwMenuSection">
                <div className="mwMenuTitle">Account</div>

                <button type="button" className="mwMenuItem" onClick={() => go("/settings/profile")}>
                  <span className="mwInlineIconLabel">
                    <User size={16} />
                    My profile
                  </span>
                </button>

                <button
                  type="button"
                  className="mwMenuItem"
                  onClick={() => go("/settings/appearance")}
                >
                  <span className="mwInlineIconLabel">
                    <Palette size={16} />
                    Change theme
                  </span>
                </button>

                {isAdmin && (
                  <button type="button" className="mwMenuItem" onClick={() => go("/admin")}>
                    <span className="mwInlineIconLabel">
                      <Shield size={16} />
                      Admin
                    </span>
                  </button>
                )}

                <div className="mwMenuDivider" />
                <div className="mwMenuTitle">Navigate</div>

                {navItems.map((item) => (
                  <button
                    key={item.href}
                    type="button"
                    className={`mwMenuItem ${isActive(item.href) ? "mwMenuItemActive" : ""}`}
                    onClick={() => go(item.href)}
                  >
                    <span className="mwInlineIconLabel">
                      {item.icon}
                      {item.label}
                    </span>
                  </button>
                ))}

                <div className="mwMenuDivider" />

                <button type="button" className="mwMenuItem mwDanger" onClick={signOut}>
                  <span className="mwInlineIconLabel">
                    <LogOut size={16} />
                    Log out
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <aside className="mwSidebar">
        <div className="mwSidebarBrand">
          <button
            type="button"
            className="mwSidebarBrandBtn mwSidebarBrandHero"
            onClick={() => go("/dashboard")}
            aria-label="Go to Home"
          >
            <span className="mwSidebarBrandMark mwSidebarBrandMarkCompact">
              <img
                className="mwSidebarKnot mwSidebarKnotCompact"
                src="/brand/track-mark-sage-v3.webp"
                alt=""
                aria-hidden="true"
              />
            </span>
            <span className="mwSidebarBrandCopy">
              <span className="mwSidebarBrandTitle">SETU Track</span>
              <span className="mwSidebarEyebrow" title={orgName}>{orgName}</span>
            </span>
          </button>
        </div>

        {navSections.map((section) => {
          const expanded = sectionIsExpanded(section);
          const active = sectionIsActive(section);
          return (
            <div className="mwSideSection" key={section.label}>
              <button
                type="button"
                className={`mwSideSectionToggle ${active ? "mwSideSectionToggleActive" : ""}`}
                onClick={() => toggleSection(section.label)}
                aria-expanded={expanded}
              >
                <span>{section.label}</span>
                <ChevronDown size={14} className={`mwSideSectionChevron ${expanded ? "isOpen" : ""}`} />
              </button>
              {expanded ? section.items.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  className={`mwSideItem ${isActive(item.href) ? "mwSideItemActive" : ""}`}
                  onClick={() => go(item.href)}
                  aria-current={isActive(item.href) ? "page" : undefined}
                >
                  <span className="mwSideItemIcon">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              )) : null}
            </div>
          );
        })}
      </aside>

      {mobileOpen && (
        <div className="mwDrawerOverlay" onClick={() => setMobileOpen(false)}>
          <div className="mwDrawer" onClick={(e) => e.stopPropagation()}>
            <div className="mwDrawerHeader">
              <button
                type="button"
                className="mwSidebarBrandBtn mwSidebarBrandHero"
                onClick={() => go("/dashboard")}
                aria-label="Go to Home"
              >
                <span className="mwSidebarBrandMark">
                  <img className="mwSidebarKnot" src="/brand/track-mark-sage-v3.webp" alt="" aria-hidden="true" />
                </span>
                <span className="mwSidebarBrandCopy">
                  <span className="mwSidebarBrandTitle">SETU Track</span>
                  <span className="mwSidebarEyebrow" title={orgName}>{orgName}</span>
                </span>
              </button>

              <button
                type="button"
                className="iconBtn"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mwMenuTitle">Navigate</div>

            {navSections.map((section) => {
              const expanded = sectionIsExpanded(section);
              const active = sectionIsActive(section);
              return (
                <div className="mwSideSection" key={section.label}>
                  <button
                    type="button"
                    className={`mwSideSectionToggle ${active ? "mwSideSectionToggleActive" : ""}`}
                    onClick={() => toggleSection(section.label)}
                    aria-expanded={expanded}
                  >
                    <span>{section.label}</span>
                    <ChevronDown size={14} className={`mwSideSectionChevron ${expanded ? "isOpen" : ""}`} />
                  </button>
                  {expanded ? section.items.map((item) => (
                    <button
                      key={item.href}
                      type="button"
                      className={`mwSideItem ${isActive(item.href) ? "mwSideItemActive" : ""}`}
                      onClick={() => go(item.href)}
                      aria-current={isActive(item.href) ? "page" : undefined}
                    >
                      <span className="mwSideItemIcon">{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  )) : null}
                </div>
              );
            })}

            <div className="mwDrawerAccount">
              <div className="mwMenuTitle">Account</div>

              <div className="mwDrawerProfileCard">
                <div className="mwAvatar">{initials(fullName)}</div>
                <div>
                  <div className="mwDrawerProfileName">{fullName}</div>
                  <div className="mwDrawerProfileRole">{roleLabel(role)}</div>
                </div>
              </div>

              <div className="mwSideSection">
                <button type="button" className="mwSideItem" onClick={() => go("/settings/profile")}>
                  <span className="mwInlineIconLabel">
                    <User size={16} />
                    My profile
                  </span>
                </button>

                <button
                  type="button"
                  className="mwSideItem"
                  onClick={() => go("/settings/appearance")}
                >
                  <span className="mwInlineIconLabel">
                    <Palette size={16} />
                    Change theme
                  </span>
                </button>

                {isAdmin && (
                  <button type="button" className="mwSideItem" onClick={() => go("/admin")}>
                    <span className="mwInlineIconLabel">
                      <Shield size={16} />
                      Admin
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  className="mwSideItem"
                  onClick={signOut}
                  style={{ color: "var(--danger)" }}
                >
                  <span className="mwInlineIconLabel">
                    <LogOut size={16} />
                    Log out
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="container">
        {(title || subtitle || right) && (
          <div className="pageHeader">
            <div>
              {title ? <h1 className="pageTitle">{title}</h1> : null}
              {subtitle ? <div className="pageSubtitle">{subtitle}</div> : null}
            </div>
            {right ? <div>{right}</div> : null}
          </div>
        )}

        <div className="pageBody">{children}</div>
      </main>
    </div>
  );
}
