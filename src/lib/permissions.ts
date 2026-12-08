import { t, tLabel } from "@/lib/i18n";
// Demo roles: one permission table, one check. Session only; this is not real access control.
import type { DemoRole } from "@/types/workflow";
import { getSession } from "./session-store";

export const DEMO_ROLES: DemoRole[] = ["Admin", "Editor", "Viewer"];
/** Lowest role allowed to perform each action. Reading and exporting need no entry beyond Viewer. */
const MIN_ROLE = {
  read: "Viewer", export: "Viewer", "report.generate": "Viewer", "preferences.change": "Viewer",
  "anomaly.status": "Editor", "anomaly.assign": "Editor", "anomaly.comment": "Editor",
  "budget.create": "Editor", "budget.delete": "Editor", "recommendation.status": "Editor", "finding.status": "Editor",
  "alerts.manage": "Editor", "integrations.manage": "Editor", "report.schedule": "Editor", "settings.change": "Editor", "model.promote": "Editor",
  "members.manage": "Admin", "apikeys.manage": "Admin", "role.change": "Admin",
} as const satisfies Record<string, DemoRole>;
export type PermissionAction = keyof typeof MIN_ROLE;
export const PERMISSION_ACTIONS = Object.keys(MIN_ROLE) as PermissionAction[];
const RANK: Record<DemoRole, number> = { Viewer: 0, Editor: 1, Admin: 2 };

export const requiredRole = (action: PermissionAction): DemoRole => MIN_ROLE[action];
export const roleAllows = (role: DemoRole, action: PermissionAction) => RANK[role] >= RANK[MIN_ROLE[action]];
/** The one permission check used by controls and by every action in code. */
export const can = (action: PermissionAction, role: DemoRole = getSession().role) => roleAllows(role, action);
export const deniedMessage = (action: PermissionAction) => t("permissions.requiresRole", { role: tLabel(MIN_ROLE[action]) });
