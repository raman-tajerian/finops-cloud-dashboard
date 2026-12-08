import { teamHead } from "@/lib/i18n/head";
import { t } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { TeamsWorkspace } from "@/components/finops/Teams";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/teams/$teamId")({
  head: ({ match, params }) => teamHead(match.search, params.teamId),
  component: TeamPage,
});
function TeamPage() {
  const { teamId } = Route.useParams();
  const { tab, setTab } = usePageTab(PAGE_TABS["/teams"].tabs);
  const title = teamId.charAt(0).toUpperCase() + teamId.slice(1);
  return <><PageHeader title={t("head.team.title", { team: title })} description={t("routes.teamsTeamId.costOwnershipResourcesAndBudgets")} actions={<Button asChild variant="secondary"><Link to="/teams" search={(p) => ({ ...p, tab: "overview" })}>{t("common.allTeams")}</Link></Button>} /><GlobalFilters /><PageTabs tabs={PAGE_TABS["/teams"].tabs} value={tab} onChange={setTab} ariaLabel={t("routes.teamsTeamId.teamSections")} /><TabContent tab={tab}><CardBoundary label={t("common.teamShowback")}><TeamsWorkspace tab={tab} teamId={teamId} /></CardBoundary></TabContent></>;
}
