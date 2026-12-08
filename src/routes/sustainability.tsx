import { pageHead } from "@/lib/i18n/head";
import { t } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { SustainabilityDashboard } from "@/components/finops/Sustainability";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

const TABS = PAGE_TABS["/sustainability"].tabs;

export const Route = createFileRoute("/sustainability")({
  head: ({ match }) => pageHead(match.search, "common.sustainability", "head.sustainability.description", "summary"),
  component: SustainabilityPage,
});

function SustainabilityPage() {
  const { tab, setTab } = usePageTab(TABS);
  return (
    <>
      <PageHeader title={t("common.sustainability")} description={t("routes.sustainability.estimatedCarbonFootprintByRegion")} />
      <GlobalFilters />
      <PageTabs tabs={TABS} value={tab} onChange={setTab} ariaLabel={t("routes.sustainability.sustainabilitySections")} />
      <TabContent tab={tab}>
        <CardBoundary label={t("common.sustainability")}><SustainabilityDashboard tab={tab} /></CardBoundary>
      </TabContent>
    </>
  );
}
