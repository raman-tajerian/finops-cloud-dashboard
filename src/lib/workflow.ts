// Session-only demo workflow actions. Every action checks can() first and writes exactly one audit event.
import { DEMO_ACTOR } from "@/data/audit";
import { DEMO_TODAY } from "@/data/resources";
import { isActiveAnomaly, type AnomalyStatusMap } from "@/data/anomalies";
import type { AnomalyDto, AnomalyStatus, AuditAction, AuditEventDto, DemoRole } from "@/types/workflow";
import { can } from "./permissions";
import { getSession, setSession, type AnomalyTimelineEntry, type AnomalyWorkflow, type RecState, type RecStatus, type SessionBudget, type State } from "./session-store";

/** Session timestamps advance one minute per event from 09:00 on the demo date; the real clock is never read. */
const stamp = (seq: number) => new Date(DEMO_TODAY.getTime() + 9 * 3_600_000 + seq * 60_000).toISOString();
export const DEFAULT_WORKFLOW: AnomalyWorkflow = { status: "New", assignee: null, comments: [], timeline: [] };
export const workflowOf = (s: State, id: string): AnomalyWorkflow => s.anomalies[id] ?? DEFAULT_WORKFLOW;
export const statusMap = (anomalies: State["anomalies"]): AnomalyStatusMap => Object.fromEntries(Object.entries(anomalies).map(([id, w]) => [id, w.status]));

/** The one shared audit helper: returns the state with one event appended (pure). */
export function recordAudit(s: State, e: { action: AuditAction; target: string; details: string }): State {
  const event: AuditEventDto = { id: `audit-${s.seq + 1}`, at: stamp(s.seq + 1), actor: DEMO_ACTOR, demoHistory: false, ...e };
  return { ...s, seq: s.seq + 1, audit: [event, ...s.audit] };
}

type Ref = { id: string; title: string };
function touch(s: State, a: Ref, patch: Partial<AnomalyWorkflow>, entry: Pick<AnomalyTimelineEntry, "kind" | "text">, action: AuditAction, details: string): State {
  const next = recordAudit(s, { action, target: a.title, details });
  const w = workflowOf(s, a.id), at = next.audit[0]!.at;
  return { ...next, anomalies: { ...next.anomalies, [a.id]: { ...w, ...patch, timeline: [...w.timeline, { id: `tl-${next.seq}`, at, actor: DEMO_ACTOR, ...entry }] } } };
}

/** Returns false (and changes nothing) when the role is not allowed or the value is unchanged. */
export function setAnomalyStatus(a: Ref, status: AnomalyStatus): boolean {
  if (!can("anomaly.status")) return false;
  const from = workflowOf(getSession(), a.id).status;
  if (from === status) return false;
  setSession((s) => touch(s, a, { status }, { kind: "status", text: `Status changed from ${from} to ${status}` }, "anomaly.status", `${from} → ${status}`));
  return true;
}
export function assignAnomaly(a: Ref, member: { id: string; name: string } | null): boolean {
  if (!can("anomaly.assign")) return false;
  const s0 = getSession(), from = workflowOf(s0, a.id).assignee;
  if (from === (member?.id ?? null)) return false;
  setSession((s) => touch(s, a, { assignee: member?.id ?? null }, { kind: "assignment", text: member ? `Assigned to ${member.name}` : "Assignment removed" }, "anomaly.assign", member ? `Assigned to ${member.name}` : "Assignment removed"));
  return true;
}
export function commentAnomaly(a: Ref, text: string): boolean {
  const body = text.trim().slice(0, 500);
  if (!can("anomaly.comment") || !body) return false;
  setSession((s) => {
    const next = touch(s, a, {}, { kind: "comment", text: body }, "anomaly.comment", body);
    const w = next.anomalies[a.id]!;
    return { ...next, anomalies: { ...next.anomalies, [a.id]: { ...w, comments: [{ id: `c-${next.seq}`, author: DEMO_ACTOR, at: next.audit[0]!.at, text: body }, ...w.comments] } } };
  });
  return true;
}
/** Bulk helpers return how many anomalies actually changed. */
export const bulkAnomalyStatus = (list: Ref[], status: AnomalyStatus) => list.filter((a) => setAnomalyStatus(a, status)).length;
export const bulkAssignAnomalies = (list: Ref[], member: { id: string; name: string } | null) => list.filter((a) => assignAnomaly(a, member)).length;

export function createBudget(b: SessionBudget): boolean {
  if (!can("budget.create")) return false;
  setSession((s) => recordAudit({ ...s, budgets: [...s.budgets, b] }, { action: "budget.create", target: b.name, details: `${b.scope.replace(":", ": ")} · ${b.period}` }));
  return true;
}
export function deleteBudget(id: string): boolean {
  const b = getSession().budgets.find((x) => x.id === id);
  if (!can("budget.delete") || !b) return false;
  setSession((s) => recordAudit({ ...s, budgets: s.budgets.filter((x) => x.id !== id) }, { action: "budget.delete", target: b.name, details: "Removed from this session" }));
  return true;
}
export function setRecommendationStatus(r: Ref, status: RecStatus, extra: Omit<RecState, "status"> = {}): boolean {
  if (!can("recommendation.status")) return false;
  const from = getSession().recs[r.id]?.status ?? "Open";
  const note = from !== status ? `${from} → ${status}` : extra.team ? `Assigned to ${extra.team}` : `${status} updated`;
  setSession((s) => recordAudit({ ...s, recs: { ...s.recs, [r.id]: { ...s.recs[r.id], status, ...extra } } }, { action: "recommendation.status", target: r.title, details: note }));
  return true;
}
/** Generating a report is an export, so every role may do it. */
export function recordReportGenerated(title: string, format: string, range: string): boolean {
  if (!can("report.generate")) return false;
  setSession((s) => recordAudit(s, { action: "report.generate", target: title, details: `${format} · ${range}` }));
  return true;
}
/** The demo role switcher is always available so the demo cannot lock itself; the change is audited. */
export function setDemoRole(role: DemoRole): boolean {
  const from = getSession().role;
  if (from === role) return false;
  setSession((s) => recordAudit({ ...s, role }, { action: "role.change", target: "Demo role", details: `${from} → ${role}` }));
  return true;
}
/** Member role changes need Admin. The caller supplies the updated member list. */
export function changeMemberRole(member: { name: string; role: string }, role: string, members: NonNullable<State["settings"]["members"]>): boolean {
  if (!can("role.change") || member.role === role) return false;
  setSession((s) => recordAudit({ ...s, settings: { ...s.settings, members } }, { action: "role.change", target: member.name, details: `${member.role} → ${role}` }));
  return true;
}

export interface TimelineItem { id: string; at: string; kind: "detection" | AnomalyTimelineEntry["kind"]; actor: string; text: string }
/** Detection first, then session events, oldest to newest. */
export function anomalyTimeline(a: Pick<AnomalyDto, "id" | "detectedAt" | "change">, w: AnomalyWorkflow): TimelineItem[] {
  const detection: TimelineItem = { id: `det-${a.id}`, at: `${a.detectedAt}T00:00:00.000Z`, kind: "detection", actor: "Fern detector", text: `Detected: spend ${a.change}% above the 14-day baseline` };
  return [detection, ...w.timeline].sort((x, y) => x.at.localeCompare(y.at));
}

/** Seeded history plus session events, newest first. */
export const mergeAudit = (seeded: AuditEventDto[], session: AuditEventDto[]) => [...session, ...seeded].sort((a, b) => b.at.localeCompare(a.at));
export interface AuditFilter { action: string; actor: string; q: string }
export function filterAudit(events: AuditEventDto[], f: AuditFilter): AuditEventDto[] {
  const q = f.q.trim().toLowerCase();
  return events.filter((e) => (f.action === "All" || e.action === f.action) && (f.actor === "All" || e.actor === f.actor) && (!q || `${e.actor} ${e.action} ${e.target} ${e.details}`.toLowerCase().includes(q)));
}
export const AUDIT_COLUMNS = ["Time (UTC)", "Actor", "Action", "Target", "Details"] as const;
export const fmtAuditTime = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
/** The table and the CSV both render these rows, so they cannot differ. */
export const auditRows = (events: AuditEventDto[], label: (a: AuditAction) => string): string[][] => events.map((e) => [fmtAuditTime(e.at), e.actor, label(e.action), e.target, e.demoHistory ? `${e.details} (Demo history)` : e.details]);
export const auditCsv = (rows: string[][]) => [[...AUDIT_COLUMNS], ...rows].map((r) => r.map((v) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`).join(",")).join("\r\n");

export const activeAnomalies = <T extends { id: string }>(items: T[], anomalies: State["anomalies"]) => items.filter((a) => isActiveAnomaly(anomalies[a.id]?.status));
/** Clears workflow, audit, role and demo budgets/recommendation state (used by tests). */
export const resetWorkflowSession = () => setSession((s) => ({ ...s, anomalies: {}, audit: [], role: "Admin", seq: 0, budgets: [], recs: {} }));
