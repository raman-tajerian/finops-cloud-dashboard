import { t } from "@/lib/i18n";
import { createFileRoute, stripSearchParams, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { RecommendationsWorkspace, type RecSearch } from "@/components/finops/Recommendations";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

const TABS = PAGE_TABS["/recommendations"].tabs;

const defaults: RecSearch = { cat: "All", effort: "All", risk: "All", status: "All", sort: "savings-desc" };
const schema = z.object({
  cat: fallback(z.string(), "All").default("All"),
  effort: fallback(z.string(), "All").default("All"),
  risk: fallback(z.string(), "All").default("All"),
  status: fallback(z.string(), "All").default("All"),
  sort: fallback(z.string(), "savings-desc").default("savings-desc"),
});

export const Route = createFileRoute("/recommendations")({
  validateSearch: (search: Partial<z.infer<typeof schema>> & SearchSchemaInput) => schema.parse(search),
  search: { middlewares: [stripSearchParams(defaults)] },
  head: () => ({
    meta: [
      { title: "Recommendations · Fern" },
      { name: "description", content: "Fern — Multi-cloud cost and sustainability dashboard. Savings actions ranked by impact." },
      { property: "og:title", content: "Recommendations · Fern" },
      { property: "og:description", content: "Fern — Multi-cloud cost and sustainability dashboard. Savings actions ranked by impact." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RecommendationsPage,
});

function RecommendationsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/recommendations" });
  const setSearch = (p: Partial<RecSearch>) => navigate({ search: (prev) => ({ ...prev, ...p }), replace: true, resetScroll: false });
  const { tab, setTab } = usePageTab(TABS);
  return (
    <>
      <PageHeader title={t("common.recommendations")} description={t("common.savingsActionsRankedByImpact")} />
      <GlobalFilters />
      <PageTabs tabs={TABS} value={tab} onChange={setTab} ariaLabel={t("routes.recommendations.recommendationsSections")} />
      <TabContent tab={tab}>
        <CardBoundary label={t("common.recommendations")}><RecommendationsWorkspace search={search} setSearch={setSearch} tab={tab} /></CardBoundary>
      </TabContent>
    </>
  );
}
