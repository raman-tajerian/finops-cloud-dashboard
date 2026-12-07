import { t } from "@/lib/i18n";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, Leaf, TrendingDown } from "lucide-react";
import { useSustainability } from "@/lib/queries";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { AnimatedNumber, ChartReveal, MotionBar } from "@/components/motion";
import { CardSkeleton, DataTableView, EmptyState, ErrorState, PageHero, StatusBadge, TableToggle } from "./States";
import type { CarbonBreakdown, SustainabilityRegionDto } from "@/types/finops";
import { MetricInfo } from "./Help";
import { useGlobalFilters } from "@/lib/filters";

const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };
const axis = { tick: { fontSize: 10, fill: "var(--muted-foreground)" }, tickLine: false, axisLine: false } as const;
const tons = (v: number) => `${v.toFixed(2)} t`;

function Kpi({ label, value, note, good }: { label: string; value: string; note: string; good?: boolean }) {
  return <article className="organic-card min-w-0 p-7"><p className="flex items-center font-mono text-[10px] text-muted-foreground">{label}<MetricInfo label={label} /></p><p className="metric-numbers mt-4 text-2xl sm:text-3xl">{value}</p><p className={`mt-2 text-xs ${good ? "text-success" : "text-muted-foreground"}`}>{note}</p></article>;
}

function TrendChart({ data }: { data: { day: string; tons: number }[] }) {
  const [table, setTable] = useState(false);
  return <article className="organic-card p-7 lg:col-span-2"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{t("sustainability.coETrend")}</h2><p className="text-xs text-muted-foreground">{t("sustainability.estimatedEmissionsAcrossTheSelec")}</p></div><TableToggle on={table} onChange={setTable} /></div><div className="mt-5 h-72">{table ? <DataTableView caption={t("sustainability.dailyEstimatedCarbonEmissions")} columns={[t("label.day"), "CO₂e"]} rows={data.map((x) => [x.day, tons(x.tons)])} /> : <ChartReveal className="h-full"><ResponsiveContainer><AreaChart data={data} margin={{ left: 4, right: 8 }}><CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false}/><XAxis dataKey="day" {...axis} minTickGap={26}/><YAxis {...axis} width={44} tickFormatter={(v) => Number(v).toFixed(2)}/><Tooltip contentStyle={tip} formatter={(v) => [tons(Number(v)), "CO₂e"]}/><Area dataKey="tons" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.08} strokeWidth={2} isAnimationActive={false}/></AreaChart></ResponsiveContainer></ChartReveal>}</div></article>;
}

function BreakdownChart({ title, data }: { title: string; data: CarbonBreakdown[] }) {
  const [table, setTable] = useState(false);
  return <article className="organic-card p-7"><div className="flex items-start justify-between gap-2"><div><h2 className="font-semibold">{title}</h2><p className="text-xs text-muted-foreground">{t("sustainability.shareOfEstimatedCoE")}</p></div><TableToggle on={table} onChange={setTable} /></div><div className="mt-5 h-72">{table ? <DataTableView caption={title} columns={[t("common.name"), "CO₂e", t("label.share")]} rows={data.map((x) => [x.name, tons(x.tons), `${x.share.toFixed(1)}%`])} /> : <ResponsiveContainer><BarChart data={data} layout="vertical" margin={{ left: 8, right: 14 }}><CartesianGrid stroke="var(--border)" strokeDasharray="2 4" horizontal={false}/><XAxis type="number" {...axis} tickFormatter={(v) => Number(v).toFixed(1)}/><YAxis dataKey="name" type="category" width={84} {...axis}/><Tooltip contentStyle={tip} formatter={(v) => [tons(Number(v)), "CO₂e"]}/><Bar dataKey="tons" fill="var(--chart-1)" isAnimationActive={false} shape={<MotionBar />} radius={[0, 4, 4, 0]}/></BarChart></ResponsiveContainer>}</div></article>;
}

type RegionSort = "region" | "provider" | "intensity" | "rating" | "tons" | "share";
function RegionTable({ data }: { data: SustainabilityRegionDto[] }) {
  const [sort, setSort] = useState<{ key: RegionSort; dir: 1 | -1 }>({ key: "tons", dir: -1 });
  const rows = useMemo(() => [...data].sort((a, b) => (typeof a[sort.key] === "number" ? Number(a[sort.key]) - Number(b[sort.key]) : String(a[sort.key]).localeCompare(String(b[sort.key]))) * sort.dir), [data, sort]);
  const head = (key: RegionSort, label: string) => <th className="px-2 py-1 font-medium"><Button variant="ghost" size="sm" className="min-h-10 px-2 font-mono text-[10px] text-muted-foreground" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : -1 }))}>{label}{sort.key === key && (sort.dir === 1 ? <ArrowUp className="size-3"/> : <ArrowDown className="size-3"/>)}</Button></th>;
  return <article className="organic-card overflow-hidden"><div className="border-b border-border p-7"><h2 className="font-semibold">{t("sustainability.regionRanking")}</h2><p className="text-xs text-muted-foreground">{t("sustainability.highestEstimatedEmissionsFirst")}</p></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="font-mono text-[10px] text-muted-foreground"><tr>{head("region", t("resourcesTable.region"))}{head("provider", t("common.provider"))}{head("intensity", t("label.gcoKwh"))}{head("rating", t("label.rating"))}{head("tons", "t CO₂e")}{head("share", t("label.share"))}</tr></thead><tbody>{rows.map((r) => <tr key={r.region} className="border-t border-border hover:bg-secondary"><td className="px-4 py-3 font-medium">{r.region}</td><td className="px-4 py-3">{r.provider}</td><td className="metric-numbers px-4 py-3">{r.intensity}</td><td className="px-4 py-3"><StatusBadge tone={r.rating === "A" || r.rating === "B" ? "success" : r.rating === "C" ? "warning" : "critical"}>{r.rating}</StatusBadge></td><td className="metric-numbers px-4 py-3">{r.tons.toFixed(2)}</td><td className="metric-numbers px-4 py-3">{r.share.toFixed(1)}%</td></tr>)}</tbody></table></div></article>;
}

export function SustainabilityDashboard({ tab = "overview" }: { tab?: string }) {
  const q = useSustainability();
  const { reset } = useGlobalFilters();
  if (q.isPending) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><CardSkeleton/><CardSkeleton/><CardSkeleton/></div>;
  if (q.isError) return <ErrorState message={t("sustainability.weCouldntLoadSustainabilityEstim")} onRetry={() => q.refetch()} />;
  const d = q.data;
  if (!d.regions.length) return <EmptyState icon={Leaf} title={t("sustainability.noSustainabilityDataMatchesThese")} action={t("common.resetFilters")} onAction={reset} />;
  return <div className="space-y-6">
    {tab === "overview" && <>
      <PageHero label={t("sustainability.estimatedCoE")} value={<AnimatedNumber value={d.totalTons} format={tons} />} change={<span className={d.changePct > 0 ? "text-warning" : "text-success"}>{t("sustainability.valueChangepctVsPreviousPeriod", { value: d.changePct >= 0 ? "+" : "", changePct: d.changePct.toFixed(1) })}</span>} description={t("sustainability.aDirectionalEmissionsEstimateFor")} />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4"><Kpi label={t("sustainability.estimatedCoE")} value={tons(d.totalTons)} note={t("sustainability.valueChangepctVsPreviousPeriod", { value: d.changePct >= 0 ? "+" : "", changePct: d.changePct.toFixed(1) })} good={d.changePct < 0}/><Kpi label={t("common.carbonIntensity")} value={`${d.kgPerThousandUsd.toFixed(1)} kg`} note={t("sustainability.coEPer1000")}/><Kpi label={t("sustainability.aBRatedSpend")} value={`${d.abSpendShare.toFixed(1)}%`} note={t("sustainability.shareOfSelectedSpend")} good={d.abSpendShare >= 50}/><Kpi label={t("sustainability.greenerMoves")} value={String(d.suggestions.length)} note={t("sustainability.prioritizedWorkloads")} good={d.suggestions.length > 0}/></div>
      <div className="grid gap-6 lg:grid-cols-2"><TrendChart data={d.trend}/><BreakdownChart title={t("sustainability.coEByProvider")} data={d.providers}/><BreakdownChart title={t("sustainability.coEByService")} data={d.services}/></div>
    </>}
    {tab === "regions" && <RegionTable data={d.regions}/>}
    {tab === "greener" && <section><div className="mb-3 flex items-center gap-2"><TrendingDown className="size-4 text-success"/><h2 className="font-semibold">{t("sustainability.greenerRegionSuggestions")}</h2></div><div className="grid gap-4 lg:grid-cols-3">{d.suggestions.map((s) => <article key={s.resourceId} className="organic-card p-7"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-medium">{s.workload}</p><p className="text-xs text-muted-foreground">{s.provider} · {s.currentRegion} → {s.suggestedRegion}</p></div><StatusBadge tone="success">-{s.reductionPct.toFixed(0)}%</StatusBadge></div><p className="metric-numbers mt-5 text-2xl">-{tons(s.reductionTons)}</p><p className="mt-1 text-xs text-muted-foreground">{t("sustainability.estimatedCoECostValue", { value: s.costChangePct >= 0 ? "+" : "", costChangePct: s.costChangePct.toFixed(1) })}</p></article>)}</div></section>}
    {tab === "how" && <>
      <Accordion type="single" collapsible defaultValue="formula" className="organic-card px-5"><AccordionItem value="formula" className="border-0"><AccordionTrigger>{t("common.howThisIsCalculated")}</AccordionTrigger><AccordionContent className="space-y-2 text-muted-foreground"><p>{t("sustainability.estimatedCoECloudCost")}</p><p>{t("sustainability.regionSuggestionsStayWithinThe")}</p></AccordionContent></AccordionItem></Accordion>
      <p className="text-xs text-muted-foreground">{t("sustainability.allCarbonEnergyAndRegional")}</p>
    </>}
  </div>;
}