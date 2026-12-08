import { pageHead } from "@/lib/i18n/head";
import { t } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { FjordLogo } from "@/components/brand";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { ReportsWorkspace } from "@/components/finops/Reports";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

const TABS = PAGE_TABS["/reports"].tabs;

export const Route = createFileRoute("/reports")({
  head: ({ match }) => pageHead(match.search, "common.reports", "head.reports.description", "summary"),
  component: ReportsPage,
});

function ReportsPage() {
  const { tab, setTab } = usePageTab(TABS);
  return (
    <>
      <FjordLogo size={32} />
      <PageHeader title={t("common.reports")} description={t("routes.reports.generateDownloadAndScheduleCost")} />
      <PageTabs tabs={TABS} value={tab} onChange={setTab} ariaLabel={t("routes.reports.reportsSections")} />
      <TabContent tab={tab}>
        <CardBoundary label={t("common.reports")}><ReportsWorkspace tab={tab} onTab={setTab} /></CardBoundary>
      </TabContent>
    </>
  );
}
