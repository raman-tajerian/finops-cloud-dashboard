// Contracts for the anomaly investigation workflow, audit log and demo roles (shared by the mock layer and the future C# API).
import type { AnomalyRowDto } from "./finops";

export type AnomalyStatus = "New" | "Investigating" | "Resolved" | "False positive";
export type AnomalySeverity = "High" | "Medium" | "Low";
/** GET /api/v1/anomalies item. `status` and `assignee` are returned in their default state by the demo. */
export interface AnomalyDto extends AnomalyRowDto {
  status: AnomalyStatus;
  /** Member id from GET /settings members, or null when unassigned. */
  assignee: string | null;
  severity: AnomalySeverity;
  /** Whole days between first detection and the demo date. */
  ageDays: number;
  /** ISO date (yyyy-mm-dd) of first detection. */
  detectedAt: string;
}
export interface AnomaliesDto { items: AnomalyDto[]; totalSpend: number; thresholds: { highPct: number; mediumPct: number } }

export type AuditAction = "anomaly.status" | "anomaly.assign" | "anomaly.comment" | "budget.create" | "budget.delete" | "recommendation.status" | "report.generate" | "role.change";
export interface AuditEventDto { id: string; at: string; actor: string; action: AuditAction; target: string; details: string; demoHistory: boolean }
/** GET /api/v1/audit-log */
export interface AuditLogDto { events: AuditEventDto[] }

export type DemoRole = "Admin" | "Editor" | "Viewer";
