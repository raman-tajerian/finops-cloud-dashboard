import { t, t as tr } from "@/lib/i18n";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Download, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTeams } from "@/lib/queries";
import { useMoney } from "@/lib/money";
import { useGlobalFilters } from "@/lib/filters";
import { downloadShowback } from "@/lib/showback";
import { CardBoundary, CardSkeleton, DataTableView, EmptyState, ErrorState, PageHero } from "./States";
import { SpendTrend } from "./WorkspaceCharts";
import type { ShowbackTeamDto } from "@/types/finops";

function TeamBudget({ team }: { team: ShowbackTeamDto }) {
  const { fmt } = useMoney();
  return <section className="organic-card p-7"><h2 className="font-semibold">{t("teams.teamBudget", { team: team.team })}</h2><dl className="mt-5 grid gap-6 sm:grid-cols-3"><div><dt className="text-sm text-muted-foreground">{t("common.monthlyBudget")}</dt><dd className="mt-2 text-xl">{fmt(team.budgetAmount)}</dd></div><div><dt className="text-sm text-muted-foreground">{t("teams.endOfMonthForecast")}</dt><dd className="mt-2 text-xl">{fmt(team.forecast)}</dd></div><div><dt className="text-sm text-muted-foreground">{t("teams.budgetUsageForecast")}</dt><dd className="mt-2 text-xl">{team.budgetAmount > 0 ? `${team.budgetUsagePct.toFixed(1)}%` : "—"}</dd></div></dl><p className="mt-6 text-sm text-muted-foreground">{t("teams.default105OfFilteredQ3")}</p></section>;
}
export function TeamsWorkspace({ tab, teamId }: { tab: string; teamId?: string }) {
  const q = useTeams(), { fmt } = useMoney(), { reset } = useGlobalFilters();
  if (q.isPending) return <CardSkeleton h="h-64" />;
  if (q.isError) return <ErrorState message={t("teams.weCouldntLoadTeamShowback")} onRetry={() => q.refetch()} />;
  const selected = teamId ? q.data.teams.find((t) => t.team.toLowerCase() === teamId.toLowerCase()) : undefined;
  const teams = teamId ? selected ? [selected] : [] : q.data.teams;
  if (!teams.length || teams.every((t) => !t.resources.length)) return <EmptyState icon={Users} title={t("teams.noTeamResourcesMatchThis")} action={t("common.resetFilters")} onAction={reset} />;
  return <div className="space-y-8"><div className="flex justify-end"><Button variant="secondary" onClick={() => downloadShowback(teams)}><Download />{t("teams.exportShowbackCsv")}</Button></div>
    {tab === "overview" && <><PageHero label={selected ? t("teams.teamSpend", { team: selected.team }) : t("common.teamShowback")} value={fmt(selected?.spend ?? q.data.total)} description={t("teams.selectedPeriodSpendReconcilesExa")} /><div className="grid gap-8 xl:grid-cols-2">{teams.map((t) => <CardBoundary key={t.team}><section className="organic-card h-full space-y-6 p-7"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{t.team}</h2><p className="metric-numbers mt-3 text-3xl">{fmt(t.spend)}</p><p className="mt-2 text-sm text-muted-foreground">{t.changePct >= 0 ? "+" : ""}{t.changePct.toFixed(1)}{tr("teams.vsPreviousPeriod")}{" "}{t.budgetAmount > 0 ? `${t.budgetUsagePct.toFixed(1)}%` : "—"}{" "}{tr("teams.forecastBudgetUsage")}</p></div>{!selected && <Button asChild size="icon" variant="ghost"><Link to="/teams/$teamId" params={{ teamId: t.team.toLowerCase() }} search={(p) => ({ ...p, tab: "overview" })} aria-label={tr("teams.openTeamTeam", { team: t.team })}><ArrowUpRight /></Link></Button>}</div><div><h3 className="text-sm font-medium">{tr("teams.topResourcesMonthlyCost")}</h3><ul className="mt-3 space-y-3">{t.topResources.map((r) => <li key={r.id} className="flex min-w-0 justify-between gap-3 text-sm"><span className="min-w-0 break-words text-muted-foreground">{r.name}</span><span className="shrink-0">{fmt(r.monthlyCost)}</span></li>)}</ul></div><SpendTrend label={tr("teams.teamTrend", { team: t.team })} points={t.trend} /></section></CardBoundary>)}</div></>}
    {tab === "resources" && teams.map((t) => <CardBoundary key={t.team}><section className="organic-card p-7"><h2 className="mb-5 font-semibold">{tr("teams.teamResources", { team: t.team })}</h2><DataTableView caption={tr("teams.teamResources", { team: t.team })} columns={[tr("widgets.resource"), tr("common.provider"), tr("common.service"), tr("common.environment"), tr("label.monthlyCost")]} rows={t.resources.map((r) => [r.name, r.provider, r.service, r.environment, fmt(r.monthlyCost)])} /></section></CardBoundary>)}
    {tab === "budgets" && teams.map((t) => <CardBoundary key={t.team}><TeamBudget team={t} /></CardBoundary>)}
  </div>;
}