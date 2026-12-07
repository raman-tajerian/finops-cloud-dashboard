import { t } from "@/lib/i18n";
import { Activity, BarChart3, Bell, Boxes, FileText, Gauge, Handshake, Leaf, Plug, Server, Settings, ShieldCheck, Sparkles, Target, Users, Wallet, type LucideIcon } from "lucide-react";

export interface NavItem { to: string; label: string; icon: LucideIcon; description: string }
export interface NavGroup { label: string; items: NavItem[] }

// Single source for sidebar, breadcrumbs and command palette.
export const navGroups: NavGroup[] = [
  { get label() { return t("nav.analyze"); }, items: [
    { to: "/", get label() { return t("common.overview"); }, icon: Gauge, get description() { return t("nav.spendForecastSavingsAndAnomalies"); } },
    { to: "/cost-explorer", get label() { return t("common.costExplorer"); }, icon: BarChart3, get description() { return t("nav.sliceSpendByServiceRegion"); } },
    { to: "/resources", get label() { return t("common.resources"); }, icon: Server, get description() { return t("nav.everyCloudResourceWithCost"); } },
    { to: "/teams", get label() { return t("common.teams"); }, icon: Users, get description() { return t("nav.teamShowbackResourcesAndBudgets"); } },
  ] },
  { get label() { return t("nav.optimize"); }, items: [
    { to: '/model-insights', get label() { return t("common.modelInsights"); }, icon: Sparkles, get description() { return t("nav.demoDetectionForecastingModelReg"); } },
    { to: "/recommendations", get label() { return t("common.recommendations"); }, icon: Target, get description() { return t("common.savingsActionsRankedByImpact"); } },
    { to: "/commitments", get label() { return t("common.commitments"); }, icon: Handshake, get description() { return t("nav.savingsPlansReservationsAndCover"); } },
    { to: "/kubernetes", label: "Kubernetes", icon: Boxes, get description() { return t("nav.clusterHealthUtilizationAndLive"); } },
    { to: "/sustainability", get label() { return t("common.sustainability"); }, icon: Leaf, get description() { return t("nav.estimatedCarbonFootprintByRegion"); } },
  ] },
  { get label() { return t("nav.govern"); }, items: [
    { to: "/security", get label() { return t("common.securityCompliance"); }, icon: ShieldCheck, get description() { return t("nav.findingsAndCompliancePosture"); } },
    { to: "/budgets", get label() { return t("common.budgetsAlerts"); }, icon: Wallet, get description() { return t("nav.budgetsThresholdsAndAnomalyAlert"); } },
    { to: "/reports", get label() { return t("common.reports"); }, icon: FileText, get description() { return t("nav.generateAndScheduleCostReports"); } },
    { to: "/notifications", get label() { return t("common.notifications"); }, icon: Bell, get description() { return t("nav.anomaliesBudgetsSecurityAndSavin"); } },
  ] },
  { get label() { return t("nav.admin"); }, items: [
    { to: "/integrations", get label() { return t("common.integrations"); }, icon: Plug, get description() { return t("common.cloudAccountsAndToolConnections"); } },
    { to: "/settings", get label() { return t("common.settings"); }, icon: Settings, get description() { return t("common.workspaceTeamAndPreferences"); } },
  ] },
];
export const navItems = navGroups.flatMap((g) => g.items);
export const ActivityIcon = Activity;
