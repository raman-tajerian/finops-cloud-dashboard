// Shared page sub-tabs: one tab bar for every page. The active tab lives in the
// URL as ?tab=<id> (root search schema), so it survives reloads and is shareable,
// and function-form search updates keep the global filters and currency intact.
import { t } from "@/lib/i18n";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { MOTION } from "@/lib/motion";

export interface PageTab { id: string; label: string }

/** Tab registry: single source for the tab bars, deep links and the command palette. */
export const PAGE_TABS = {
  '/model-insights': { get label() { return t("common.modelInsights"); }, tabs: [{ id: 'detection', get label() { return t("pageTabs.detection"); } }, { id: 'forecast', get label() { return t("common.forecast"); } }, { id: 'models', get label() { return t("pageTabs.models"); } }, { id: 'pipeline', get label() { return t("pageTabs.pipeline"); } }] },
  "/commitments": { get label() { return t("common.commitments"); }, tabs: [{ id: "coverage", get label() { return t("pageTabs.coverage"); } }, { id: "commitments", get label() { return t("common.commitments"); } }, { id: "recommendations", get label() { return t("common.recommendations"); } }] },
  "/teams": { get label() { return t("common.teams"); }, tabs: [{ id: "overview", get label() { return t("common.overview"); } }, { id: "resources", get label() { return t("common.resources"); } }, { id: "budgets", get label() { return t("common.budgets"); } }] },
  "/notifications": { get label() { return t("common.notifications"); }, tabs: [{ id: "all", get label() { return t("pageTabs.all"); } }, { id: "unread", get label() { return t("common.unread"); } }, { id: "read", get label() { return t("common.read"); } }] },
  "/": { get label() { return t("common.overview"); }, tabs: [
    { id: "summary", get label() { return t("pageTabs.summary"); } },
    { id: "unit-economics", get label() { return t("common.unitEconomics"); } },
    { id: "infrastructure", get label() { return t("pageTabs.infrastructure"); } },
    { id: "carbon", get label() { return t("pageTabs.carbon"); } },
  ] },
  "/cost-explorer": { get label() { return t("common.costExplorer"); }, tabs: [
    { id: "explore", get label() { return t("common.explore"); } },
    { id: "compare", get label() { return t("common.comparePeriods"); } },
    { id: "unit-economics", get label() { return t("common.unitEconomics"); } },
    { id: "saved-views", get label() { return t("common.savedViews"); } },
  ] },
  "/resources": { get label() { return t("common.resources"); }, tabs: [
    { id: "list", get label() { return t("pageTabs.list"); } },
    { id: "map", get label() { return t("pageTabs.map"); } },
    { id: "idle", get label() { return t("pageTabs.idleAndWaste"); } },
  ] },
  "/recommendations": { get label() { return t("common.recommendations"); }, tabs: [
    { id: "open", get label() { return t("common.open"); } },
    { id: "in-progress", get label() { return t("common.inProgress"); } },
    { id: "done", get label() { return t("pageTabs.doneAndIgnored"); } },
    { id: "tracker", get label() { return t("common.savingsTracker"); } },
  ] },
  "/kubernetes": { label: "Kubernetes", tabs: [
    { id: "clusters", get label() { return t("common.clusters"); } },
    { id: "namespaces", get label() { return t("common.namespaces"); } },
    { id: "pods", get label() { return t("common.pods"); } },
    { id: "live", get label() { return t("pageTabs.liveActivity"); } },
  ] },
  "/budgets": { get label() { return t("common.budgetsAlerts"); }, tabs: [
    { id: "budgets", get label() { return t("common.budgets"); } },
    { id: "alerts", get label() { return t("common.alertRules"); } },
    { id: "anomalies", get label() { return t("common.anomalies"); } },
    { id: "forecast", get label() { return t("pageTabs.forecastAndSimulator"); } },
  ] },
  "/sustainability": { get label() { return t("common.sustainability"); }, tabs: [
    { id: "overview", get label() { return t("common.overview"); } },
    { id: "regions", get label() { return t("pageTabs.regions"); } },
    { id: "greener", get label() { return t("pageTabs.greenerRegions"); } },
    { id: "how", get label() { return t("common.howItIsCalculated"); } },
  ] },
  "/security": { get label() { return t("common.securityCompliance"); }, tabs: [
    { id: "score", get label() { return t("pageTabs.score"); } },
    { id: "findings", get label() { return t("common.findings"); } },
    { id: "compliance", get label() { return t("pageTabs.compliance"); } },
  ] },
  "/reports": { get label() { return t("common.reports"); }, tabs: [
    { id: "generate", get label() { return t("common.generate"); } },
    { id: "templates", get label() { return t("common.templates"); } },
    { id: "history", get label() { return t("pageTabs.history"); } },
    { id: "schedules", get label() { return t("pageTabs.schedules"); } },
  ] },
  "/integrations": { get label() { return t("common.integrations"); }, tabs: [
    { id: "connected", get label() { return t("pageTabs.connected"); } },
    { id: "available", get label() { return t("pageTabs.available"); } },
    { id: "sync-history", get label() { return t("common.syncHistory"); } },
  ] },
  "/settings": { get label() { return t("common.settings"); }, tabs: [
    { id: "profile", get label() { return t("common.profile"); } },
    { id: "workspace", get label() { return t("pageTabs.workspace"); } },
    { id: "members", get label() { return t("pageTabs.teamMembers"); } },
    { id: "allocation", get label() { return t("common.costAllocation"); } },
    { id: "notifications", get label() { return t("common.notifications"); } },
    { id: "keys", get label() { return t("pageTabs.apiKeys"); } },
    { id: "appearance", get label() { return t("pageTabs.appearance"); } },
    { id: "audit", get label() { return t("common.auditLog"); } },
  ] },
} satisfies Record<string, { label: string; tabs: PageTab[] }>;

/** Resolves a raw ?tab= value to a valid tab id; invalid or missing falls back to the first tab. */
export function resolveTab(tabs: PageTab[], raw: string | undefined): string {
  return tabs.some((t) => t.id === raw) ? raw! : tabs[0]!.id;
}

/** URL-backed tab state for a page. Writes merge into the current search, keeping filters and currency. */
export function usePageTab(tabs: PageTab[]) {
  const raw = useSearch({ strict: false }) as { tab?: string };
  const navigate = useNavigate();
  const tab = resolveTab(tabs, raw.tab);
  const setTab = (id: string) =>
    navigate({ to: ".", search: (prev: Record<string, unknown>) => ({ ...prev, tab: id }), replace: true, resetScroll: false } as never);
  return { tab, setTab };
}

/** Horizontally scrollable tab bar with a sliding pill, full keyboard support and aria semantics. */
export function PageTabs({ tabs, value, onChange, ariaLabel }: { tabs: PageTab[]; value: string; onChange: (id: string) => void; ariaLabel: string }) {
  const layoutId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const active = resolveTab(tabs, value);

  useEffect(() => {
    listRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${active}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === active);
    const next =
      e.key === "ArrowRight" ? tabs[(i + 1) % tabs.length] :
      e.key === "ArrowLeft" ? tabs[(i - 1 + tabs.length) % tabs.length] :
      e.key === "Home" ? tabs[0] :
      e.key === "End" ? tabs[tabs.length - 1] : undefined;
    if (next) {
      e.preventDefault();
      onChange(next.id);
      listRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
    }
  };

  return (
    <div ref={listRef} role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown}
      className="-mx-1 flex gap-1 overflow-x-auto overscroll-x-contain px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((t) => {
        const selected = t.id === active;
        return (
          <button key={t.id} data-tab={t.id} role="tab" id={`tab-${t.id}`} aria-selected={selected} aria-controls={`tabpanel-${t.id}`}
            tabIndex={selected ? 0 : -1} onClick={() => onChange(t.id)}
            className={`relative min-h-10 shrink-0 rounded-full px-4 text-sm transition-colors ${selected ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            {selected && (
              <motion.span layoutId={layoutId} aria-hidden
                className="absolute inset-0 rounded-full border border-border bg-card shadow-sm"
                transition={{ type: "spring", ...MOTION.spring }} />
            )}
            <span className="relative z-10">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Tab panel: crossfades with a 6px rise when the active tab changes. */
export function TabContent({ tab, children }: { tab: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  if (reduce) return <div role="tabpanel" id={`tabpanel-${tab}`} aria-labelledby={`tab-${tab}`}>{children}</div>;
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div key={tab} role="tabpanel" id={`tabpanel-${tab}`} aria-labelledby={`tab-${tab}`}
        initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: MOTION.duration.fast } }}
        transition={{ duration: MOTION.duration.base, ease: MOTION.ease }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
