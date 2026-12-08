import { pageHead } from "@/lib/i18n/head";
import { t } from "@/lib/i18n";
import { createFileRoute } from '@tanstack/react-router';
import { GlobalFilters } from '@/components/finops/GlobalFilters';
import { PageHeader } from '@/components/finops/States';
import { DemoModelBadge, ModelInsightsWorkspace } from '@/components/finops/ModelInsights';
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from '@/components/finops/PageTabs';
export const Route = createFileRoute('/model-insights')({
  head: ({ match }) => pageHead(match.search, "common.modelInsights", "head.modelinsights.description", "summary"),
  component: ModelPage,
});
function ModelPage() {
  const tabs = PAGE_TABS['/model-insights'].tabs, { tab, setTab } = usePageTab(tabs);
  return <><PageHeader title={t("common.modelInsights")} description={t("routes.modelInsights.dailyCostDetectionForecastingAnd")} actions={<DemoModelBadge />} /><GlobalFilters /><PageTabs tabs={tabs} value={tab} onChange={setTab} ariaLabel={t("routes.modelInsights.modelInsightsSections")} /><TabContent tab={tab}><ModelInsightsWorkspace tab={tab} /></TabContent></>;
}
