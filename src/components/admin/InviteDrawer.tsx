"use client";

import { useId, useMemo } from "react";
import { Search } from "lucide-react";
import Drawer from "../ui/Drawer";
import Button from "../ui/Button";
import { useProfile } from "../../lib/useProfile";

type Role = "owner" | "admin" | "manager" | "contractor";
type ManagerRow = { id: string; full_name: string | null; role: Role };
type ProjectRow = { id: string; name: string; is_active: boolean };

function normalize(s: string | null | undefined) {
  return (s ?? "").toLowerCase().trim();
}

export default function InviteDrawer(props: {
  open: boolean;
  onClose: () => void;

  email: string;
  setEmail: (v: string) => void;

  fullName: string;
  setFullName: (v: string) => void;

  inviteRole: Role;
  setInviteRole: (v: Role) => void;

  hourlyRate: number;
  setHourlyRate: (v: number) => void;

  managers: ManagerRow[];
  managerId: string;
  setManagerId: (v: string) => void;

  projects: ProjectRow[];
  projectQuery: string;
  setProjectQuery: (v: string) => void;

  projectIds: string[];
  toggleProject: (id: string) => void;
  clearProjects: () => void;

  canSend: boolean;
  busy: boolean;
  error?: string;
  onSend: (e: React.FormEvent) => void;
}) {
  const { profile } = useProfile();
  const canInviteOwners = profile?.role === "owner";
  const filteredProjects = useMemo(() => {
    const needle = normalize(props.projectQuery);
    if (!needle) return props.projects;
    return props.projects.filter((p) => normalize(p.name).includes(needle));
  }, [props.projects, props.projectQuery]);

  const selectedCount = props.projectIds.length;

  const formId = useId();
  const fieldId = (name: string) => `${formId}-${name}`;

  if (!props.open) return null;

  return (
    <Drawer
      open={props.open}
      onClose={props.onClose}
      title="Invite a teammate"
      subtitle="Choose a role and assign project access."
      footer={
        <div>
          {props.error ? <p role="alert" className="alert alertError" style={{ marginBottom: 10 }}>{props.error}</p> : null}
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <Button variant="ghost" onClick={props.onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" type="submit" form={formId} disabled={!props.canSend || props.busy}>
            {props.busy ? "Sending…" : "Send invite"}
          </Button>
          </div>
        </div>
      }
    >

<form id={formId}
          onSubmit={props.onSend}
          style={{ padding: 0 }}
        >
          {/* User section */}
          <div className="card" style={{ padding: 14 }}>
            <div style={{ fontWeight: 900 }}>User details</div>

            <div style={{ marginTop: 12 }}>
              <label className="label" htmlFor={fieldId("email")}>Email</label>
              <input id={fieldId("email")}
                className="input"
                type="email" autoComplete="email" required
                value={props.email}
                onChange={(e) => props.setEmail(e.target.value)}
                placeholder="name@company.com"
              />
            </div>

            <div style={{ marginTop: 12 }}>
              <label className="label" htmlFor={fieldId("name")}>Full name</label>
              <input id={fieldId("name")}
                className="input"
                autoComplete="name" required minLength={2} maxLength={120}
                value={props.fullName}
                onChange={(e) => props.setFullName(e.target.value)}
                placeholder="Jane Contractor"
              />
            </div>

            <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label className="label" htmlFor={fieldId("role")}>Role</label>
                <select id={fieldId("role")}
                  className="select"
                  value={props.inviteRole}
                  onChange={(e) => props.setInviteRole(e.target.value as any)}
                >
                  <option value="contractor">Contractor</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Workspace admin</option>
                  <option value="owner" disabled={!canInviteOwners}>Owner</option>
                </select>
              </div>

              <div>
                <label className="label" htmlFor={fieldId("rate")}>Hourly rate</label>
                <input id={fieldId("rate")}
                  className="input"
                  type="number"
                  disabled={props.inviteRole !== "contractor"}
                  value={props.inviteRole === "contractor" ? props.hourlyRate || "" : ""}
                  onChange={(e) => props.setHourlyRate(Number(e.target.value))}
                  required={props.inviteRole === "contractor"}
                  min={0.01}
                  step="0.01"
                />
                {props.inviteRole === "contractor" && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Required for the contractor to finish setup.</div>}
              </div>
            </div>

            {props.inviteRole === "contractor" ? (
              <div style={{ marginTop: 12 }}>
                <label className="label" htmlFor={fieldId("approver")}>Approver</label>
                <select id={fieldId("approver")}
                  className="select"
                  value={props.managerId}
                  onChange={(e) => props.setManagerId(e.target.value)}
                >
                  {!props.managers.length ? <option value="">No active approvers found</option> : null}
                  {props.managers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name ?? m.id} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          {/* Access section */}
          <div className="card" style={{ padding: 14, marginTop: 12 }}>
            <div className="row" style={{ justifyContent: "space-between", gap: 10 }}>
              <div>
                <div style={{ fontWeight: 900 }}>Project access</div>
                <div className="muted" style={{ marginTop: 4, fontSize: 12 }}>
                  Select projects to assign immediately
                </div>
              </div>
              {selectedCount > 0 ? (
                <span className="tag tagOk">{selectedCount} selected</span>
              ) : (
                <span className="tag tagMuted">None</span>
              )}
            </div>

            <div className="peopleSearch" style={{ marginTop: 12 }}>
              <Search size={16} />
              <input
                value={props.projectQuery}
                onChange={(e) => props.setProjectQuery(e.target.value)}
                aria-label="Search available projects"
                placeholder="Search projects…"
              />
            </div>

            {selectedCount > 0 ? (
              <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
                <button type="button" className="pill" onClick={props.clearProjects}>
                  Clear selection
                </button>
              </div>
            ) : null}

            {/* List */}
            <div
              style={{
                marginTop: 12,
                border: "1px solid var(--setu-border)",
                borderRadius: 14,
                overflow: "hidden",
              }}
            >
              <div style={{ maxHeight: 320, overflow: "auto" }}>
                {filteredProjects.length === 0 ? (
                  <div className="muted" style={{ padding: 12 }}>
                    No projects match your search.
                  </div>
                ) : (
                  filteredProjects.map((p) => {
                    const checked = props.projectIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "18px 1fr auto",
                          gap: 12,
                          alignItems: "center",
                          padding: "12px 12px",
                          borderTop: "1px solid var(--setu-border)",
                          cursor: "pointer",
                          userSelect: "none",
                        }}
                      >
                        {/* ✅ checkbox alignment fixed by grid + alignItems */}
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => props.toggleProject(p.id)}
                          style={{ margin: 0 }}
                        />

                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 850, lineHeight: 1.2, whiteSpace: "normal" }}>
                            {p.name}
                          </div>
                        </div>

                        <span className={`tag ${p.is_active ? "tagOk" : "tagMuted"}`}>
                          {p.is_active ? "Active" : "Inactive"}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div style={{ height: 14 }} />
        </form>
    </Drawer>
  );
}
