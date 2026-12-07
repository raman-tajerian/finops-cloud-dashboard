import { t } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { NotificationsWorkspace } from "@/components/finops/Notifications";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [{ title: "Notifications · Fern" }, { name: "description", content: "Fern — Anomalies, budgets, security and savings updates." }, { property: "og:title", content: "Notifications · Fern" }, { property: "og:description", content: "Fern — Anomalies, budgets, security and savings updates." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: WorkspacePage,
});
function WorkspacePage() {
  const tabs = PAGE_TABS["/notifications"].tabs;
  const { tab, setTab } = usePageTab(tabs);
  return <><PageHeader title={t("common.notifications")} description={t("routes.notifications.anomaliesBudgetsSecurityAndSavin")} /><GlobalFilters /><PageTabs tabs={tabs} value={tab} onChange={setTab} ariaLabel={t("routes.notifications.notificationsSections")} /><TabContent tab={tab}><CardBoundary label={t("common.notifications")}><NotificationsWorkspace tab={tab} /></CardBoundary></TabContent></>;
}
