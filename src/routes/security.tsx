import { pageHead } from "@/lib/i18n/head";
import { t } from "@/lib/i18n";
import { createFileRoute, stripSearchParams, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { SecurityWorkspace, type SecSearch } from "@/components/finops/Security";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

const TABS = PAGE_TABS["/security"].tabs;

const defaults: SecSearch = { sev: "All", fstatus: "All", prov: "All", rule: "All", q: "", sort: "sev-asc", finding: "" };
const schema = z.object({
  sev: fallback(z.string(), "All").default("All"),
  fstatus: fallback(z.string(), "All").default("All"),
  prov: fallback(z.string(), "All").default("All"),
  rule: fallback(z.string(), "All").default("All"),
  q: fallback(z.string(), "").default(""),
  sort: fallback(z.string(), "sev-asc").default("sev-asc"),
  finding: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/security")({
  validateSearch: (search: Partial<z.infer<typeof schema>> & SearchSchemaInput) => schema.parse(search),
  search: { middlewares: [stripSearchParams(defaults)] },
  head: ({ match }) => pageHead(match.search, "common.securityCompliance", "head.security.description", "summary"),
  component: SecurityPage,
});

function SecurityPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/security" });
  const setSearch = (p: Partial<SecSearch>) => navigate({ search: (prev) => ({ ...prev, ...p }), replace: true, resetScroll: false });
  const { tab, setTab } = usePageTab(TABS);
  return (
    <>
      <PageHeader title={t("common.securityCompliance")} description={t("routes.security.findingsAndCompliancePostureAcro")} />
      <GlobalFilters />
      <PageTabs tabs={TABS} value={tab} onChange={setTab} ariaLabel={t("routes.security.securitySections")} />
      <TabContent tab={tab}>
        <CardBoundary label={t("common.security")}><SecurityWorkspace search={search} setSearch={setSearch} tab={tab} /></CardBoundary>
      </TabContent>
    </>
  );
}
