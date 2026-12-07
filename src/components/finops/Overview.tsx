import { t } from "@/lib/i18n";
import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Area, ComposedChart, CartesianGrid, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Minus } from "lucide-react";
import { fmtMoney, fmtMoneyCompact } from "@/lib/finops-data";
import { useDashboardData } from "@/lib/queries";
import { DataTableView, PageHero, TableToggle } from "./States";
import { AnimatedNumber, ChartReveal } from "@/components/motion";
import { Spark } from "./Platform";
import type { KpiValue } from "@/types/finops";
import { MetricInfo } from "./Help";

const Label = ({ children }: { children: ReactNode }) => <p className="text-[15px] font-medium leading-snug text-foreground">{children}</p>;
const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };
type To = "/cost-explorer" | "/recommendations" | "/resources" | "/budgets";

/** Card header link that drills down to a page (optionally a sub-tab); global filters are retained. */
export function DrillLink({ to, tab, children = t("common.open") }: { to: To; tab?: string; children?: ReactNode }) {
  return <Link to={to} state={{ drilldown: true } as never} search={(prev: Record<string, unknown>) => (tab ? { ...prev, tab } : prev)} className="group inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">{children}<ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /></Link>;
}

const pctDelta = (k: KpiValue) => (k.previous ? ((k.value - k.previous) / k.previous) * 100 : 0);

export function OverviewHero() {
  const { totalSpend } = useDashboardData().overview;
  const change = pctDelta(totalSpend);
  return <PageHero scrollMotion label={t("overview.totalCloudSpend")} value={<AnimatedNumber value={totalSpend.value} format={fmtMoney} />} change={<span className={change > 0 ? "text-warning" : "text-success"}>{t("common.valueChangeVsPreviousPeriod", { value: change > 0 ? "+" : "", change: change.toFixed(1) })}</span>} description={t("overview.yourSelectedCloudSpendIn")} />;
}

/** KPI cards, split into the "summary" and "unit" groups used by the Overview sub-tabs. */
export function OverviewKpis({ group = "summary" }: { group?: "summary" | "unit" }) {
  const o = useDashboardData().overview;
  const money = (n: number) => fmtMoney(n);
  const all: { label: string; k: KpiValue; f: (n: number) => string; suffix?: string; to: To; tab: string; goodWhenUp?: boolean; color: string; g: "summary" | "unit" }[] = [
    { label: t("common.totalSpend"), k: o.totalSpend, f: money, to: "/cost-explorer", tab: "explore", color: "var(--chart-1)", g: "summary" },
    { label: t("common.forecastEndOfMonth"), k: o.forecastEom, f: money, to: "/budgets", tab: "forecast", color: "var(--chart-1)", g: "summary" },
    { label: t("common.savingsOpportunity"), k: o.savings, f: money, suffix: "/mo", to: "/recommendations", tab: "open", goodWhenUp: true, color: "var(--success)", g: "summary" },
    { label: t("common.activeAnomalies"), k: o.anomalies, f: (n) => `${Math.round(n)}`, to: "/budgets", tab: "anomalies", color: "var(--destructive)", g: "summary" },
    { label: t("common.costPerActiveUser"), k: o.costPerUser, f: (n) => fmtMoney(n, { decimals: 4 }), to: "/cost-explorer", tab: "unit-economics", color: "var(--chart-4)", g: "unit" },
    { label: t("common.costPerApiRequest"), k: o.costPerRequest, f: (n) => fmtMoney(n, { decimals: 6 }), to: "/cost-explorer", tab: "unit-economics", color: "var(--chart-4)", g: "unit" },
    { label: t("overview.idleWasteIdlecountRes", { idleCount: o.idleCount }), k: o.idleWaste, f: money, suffix: "/mo", to: "/resources", tab: "idle", color: "var(--chart-3)", g: "unit" },
    { label: t("common.dailyBurnRate"), k: o.dailyBurn, f: money, suffix: "/d", to: "/cost-explorer", tab: "explore", color: "var(--chart-2)", g: "unit" },
  ];
  const items = all.filter((i) => i.g === group);
  return (
    <section aria-label={t("overview.keyMetrics")} className="grid items-stretch gap-7 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((it) => {
        const d = pctDelta(it.k), up = d > 0, good = it.goodWhenUp ? up : !up;
        return (
          <article key={it.label} className="organic-card subtle-lift group relative flex h-full flex-col p-7">
            <Link aria-label={it.label} to={it.to} state={{ drilldown: true } as never} search={(prev: Record<string, unknown>) => ({ ...prev, tab: it.tab })} className="absolute inset-0 z-0 rounded-[inherit]" />
            <div className="pointer-events-none relative flex items-center justify-between gap-1"><p className="min-w-0 flex-1 text-[13px] text-muted-foreground">{it.label}</p><span className="pointer-events-auto relative z-10"><MetricInfo label={it.label} /></span><ChevronRight className="size-3.5 shrink-0 text-muted-foreground" /></div>
            <div className="mt-2 flex items-end justify-between gap-2">
              <p className="metric-numbers whitespace-nowrap text-[32px] leading-none" aria-live="polite"><AnimatedNumber value={it.k.value} format={it.f} />{it.suffix && <span className="text-base font-normal text-muted-foreground">{it.suffix}</span>}</p>
              <Spark data={it.k.spark} color={it.color} className="h-8 w-20" />
            </div>
            <p title={t("overview.previousPeriodValue", { value: it.f(it.k.previous) })} className={`mt-auto flex items-center gap-1 whitespace-nowrap pt-3 text-xs tabular-nums ${Math.abs(d) < 0.05 ? "text-muted-foreground" : good ? "text-success" : "text-warning"}`}>
              {Math.abs(d) < 0.05 ? <Minus className="size-3 shrink-0" /> : up ? <ArrowUpRight className="size-3 shrink-0" /> : <ArrowDownRight className="size-3 shrink-0" />}<span>{it.k.previous > 0 ? `${up ? "+" : ""}${Math.abs(d) < 0.05 ? "0.0" : d.toFixed(1)}%` : "—"}</span><span className="text-muted-foreground">{t("common.vsPrev")}</span>
            </p>
          </article>
        );
      })}
    </section>
  );
}

export function CostTrendCard() {
  const { trend, providers, kpis } = useDashboardData();
  const [asTable, setAsTable] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const navigate = useNavigate();
  const data = trend.map((t) => (t.total === 0 && t.forecast !== null ? { ...t, AWS: null, Azure: null, GCP: null } : t));
  const markers = trend.filter((t) => t.anomaly);
  const colors = { AWS: "var(--aws)", Azure: "var(--azure)", GCP: "var(--gcp)" } as const;
  return (
    <article className="organic-card h-full p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><Label>{t("overview.costTrendByProvider")}</Label><p className="mt-1 text-[13px] text-muted-foreground">{t("overview.dailySpendDashedForecastWith", { count: markers.length, value: markers.length === 1 ? "" : "s" })}</p></div>
        <div className="flex items-center gap-1"><TableToggle on={asTable} onChange={setAsTable} /><DrillLink to="/cost-explorer" tab="explore">{t("common.explore")}</DrillLink></div>
      </div>
      <div className="mt-4 h-72">
        {asTable ? <DataTableView caption={t("overview.dailyCostByProviderWith")} columns={[t("label.day"), ...providers, t("common.forecast"), t("label.band"), t("common.anomaly")]} rows={trend.map((t) => [t.day, ...providers.map((p) => (t.total ? fmtMoney(t[p]) : "—")), t.forecast === null ? "—" : fmtMoney(t.forecast), t.band ? `${fmtMoney(t.band[0])} – ${fmtMoney(t.band[1])}` : "—", t.anomaly ?? ""])} /> :
        <ChartReveal className="h-full" motionKey={providers.join("-")}><ResponsiveContainer>
          <ComposedChart data={data} margin={{ left: -6, right: 8, top: 8 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} />
            <XAxis dataKey="day" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} minTickGap={24} />
            <YAxis tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} tickLine={false} axisLine={false} tickFormatter={(v) => fmtMoneyCompact(Number(v))} />
            <Tooltip contentStyle={tip} formatter={(v, n) => [Array.isArray(v) ? `${fmtMoney(Number(v[0]))} – ${fmtMoney(Number(v[1]))}` : fmtMoney(Number(v)), String(n)]} />
            {providers.map((p) => <Area key={p} dataKey={p} stackId="p" stroke={colors[p]} fill={colors[p]} fillOpacity={hovered && hovered !== p ? 0.015 : 0.08} strokeOpacity={hovered && hovered !== p ? 0.25 : 1} strokeWidth={1.5} isAnimationActive={false} onMouseEnter={() => setHovered(p)} onMouseLeave={() => setHovered(null)} />)}
            <Area dataKey="band" name="95% band" stroke="none" fill="var(--muted-foreground)" fillOpacity={0.12} isAnimationActive={false} />
            <Line dataKey="forecast" name={t("common.forecast")} stroke="var(--muted-foreground)" strokeDasharray="5 4" dot={false} strokeWidth={1.5} connectNulls isAnimationActive={false} />
            {markers.map((m) => (
              <ReferenceDot key={m.day} x={m.day} y={m.total} r={6} fill="var(--destructive)" stroke="var(--card)" strokeWidth={2} className="cursor-pointer"
                onClick={() => navigate({ to: "/cost-explorer", search: (prev: Record<string, unknown>) => ({ ...prev, group: "service" }) } as never)}
                label={{ value: "!", fill: "var(--card)", fontSize: 9, position: "center" }} />
            ))}
          </ComposedChart>
        </ResponsiveContainer></ChartReveal>}
      </div>
      {kpis.anomalies[0] && <p className="mt-3 text-xs text-muted-foreground">{t("overview.clickARedMarkerTo")}{" "}<span className="text-foreground">{kpis.anomalies[0].title}</span> +{kpis.anomalies[0].change}%</p>}
    </article>
  );
}

export function TopMovers() {
  const { up, down } = useDashboardData().movers;
  const List = ({ title, items, inc }: { title: string; items: typeof up; inc: boolean }) => (
    <div><p className="mb-2 text-xs text-muted-foreground">{title}</p>
      <ul className="space-y-1">{items.length === 0 && <li className="text-xs text-muted-foreground">{t("overview.noneInThisPeriod")}</li>}
        {items.map((m) => (
          <li key={m.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-secondary">
            {inc ? <ArrowUpRight className="size-3.5 text-warning" /> : <ArrowDownRight className="size-3.5 text-success" />}
            <span className="min-w-0 flex-1 truncate">{m.name}<span className="ml-1 text-[11px] text-muted-foreground">{m.provider} {m.service}</span></span>
            <span className={`metric-numbers text-xs ${inc ? "text-warning" : "text-success"}`}>{inc ? "+" : "−"}{fmtMoney(Math.abs(m.delta))}</span>
          </li>
        ))}</ul>
    </div>
  );
  return (
    <article className="organic-card h-full p-7">
      <div className="flex items-start justify-between gap-3"><div><Label>{t("overview.topMovers")}</Label><p className="mt-1 text-[13px] text-muted-foreground">{t("overview.largestChangesVsPreviousPeriod")}</p></div><DrillLink to="/resources" tab="list">{t("common.resources")}</DrillLink></div>
      <div className="mt-4 grid gap-5"><List title={t("overview.increases")} items={up} inc /><List title={t("overview.decreases")} items={down} inc={false} /></div>
    </article>
  );
}
