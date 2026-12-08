import { t, tLabel } from "@/lib/i18n";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, Boxes, Calculator, ChevronDown } from "lucide-react";
import type { UseQueryResult } from "@tanstack/react-query";
import { fmtMoney, fmtMoneyCompact } from "@/lib/finops-data";
import { useBudget, useKubernetes, useScenario } from "@/lib/queries";
import { budgetTone, simulate } from "@/lib/scenario";
import { useGlobalFilters } from "@/lib/filters";
import { MetricInfo } from "./Help";
import type { K8sClusterDto, K8sPodDto } from "@/types/finops";
import { CardBoundary, CardSkeleton, DataTableView, EmptyState, ErrorState, PageHero, StatusBadge, TableToggle } from "./States";
import { AnimatedNumber, MotionBar, ProgressRing } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };
const Title = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => <div className="min-w-0"><p className="text-[15px] font-medium leading-snug">{children}</p>{sub && <p className="mt-1 text-[13px] text-muted-foreground">{sub}</p>}</div>;

function Gate<T>({ q, h, children }: { q: UseQueryResult<T>; h?: string; children: (d: T) => ReactNode }) {
  if (q.isPending) return <CardSkeleton h={h ?? "h-40"} />;
  if (q.isError || !q.data) return <ErrorState message={t("common.weCouldntLoadThisData")} onRetry={() => q.refetch()} />;
  return <CardBoundary onReset={() => q.refetch()}>{children(q.data)}</CardBoundary>;
}

/* ================= Kubernetes ================= */
const podColor: Record<K8sPodDto["status"], string> = { Running: "var(--success)", Pending: "var(--warning)", Failed: "var(--destructive)" };

export function KubernetesWorkspace({ tab = "clusters" }: { tab?: string }) {
  const q = useKubernetes();
  const { reset } = useGlobalFilters();
  return <Gate q={q} h="h-72">{(d) => d.clusters.length ? <Clusters clusters={d.clusters} tab={tab} /> : <EmptyState icon={Boxes} title={t("operations.noKubernetesClustersMatchThe")} action={t("common.resetFilters")} onAction={reset} />}</Gate>;
}

type SortKey = "name" | "cost" | "efficiency";
function Clusters({ clusters, tab }: { clusters: K8sClusterDto[]; tab: string }) {
  const [id, setId] = useState(clusters[0]!.id);
  const c = clusters.find((x) => x.id === id) ?? clusters[0]!;
  const [asTable, setAsTable] = useState(false);
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "cost", dir: -1 });
  const [pod, setPod] = useState<K8sPodDto | null>(null);
  const [podTable, setPodTable] = useState(false);
  const ns = useMemo(() => [...c.namespaces].sort((a, b) => sort.dir * (sort.k === "name" ? a.name.localeCompare(b.name) : sort.k === "cost" ? a.cost - b.cost : a.efficiency - b.efficiency)), [c, sort]);
  const th = (k: SortKey, label: string, right?: boolean) => (
    <th scope="col" className={`px-4 py-2 font-medium ${right ? "text-right" : ""}`} aria-sort={sort.k === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button className="inline-flex min-h-10 items-center gap-1 hover:text-foreground" onClick={() => setSort({ k, dir: sort.k === k && sort.dir === -1 ? 1 : -1 })}>{label}{sort.k === k && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}</button>
    </th>
  );
  return (
    <div className="space-y-8">
      {tab === "clusters" && <PageHero label={t("operations.nameMonthlyCost", { name: c.name })} value={<AnimatedNumber value={c.monthlyCost} format={fmtMoney} />} change={t("operations.podsHealthy", { healthy: c.podsHealthy, total: c.podsTotal })} description={t("operations.clusterHero", { provider: c.provider, service: c.service, region: c.region, nodes: c.nodes })} />}
      <section className="organic-card grid gap-4 p-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <Title sub={`${c.provider} ${c.service} · ${c.region} · ${c.environment}`}>{t("operations.cluster")}</Title>
        <Select value={c.id} onValueChange={setId}>
          <SelectTrigger className="h-10 w-full rounded-xl sm:w-72" aria-label={t("operations.cluster")}><SelectValue /></SelectTrigger>
          <SelectContent>{clusters.map((x) => <SelectItem key={x.id} value={x.id}>{x.name} · {x.service}</SelectItem>)}</SelectContent>
        </Select>
      </section>
      {tab === "clusters" && (
      <section aria-label={t("operations.clusterMetrics")} className="grid gap-4 sm:grid-cols-3">
        {[[t("label.monthlyCost"), fmtMoney(c.monthlyCost), t("label.last30Days")], [t("widgets.nodes"), String(c.nodes), `max(3, cost / ${fmtMoney(350)})`], [t("label.podHealth"), `${c.podsHealthy}/${c.podsTotal}`, t("operations.failedOrPending", { count: c.podsFailed })]].map(([l, v, n]) => (
          <div key={l} className="organic-card p-7"><p className="text-[13px] text-muted-foreground">{l}</p><p className="mt-2 metric-numbers text-[32px] leading-none">{v}</p><p className="mt-3 text-xs text-muted-foreground">{n}</p></div>
        ))}
      </section>
      )}
      {tab === "namespaces" && (
      <div className="grid gap-7 xl:grid-cols-2">
        <article className="organic-card min-w-0 p-7">
          <div className="flex items-start justify-between gap-3"><Title sub={t("operations.fixedNamespaceWeightsSumsTo")}>{t("operations.costPerNamespace")}</Title><TableToggle on={asTable} onChange={setAsTable} /></div>
          <div className="mt-5 h-64">
            {asTable ? <DataTableView caption={t("operations.costPerNamespace")} columns={[t("label.namespace"), t("label.weight"), t("label.cost")]} rows={c.namespaces.map((n) => [n.name, `${Math.round(n.weight * 100)}%`, fmtMoney(n.cost)])} /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={c.namespaces} margin={{ left: 0, right: 8, top: 4 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} width={52} tickFormatter={(v: number) => fmtMoneyCompact(Number(v))} />
                  <Tooltip contentStyle={tip} cursor={{ fill: "var(--muted)" }} formatter={(v) => fmtMoney(Number(v))} />
                  <Bar dataKey="cost" isAnimationActive={false} shape={<MotionBar />} radius={[6, 6, 0, 0]}>{c.namespaces.map((n) => <Cell key={n.name} fill={n.overProvisioned ? "var(--chart-3)" : "var(--chart-1)"} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>
        <article className="organic-card min-w-0 p-7">
          <Title sub={t("operations.efficiencyAvgCpuCpuavgMemory", { cpuAvg: c.cpuAvg, memAvg: c.memAvg })}>{t("common.namespaces")}</Title>
          <div className="mt-4 overflow-x-auto">
            <table className="density-table w-full min-w-[420px] text-left text-sm">
              <thead className="text-xs text-muted-foreground"><tr>{th("name", t("label.namespace"))}{th("cost", t("label.cost"), true)}{th("efficiency", t("label.efficiency"), true)}<th className="px-4 py-2 font-medium">{t("common.status")}</th></tr></thead>
              <tbody>{ns.map((n) => <tr key={n.name}><td className="px-4 py-2">{n.name}</td><td className="px-4 py-2 text-right tabular-nums">{fmtMoney(n.cost)}</td><td className="px-4 py-2 text-right tabular-nums">{n.efficiency}%</td><td className="px-4 py-2">{n.overProvisioned ? <StatusBadge tone="warning">{t("operations.overProvisioned")}</StatusBadge> : <StatusBadge tone="success">{t("operations.efficient")}</StatusBadge>}</td></tr>)}</tbody>
            </table>
          </div>
        </article>
      </div>
      )}
      {tab === "pods" && (
      <article className="organic-card p-7">
        <div className="flex flex-wrap items-start justify-between gap-3"><Title sub={t("operations.eachSquareIsOnePod")}>{t("operations.podStatus")}</Title>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><TableToggle on={podTable} onChange={setPodTable} />{(["Running", "Pending", "Failed"] as const).map((s) => <span key={s} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: podColor[s] }} />{tLabel(s)}</span>)}</div></div>
        {podTable ? <div className="mt-5 h-72"><DataTableView caption={t("common.pods")} columns={[t("label.pod"), t("label.namespace"), t("common.status"), t("label.restarts")]} rows={c.pods.map((p) => [p.name, p.namespace, p.status, p.restarts])} /></div> : <div className="mt-5 flex flex-wrap gap-1" role="list" aria-label={t("common.pods")}>
          {c.pods.map((p) => <Button key={p.name} variant="ghost" role="listitem" title={t("operations.nameStatusRestartsRestarts", { name: p.name, status: p.status, restarts: p.restarts })} aria-label={t("operations.nameStatusRestartsRestarts2", { name: p.name, status: p.status, restarts: p.restarts })} onClick={() => setPod(p)} className="pod-target size-10 shrink-0 p-0 lg:size-3.5"><span className="size-3.5 rounded-[3px]" style={{ background: podColor[p.status], opacity: p.status === "Running" ? 0.55 : 1 }} /></Button>)}
        </div>}
      </article>
      )}
      <Sheet open={!!pod} onOpenChange={(o) => !o && setPod(null)}>
        <SheetContent>
          {pod && <><SheetHeader><SheetTitle className="break-all">{pod.name}</SheetTitle><SheetDescription>{t("operations.nameNamespaceNamespace", { name: c.name, namespace: pod.namespace })}</SheetDescription></SheetHeader>
            <dl className="mt-6 divide-y divide-border text-sm">{[[t("common.status"), pod.status], [t("label.restarts"), String(pod.restarts)], [t("label.namespace"), pod.namespace], [t("operations.cluster"), c.name], [t("resourcesTable.region"), c.region]].map(([k, v]) => <div key={k} className="flex justify-between py-3"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}</dl></>}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ================= Budget ================= */
const toneColor = { success: "var(--success)", warning: "var(--warning)", critical: "var(--destructive)" } as const;
export function BudgetForecast() {
  const q = useBudget();
  return <Gate q={q} h="h-60">{(d) => <BudgetCard d={d} />}</Gate>;
}
function BudgetCard({ d }: { d: NonNullable<ReturnType<typeof useBudget>["data"]> }) {
  const [budget, setBudget] = useState(d.defaultBudget);
  useEffect(() => setBudget(d.defaultBudget), [d.defaultBudget]);
  const pct = budget > 0 ? (d.forecastEom / budget) * 100 : 0;
  const tone = budgetTone(pct);
  return (
    <article className="organic-card flex h-full flex-col p-7 md:p-8">
      <div className="flex items-start justify-between gap-3"><Title sub={t("operations.periodDayDayofmonthOfMonthdays", { period: d.period, dayOfMonth: d.dayOfMonth, monthDays: d.monthDays })}>{t("operations.budgetForecast")}</Title><StatusBadge tone={tone}>{budget > 0 ? `${pct.toFixed(1)}%` : "—"}{" "}{t("operations.ofBudget")}</StatusBadge></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div><p className="text-[13px] text-muted-foreground">{t("operations.spendToDate")}</p><p className="mt-1 metric-numbers text-[30px] leading-none"><AnimatedNumber value={d.spendToDate} format={(n) => fmtMoney(n)} /></p></div>
        <div><p className="flex items-center text-[13px] text-muted-foreground">{t("operations.projectedEndOfMonth")}<MetricInfo label={t("common.forecastEndOfMonth")} /></p><p className="mt-1 metric-numbers text-[30px] leading-none"><AnimatedNumber value={d.forecastEom} format={(n) => fmtMoney(n)} /></p></div>
      </div>
      <div className="mt-6 flex items-center gap-5" role="progressbar" aria-label={t("operations.projectedPercentageOfBudget")} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <ProgressRing value={pct} label={t("operations.projectedPercentageOfBudget")} size={92} stroke={7} color={toneColor[tone]} decimals={1} />
        <div className="text-xs text-muted-foreground"><p>{t("operations.projectedOfBudget")}</p><p className="mt-2">{t("operations.n0100RingScale")}</p><p className="mt-1">80% alert threshold</p></div>
      </div>
      <div className="mt-auto space-y-3 pt-6">
        <label className="flex items-center justify-between gap-3 text-sm"><span className="text-muted-foreground">{t("common.monthlyBudget")}</span>
          <Input type="number" min={0} step={1000} value={budget} onChange={(e) => setBudget(Math.max(0, Number(e.target.value) || 0))} className="h-10 w-40 rounded-xl text-right tabular-nums" aria-label={t("common.monthlyBudget")} /></label>
        <Slider value={[budget]} min={Math.round(d.defaultBudget * 0.6)} max={Math.round(d.defaultBudget * 1.4)} step={500} onValueChange={([v]) => setBudget(v ?? d.defaultBudget)} aria-label={t("operations.monthlyBudgetSlider")} />
        <p className="text-xs text-muted-foreground">{t("operations.defaultAmount105OfLast", { amount: fmtMoney(d.defaultBudget), amount2: fmtMoney(d.previousQuarterSpend) })}</p>
      </div>
    </article>
  );
}

/* ================= What-if simulator ================= */
export function WhatIfSimulator() {
  const q = useScenario();
  return <Gate q={q} h="h-60">{(d) => <Simulator d={d} />}</Gate>;
}
function Simulator({ d }: { d: NonNullable<ReturnType<typeof useScenario>["data"]> }) {
  const [l, setL] = useState({ ri: 0, migrate: 0, rightsize: 0 });
  const [asTable, setAsTable] = useState(false);
  const r = simulate(d, l);
  const sign = (n: number) => fmtMoney(n, { sign: true });
  const levers = [
    { k: "ri" as const, label: t("operations.shiftComputeToReservedInstances"), save: r.ri },
    { k: "migrate" as const, label: t("operations.migrateMigratefromMigrateto", { migrateFrom: d.migrateFrom, migrateTo: d.migrateTo }), save: r.migrate },
    { k: "rightsize" as const, label: t("operations.rightsizeOversizedAndIdleResourc"), save: r.rightsize },
  ];
  const chart = [{ name: t("operations.baseline"), v: d.baseline }, { name: t("operations.projected"), v: r.projected }];
  return (
    <article className="organic-card h-full min-w-0 p-7">
      <div className="flex items-start justify-between gap-3"><Title sub={t("operations.baselineTotalSpendForThe", { days: d.days })}>{t("operations.whatIfScenarioSimulator")}</Title><Calculator className="size-4 shrink-0 text-muted-foreground" /></div>
      <div className="mt-5 space-y-5">
        {levers.map((x) => (
          <div key={x.k}>
            <div className="flex items-center justify-between gap-3 text-sm"><span className="min-w-0">{x.label}</span><span className="shrink-0 tabular-nums text-muted-foreground">{l[x.k]}% · <span className={x.save >= 0 ? "text-success" : "text-warning"}>{sign(x.save)}</span></span></div>
            <Slider className="mt-3" value={[l[x.k]]} max={100} step={5} onValueChange={([n]) => setL((p) => ({ ...p, [x.k]: n ?? 0 }))} aria-label={x.label} />
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-3 border-t border-border pt-5 text-sm sm:grid-cols-3">
        <div><p className="text-[13px] text-muted-foreground">{t("operations.baseline")}</p><p className="mt-1 metric-numbers text-2xl">{fmtMoney(d.baseline)}</p></div>
        <div><p className="text-[13px] text-muted-foreground">{t("operations.projected")}</p><p className="mt-1 metric-numbers text-2xl"><AnimatedNumber value={r.projected} format={(n) => fmtMoney(n)} /></p></div>
        <div><p className="text-[13px] text-muted-foreground">{t("operations.savings")}</p><p className={`mt-1 metric-numbers text-2xl ${r.savings >= 0 ? "text-success" : "text-warning"}`}>{fmtMoney(r.savings)}</p><p className="text-xs text-muted-foreground tabular-nums">{r.pct.toFixed(1)}%</p></div>
      </div>
      <div className="mt-4 flex justify-end"><TableToggle on={asTable} onChange={setAsTable} /></div>
      <div className="h-40">
        {asTable ? <DataTableView caption={t("operations.beforeAndAfter")} columns={[t("label.scenario"), t("label.cost")]} rows={chart.map((c) => [c.name, fmtMoney(c.v)])} /> : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart} layout="vertical" margin={{ left: 8, right: 16 }}>
              <XAxis type="number" hide domain={[0, "dataMax"]} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} width={72} />
              <Tooltip contentStyle={tip} cursor={{ fill: "var(--muted)" }} formatter={(v) => fmtMoney(Number(v))} />
              <Bar dataKey="v" isAnimationActive={false} shape={<MotionBar />} radius={[0, 6, 6, 0]} barSize={22}>{chart.map((c, i) => <Cell key={c.name} fill={i ? "var(--chart-1)" : "var(--chart-6)"} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
      <Collapsible className="mt-4 rounded-xl border border-border">
        <CollapsibleTrigger asChild><Button variant="ghost" className="w-full justify-between rounded-xl">{t("operations.assumptions")}<ChevronDown className="size-4" /></Button></CollapsibleTrigger>
        <CollapsibleContent className="space-y-2 px-4 pb-4 text-xs text-muted-foreground">
          <p>{t("operations.reservedInstancesComputeKubernet", { amount: fmtMoney(d.computeSpend), value: Math.round(d.riDiscount * 100) })}</p>
          <p>{t("operations.regionMigration")}{" "}{d.migrateFrom}{" "}{t("operations.spend")}{fmtMoney(d.migrateSpend)}{t("operations.slider1CostIndexRatio")}{" "}{d.costRatio.toFixed(2)}{t("operations.carbonUses")}{" "}{d.intensityFrom} → {d.intensityTo}{" "}{t("operations.gcoKwhSameAsSustainability")}{r.co2Reduction > 0 ? t("operations.co2reductionTCoELess", { co2Reduction: r.co2Reduction.toFixed(1) }) : ""}.</p>
          <p>{t("operations.rightsizingSumOfTheRecommendatio", { amount: fmtMoney(d.rightsizeEligible) })}</p>
          <p>{t("operations.allResultsAreEstimates")}</p>
        </CollapsibleContent>
      </Collapsible>
    </article>
  );
}
