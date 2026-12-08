import { t, t as tr } from "@/lib/i18n";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, Treemap, XAxis, YAxis } from "recharts";
import { SlidersHorizontal, AlertTriangle, BellPlus, Bot, ChevronRight, Download, EyeOff, FileJson, FileSpreadsheet, FileText, UserPlus, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { fmtMoney, fmtMoneyCompact } from "@/lib/finops-data";
import { rangeLabels, type CloudId, type Env, type PlatformRange } from "@/lib/finops-platform-data";
import { useBudget, useDashboard, useDashboardData } from "@/lib/queries";
import { allProviders, teams, useGlobalFilters, type Filters, type Team } from "@/lib/filters";
import { DataTableView, TableToggle } from "./States";
import type { RecommendationDto } from "@/types/finops";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { Tilt } from "./Insights";
import { AnimatedNumber, ChartReveal, MotionBar, MotionDonut } from "@/components/motion";
import { motion } from "framer-motion";

export type { Filters };

const Label = ({ children }: { children: ReactNode }) => <p className="text-[15px] font-medium leading-snug text-foreground">{children}</p>;
const Pill = ({ tone, children }: { tone: "success" | "warning" | "destructive" | "muted"; children: ReactNode }) => {
  const c = { success: "bg-success-soft text-success", warning: "bg-warning-soft text-warning", destructive: "bg-destructive-soft text-destructive", muted: "bg-secondary text-muted-foreground" }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${c}`}>{children}</span>;
};
const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };
const card = "organic-card p-7";
const chartColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

/* ---------- Filter bar ---------- */
export function FilterBar({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const all: CloudId[] = allProviders;
  const services = useDashboard().data?.services ?? [];
  const multi = filters.providers.length === 3;
  const toggle = (p: CloudId) => {
    const next = filters.providers.includes(p) ? filters.providers.filter((x) => x !== p) : [...filters.providers, p];
    onChange({ ...filters, providers: next.length ? next : [p] });
  };
  const exportAs = (kind: "PDF" | "CSV" | "JSON") => {
    if (kind === "PDF") { window.print(); return; }
    const rows = services.map((s) => ({ service: s.name, cost: s.value }));
    const body = kind === "JSON" ? JSON.stringify({ filters, rows }, null, 2) : ["service,cost", ...rows.map((r) => `${r.service},${r.cost}`)].join("\n");
    const url = URL.createObjectURL(new Blob([body], { type: kind === "JSON" ? "application/json" : "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `fern-report.${kind.toLowerCase()}` });
    a.click(); URL.revokeObjectURL(url);
    toast.success(t("platform.kindReportExported", { kind }));
  };
  return (
    <div className="organic-card @container flex min-w-0 max-w-full flex-col items-stretch gap-3 p-3 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 xl:flex-nowrap">
      <Select value={filters.range} onValueChange={(v) => { onChange({ ...filters, range: v as PlatformRange }); if (v === "custom") toast(t("platform.customRangeSep4Oct")); }}>
        <SelectTrigger className="h-9 w-[140px] rounded-xl" aria-label={t("common.dateRange")}><SelectValue /></SelectTrigger>
        <SelectContent>{(Object.keys(rangeLabels) as PlatformRange[]).map((r) => <SelectItem key={r} value={r}>{rangeLabels[r]}</SelectItem>)}</SelectContent>
      </Select>
      <div className="flex items-center gap-1 rounded-xl bg-secondary p-1">
          <button onClick={() => onChange({ ...filters, providers: all })} className={`rounded-lg px-2.5 py-1 text-xs transition-[transform,background-color,color] duration-200 active:scale-95 ${multi ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{t("platform.multiCloud")}</button>
        {all.map((p) => (
          <button key={p} onClick={() => toggle(p)} aria-pressed={filters.providers.includes(p)} className={`rounded-lg px-2.5 py-1 text-xs transition-[transform,background-color,color] duration-200 active:scale-95 ${filters.providers.includes(p) && !multi ? "bg-accent text-foreground" : filters.providers.includes(p) ? "text-foreground hover:bg-accent/50" : "text-muted-foreground/60 line-through hover:text-muted-foreground"}`}>{p}</button>
        ))}
      </div>
      <Select value={filters.env} onValueChange={(v) => onChange({ ...filters, env: v as Env | "All" })}>
        <SelectTrigger className="h-9 w-[140px] rounded-xl" aria-label={t("common.environment")}><SelectValue /></SelectTrigger>
        <SelectContent>{["All", "Production", "Staging", "Development"].map((e) => <SelectItem key={e} value={e}>{e === "All" ? t("platform.allEnvironments") : e}</SelectItem>)}</SelectContent>
      </Select>
      <Popover>
        <PopoverTrigger asChild><Button variant="outline" className="h-9 shrink-0 rounded-xl border-border bg-card shadow-none"><SlidersHorizontal />{t("platform.moreFilters")}{filters.team !== "All" && <span className="rounded-full bg-accent px-1.5 text-[10px]">1</span>}</Button></PopoverTrigger>
        <PopoverContent align="start" className="w-64 space-y-3">
          <Label>{t("common.team")}</Label>
          <Select value={filters.team} onValueChange={(v) => onChange({ ...filters, team: v as Team | "All" })}>
            <SelectTrigger className="h-9 w-full rounded-xl" aria-label={t("common.team")}><SelectValue /></SelectTrigger>
            <SelectContent>{["All", ...teams].map((t) => <SelectItem key={t} value={t}>{t === "All" ? tr("common.allTeams") : t}</SelectItem>)}</SelectContent>
          </Select>
        </PopoverContent>
      </Popover>
      </div>
      <div className="flex shrink-0 items-center gap-2 self-end md:self-center">
        <BudgetAlertDialog />
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" aria-label={t("common.export")} className="rounded-xl border-border bg-card shadow-none"><Download /><span className="hidden @[860px]:inline">{t("common.export")}</span></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => exportAs("PDF")}><FileText />PDF</DropdownMenuItem>
            <DropdownMenuItem onClick={() => exportAs("CSV")}><FileSpreadsheet />CSV</DropdownMenuItem>
            <DropdownMenuItem onClick={() => exportAs("JSON")}><FileJson />JSON</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function BudgetAlertDialog() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("Q4 production budget");
  const defaultBudget = useBudget().data?.defaultBudget ?? 0;
  const [amount, setAmount] = useState<string | null>(null);
  const shownAmount = amount ?? String(defaultBudget);
  const [threshold, setThreshold] = useState(80);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button aria-label={t("platform.budgetAlert")} className="rounded-xl"><BellPlus /><span className="hidden @[860px]:inline">{t("platform.budgetAlert")}</span></Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("platform.createBudgetAlert")}</DialogTitle><DialogDescription>{t("platform.getNotifiedWhenSpendCrosses")}</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5"><Label>{t("platform.alertName")}</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>{t("platform.budgetUsd")}</Label><Input type="number" min={1} value={shownAmount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div className="space-y-3"><div className="flex justify-between"><Label>{t("platform.warnAt")}</Label><span className="metric-numbers text-sm">{threshold}% · {fmtMoney((Number(shownAmount) || 0) * threshold / 100)}</span></div><Slider value={[threshold]} min={50} max={100} step={5} onValueChange={([v]) => setThreshold(v ?? 80)} /></div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
          <Button disabled={!name.trim() || !(Number(shownAmount) > 0)} onClick={() => { setOpen(false); toast.success(t("platform.alertNameSetAtThreshold", { name, threshold })); }}>{t("platform.saveAlert")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Detail drawer ---------- */
export type Detail = { title: string; description: string; rows: [string, string][] } | null;
export function DetailDrawer({ detail, onClose }: { detail: Detail; onClose: () => void }) {
  return (
    <Sheet open={!!detail} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md">
        {detail && <>
          <motion.div layoutId={`detail-${detail.title}`}><SheetHeader><SheetTitle>{detail.title}</SheetTitle><SheetDescription>{detail.description}</SheetDescription></SheetHeader></motion.div>
          <dl className="mt-2 divide-y divide-border px-4">
            {detail.rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="metric-numbers text-right">{v}</dd></div>)}
          </dl>
        </>}
      </SheetContent>
    </Sheet>
  );
}

export function Spark({ data: raw, color, className = "h-10 w-24" }: { data: number[]; color: string; className?: string }) {
  const data = useMemo(() => raw.map((v, i) => ({ i, v })), [raw]);
  return <div className={className} aria-hidden><ResponsiveContainer><LineChart data={data}><Line dataKey="v" stroke={color} strokeWidth={1.5} dot={false} isAnimationActive={false} /></LineChart></ResponsiveContainer></div>;
}

/* ---------- KPI cards ---------- */
export function DenseKpis({ onOpen }: { onOpen: (d: Detail) => void }) {
  const dd = useDashboardData(), k = dd.kpis, o = dd.overview;
  const defaultBudget = useBudget().data?.defaultBudget ?? 0;
  const unitExtra = k.unit;
  const top = k.anomalies[0];
  const s = (n: number) => fmtMoney(n);
  const items = [
    { label: t("common.totalSpend"), n: k.spend.total, f: (n: number) => fmtMoney(n), value: "", pill: <Pill tone={k.spend.mom > 0 ? "warning" : "success"}>{t("platform.valueMomVsPrev", { value: k.spend.mom > 0 ? "+" : "", mom: k.spend.mom })}</Pill>, color: "var(--chart-1)", spark: o.totalSpend.spark,
      subs: [[t("label.dailyBurn"), `${s(k.spend.burn)}/day`], ["EOM projection", s(k.spend.projected)]],
      detail: { title: t("platform.totalMonthlySpend"), description: t("platform.monthToDateSpendAcross"), rows: [["MTD spend", s(k.spend.total)], [t("label.vsPreviousPeriod"), `${k.spend.mom > 0 ? "+" : ""}${k.spend.mom}%`], [t("common.dailyBurnRate"), s(k.spend.burn)], [t("operations.projectedEndOfMonth"), s(k.spend.projected)], [t("label.budgetRemaining"), s(defaultBudget - k.spend.projected)]] } },
    { label: t("platform.idleResourceWaste"), n: k.waste.total, f: (n: number) => `${fmtMoney(n)}/mo`, value: "", pill: <Pill tone="warning">{t("platform.idlecountIdleResources", { idleCount: o.idleCount })}</Pill>, color: "var(--chart-3)", spark: o.idleWaste.spark,
      subs: [[t("label.idleStorage"), `${k.waste.ebs}`], [t("label.idleDbsOversized"), `${k.waste.rds} · ${k.waste.ec2}`]],
      detail: { title: t("platform.idleResourceWaste"), description: t("platform.resourcesCostingMoneyWithoutDoin"), rows: [[t("routes.resources.idleResources"), `${o.idleCount}`], [t("label.idleStorage"), `${k.waste.ebs}`], [t("label.idleDatabases"), `${k.waste.rds}`], [t("label.oversizedComputeCpu25"), `${k.waste.ec2}`], [t("label.monthlyWaste"), s(k.waste.total)]] } },
    { label: t("platform.costAnomalies"), n: k.anomalies.length, f: (n: number) => `${Math.round(n)} active`, value: "", pill: top ? <Pill tone="destructive">{t("platform.critical")}</Pill> : <Pill tone="success">{t("platform.none")}</Pill>, color: "var(--destructive)", spark: o.anomalies.spark,
      subs: [[t("label.topSpike"), top ? `+${top.change}% ${top.provider}` : "—"], [t("label.estImpact"), s(k.anomalies.reduce((a, b) => a + b.impact, 0))]],
      detail: { title: t("platform.costAnomalies"), description: t("platform.detectedSpendDeviationsFromThe"), rows: k.anomalies.flatMap((a) => [[a.title, `+${a.change}%`], [t("platform.impactSince", { since: a.since }), fmtMoney(a.impact)]] as [string, string][]) } },
    { label: t("common.unitEconomics"), n: k.unit.perUser, f: (n: number) => fmtMoney(n, { decimals: 3 }), value: "", pill: <Pill tone="success">{t("platform.perActiveUser")}</Pill>, color: "var(--chart-2)", spark: o.costPerUser.spark,
      subs: [[t("label.perApiRequest"), fmtMoney(k.unit.perRequest, { decimals: 5 })], [t("label.perDeployment"), fmtMoney(unitExtra.perDeployment, { decimals: 2 })], [t("label.perActiveSession"), fmtMoney(unitExtra.perSession, { decimals: 3 })], [t("label.activeUsers"), (k.unit.activeUsers / 1e6).toFixed(2) + "M"]],
      detail: { title: t("common.unitEconomics"), description: t("platform.cloudCostNormalizedByBusiness"), rows: [[t("common.costPerActiveUser"), fmtMoney(k.unit.perUser, { decimals: 4 })], [t("common.costPerApiRequest"), fmtMoney(k.unit.perRequest, { decimals: 6 })], [t("label.costPerDeployment"), fmtMoney(unitExtra.perDeployment, { decimals: 2 })], [t("label.costPerActiveSession"), fmtMoney(unitExtra.perSession, { decimals: 4 })], [t("label.activeUsers30d"), k.unit.activeUsers.toLocaleString("en-US")], ["API requests (30d)", k.unit.requests.toLocaleString("en-US")]] } },
  ];
  return (
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((it) => (
        <Tilt key={it.label}><button onClick={() => onOpen(it.detail as Detail)} className={`${card} subtle-lift group h-full w-full text-left`}>
          <div className="flex items-center justify-between"><motion.span layoutId={`detail-${it.detail.title}`}><Label>{it.label}</Label></motion.span><ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" /></div>
          <div className="mt-3 flex items-end justify-between gap-2"><p className="metric-numbers whitespace-nowrap text-2xl 2xl:text-3xl"><AnimatedNumber value={it.n} format={it.f} /></p><Spark data={it.spark} color={it.color} /></div>
          <div className="mt-2">{it.pill}</div>
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
            {it.subs.map(([a, b]) => <div key={a}><dt className="text-[11px] text-muted-foreground">{a}</dt><dd className="metric-numbers mt-0.5 text-sm">{b}</dd></div>)}
          </dl>
        </button></Tilt>
      ))}
    </section>
  );
}

/* ---------- Cost distribution ---------- */
type View = "service" | "region" | "team" | "daily";
export function CostDistribution() {
  const [view, setView] = useState<View>("service");
  const [asTable, setAsTable] = useState(false);
  const d = useDashboardData();
  const providers = d.providers;
  const services = d.services;
  const total = services.reduce((a, b) => a + b.value, 0);
  const daily = d.daily;
  const pct = (v: number) => total > 0 ? `${((v / total) * 100).toFixed(1)}%` : "—";
  const table = view === "service" ? { columns: [t("common.service"), t("label.cost"), t("label.share")], rows: services.map((s) => [s.name, fmtMoney(s.value), pct(s.value)]) } : view === "region" ? { columns: [t("resourcesTable.region"), ...providers], rows: d.regions.map((r) => [r.region, ...providers.map((p) => fmtMoney(r[p]))]) } : view === "team" ? { columns: [t("common.team"), t("label.cost"), t("label.share")], rows: d.teams.map((s) => [s.name, fmtMoney(s.value), pct(s.value)]) } : { columns: [t("label.day"), t("label.spend")], rows: daily.map((x) => [x.day, fmtMoney(x.spend)]) };
  return (
    <article className={card}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><Label>{t("platform.costDistribution")}</Label><p className="metric-numbers mt-1 text-2xl">{fmtMoney(total)}</p></div>
        <div className="flex flex-wrap items-center gap-2"><Link to="/cost-explorer" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">{t("common.explore")}<ChevronRight className="size-3.5" /></Link><TableToggle on={asTable} onChange={setAsTable} /><div className="flex rounded-xl bg-secondary p-1">
          {([["service", t("label.donutService")], ["region", t("label.stackedRegion")], ["team", t("label.treemapTeam")], ["daily", t("label.dailyTrend")]] as [View, string][]).map(([v, l]) => (
             <button key={v} onClick={() => setView(v)} className={`rounded-lg px-3 py-1 text-xs transition-[transform,background-color,color] duration-200 active:scale-95 ${view === v ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{l}</button>
          ))}
        </div></div>
      </div>
      <ChartReveal className="mt-6 h-80" motionKey={`${view}-${asTable}`}><div aria-live="polite" className="h-full">
        {asTable && <DataTableView caption={t("platform.costDistributionView", { view })} columns={table.columns} rows={table.rows} />}
        {!asTable && view === "service" && (
          <div key="service" className="grid h-full gap-7 md:grid-cols-[1fr_220px]">
            <MotionDonut className="h-full w-full" data={services.map((s, i) => ({ name: s.name, value: s.value, color: chartColors[i] ?? "var(--chart-4)" }))} formatValue={(v) => `${fmtMoney(v)} · ${pct(v)}`} />
            <ul className="hidden flex-col justify-center gap-3 md:flex">{services.map((s, i) => <li key={s.name} className="flex items-center gap-2 text-sm"><span className="size-2 rounded-full" style={{ background: chartColors[i] }} /><span className="flex-1 text-muted-foreground">{s.name}</span><span className="metric-numbers">{pct(s.value)}</span></li>)}</ul>
          </div>
        )}
        {!asTable && view === "region" && (
          <div key="region" className="h-full"><ResponsiveContainer><BarChart data={d.regions}>
            <CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="region" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => fmtMoneyCompact(Number(v))} />
            <Tooltip contentStyle={tip} cursor={{ fill: "var(--secondary)" }} formatter={(v, n) => [fmtMoney(Number(v)), String(n)]} />
            {providers.includes("AWS") && <Bar dataKey="AWS" stackId="a" fill="var(--aws)" isAnimationActive={false} shape={<MotionBar />} />}
            {providers.includes("Azure") && <Bar dataKey="Azure" stackId="a" fill="var(--azure)" isAnimationActive={false} shape={<MotionBar />} />}
            {providers.includes("GCP") && <Bar dataKey="GCP" stackId="a" fill="var(--gcp)" isAnimationActive={false} shape={<MotionBar />} radius={[6, 6, 0, 0]} />}
          </BarChart></ResponsiveContainer></div>
        )}
        {!asTable && view === "team" && (
          <div key="team" className="h-full"><ResponsiveContainer>
            <Treemap data={d.teams.map((t, i) => ({ ...t, fill: chartColors[i % chartColors.length] }))} dataKey="value" nameKey="name" stroke="var(--card)" isAnimationActive={false}
              content={<TreeCell total={total} />}>
              <Tooltip contentStyle={tip} formatter={(v) => [`${fmtMoney(Number(v))} · ${pct(Number(v))}`, t("label.cost")]} />
            </Treemap>
          </ResponsiveContainer></div>
        )}
        {!asTable && view === "daily" && (
          <div key="daily" className="h-full"><ResponsiveContainer><AreaChart data={daily}>
            <CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} interval={4} /><YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => fmtMoneyCompact(Number(v))} />
            <Tooltip contentStyle={tip} formatter={(v) => [fmtMoney(Number(v)), t("label.spend")]} />
            <Area dataKey="spend" stroke="var(--chart-1)" strokeWidth={2} fill="var(--chart-1)" fillOpacity={0.08} isAnimationActive={false} />
          </AreaChart></ResponsiveContainer></div>
        )}
      </div></ChartReveal>
    </article>
  );
}

function TreeCell(p: { x?: number; y?: number; width?: number; height?: number; name?: string; value?: number; fill?: string; total: number }) {
  const { x = 0, y = 0, width = 0, height = 0, name, value = 0, fill, total } = p;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx={10} fill={fill} fillOpacity={0.22} stroke="var(--card)" strokeWidth={3} />
      {width > 70 && height > 40 && <><text x={x + 12} y={y + 22} fill="var(--foreground)" fontSize={12}>{name}</text><text x={x + 12} y={y + 40} fill="var(--muted-foreground)" fontSize={11} fontFamily="var(--font-mono)">{fmtMoney(value)} · {total ? ((value / total) * 100).toFixed(1) : 0}%</text></>}
    </g>
  );
}

/* ---------- Savings feed ---------- */
type RecState = "open" | "remediating" | "done" | "assigned" | "ignored";
export function SavingsFeed() {
  const { reset } = useGlobalFilters();
  const recommendations = useDashboardData().recommendations;
  const [state, setState] = useState<Record<string, RecState>>({});
  const active = recommendations.filter((r) => (state[r.id] ?? "open") !== "ignored" && state[r.id] !== "done");
  const realized = recommendations.filter((r) => state[r.id] === "done").reduce((a, b) => a + b.savings, 0);
  const pending = active.reduce((a, b) => a + b.savings, 0);
  const [confirm, setConfirm] = useState<RecommendationDto | null>(null);
  const remediate = (id: string) => { setState((s) => ({ ...s, [id]: "remediating" })); window.setTimeout(() => { setState((s) => ({ ...s, [id]: "done" })); toast.success(t("platform.remediationApplied")); }, 1200); };
  return (
    <article className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><Label>{t("platform.optimizationRecommendations")}</Label><p className="mt-1 text-[13px] text-muted-foreground">{t("platform.executingAllOpenActionsSaves")}{" "}<span className="metric-numbers text-foreground">{fmtMoney(pending)}/month</span></p></div>
        <div className="text-right"><Label>{t("platform.realized")}</Label><p className="metric-numbers mt-1 text-xl text-success">{fmtMoney(realized)}</p></div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"><motion.div className="h-full origin-left rounded-full bg-success" initial={{ scaleX: 0 }} animate={{ scaleX: Math.min(100, (realized / Math.max(1, realized + pending)) * 100) / 100 }} transition={{ type: "spring", stiffness: 120, damping: 20 }} /></div>
      {recommendations.length === 0 && <div className="mt-6 space-y-3 rounded-xl bg-secondary p-7 text-center"><p className="text-sm text-muted-foreground">{t("platform.noResourcesMatchTheSavings")}</p><Button variant="secondary" onClick={reset}>{t("common.resetFilters")}</Button></div>}
      <ul className="mt-5 divide-y divide-border">
        {recommendations.map((r) => {
          const st = state[r.id] ?? "open";
          return (
             <li key={r.id} className={`flex flex-col gap-3 py-4 transition-[opacity,transform] duration-300 lg:flex-row lg:items-center ${st === "ignored" ? "translate-x-1 opacity-40" : ""}`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium">{r.title}</p><Pill tone={r.impact === "High Impact" ? "warning" : "success"}>{r.impact}</Pill>{st === "assigned" && <Pill tone="muted">{t("platform.assignedTeam", { team: r.team })}</Pill>}{st === "done" && <Pill tone="success">{t("platform.remediated")}</Pill>}</div>
                <p className="mt-1 text-xs text-muted-foreground">{r.detail} · <span className="metric-numbers">{fmtMoney(r.savings)}/mo</span></p>
              </div>
              {st !== "done" && st !== "ignored" && (
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" disabled={st === "remediating"} onClick={() => setConfirm(r)}><Wand2 />{st === "remediating" ? t("platform.applying") : t("platform.remediateWaste")}</Button>
                  <Button size="sm" variant="secondary" disabled={st === "assigned"} onClick={() => { setState((s) => ({ ...s, [r.id]: "assigned" })); toast(t("platform.assignedToTeamTeam", { team: r.team })); }}><UserPlus />{t("common.assign")}</Button>
                  <Button size="icon" variant="ghost" className="size-8" aria-label={t("common.ignore")} onClick={() => setState((s) => ({ ...s, [r.id]: "ignored" }))}><EyeOff /></Button>
                </div>
              )}
              {st === "ignored" && <Button size="sm" variant="ghost" onClick={() => setState((s) => ({ ...s, [r.id]: "open" }))}>{t("platform.restore")}</Button>}
            </li>
          );
        })}
      </ul>
      <Sheet open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {confirm && (<>
            <SheetHeader><SheetTitle>{t("platform.confirmRemediation")}</SheetTitle><SheetDescription>{confirm.title}</SheetDescription></SheetHeader>
            <div className="space-y-5 px-4 pb-6">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-success-soft p-4"><Label>{t("platform.thisAction")}</Label><p className="metric-numbers mt-1 text-xl text-success">{fmtMoney(confirm.savings)}/mo</p></div>
                <div className="rounded-xl bg-secondary p-4"><Label>{t("platform.allOpenActions")}</Label><p className="metric-numbers mt-1 text-xl">{fmtMoney(pending)}/mo</p></div>
              </div>
              <div><Label>{t("platform.cliPreview")}</Label><pre className="mt-2 overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">{`$ fern remediate --id ${confirm.id} \\
    --team ${confirm.team.toLowerCase()} --dry-run=false
✓ plan: ${confirm.detail}`}</pre></div>
              <div><Label>{t("platform.terraformPreview")}</Label><pre className="mt-2 overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">{`resource "fern_optimization" "${confirm.id}" {
  action      = "apply"
  owner_team  = "${confirm.team}"
  max_savings = ${confirm.savings}
  # ${confirm.title}
}`}</pre></div>
              <div className="flex gap-2"><Button className="flex-1" onClick={() => { remediate(confirm.id); setConfirm(null); }}><Wand2 />{t("platform.applyRemediation")}</Button><Button variant="secondary" onClick={() => setConfirm(null)}>{t("common.cancel")}</Button></div>
            </div>
          </>)}
        </SheetContent>
      </Sheet>
    </article>
  );
}

/* ---------- Kubernetes health ---------- */
export function K8sHealth({ onOpen }: { onOpen: (d: Detail) => void }) {
  const { cluster, ticker: tickerSeed } = useDashboardData();
  const [cpu, setCpu] = useState(cluster.cpu);
  const [mem, setMem] = useState(cluster.memory);
  const [ticker, setTicker] = useState(() => tickerSeed.slice(0, 4).map((t, i) => ({ t, ago: [12, 26, 41, 58][i]! })));
  useEffect(() => {
    const id = window.setInterval(() => {
      setCpu((v) => Math.min(92, Math.max(60, v + Math.round((Math.random() - 0.5) * 4))));
      setMem((v) => Math.min(85, Math.max(50, v + Math.round((Math.random() - 0.5) * 3))));
      setTicker((list) => [{ t: tickerSeed[Math.floor(Math.random() * tickerSeed.length)]!, ago: 0 }, ...list.map((x) => ({ ...x, ago: x.ago + 1 }))].slice(0, 5));
    }, 8000);
    return () => window.clearInterval(id);
  }, [tickerSeed]);
  const bars = [["CPU allocation", cpu, cpu > 85 ? "var(--warning)" : "var(--chart-1)", `${cpu}%`], [t("widgets.memoryUtilization"), mem, "var(--chart-2)", `${mem}%`], [t("label.podHealth"), (cluster.podsHealthy / cluster.podsTotal) * 100, "var(--success)", `${cluster.podsHealthy}/${cluster.podsTotal}`]] as const;
  return (
    <article className={`${card} flex h-full flex-col`}>
      <button className="flex w-full items-start justify-between text-left" onClick={() => onOpen({ title: cluster.name, description: t("platform.kubernetesClusterDetails"), rows: [[t("resourcesTable.region"), cluster.region], [t("label.version"), cluster.version], [t("widgets.nodes"), `${cluster.nodes}`], ["CPU allocation", `${cpu}%`], [t("widgets.memoryUtilization"), `${mem}%`], [t("label.podsHealthy"), `${cluster.podsHealthy}/${cluster.podsTotal}`], [t("label.podsPending"), "2 (ImagePullBackOff)"]] })}>
        <div><motion.span layoutId={`detail-${cluster.name}`}><Label>{t("platform.kubernetesCluster")}</Label></motion.span><p className="mt-1 font-medium">{cluster.name}</p><p className="metric-numbers text-xs text-muted-foreground">{t("platform.regionVersionNodesNodes", { region: cluster.region, version: cluster.version, nodes: cluster.nodes })}</p></div>
        <div className="flex shrink-0 items-center gap-2"><span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">{t("platform.demoTelemetry")}</span><Pill tone="success"><span className="mr-1.5 size-1.5 rounded-full bg-success text-success" />{t("common.healthy")}</Pill></div>
      </button>
      <div className="mt-6 space-y-4">
        {bars.map(([l, v, c, t]) => (
          <div key={l}><div className="flex justify-between text-xs"><span className="text-muted-foreground">{l}</span><span className="metric-numbers">{t}</span></div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><motion.div className="h-full origin-left rounded-full" initial={{ scaleX: 0 }} animate={{ scaleX: v / 100 }} style={{ background: c }} transition={{ type: "spring", stiffness: 120, damping: 20 }} /></div></div>
        ))}
      </div>
      <div className="mt-6 border-t border-border pt-4">
        <div className="flex items-center gap-2"><Bot className="size-3.5 text-muted-foreground" /><Label>{t("platform.liveAutomation")}</Label></div>
        <ul className="mt-3 space-y-2.5">
          {ticker.map((x, i) => <motion.li layout="position" key={`${x.t}-${i}-${x.ago}`} initial={i === 0 ? { opacity: 0, y: -4 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }} className="flex justify-between gap-3 text-xs"><span className={i === 0 ? "text-foreground" : "text-muted-foreground"}>{x.t}</span><span className="metric-numbers shrink-0 text-muted-foreground">{x.ago === 0 ? t("platform.now") : t("platform.agoMAgo", { ago: x.ago })}</span></motion.li>)}
        </ul>
      </div>
    </article>
  );
}

export function AnomalyStrip({ onOpen }: { onOpen: (d: Detail) => void }) {
  const a = useDashboard().data?.kpis.anomalies[0];
  if (!a) return null;
  return (
    <button onClick={() => onOpen({ title: a.title, description: t("platform.last3DaysVsThe"), rows: [[t("label.change"), `+${a.change}%`], [t("label.estMonthlyImpact"), fmtMoney(a.impact)], [t("label.detected"), a.since], [t("label.suggestedAction"), "Enable CDN caching for media container"]] })} className="group flex w-full items-center gap-3 rounded-2xl bg-destructive-soft px-4 py-1.5 text-left text-[13px] transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-destructive-soft/80 active:scale-[0.99]">
      <AlertTriangle className="size-4 shrink-0 text-destructive" />
      <motion.span layoutId={`detail-${a.title}`} className="flex-1"><span className="font-medium text-destructive">{t("platform.anomaly")}</span> <span className="text-foreground">{t("platform.unexpectedChangeSpikeInTitle", { change: a.change, title: a.title })}</span></motion.span>
      <ChevronRight className="size-4 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1" />
    </button>
  );
}
