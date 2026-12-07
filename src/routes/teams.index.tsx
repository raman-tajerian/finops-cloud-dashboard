import { t } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { TeamsWorkspace } from "@/components/finops/Teams";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

export const Route = createFileRoute("/teams/")({
  head: () => ({ meta: [{ title: "Teams · Fern" }, { name: "description", content: "Fern — Team showback and ownership." }, { property: "og:title", content: "Teams · Fern" }, { property: "og:description", content: "Fern — Team showback and ownership." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: WorkspacePage,
});
function WorkspacePage() {
  const tabs = PAGE_TABS["/teams"].tabs;
  const { tab, setTab } = usePageTab(tabs);
  return <><PageHeader title={t("common.teams")} description={t("routes.teamsIndex.teamShowbackAndOwnership")} /><GlobalFilters /><PageTabs tabs={tabs} value={tab} onChange={setTab} ariaLabel={t("routes.teamsIndex.teamsSections")} /><TabContent tab={tab}><CardBoundary label={t("common.teams")}><TeamsWorkspace tab={tab} /></CardBoundary></TabContent></>;
}
