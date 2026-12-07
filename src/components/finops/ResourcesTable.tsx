import { t } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, Ban, ChevronLeft, ChevronRight, Columns3, Download, Lightbulb, Rows3, Search, Server, Tag, Users } from "lucide-react";
import { toast } from "sonner";
import { fmtMoney, fmtMoneyCompact } from "@/lib/finops-data";
import { teams } from "@/lib/filters";
import { useResource, useResources } from "@/lib/queries";
import { useTableDensity } from "@/lib/density";
import { CardSkeleton, DataTableView, EmptyState, ErrorState, PageHero, StatusBadge, TableToggle } from "./States";
import type { ResourceRow } from "@/types/finops";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { motion } from "framer-motion";
import { AnimatedNumber, ChartReveal } from "@/components/motion";

export type SortKey = "name" | "provider" | "service" | "region" | "environment" | "team" | "monthlyCost" | "cpuAvg" | "memAvg" | "status";
export interface TableSearch { q: string; sort: string; dir: string; page: number; size: number; id: string; status: string; service: string; ids?: string }

const columns: { k: SortKey; label: string; num?: boolean }[] = [
  { k: "name", get label() { return t("common.name"); } }, { k: "provider", get label() { return t("common.provider"); } }, { k: "service", get label() { return t("common.service"); } }, { k: "region", get label() { return t("resourcesTable.region"); } },
  { k: "environment", get label() { return t("common.environment"); } }, { k: "team", get label() { return t("common.team"); } }, { k: "monthlyCost", get label() { return t("common.costMo"); }, num: true },
  { k: "cpuAvg", get label() { return t("resourcesTable.cpuAvg"); }, num: true }, { k: "memAvg", get label() { return t("resourcesTable.memoryAvg"); }, num: true }, { k: "status", get label() { return t("common.status"); } },
];
const sortKeys = columns.map((c) => c.k);
const tone = { Running: "success", Warning: "warning", Idle: "idle" } as const;
const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };
const Label = ({ children }: { children: ReactNode }) => <p className="text-[15px] font-medium leading-snug text-foreground">{children}</p>;

/** Clamp raw URL values into safe table state. */
export function normalizeTable(s: TableSearch) {
  return {
    q: s.q.slice(0, 100),
    sort: (sortKeys as string[]).includes(s.sort) ? (s.sort as SortKey) : "monthlyCost",
    dir: s.dir === "asc" ? "asc" : "desc",
    size: [25, 50, 100].includes(s.size) ? s.size : 25,
    page: Math.max(1, Math.floor(s.page) || 1),
    status: ["Running", "Idle", "Warning"].includes(s.status) ? s.status : "All",
    service: s.service || "All",
    id: s.id,
    ids: (s.ids ?? "").split(",").filter(Boolean).slice(0, 200),
  } as const;
}

export function toCsv(rows: ResourceRow[]) {
  const esc = (v: string | number) => { const t = String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return [["id", "name", "provider", "service", "sku", "region", "environment", "team", "monthly_cost_usd", "cpu_avg_pct", "mem_avg_pct", "status"].join(","),
    ...rows.map((r) => [r.id, r.name, r.provider, r.service, r.sku, r.region, r.environment, r.team, r.monthlyCost, r.cpuAvg, r.memAvg, r.status].map(esc).join(","))].join("\n");
}

type Bulk = "tag" | "assign" | "stop" | null;

export function ResourcesWorkspace({ search, setSearch, presetStatus }: { search: TableSearch; setSearch: (p: Partial<TableSearch>) => void; presetStatus?: string }) {
  const s = normalizeTable(search);
  const effStatus = presetStatus ?? s.status;
  const q = useResources();
  const [text, setText] = useState(s.q);
  const [hidden, setHidden] = useState<Set<SortKey>>(new Set());
  const { compact, toggle: toggleDensity, py } = useTableDensity();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<Bulk>(null);
  const [bulkValue, setBulkValue] = useState("");

  useEffect(() => setText(s.q), [s.q]);
  useEffect(() => { if (text === s.q) return; const t = window.setTimeout(() => setSearch({ q: text, page: 1 }), 300); return () => window.clearTimeout(t); }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = q.data?.items ?? [];
  const services = useMemo(() => [...new Set(items.map((r) => r.service))].sort(), [items]);
  const filtered = useMemo(() => {
    const needle = s.q.toLowerCase();
    const rows = items.filter((r) => (!s.ids.length || s.ids.includes(r.id)) && (effStatus === "All" || r.status === effStatus) && (s.service === "All" || r.service === s.service) && (!needle || `${r.name} ${r.id} ${r.service} ${r.region} ${r.team} ${r.sku}`.toLowerCase().includes(needle)));
    const dir = s.dir === "asc" ? 1 : -1;
    return rows.sort((a, b) => { const x = a[s.sort], y = b[s.sort]; return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * dir; });
  }, [items, s.q, s.status, s.service, s.sort, s.dir, s.ids]);
  const pages = Math.max(1, Math.ceil(filtered.length / s.size));
  const page = Math.min(s.page, pages);
  const rows = filtered.slice((page - 1) * s.size, page * s.size);
  const visible = columns.filter((c) => !hidden.has(c.k));
  const selectedRows = items.filter((r) => selected.has(r.id));
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));

  if (q.isPending) return <CardSkeleton h="h-96" />;
  if (q.isError) return <ErrorState message={t("resourcesTable.weCouldntLoadResourcesCheck")} onRetry={() => q.refetch()} />;
  const d = q.data;

  const exportSelected = () => {
    const url = URL.createObjectURL(new Blob([toCsv(selectedRows)], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `fern-resources-${selectedRows.length}.csv` });
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    toast.success(t("resourcesTable.exportedCountResources", { count: selectedRows.length }));
  };
  const confirmBulk = () => {
    const n = selectedRows.length;
    toast.success(bulk === "tag" ? t("resourcesTable.tagBulkvalueQueuedForCount", { bulkValue, count: n }) : bulk === "assign" ? t("resourcesTable.countResourcesAssignedToBulkvalu", { count: n, bulkValue }) : t("resourcesTable.stopRequestedForCountResources", { count: n }));
    setBulk(null); setBulkValue(""); setSelected(new Set());
  };

  return (
    <div className="space-y-8">
      <PageHero label={t("resourcesTable.resourcesInView")} value={<AnimatedNumber value={d.count} format={(n) => n.toLocaleString("en-US")} />} change={t("resourcesTable.amountMonthlyCost", { amount: fmtMoney(d.monthlyTotal) })} description={t("resourcesTable.searchSortAndInspectEvery")} />
      <div className="grid gap-7 sm:grid-cols-3">
        <Stat label={t("common.resources")} value={d.count.toLocaleString("en-US")} />
        <Stat label={t("resourcesTable.monthlyCostLast30Days")} value={fmtMoney(d.monthlyTotal)} />
        <Stat label={t("common.spendInSelectedPeriod")} value={fmtMoney(d.periodTotal)} />
      </div>

      <article className="organic-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-4">
          <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-input bg-secondary px-3 sm:max-w-72">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input aria-label={t("resourcesTable.searchResources")} className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("resourcesTable.searchNameRegionTeam")} />
          </label>
          {!presetStatus && (
            <Select value={s.status} onValueChange={(v) => setSearch({ status: v, page: 1 })}>
              <SelectTrigger className="h-10 w-[130px] rounded-xl" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
              <SelectContent>{["All", "Running", "Warning", "Idle"].map((x) => <SelectItem key={x} value={x}>{x === "All" ? t("resourcesTable.allStatuses") : x}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <Select value={s.service} onValueChange={(v) => setSearch({ service: v, page: 1 })}>
            <SelectTrigger className="h-10 w-[150px] rounded-xl" aria-label={t("common.service")}><SelectValue /></SelectTrigger>
            <SelectContent>{["All", ...services].map((x) => <SelectItem key={x} value={x}>{x === "All" ? t("resourcesTable.allServices") : x}</SelectItem>)}</SelectContent>
          </Select>
          <div className="ml-auto flex gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="secondary" className="h-10 rounded-xl" aria-label={t("resourcesTable.columns")}><Columns3 /><span className="hidden sm:inline">{t("resourcesTable.columns")}</span></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t("resourcesTable.showColumns")}</DropdownMenuLabel><DropdownMenuSeparator />
                {columns.filter((c) => c.k !== "name").map((c) => (
                  <DropdownMenuCheckboxItem key={c.k} checked={!hidden.has(c.k)} onSelect={(e) => e.preventDefault()} onCheckedChange={(on) => setHidden((h) => { const n = new Set(h); if (on) n.delete(c.k); else n.add(c.k); return n; })}>{c.label}</DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="secondary" className="h-10 rounded-xl" aria-pressed={compact} onClick={toggleDensity}><Rows3 /><span className="hidden sm:inline">{compact ? t("resourcesTable.comfortable") : t("resourcesTable.compact")}</span></Button>
          </div>
        </div>

        {s.ids.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-y border-border bg-secondary px-4 py-2 text-sm">
            <span>{t("resourcesTable.showingCountResourceValueFrom", { count: s.ids.length, value: s.ids.length > 1 ? "s" : "" })}</span>
            <Button size="sm" variant="ghost" className="ml-auto h-10" onClick={() => setSearch({ ids: "", page: 1 })}>{t("resourcesTable.showAllResources")}</Button>
          </div>
        )}
        {selected.size > 0 && (
          <div role="toolbar" aria-label={t("common.bulkActions")} className="flex flex-wrap items-center gap-2 border-y border-border bg-secondary px-4 py-2">
            <span className="text-sm">{t("resourcesTable.sizeSelected", { size: selected.size })}</span>
            <Button size="sm" variant="ghost" className="h-10" onClick={() => setBulk("tag")}><Tag />{t("resourcesTable.tag")}</Button>
            <Button size="sm" variant="ghost" className="h-10" onClick={() => { setBulkValue(teams[0]!); setBulk("assign"); }}><Users />{t("common.assignToTeam")}</Button>
            <Button size="sm" variant="ghost" className="h-10" onClick={() => setBulk("stop")}><Ban />{t("common.stop")}</Button>
            <Button size="sm" variant="ghost" className="h-10" onClick={exportSelected}><Download />{t("resourcesTable.exportSelected")}</Button>
            <Button size="sm" variant="ghost" className="ml-auto h-10 text-muted-foreground" onClick={() => setSelected(new Set())}>{t("common.clear")}</Button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="p-4"><EmptyState icon={Server} title={t("resourcesTable.noResourcesMatchTheseFilters")} action={t("resourcesTable.clearSearchAndQuickFilters")} onAction={() => { setText(""); setSearch({ q: "", status: "All", service: "All", ids: "", page: 1 }); }} /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-sm">
              <caption className="sr-only">{t("resourcesTable.cloudResources")}</caption>
              <thead className="font-mono text-[10px] text-muted-foreground">
                <tr>
                  <th scope="col" className="sticky left-0 z-10 w-12 bg-card px-3"><Checkbox aria-label={t("resourcesTable.selectAllOnPage")} className="size-5" checked={allOnPage} onCheckedChange={(on) => setSelected((cur) => { const n = new Set(cur); rows.forEach((r) => (on ? n.add(r.id) : n.delete(r.id))); return n; })} /></th>
                  {visible.map((c) => (
                    <th key={c.k} scope="col" aria-sort={s.sort === c.k ? (s.dir === "asc" ? "ascending" : "descending") : "none"} className={`whitespace-nowrap px-3 font-medium ${c.k === "name" ? "sticky left-12 z-10 bg-card" : ""} ${c.num ? "text-right" : ""}`}>
                      <button className="inline-flex min-h-10 items-center gap-1 hover:text-foreground" onClick={() => setSearch({ sort: c.k, dir: s.sort === c.k && s.dir === "desc" ? "asc" : "desc" })}>
                        {c.label}{s.sort === c.k && (s.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, index) => (
                  <motion.tr layout={index < 25 ? "position" : false} key={r.id} data-resource-row={r.id} tabIndex={0} className="group cursor-pointer border-t border-border hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring" onKeyDown={(e) => { if (e.currentTarget === e.target && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.currentTarget.focus(); setSearch({ id: r.id }); } }} onClick={(e) => { e.currentTarget.focus(); setSearch({ id: r.id }); }}>
                    <td className={`sticky left-0 z-10 bg-card px-3 ${py} group-hover:bg-secondary`} onClick={(e) => e.stopPropagation()}>
                      <Checkbox aria-label={t("resourcesTable.selectName", { name: r.name })} className="size-5" checked={selected.has(r.id)} onCheckedChange={(on) => setSelected((cur) => { const n = new Set(cur); if (on) n.add(r.id); else n.delete(r.id); return n; })} />
                    </td>
                    {visible.map((c) => <Cell key={c.k} k={c.k} r={r} py={py} num={c.num} />)}
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-3 text-sm text-muted-foreground">
          <span className="metric-numbers">{t("resourcesTable.valueMinOfCount", { value: filtered.length ? (page - 1) * s.size + 1 : 0, min: Math.min(page * s.size, filtered.length), count: filtered.length })}</span>
          <Select value={String(s.size)} onValueChange={(v) => setSearch({ size: Number(v), page: 1 })}>
            <SelectTrigger className="h-10 w-[110px] rounded-xl" aria-label={t("resourcesTable.rowsPerPage")}><SelectValue /></SelectTrigger>
            <SelectContent>{[25, 50, 100].map((n) => <SelectItem key={n} value={String(n)}>{n} / page</SelectItem>)}</SelectContent>
          </Select>
          <div className="ml-auto flex items-center gap-1">
            <Button size="icon" variant="ghost" className="size-10" aria-label={t("resourcesTable.previousPage")} disabled={page <= 1} onClick={() => setSearch({ page: page - 1 })}><ChevronLeft /></Button>
            <span className="metric-numbers px-2">{page} / {pages}</span>
            <Button size="icon" variant="ghost" className="size-10" aria-label={t("resourcesTable.nextPage")} disabled={page >= pages} onClick={() => setSearch({ page: page + 1 })}><ChevronRight /></Button>
          </div>
        </div>
      </article>

      <AlertDialog open={bulk !== null} onOpenChange={(o) => !o && setBulk(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{bulk === "tag" ? t("resourcesTable.tagResources") : bulk === "assign" ? t("common.assignToTeam") : t("resourcesTable.stopResources")}</AlertDialogTitle>
            <AlertDialogDescription>{t("resourcesTable.thisAppliesToCountSelected", { count: selectedRows.length })}</AlertDialogDescription>
          </AlertDialogHeader>
          {bulk === "tag" && <Input autoFocus value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} placeholder="key:value, e.g. owner:platform" maxLength={60} aria-label={t("resourcesTable.tag")} />}
          {bulk === "assign" && (
            <Select value={bulkValue} onValueChange={setBulkValue}>
              <SelectTrigger className="h-10 w-full rounded-xl" aria-label={t("common.team")}><SelectValue /></SelectTrigger>
              <SelectContent>{teams.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={bulk === "tag" && !bulkValue.trim()} onClick={confirmBulk}>{bulk === "stop" ? t("resourcesTable.stopResources") : t("resourcesTable.confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ResourceDrawer id={s.id} onClose={() => setSearch({ id: "" })} />
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="organic-card p-7"><Label>{label}</Label><p className="metric-numbers mt-2 text-2xl" aria-live="polite">{value}</p></div>
);

function Cell({ k, r, py, num }: { k: SortKey; r: ResourceRow; py: string; num?: boolean | undefined }) {
  const cls = `px-3 ${py} ${num ? "metric-numbers text-right" : ""}`;
  if (k === "name") return <td className={`sticky left-12 z-10 max-w-[220px] bg-card px-3 ${py} group-hover:bg-secondary`}><motion.p layoutId={`resource-title-${r.id}`} className="truncate font-medium">{r.name}</motion.p><p className="truncate text-[11px] text-muted-foreground">{r.sku}</p></td>;
  if (k === "monthlyCost") return <td className={cls}>{fmtMoney(r.monthlyCost)}</td>;
  if (k === "cpuAvg" || k === "memAvg") return <td className={`${cls} ${k === "cpuAvg" && r.cpuAvg < 25 ? "text-warning" : ""}`}>{r[k]}%</td>;
  if (k === "status") return <td className={cls}><StatusBadge tone={tone[r.status]}>{r.status}</StatusBadge></td>;
  return <td className={`${cls} whitespace-nowrap text-muted-foreground`}>{r[k]}</td>;
}

export function focusResourceRow(id: string): boolean {
  const row = Array.from(document.querySelectorAll<HTMLElement>("[data-resource-row]")).find((el) => el.dataset["resourceRow"] === id);
  row?.focus();
  return Boolean(row);
}

function ResourceDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useResource(id || undefined);
  const [costTable, setCostTable] = useState(false);
  const [utilTable, setUtilTable] = useState(false);
  const sourceId = useRef(id);
  useEffect(() => { if (id) sourceId.current = id; }, [id]);
  const d = q.data;
  const axis = { tick: { fontSize: 10, fill: "var(--muted-foreground)" }, tickLine: false, axisLine: false } as const;
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl" onCloseAutoFocus={(e) => { if (focusResourceRow(sourceId.current)) e.preventDefault(); }}>
        {q.isPending && <div className="p-4"><CardSkeleton h="h-64" /></div>}
        {q.isError && <div className="p-4"><ErrorState message={t("resourcesTable.weCouldntLoadThisResource")} onRetry={() => q.refetch()} /></div>}
        {q.isSuccess && !d && <><SheetHeader><SheetTitle>{t("resourcesTable.resourceNotFound")}</SheetTitle><SheetDescription>{t("resourcesTable.theLinkPointsToA")}</SheetDescription></SheetHeader></>}
        {d && <>
          <SheetHeader>
            <motion.div layoutId={`resource-title-${d.resource.id}`}><SheetTitle className="break-all">{d.resource.name}</SheetTitle></motion.div>
            <SheetDescription>{d.resource.provider} {d.resource.service} · {d.resource.sku} · {d.resource.region}</SheetDescription>
          </SheetHeader>
          <div className="space-y-4 px-4 pb-6">
            {d.rightsizing && (
              <div className="rounded-xl bg-success-soft p-4 text-sm">
                <p className="flex items-center gap-2 font-medium text-success"><Lightbulb className="size-4" />{t("resourcesTable.rightSizingSuggestion")}</p>
                <p className="mt-1">{t("resourcesTable.actionCpuAvgCpuavg", { action: d.rightsizing.action, cpuAvg: d.resource.cpuAvg })}</p>
                {d.rightsizing.saving > 0 && <p className="metric-numbers mt-1">{t("resourcesTable.estSavingAmountMo", { amount: fmtMoney(d.rightsizing.saving) })}</p>}
              </div>
            )}
            <Tabs defaultValue="overview">
              <TabsList className="grid h-auto w-full grid-cols-5">
                {["overview", "cost", "utilization", "tags", "activity"].map((t) => <TabsTrigger key={t} value={t} className="min-h-10 px-1 text-xs capitalize">{t}</TabsTrigger>)}
              </TabsList>
              <TabsContent value="overview">
                <dl className="divide-y divide-border">
                  {([[t("common.status"), <StatusBadge key="s" tone={tone[d.resource.status]}>{d.resource.status}</StatusBadge>], [t("label.monthlyCost"), fmtMoney(d.resource.monthlyCost)], [t("common.environment"), d.resource.environment], [t("common.team"), d.resource.team], [t("resourcesTable.region"), d.resource.region], ["CPU avg", `${d.resource.cpuAvg}%`], [t("resourcesTable.memoryAvg"), `${d.resource.memAvg}%`], [t("label.resourceId"), d.resource.id]] as [string, ReactNode][]).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="metric-numbers text-right">{v}</dd></div>
                  ))}
                </dl>
              </TabsContent>
              <TabsContent value="cost">
                <div className="flex items-center justify-between"><Label>{t("resourcesTable.dailyCostLast90Days")}</Label><TableToggle on={costTable} onChange={setCostTable} /></div>
                <div className="mt-3 h-64">
                  {costTable ? <DataTableView caption={t("resourcesTable.dailyCost")} columns={[t("label.day"), t("label.cost")]} rows={d.cost.map((c) => [c.day, fmtMoney(c.cost, { decimals: 2 })])} /> :
                  <ChartReveal className="h-full" motionKey={`${id}-cost`}><ResponsiveContainer><AreaChart data={d.cost} margin={{ left: -6, right: 8 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} /><XAxis dataKey="day" {...axis} minTickGap={28} /><YAxis {...axis} width={48} tickFormatter={(v) => fmtMoneyCompact(Number(v))} />
                    <Tooltip contentStyle={tip} formatter={(v) => [fmtMoney(Number(v), { decimals: 2 }), t("label.cost")]} />
                    <Area dataKey="cost" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.1} strokeWidth={1.5} isAnimationActive={false} />
                  </AreaChart></ResponsiveContainer></ChartReveal>}
                </div>
              </TabsContent>
              <TabsContent value="utilization">
                <div className="flex items-center justify-between"><Label>{t("resourcesTable.cpuAndMemoryLast90")}</Label><TableToggle on={utilTable} onChange={setUtilTable} /></div>
                <div className="mt-3 h-64">
                  {utilTable ? <DataTableView caption={t("resourcesTable.utilization")} columns={[t("label.day"), "CPU %", t("label.memory")]} rows={d.util.map((u) => [u.day, u.cpu.toFixed(0), u.mem.toFixed(0)])} /> :
                  <ChartReveal className="h-full" motionKey={`${id}-util`}><ResponsiveContainer><LineChart data={d.util} margin={{ left: -6, right: 8 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="2 4" vertical={false} /><XAxis dataKey="day" {...axis} minTickGap={28} /><YAxis {...axis} width={40} domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                    <Tooltip contentStyle={tip} formatter={(v, n) => [`${Number(v).toFixed(0)}%`, String(n)]} />
                    <Line dataKey="cpu" name="CPU" stroke="var(--chart-2)" dot={false} strokeWidth={1.5} isAnimationActive={false} /><Line dataKey="mem" name={t("widgets.memory")} stroke="var(--chart-3)" dot={false} strokeWidth={1.5} isAnimationActive={false} />
                  </LineChart></ResponsiveContainer></ChartReveal>}
                </div>
              </TabsContent>
              <TabsContent value="tags">
                <ul className="flex flex-wrap gap-2 pt-2">{Object.entries(d.tags).map(([k, v]) => <li key={k} className="rounded-full border border-border bg-secondary px-3 py-1.5 text-xs"><span className="text-muted-foreground">{k}:</span> {v}</li>)}</ul>
              </TabsContent>
              <TabsContent value="activity">
                <ol className="space-y-3 pt-2">{d.activity.map((a, i) => <li key={i} className="flex gap-3 text-sm"><span className="metric-numbers w-14 shrink-0 text-xs text-muted-foreground">{a.day}</span><StatusBadge tone={a.tone}>{a.text}</StatusBadge></li>)}</ol>
              </TabsContent>
            </Tabs>
          </div>
        </>}
      </SheetContent>
    </Sheet>
  );
}
