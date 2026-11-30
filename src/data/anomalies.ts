// Anomaly investigation read model and pure workflow projections. Source aggregates are never mutated.
import type { Filters } from "@/lib/filters";
import type { DashboardDto, FernScoreDto, MasterResource, NotificationsDto, ReportDto } from "@/types/finops";
import type { AnomaliesDto, AnomalySeverity, AnomalyStatus } from "@/types/workflow";
import { buildDashboard, detectAnomalies, filterResources } from "./aggregate";
import { buildAnomalyRows } from "./budgets";
import { calculateFernScore } from "./insights";
import { HISTORY_DAYS, dayAt } from "./resources";

/** Severity thresholds as a share of the filtered total spend (percent). */
export const SEVERITY_THRESHOLDS = { highPct: 5, mediumPct: 1 } as const;
export const SEVERITY_RANK: Record<AnomalySeverity, number> = { High: 3, Medium: 2, Low: 1 };
export const ANOMALY_STATUSES: AnomalyStatus[] = ["New", "Investigating", "Resolved", "False positive"];

/** High at or above 5% of the filtered total spend, Medium at or above 1%, otherwise Low. Zero spend is always Low. */
export function anomalySeverity(impact: number, totalSpend: number): AnomalySeverity {
  if (!Number.isFinite(impact) || !Number.isFinite(totalSpend) || totalSpend <= 0 || impact <= 0) return "Low";
  if (impact * 100 >= totalSpend * SEVERITY_THRESHOLDS.highPct) return "High";
  return impact * 100 >= totalSpend * SEVERITY_THRESHOLDS.mediumPct ? "Medium" : "Low";
}

/** Same anomalies as Overview and Budgets for the filters, with workflow fields in their default state. */
export function buildAnomalies(all: MasterResource[], f: Filters): AnomaliesDto {
  const rs = filterResources(all, f);
  const totalSpend = rs.length ? buildDashboard(all, f).overview.totalSpend.value : 0;
  const first = new Map(detectAnomalies(rs).map((a) => [a.id, a.index]));
  const items = buildAnomalyRows(rs).map((row) => {
    const index = first.get(row.id) ?? HISTORY_DAYS - 1;
    return { ...row, status: "New" as const, assignee: null, severity: anomalySeverity(row.impact, totalSpend), ageDays: Math.max(0, HISTORY_DAYS - 1 - index), detectedAt: dayAt(index).toISOString().slice(0, 10) };
  });
  return { items, totalSpend, thresholds: { ...SEVERITY_THRESHOLDS } };
}

/** An anomaly counts as active while it is New or Investigating. */
export const isActiveAnomaly = (status: AnomalyStatus | undefined) => status === undefined || status === "New" || status === "Investigating";
export type AnomalyStatusMap = Record<string, AnomalyStatus | undefined>;
export const activeAnomalyCount = (ids: string[], statuses: AnomalyStatusMap) => ids.filter((id) => isActiveAnomaly(statuses[id])).length;

/** Overview KPI, banner and anomaly lists show only active anomalies. Returns the same object when nothing changed. */
export function projectDashboard(d: DashboardDto, statuses: AnomalyStatusMap): DashboardDto {
  const anomalies = d.kpis.anomalies.filter((a) => isActiveAnomaly(statuses[a.id]));
  if (anomalies.length === d.kpis.anomalies.length) return d;
  return { ...d, kpis: { ...d.kpis, anomalies }, overview: { ...d.overview, anomalies: { ...d.overview.anomalies, value: anomalies.length } } };
}

/** Notifications drop anomalies that are no longer active; counts follow. */
export function projectNotifications(d: NotificationsDto, statuses: AnomalyStatusMap): NotificationsDto {
  const items = d.items.filter((n) => n.type !== "anomaly" || isActiveAnomaly(statuses[n.sourceId]));
  if (items.length === d.items.length) return d;
  return { items, counts: { ...d.counts, anomaly: items.filter((n) => n.type === "anomaly").length } };
}

/** Fern score recomputed with the active anomaly count; every other input is untouched. */
export function projectFernScore(d: FernScoreDto, activeAnomalies: number): FernScoreDto {
  if (d.score === null || activeAnomalies === d.inputs.activeAnomalies) return d;
  return calculateFernScore({ ...d.inputs, activeAnomalies: Math.max(0, activeAnomalies) }, 1);
}

/** Reports that carry the Active anomalies total follow the same count; all money totals are untouched. */
export function projectReport(r: ReportDto, closed: number): ReportDto {
  const current = r.totals["activeAnomalies"];
  if (current === undefined || closed <= 0) return r;
  return { ...r, totals: { ...r.totals, activeAnomalies: Math.max(0, current - closed) } };
}
