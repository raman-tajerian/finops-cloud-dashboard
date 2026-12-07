import { t } from "@/lib/i18n";
import { createFileRoute, stripSearchParams, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { ANOMALY_SEARCH_DEFAULTS, AnomalyInvestigation, type AnomalySearch } from "@/components/finops/AnomalyWorkflow";
import { BudgetsAlertsWorkspace } from "@/components/finops/BudgetsAlerts";
import { BudgetForecast, WhatIfSimulator } from "@/components/finops/Operations";
import { AnomalyAnalyst } from "@/components/finops/AnomalyAnalyst";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { DataGate } from "@/lib/queries";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

// Anomaly table state lives in the URL; values are validated in the view, not here.
const schema = z.object({
  astatus: fallback(z.string(), "All").default("All"),
  asev: fallback(z.string(), "All").default("All"),
  aowner: fallback(z.string(), "All").default("All"),
  aprov: fallback(z.string(), "All").default("All"),
  aq: fallback(z.string(), "").default(""),
  asort: fallback(z.string(), "impact-desc").default("impact-desc"),
  anomaly: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/budgets")({
  validateSearch: (search: Partial<z.infer<typeof schema>> & SearchSchemaInput) => schema.parse(search),
  search: { middlewares: [stripSearchParams(ANOMALY_SEARCH_DEFAULTS)] },
  head: () => ({
    meta: [
      { title: "Budgets & Alerts · Fern" },
      { name: "description", content: "Budgets, alert rules, anomalies and spend forecasts." },
      { property: "og:title", content: "Budgets & Alerts · Fern" },
      { property: "og:description", content: "Budgets, alert rules, anomalies and spend forecasts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BudgetsPage,
});

const TABS = PAGE_TABS["/budgets"].tabs;

function BudgetsPage() {
  const { tab, setTab } = usePageTab(TABS);
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/budgets" });
  const setSearch = (p: Partial<AnomalySearch>) => navigate({ search: (prev) => ({ ...prev, ...p }), replace: true, resetScroll: false });
  return (
    <>
      <PageHeader title={t("common.budgetsAlerts")} description={t("routes.budgets.budgetsAlertRulesAndAnomaly")} />
      <GlobalFilters />
      <PageTabs tabs={TABS} value={tab} onChange={setTab} ariaLabel={t("routes.budgets.budgetsAndAlertsSections")} />
      <TabContent tab={tab}>
        {tab === "forecast" ? (
          <div className="grid gap-6">
            <CardBoundary label={t("common.budgetForecast")}><BudgetForecast /></CardBoundary>
            <CardBoundary label={t("common.scenarioSimulator")}><WhatIfSimulator /></CardBoundary>
          </div>
        ) : tab === "anomalies" ? (
          <div className="grid gap-6">
            <CardBoundary label={t("common.anomalies")}><AnomalyInvestigation search={search} setSearch={setSearch} /></CardBoundary>
            <DataGate h="h-24"><AnomalyAnalyst /></DataGate>
          </div>
        ) : (
          <BudgetsAlertsWorkspace tab={tab} />
        )}
      </TabContent>
    </>
  );
}
