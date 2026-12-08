import { pageHead } from "@/lib/i18n/head";
import { t } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { CardBoundary, PageHeader } from "@/components/finops/States";
import { SettingsWorkspace, SETTINGS_TABS } from "@/components/finops/Settings";

const schema = z.object({ tab: fallback(z.string(), "profile").default("profile"), dialog: fallback(z.string(), "").default("") });

export const Route = createFileRoute("/settings")({
  validateSearch: zodValidator(schema),
  head: ({ match }) => pageHead(match.search, "common.settings", "head.settings.description", "summary"),
  component: SettingsPage,
});

function SettingsPage() {
  const { tab, dialog } = Route.useSearch();
  const navigate = Route.useNavigate();
  const safeTab = SETTINGS_TABS.some(([v]) => v === tab) ? tab : "profile";
  return (
    <>
      <PageHeader title={t("common.settings")} description={t("common.workspaceTeamAndPreferences")} />
      <CardBoundary label={t("common.settings")}><SettingsWorkspace tab={safeTab} dialog={dialog}
        onTab={(t) => navigate({ search: (p) => ({ ...p, tab: t, dialog: "" }), replace: true })}
        onDialog={(d) => navigate({ search: (p) => ({ ...p, dialog: d }), replace: true })} /></CardBoundary>
    </>
  );
}
