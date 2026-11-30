// Session-only demo state (recommendation statuses, budgets, alert rules). Nothing is persisted or sent anywhere.
import { useSyncExternalStore } from "react";

export type RecStatus = "Open" | "In progress" | "Done" | "Ignored" | "Snoozed";
export interface RecState { status: RecStatus; team?: string; reason?: string; snoozedUntil?: string }
export interface SessionBudget { id: string; name: string; scope: string; amount: number; period: "monthly" | "quarterly"; thresholds: number[]; channels: string[]; demo: boolean }
export interface AlertRule { id: string; name: string; condition: string; channel: string; enabled: boolean }
export type { AnomalyStatus } from "@/types/workflow";
import type { AnomalyStatus, AuditEventDto, DemoRole } from "@/types/workflow";
export interface AnomalyComment { id: string; author: string; at: string; text: string }
export interface AnomalyTimelineEntry { id: string; at: string; kind: "status" | "assignment" | "comment"; actor: string; text: string }
/** Session workflow state for one anomaly; absent means the default (New, unassigned). */
export interface AnomalyWorkflow { status: AnomalyStatus; assignee: string | null; comments: AnomalyComment[]; timeline: AnomalyTimelineEntry[] }
export type FindingSessionStatus = "Open" | "In progress" | "Resolved" | "Accepted risk";
export interface FindingState { status: FindingSessionStatus; reason?: string }

export interface PastReport { id: string; template: string; title: string; format: string; range: string; created: string; content: string }
export interface ScheduleRow { id: string; template: string; cadence: "weekly" | "monthly"; recipients: string[]; format: string; enabled: boolean }
export interface DemoSettings { profile?: { name: string; email: string; title: string }; workspace?: { name: string; currency: string; timezone: string }; members?: import("@/types/finops").MemberDto[]; mappings?: import("@/types/finops").TagMappingDto[]; keys?: import("@/types/finops").ApiKeyDto[]; notify: Record<string, boolean>; density: "compact" | "comfortable"; reduceMotion: boolean; theme?: "light" | "dark" }
export interface NavTarget { to: string; tab?: string; label: string }
export interface NavigationSession { pinned: NavTarget[]; recent: NavTarget[]; searches: string[]; collapsed: Record<string, boolean> }
export const emptyNavigation = (): NavigationSession => ({ pinned: [], recent: [], searches: [], collapsed: {} });
export const targetKey = (t: NavTarget) => `${t.to}:${t.tab ?? ""}`;
export function togglePin(n: NavigationSession, target: NavTarget): NavigationSession {
  return { ...n, pinned: n.pinned.some((p) => targetKey(p) === targetKey(target)) ? n.pinned.filter((p) => targetKey(p) !== targetKey(target)) : [...n.pinned, target] };
}
export function recordVisit(n: NavigationSession, target: NavTarget): NavigationSession {
  return { ...n, recent: [target, ...n.recent.filter((p) => p.to !== target.to)].slice(0, 4) };
}
export function recordSearch(n: NavigationSession, search: string): NavigationSession {
  const text = search.trim();
  return text ? { ...n, searches: [text, ...n.searches.filter((s) => s !== text)].slice(0, 5) } : n;
}
export interface State { model: import('@/types/ml').ModelSession; notificationReads: Record<string, boolean>; navigation: NavigationSession; reports: PastReport[]; schedules: ScheduleRow[]; integrations: Record<string, "Connected" | "Not connected">; settings: DemoSettings; recs: Record<string, RecState>; budgets: SessionBudget[]; rules: AlertRule[]; anomalies: Record<string, AnomalyWorkflow>; audit: AuditEventDto[]; role: DemoRole; seq: number; findings: Record<string, FindingState> }
let state: State = {
  model: { active: 'v3', previous: null },
  notificationReads: {},
  navigation: emptyNavigation(),
  reports: [], schedules: [], integrations: {}, settings: { notify: {}, density: "comfortable", reduceMotion: false, theme: "light" },
  findings: {},
  recs: {},
  budgets: [],
  rules: [
    { id: "rule-1", name: "Budget 80% reached", condition: "Forecast ≥ 80% of any budget", channel: "Slack", enabled: true },
    { id: "rule-2", name: "Budget exceeded", condition: "Forecast ≥ 100% of any budget", channel: "Email", enabled: true },
    { id: "rule-3", name: "Cost anomaly", condition: "3-day spend ≥ 50% above 14-day baseline", channel: "Teams", enabled: true },
    { id: "rule-4", name: "Idle resource found", condition: "Resource idle for 7 days", channel: "Email", enabled: false },
  ],
  anomalies: {},
  audit: [],
  role: "Admin",
  seq: 0,
};
const subs = new Set<() => void>();
export const getSession = (): State => state;
export function setSession(fn: (s: State) => State) { state = fn(state); subs.forEach((f) => f()); }
export function useSession<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => sel(state), () => sel(state));
}
export const recStatus = (recs: Record<string, RecState>, id: string): RecStatus => recs[id]?.status ?? "Open";
