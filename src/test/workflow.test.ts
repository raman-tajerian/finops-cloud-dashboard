import { beforeEach, describe, expect, it } from "vitest";
import { masterResources } from "@/data/resources";
import { buildDashboard } from "@/data/aggregate";
import { buildAlerts } from "@/data/budgets";
import { buildFernScore, calculateFernScore } from "@/data/insights";
import { buildNotifications } from "@/data/workspaces";
import { buildReport } from "@/data/reports";
import { anomalySeverity, buildAnomalies, isActiveAnomaly, projectDashboard, projectFernScore, projectNotifications, projectReport } from "@/data/anomalies";
import { AUDIT_ACTION_LABEL, DEMO_ACTOR, buildAuditLog } from "@/data/audit";
import { DEMO_TODAY } from "@/data/resources";
import { defaultFilters, type Filters } from "@/lib/filters";
import { navigationCounts } from "@/lib/findability";
import { DEMO_ROLES, PERMISSION_ACTIONS, can, deniedMessage, roleAllows, type PermissionAction } from "@/lib/permissions";
import { getSession, setSession, type SessionBudget } from "@/lib/session-store";
import {
  AUDIT_COLUMNS, anomalyTimeline, assignAnomaly, auditCsv, auditRows, bulkAnomalyStatus, changeMemberRole, commentAnomaly, createBudget, deleteBudget,
  filterAudit, mergeAudit, recordReportGenerated, resetWorkflowSession, setAnomalyStatus, setDemoRole, setRecommendationStatus, statusMap, workflowOf,
} from "@/lib/workflow";
import type { AnomalyStatus, DemoRole } from "@/types/workflow";

const FILTERS: Filters[] = [
  defaultFilters,
  { ...defaultFilters, range: "7d" },
  { ...defaultFilters, providers: ["AWS"] },
  { ...defaultFilters, providers: ["Azure"], env: "Production" },
  { ...defaultFilters, team: "Media", range: "q3" },
];
/** Staging + FinOps has no resources in the seeded dataset. */
const EMPTY: Filters = { ...defaultFilters, env: "Staging", team: "FinOps", providers: ["GCP"] };
const statuses = () => statusMap(getSession().anomalies);
const budget: SessionBudget = { id: "b-test", name: "Test budget", scope: "Team:Data", amount: 1000, period: "monthly", thresholds: [80], channels: ["Email"], demo: true };

beforeEach(() => resetWorkflowSession());

describe("active anomalies", () => {
  it("equals the existing number in the default state for every filter", () => {
    for (const f of FILTERS) {
      const d = buildDashboard(masterResources, f), list = buildAnomalies(masterResources, f);
      expect(list.items.filter((a) => isActiveAnomaly(a.status)).length).toBe(d.overview.anomalies.value);
      expect(list.items.map((a) => a.id)).toEqual(buildAlerts(masterResources, f).anomalies.map((a) => a.id));
      expect(list.items.every((a) => a.status === "New" && a.assignee === null)).toBe(true);
      expect(projectDashboard(d, statuses())).toBe(d);
      const n = buildNotifications(masterResources, f), fern = buildFernScore(masterResources, f);
      expect(projectNotifications(n, statuses())).toBe(n);
      expect(projectFernScore(fern, fern.inputs.activeAnomalies)).toBe(fern);
    }
  });

  it("counts New plus Investigating and moves Overview, Budgets, Notifications, Fern score and reports together", () => {
    const f = defaultFilters, list = buildAnomalies(masterResources, f), d = buildDashboard(masterResources, f);
    const before = d.overview.anomalies.value;
    expect(before).toBeGreaterThanOrEqual(2);
    const [first, second] = list.items as [typeof list.items[number], typeof list.items[number]];
    const cases: [AnomalyStatus, number][] = [["Investigating", before], ["Resolved", before - 1], ["False positive", before - 1], ["New", before]];
    for (const [status, expected] of cases) {
      setAnomalyStatus(first, status);
      const map = statuses();
      const overview = projectDashboard(d, map);
      const budgets = list.items.filter((a) => isActiveAnomaly(map[a.id])).length;
      const notifications = projectNotifications(buildNotifications(masterResources, f), map);
      const fern = projectFernScore(buildFernScore(masterResources, f), budgets);
      expect(overview.overview.anomalies.value).toBe(expected);
      expect(overview.kpis.anomalies).toHaveLength(expected);
      expect(budgets).toBe(expected);
      expect(notifications.counts.anomaly).toBe(expected);
      expect(notifications.items.filter((n) => n.type === "anomaly")).toHaveLength(expected);
      expect(fern.inputs.activeAnomalies).toBe(expected);
      expect(fern.subScores.anomaly).toBe(Math.max(0, 100 - 25 * expected));
      expect(navigationCounts(overview, undefined)["/budgets"]).toBe(expected);
      const report = projectReport(buildReport(masterResources, f, "executive"), before - expected);
      expect(report.totals["activeAnomalies"]).toBe(expected);
      expect(report.totals["totalSpend"]).toBe(buildReport(masterResources, f, "executive").totals["totalSpend"]);
      // Existing totals never move.
      expect(overview.overview.totalSpend).toBe(d.overview.totalSpend);
    }
    setAnomalyStatus(first, "Resolved"); setAnomalyStatus(second, "False positive");
    const overview = projectDashboard(d, statuses());
    expect(overview.overview.anomalies.value).toBe(before - 2);
    // The Overview banner uses the first active anomaly.
    expect(overview.kpis.anomalies[0]?.id).toBe(d.kpis.anomalies[2]?.id);
  });

  it("recomputes only the anomaly sub-score and stays clamped", () => {
    const fern = buildFernScore(masterResources, defaultFilters);
    const zero = projectFernScore(fern, 0);
    expect(zero.subScores.anomaly).toBe(100);
    expect(zero.subScores.waste).toBe(fern.subScores.waste);
    expect(zero.subScores.security).toBe(fern.subScores.security);
    expect(zero.subScores.budget).toBe(fern.subScores.budget);
    expect(zero.score).toBe(calculateFernScore({ ...fern.inputs, activeAnomalies: 0 }, 1).score);
    expect(projectFernScore(fern, -3).inputs.activeAnomalies).toBe(0);
    const empty = buildFernScore(masterResources, EMPTY);
    expect(empty.score).toBeNull();
    expect(projectFernScore(empty, 0)).toBe(empty);
  });
});

describe("severity", () => {
  it("is High at 5%, Medium at 1%, otherwise Low", () => {
    expect(anomalySeverity(5_000, 100_000)).toBe("High");
    expect(anomalySeverity(4_999.99, 100_000)).toBe("Medium");
    expect(anomalySeverity(1_000, 100_000)).toBe("Medium");
    expect(anomalySeverity(999.99, 100_000)).toBe("Low");
    expect(anomalySeverity(250_000, 100_000)).toBe("High");
    expect(anomalySeverity(0.05 * 73_211.37, 73_211.37)).toBe("High");
  });
  it("is safe for zero-resource filters and bad input", () => {
    for (const [impact, total] of [[0, 0], [100, 0], [100, -5], [Number.NaN, 100], [100, Number.NaN], [Number.POSITIVE_INFINITY, 100], [-0, 100], [-50, 100]] as const) expect(anomalySeverity(impact, total)).toBe("Low");
    const d = buildAnomalies(masterResources, EMPTY);
    expect(d.items).toEqual([]);
    expect(d.totalSpend).toBe(0);
    expect(Object.is(d.totalSpend, -0)).toBe(false);
  });
  it("derives every listed severity and age from the filtered totals", () => {
    for (const f of FILTERS) {
      const d = buildAnomalies(masterResources, f);
      expect(d.totalSpend).toBe(buildDashboard(masterResources, f).overview.totalSpend.value);
      for (const a of d.items) {
        expect(a.severity).toBe(anomalySeverity(a.impact, d.totalSpend));
        expect(Number.isInteger(a.ageDays) && a.ageDays >= 0).toBe(true);
        expect(new Date(`${a.detectedAt}T00:00:00Z`).getTime()).toBe(DEMO_TODAY.getTime() - a.ageDays * 86_400_000);
        expect(masterResources.some((r) => r.id === a.resourceId)).toBe(true);
      }
    }
  });
});

describe("audit log", () => {
  const anomaly = { id: "an-test", title: "AWS S3 · test" };
  it("writes exactly one event with the right action and target for every workflow action", () => {
    const steps: [() => boolean, string, string][] = [
      [() => setAnomalyStatus(anomaly, "Investigating"), "anomaly.status", anomaly.title],
      [() => assignAnomaly(anomaly, { id: "m2", name: "Sara Lind" }), "anomaly.assign", anomaly.title],
      [() => commentAnomaly(anomaly, "  Looking into egress.  "), "anomaly.comment", anomaly.title],
      [() => createBudget(budget), "budget.create", "Test budget"],
      [() => deleteBudget(budget.id), "budget.delete", "Test budget"],
      [() => setRecommendationStatus({ id: "rec-1", title: "Right-size it" }, "In progress"), "recommendation.status", "Right-size it"],
      [() => recordReportGenerated("Executive summary", "CSV", "mtd"), "report.generate", "Executive summary"],
      [() => setDemoRole("Editor"), "role.change", "Demo role"],
    ];
    steps.forEach(([run, action, target], i) => {
      expect(run()).toBe(true);
      const audit = getSession().audit;
      expect(audit).toHaveLength(i + 1);
      expect(audit[0]).toMatchObject({ action, target, actor: DEMO_ACTOR, demoHistory: false });
    });
    expect(new Set(getSession().audit.map((e) => e.id)).size).toBe(steps.length);
    expect(getSession().anomalies[anomaly.id]).toMatchObject({ status: "Investigating", assignee: "m2" });
    expect(getSession().anomalies[anomaly.id]?.comments[0]?.text).toBe("Looking into egress.");
  });
  it("records member role changes and ignores no-op changes", () => {
    const members = [{ id: "m4", name: "Mia Holm", email: "mia@fjordlabs.example", role: "Editor" as const, lastActive: "2026-10-02" }];
    expect(changeMemberRole({ name: "Mia Holm", role: "Viewer" }, "Editor", members)).toBe(true);
    expect(getSession().audit[0]).toMatchObject({ action: "role.change", target: "Mia Holm", details: "Viewer → Editor" });
    expect(setAnomalyStatus(anomaly, "New")).toBe(false);
    expect(assignAnomaly(anomaly, null)).toBe(false);
    expect(commentAnomaly(anomaly, "   ")).toBe(false);
    expect(setDemoRole("Admin")).toBe(false);
    expect(getSession().audit).toHaveLength(1);
  });
  it("starts with 8 to 12 seeded demo events before the demo date", () => {
    const { events } = buildAuditLog();
    expect(events.length).toBeGreaterThanOrEqual(8);
    expect(events.length).toBeLessThanOrEqual(12);
    expect(buildAuditLog()).toEqual({ events });
    for (const e of events) { expect(e.demoHistory).toBe(true); expect(new Date(e.at).getTime()).toBeLessThan(DEMO_TODAY.getTime() + 86_400_000); expect(AUDIT_ACTION_LABEL[e.action]).toBeTruthy(); }
    expect([...events].sort((a, b) => b.at.localeCompare(a.at))).toEqual(events);
  });
  it("exports the same rows as the table, newest first, with filters applied", () => {
    setAnomalyStatus(anomaly, "Resolved"); commentAnomaly(anomaly, 'He said "done", then =SUM(A1)');
    const all = mergeAudit(buildAuditLog().events, getSession().audit);
    expect(all[0]?.action).toBe("anomaly.comment");
    expect([...all].sort((a, b) => b.at.localeCompare(a.at))).toEqual(all);
    const label = (a: keyof typeof AUDIT_ACTION_LABEL) => AUDIT_ACTION_LABEL[a];
    for (const filter of [{ action: "All", actor: "All", q: "" }, { action: "anomaly.status", actor: "All", q: "" }, { action: "All", actor: "Sara Lind", q: "" }, { action: "All", actor: "All", q: "resolved" }]) {
      const rows = auditRows(filterAudit(all, filter), label);
      const lines = auditCsv(rows).split("\r\n");
      expect(lines[0]).toBe(AUDIT_COLUMNS.map((c) => `"${c}"`).join(","));
      expect(lines.slice(1)).toHaveLength(rows.length);
      const parsed = lines.slice(1).map((l) => l.slice(1, -1).split('","').map((v) => v.replaceAll('""', '"')));
      expect(parsed).toEqual(rows.map((r) => r.map((v) => (/^[=+\-@]/.test(v) ? `'${v}` : v))));
    }
    expect(filterAudit(all, { action: "anomaly.status", actor: "All", q: "" }).every((e) => e.action === "anomaly.status")).toBe(true);
    expect(filterAudit(all, { action: "All", actor: DEMO_ACTOR, q: "zzz-no-match" })).toEqual([]);
  });
});

describe("timeline", () => {
  it("is chronological: detection, then status changes, assignments and comments in order", () => {
    const a = buildAnomalies(masterResources, defaultFilters).items[0]!;
    setAnomalyStatus(a, "Investigating"); assignAnomaly(a, { id: "m3", name: "Omar Haddad" }); commentAnomaly(a, "First note"); setAnomalyStatus(a, "Resolved"); commentAnomaly(a, "Second note");
    const w = workflowOf(getSession(), a.id), timeline = anomalyTimeline(a, w);
    expect(timeline.map((e) => e.kind)).toEqual(["detection", "status", "assignment", "comment", "status", "comment"]);
    expect(timeline.map((e) => e.at)).toEqual([...timeline.map((e) => e.at)].sort());
    expect(new Set(timeline.map((e) => e.at)).size).toBe(timeline.length);
    expect(w.comments.map((c) => c.text)).toEqual(["Second note", "First note"]);
    expect(anomalyTimeline(a, { status: "New", assignee: null, comments: [], timeline: [] })).toHaveLength(1);
  });
});

describe("demo roles", () => {
  const editorOnly: PermissionAction[] = ["anomaly.status", "anomaly.assign", "anomaly.comment", "budget.create", "budget.delete", "recommendation.status", "finding.status", "alerts.manage", "integrations.manage", "report.schedule", "settings.change", "model.promote"];
  const adminOnly: PermissionAction[] = ["members.manage", "apikeys.manage", "role.change"];
  const open: PermissionAction[] = ["read", "export", "report.generate", "preferences.change"];
  it("returns the expected result for each role and action", () => {
    expect([...editorOnly, ...adminOnly, ...open].sort()).toEqual([...PERMISSION_ACTIONS].sort());
    for (const a of open) for (const r of DEMO_ROLES) expect(roleAllows(r, a)).toBe(true);
    for (const a of editorOnly) { expect(roleAllows("Viewer", a)).toBe(false); expect(roleAllows("Editor", a)).toBe(true); expect(roleAllows("Admin", a)).toBe(true); expect(deniedMessage(a)).toBe("Requires Editor role"); }
    for (const a of adminOnly) { expect(roleAllows("Viewer", a)).toBe(false); expect(roleAllows("Editor", a)).toBe(false); expect(roleAllows("Admin", a)).toBe(true); expect(deniedMessage(a)).toBe("Requires Admin role"); }
    for (const r of DEMO_ROLES) { setSession((s) => ({ ...s, role: r })); for (const a of PERMISSION_ACTIONS) expect(can(a)).toBe(roleAllows(r, a)); }
  });
  it("blocks Viewer actions in code even when called directly", () => {
    createBudget(budget);
    setDemoRole("Viewer");
    const before = getSession(), a = { id: "an-test", title: "AWS S3 · test" };
    expect(setAnomalyStatus(a, "Resolved")).toBe(false);
    expect(assignAnomaly(a, { id: "m2", name: "Sara Lind" })).toBe(false);
    expect(commentAnomaly(a, "nope")).toBe(false);
    expect(bulkAnomalyStatus([a, { id: "an-2", title: "x" }], "Resolved")).toBe(0);
    expect(createBudget({ ...budget, id: "b-2" })).toBe(false);
    expect(deleteBudget(budget.id)).toBe(false);
    expect(setRecommendationStatus({ id: "rec-1", title: "t" }, "Done")).toBe(false);
    expect(changeMemberRole({ name: "Mia Holm", role: "Viewer" }, "Admin", [])).toBe(false);
    expect(getSession()).toBe(before);
    // Exports stay available to Viewers, and the demo switcher can always leave the role.
    expect(recordReportGenerated("Executive summary", "CSV", "mtd")).toBe(true);
    expect(setDemoRole("Editor")).toBe(true);
    expect(getSession().audit[0]).toMatchObject({ action: "role.change", details: "Viewer → Editor" });
  });
  it("lets Editors work but not manage member roles", () => {
    setDemoRole("Editor");
    const role: DemoRole = getSession().role;
    expect(role).toBe("Editor");
    expect(setAnomalyStatus({ id: "an-test", title: "t" }, "Investigating")).toBe(true);
    const before = getSession();
    expect(changeMemberRole({ name: "Mia Holm", role: "Viewer" }, "Admin", [])).toBe(false);
    expect(getSession()).toBe(before);
  });
});
