// Seeded demo audit history. Session events are appended in src/lib/workflow.ts; nothing is persisted.
import type { AuditAction, AuditEventDto, AuditLogDto } from "@/types/workflow";
import { DEMO_TODAY } from "./resources";

/** Signed-in demo user shown in the user menu and recorded as the actor of session events. */
export const DEMO_ACTOR = "Raman Tajerian";
export const AUDIT_ACTION_LABEL: Record<AuditAction, string> = {
  "anomaly.status": "Anomaly status changed", "anomaly.assign": "Anomaly assigned", "anomaly.comment": "Anomaly comment added",
  "budget.create": "Budget created", "budget.delete": "Budget deleted", "recommendation.status": "Recommendation status changed",
  "report.generate": "Report generated", "role.change": "Role changed",
};
export const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_LABEL) as AuditAction[];

/** [days before the demo date, hour, minute, actor, action, target, details] */
const HISTORY: [number, number, number, string, AuditAction, string, string][] = [
  [1, 16, 42, "Sara Lind", "recommendation.status", "Right-size checkout compute", "Open → In progress"],
  [1, 11, 5, "Omar Haddad", "report.generate", "Executive summary", "CSV · 30d"],
  [2, 14, 20, "Sara Lind", "anomaly.comment", "AWS Lambda · auth-fn-prod-2", "Retry loop confirmed and fixed in release 4.12."],
  [2, 9, 48, "Sara Lind", "anomaly.status", "AWS Lambda · auth-fn-prod-2", "Investigating → Resolved"],
  [3, 15, 31, "Omar Haddad", "anomaly.assign", "AWS Lambda · auth-fn-prod-2", "Unassigned → Sara Lind"],
  [4, 10, 12, DEMO_ACTOR, "budget.create", "Data platform Q4", "Team: Data · monthly"],
  [6, 13, 3, DEMO_ACTOR, "role.change", "Mia Holm", "Editor → Viewer"],
  [8, 9, 27, "Omar Haddad", "recommendation.status", "Delete unattached volumes", "In progress → Done"],
  [11, 17, 54, DEMO_ACTOR, "budget.delete", "Sandbox trial", "Removed after trial ended"],
  [13, 8, 40, "Sara Lind", "report.generate", "Team showback", "JSON · mtd"],
];

/** Fixed demo history, newest first, always before the demo date. */
export function buildAuditLog(): AuditLogDto {
  const events: AuditEventDto[] = HISTORY.map(([days, h, m, actor, action, target, details], i) => ({
    id: `seed-${i + 1}`, at: new Date(DEMO_TODAY.getTime() - days * 86_400_000 + h * 3_600_000 + m * 60_000).toISOString(), actor, action, target, details, demoHistory: true,
  }));
  return { events: events.sort((a, b) => b.at.localeCompare(a.at)) };
}
