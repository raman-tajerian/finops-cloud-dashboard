import { t, tLabel } from "@/lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDown, ArrowUp, ArrowUpRight, BellRing, MessageSquare, Radar, UserRound, Workflow } from "lucide-react";
import { toast } from "sonner";
import { fmtMoney, fmtMoneyCompact } from "@/lib/finops-data";
import { useAnomalies, useSettings } from "@/lib/queries";
import { allProviders, useGlobalFilters } from "@/lib/filters";
import { useSession } from "@/lib/session-store";
import { ANOMALY_STATUSES, SEVERITY_RANK, isActiveAnomaly } from "@/data/anomalies";
import { fmtDemoDate } from "@/data/resources";
import { DEFAULT_WORKFLOW, anomalyTimeline, assignAnomaly, bulkAnomalyStatus, bulkAssignAnomalies, commentAnomaly, fmtAuditTime, setAnomalyStatus } from "@/lib/workflow";
import type { AnomalyDto, AnomalySeverity, AnomalyStatus } from "@/types/workflow";
import type { MemberDto } from "@/types/finops";
import { CardSkeleton, DataTableView, EmptyState, ErrorState, StatusBadge, TableToggle } from "./States";
import { Gated, allowOrExplain, useCan } from "./RoleGate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ChartReveal, StaggerItem, StaggerList } from "@/components/motion";

export interface AnomalySearch { astatus: string; asev: string; aowner: string; aprov: string; aq: string; asort: string; anomaly: string }
export const ANOMALY_SEARCH_DEFAULTS: AnomalySearch = { astatus: "All", asev: "All", aowner: "All", aprov: "All", aq: "", asort: "impact-desc", anomaly: "" };

type Row = AnomalyDto & { assigneeName: string };
type SortKey = "impact" | "age" | "severity";
const SORT_KEYS: SortKey[] = ["impact", "age", "severity"];
const sortValue: Record<SortKey, (r: Row) => number> = { impact: (r) => r.impact, age: (r) => r.ageDays, severity: (r) => SEVERITY_RANK[r.severity] };
const severityTone: Record<AnomalySeverity, "critical" | "warning" | "idle"> = { High: "critical", Medium: "warning", Low: "idle" };
const statusTone: Record<AnomalyStatus, "critical" | "warning" | "success" | "idle"> = { New: "critical", Investigating: "warning", Resolved: "success", "False positive": "idle" };
const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };
const Demo = () => <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{t("common.demo")}</span>;
const UNASSIGNED = "none";
/** Links to other pages carry the global filters and currency only, never this table's own URL state. */
const globalOnly = (p: { range?: string; providers?: string[]; env?: string; team?: string; cur?: string; lang?: string }) => ({ range: p.range, providers: p.providers, env: p.env, team: p.team, cur: p.cur, lang: p.lang });

/** Anomaly investigation view: filters, sorting and bulk actions in the URL; workflow state is session-only. */
export function AnomalyInvestigation({ search, setSearch }: { search: AnomalySearch; setSearch: (p: Partial<AnomalySearch>) => void }) {
  const q = useAnomalies(), settings = useSettings();
  const { reset } = useGlobalFilters();
  const workflow = useSession((s) => s.anomalies), sessionMembers = useSession((s) => s.settings.members);
  const members: MemberDto[] = sessionMembers ?? settings.data?.members ?? [];
  const [text, setText] = useState(search.aq);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<{ kind: "status"; value: AnomalyStatus } | { kind: "assign"; value: string } | null>(null);
  const [announce, setAnnounce] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const canStatus = useCan("anomaly.status");

  useEffect(() => { const t = window.setTimeout(() => { if (text !== search.aq) setSearch({ aq: text }); }, 300); return () => window.clearTimeout(t); }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setText(search.aq), [search.aq]);

  const rows: Row[] = useMemo(() => (q.data?.items ?? []).map((a) => {
    const w = workflow[a.id] ?? DEFAULT_WORKFLOW;
    return { ...a, status: w.status, assignee: w.assignee, assigneeName: w.assignee ? members.find((m) => m.id === w.assignee)?.name ?? w.assignee : t("anomalyWorkflow.unassigned") };
  }), [q.data, workflow, members]);

  if (q.isPending) return <div className="grid gap-7"><CardSkeleton h="h-12" /><CardSkeleton h="h-48" /></div>;
  if (q.isError || !q.data) return <ErrorState message={t("anomalyWorkflow.weCouldntLoadAnomaliesCheck")} onRetry={() => q.refetch()} />;

  const [rawKey, rawDir] = search.asort.split("-");
  const key: SortKey = SORT_KEYS.includes(rawKey as SortKey) ? (rawKey as SortKey) : "impact", dir = rawDir === "asc" ? 1 : -1;
  const needle = search.aq.trim().toLowerCase();
  const list = rows
    .filter((r) => (search.astatus === "All" || r.status === search.astatus) && (search.asev === "All" || r.severity === search.asev) && (search.aprov === "All" || r.provider === search.aprov)
      && (search.aowner === "All" || (search.aowner === UNASSIGNED ? r.assignee === null : r.assignee === search.aowner))
      && (!needle || `${r.title} ${r.service} ${r.resourceId} ${r.cause} ${r.assigneeName}`.toLowerCase().includes(needle)))
    .sort((a, b) => (sortValue[key](a) - sortValue[key](b)) * dir || b.impact - a.impact || a.id.localeCompare(b.id));
  const active = rows.filter((r) => isActiveAnomaly(r.status)).length;
  const picked = list.filter((r) => selected.includes(r.id));
  const open = rows.find((r) => r.id === search.anomaly) ?? null;
  const filtered = Object.entries(ANOMALY_SEARCH_DEFAULTS).some(([k, v]) => k !== "asort" && k !== "anomaly" && search[k as keyof AnomalySearch] !== v);
  const memberOf = (id: string) => (id === UNASSIGNED ? null : members.find((m) => m.id === id) ?? null);
  const openRow = (r: Row) => { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setSearch({ anomaly: r.id }); };
  const changeStatus = (r: Row, status: AnomalyStatus) => { if (!allowOrExplain("anomaly.status")) return; if (setAnomalyStatus(r, status)) { setAnnounce(t("anomalyWorkflow.announceStatus", { title: r.title, status: tLabel(status) })); toast(t("anomalyWorkflow.statusSetToStatusDemo", { status })); } };
  const changeAssignee = (r: Row, id: string) => { if (!allowOrExplain("anomaly.assign")) return; const m = memberOf(id); if (assignAnomaly(r, m)) { setAnnounce(`${r.title}: ${m ? t("anomalyWorkflow.announceAssigned", { name: m.name }) : t("label.assignmentRemoved")}`); toast(m ? t("anomalyWorkflow.assignedToNameDemo", { name: m.name }) : t("anomalyWorkflow.assignmentRemovedDemo")); } };
  const confirmBulk = () => {
    if (!pending) return;
    if (!allowOrExplain(pending.kind === "status" ? "anomaly.status" : "anomaly.assign")) { setPending(null); return; }
    const n = pending.kind === "status" ? bulkAnomalyStatus(picked, pending.value) : bulkAssignAnomalies(picked, memberOf(pending.value));
    const what = pending.kind === "status" ? `status ${pending.value}` : memberOf(pending.value) ? `assignee ${memberOf(pending.value)!.name}` : t("label.noAssignee");
    setAnnounce(t("anomalyWorkflow.announceBulk", { count: n, what })); toast.success(t("anomalyWorkflow.countOfCount2AnomaliesUpdated", { count: n, count2: picked.length, what }));
    setPending(null); setSelected([]);
  };
  const sortBy = (k: SortKey) => setSearch({ asort: `${k}-${key === k && dir === -1 ? "asc" : "desc"}` });
  const SortHead = ({ k, label, right }: { k: SortKey; label: string; right?: boolean }) => (
    <th scope="col" aria-sort={key === k ? (dir === 1 ? "ascending" : "descending") : "none"} className={`py-2 font-medium ${right ? "text-right" : ""}`}>
      <button type="button" className="inline-flex min-h-10 items-center gap-1 rounded-lg hover:text-foreground" onClick={() => sortBy(k)}>{label}{key === k && (dir === 1 ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />)}</button>
    </th>
  );
  const filterSelect = (label: string, value: string, onChange: (v: string) => void, options: [string, string][]) => (
    <Select value={value} onValueChange={onChange}><SelectTrigger className="h-10 w-full rounded-xl sm:w-40" aria-label={label}><SelectValue /></SelectTrigger><SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
  );

  return (
    <section className="organic-card min-w-0 p-7" aria-label={t("common.anomalies")}>
      <p role="status" aria-live="polite" className="sr-only">{announce}</p>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0"><p className="flex flex-wrap items-center gap-2 text-[15px] font-medium leading-snug">{t("anomalyWorkflow.activeAnomalies")}{" "}<span className="metric-numbers" data-testid="active-anomalies">{active}</span><span className="font-normal text-muted-foreground">{t("anomalyWorkflow.ofCountDetected", { count: rows.length })}</span><Demo /></p>
          <p className="mt-1 text-[13px] text-muted-foreground">{t("anomalyWorkflow.sameAnomaliesAsOverviewLast")}</p></div>
        <Button asChild variant="ghost" size="sm" className="h-10"><Link to="/model-insights" search={(p) => ({ ...globalOnly(p), tab: "detection" })}>{t("anomalyWorkflow.seeModelDetection")}</Link></Button>
      </div>

      <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap">
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder={t("anomalyWorkflow.searchAnomalies")} aria-label={t("anomalyWorkflow.searchAnomalies")} className="h-10 rounded-xl sm:w-56" />
        {filterSelect(t("label.statusFilter"), search.astatus, (v) => setSearch({ astatus: v }), [["All", t("resourcesTable.allStatuses")], ...ANOMALY_STATUSES.map((s): [string, string] => [s, tLabel(s)])])}
        {filterSelect(t("label.severityFilter"), search.asev, (v) => setSearch({ asev: v }), [["All", t("label.allSeverities")], ["High", t("label.high")], ["Medium", t("label.medium")], ["Low", t("label.low")]])}
        {filterSelect(t("label.assigneeFilter"), search.aowner, (v) => setSearch({ aowner: v }), [["All", t("label.allAssignees")], [UNASSIGNED, t("anomalyWorkflow.unassigned")], ...members.map((m): [string, string] => [m.id, m.name])])}
        {filterSelect(t("label.providerFilter"), search.aprov, (v) => setSearch({ aprov: v }), [["All", t("label.allProviders")], ...allProviders.map((p): [string, string] => [p, p])])}
        {filtered && <Button variant="ghost" className="h-10" onClick={() => setSearch({ astatus: "All", asev: "All", aowner: "All", aprov: "All", aq: "" })}>{t("common.clear")}</Button>}
      </div>

      {picked.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-secondary p-3" role="region" aria-label={t("common.bulkActions")}>
          <p className="text-sm font-medium">{t("anomalyWorkflow.countSelected", { count: picked.length })}</p>
          <Gated action="anomaly.status"><Select value="" onValueChange={(v) => setPending({ kind: "status", value: v as AnomalyStatus })}><SelectTrigger className="h-10 w-44 rounded-xl bg-card" aria-label={t("anomalyWorkflow.changeStatusOfSelected")}><SelectValue placeholder={t("anomalyWorkflow.changeStatus")} /></SelectTrigger><SelectContent>{ANOMALY_STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></Gated>
          <Gated action="anomaly.assign"><Select value="" onValueChange={(v) => setPending({ kind: "assign", value: v })}><SelectTrigger className="h-10 w-44 rounded-xl bg-card" aria-label={t("anomalyWorkflow.assignSelected")}><SelectValue placeholder={t("common.assign")} /></SelectTrigger><SelectContent><SelectItem value={UNASSIGNED}>{t("anomalyWorkflow.unassigned")}</SelectItem>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select></Gated>
          <Button variant="ghost" className="h-10" onClick={() => setSelected([])}>{t("anomalyWorkflow.clearSelection")}</Button>
        </div>
      )}

      {rows.length === 0 ? <div className="mt-5"><EmptyState icon={BellRing} title={t("anomalyWorkflow.noCostIncreasesMeetThe")} action={t("common.resetFilters")} onAction={reset} /></div>
        : list.length === 0 ? <div className="mt-5"><EmptyState icon={BellRing} title={t("anomalyWorkflow.noAnomaliesMatchTheseTable")} action={t("anomalyWorkflow.clearTableFilters")} onAction={() => setSearch({ astatus: "All", asev: "All", aowner: "All", aprov: "All", aq: "" })} /></div> : (
        <div className="mt-4 overflow-x-auto">
          <table className="density-table w-full min-w-[900px] text-left text-sm">
            <caption className="sr-only">{t("anomalyWorkflow.anomaliesWithSeverityImpactAge")}</caption>
            <thead className="text-xs text-muted-foreground"><tr>
              <th scope="col" className="w-10 py-2"><Checkbox aria-label={t("anomalyWorkflow.selectAllAnomalies")} checked={picked.length === list.length ? true : picked.length ? "indeterminate" : false} onCheckedChange={(v) => setSelected(v === true ? list.map((r) => r.id) : [])} /></th>
              <th scope="col" className="py-2 font-medium">{t("common.anomaly")}</th>
              <SortHead k="severity" label={t("common.severity")} />
              <SortHead k="impact" label={t("anomalyWorkflow.impactMo")} right />
              <th scope="col" className="py-2 text-right font-medium">{t("anomalyWorkflow.deviation")}</th>
              <SortHead k="age" label={t("anomalyWorkflow.age")} right />
              <th scope="col" className="py-2 pl-4 font-medium">{t("common.status")}</th>
              <th scope="col" className="py-2 font-medium">{t("anomalyWorkflow.assignee")}</th>
            </tr></thead>
            <tbody>{list.map((r) => (
              <tr key={r.id} className="cursor-pointer border-t border-border/40 hover:bg-secondary/50 focus-visible:bg-secondary/50" onClick={() => openRow(r)} tabIndex={0} aria-label={t("common.openTitle", { title: r.title })} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openRow(r); } }}>
                <td className="py-3" onClick={(e) => e.stopPropagation()}><Checkbox aria-label={t("anomalyWorkflow.selectTitle", { title: r.title })} checked={selected.includes(r.id)} onCheckedChange={(v) => setSelected((s) => (v === true ? [...s, r.id] : s.filter((x) => x !== r.id)))} /></td>
                <td className="py-3 pr-3"><p className="font-medium">{r.provider} {r.service}</p>
                  <p className="text-xs text-muted-foreground">{r.date} · <Link to="/resources" search={(p) => ({ ...globalOnly(p), tab: "list", id: r.resourceId })} state={{ drilldown: true } as never} onClick={(e) => e.stopPropagation()} className="underline-offset-2 hover:text-foreground hover:underline" aria-label={t("anomalyWorkflow.openResourceResourceidOnResource", { resourceId: r.resourceId })}>{r.resourceId}</Link></p></td>
                <td className="py-3 pr-3"><StatusBadge tone={severityTone[r.severity]}>{r.severity}</StatusBadge></td>
                <td className="metric-numbers py-3 text-right">{fmtMoney(r.impact)}</td>
                <td className="metric-numbers py-3 text-right text-destructive">+{r.change}%</td>
                <td className="metric-numbers py-3 text-right">{r.ageDays} d</td>
                <td className="py-3 pl-4 pr-3" onClick={(e) => e.stopPropagation()}>
                  {canStatus ? (
                    <Select value={r.status} onValueChange={(v) => changeStatus(r, v as AnomalyStatus)}>
                      <SelectTrigger className="h-10 w-40 rounded-xl" aria-label={t("anomalyWorkflow.statusForTitle", { title: r.title })}><SelectValue /></SelectTrigger>
                      <SelectContent>{ANOMALY_STATUSES.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent>
                    </Select>
                  ) : <Gated action="anomaly.status" dim={false}><StatusBadge tone={statusTone[r.status]}>{r.status}</StatusBadge></Gated>}
                </td>
                <td className="py-3 text-muted-foreground">{r.assigneeName}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <AnomalyDrawer row={open} members={members} onClose={() => setSearch({ anomaly: "" })} returnFocus={() => opener.current?.isConnected && opener.current.focus()} onStatus={changeStatus} onAssign={changeAssignee} announce={setAnnounce} />
      <AlertDialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{pending?.kind === "status" ? t("anomalyWorkflow.changeCountAnomaliesToValue", { count: picked.length, value: pending.value }) : t("anomalyWorkflow.assignCountAnomaliesToValue", { count: picked.length, value: pending ? memberOf(pending.value)?.name ?? "nobody" : "" })}</AlertDialogTitle>
            <AlertDialogDescription>{t("anomalyWorkflow.demoTheChangeLastsFor")}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction onClick={confirmBulk}>{t("common.confirmDemo")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

const timelineIcon = { detection: Radar, status: Workflow, assignment: UserRound, comment: MessageSquare } as const;

function AnomalyDrawer({ row, members, onClose, returnFocus, onStatus, onAssign, announce }: { row: Row | null; members: MemberDto[]; onClose: () => void; returnFocus: () => void; onStatus: (r: Row, s: AnomalyStatus) => void; onAssign: (r: Row, id: string) => void; announce: (s: string) => void }) {
  const [table, setTable] = useState(false);
  const [draft, setDraft] = useState("");
  const w = useSession((s) => (row ? s.anomalies[row.id] : undefined)) ?? DEFAULT_WORKFLOW;
  useEffect(() => setDraft(""), [row?.id]);
  const addComment = () => { if (!row || !allowOrExplain("anomaly.comment")) return; if (commentAnomaly(row, draft)) { setDraft(""); announce(t("anomalyWorkflow.announceComment", { title: row.title })); toast(t("anomalyWorkflow.commentAddedDemo")); } };
  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg" onCloseAutoFocus={(e) => { e.preventDefault(); returnFocus(); }}>
        {row && (<>
          <SheetHeader className="shrink-0 border-b border-border/60 p-6 pr-12"><SheetTitle>{row.title}</SheetTitle><SheetDescription>{t("anomalyWorkflow.dateChangeAmountMoImpact", { date: row.date, change: row.change, amount: fmtMoney(row.impact) })}</SheetDescription>
            <div className="flex flex-wrap items-center gap-2 pt-1"><StatusBadge tone={severityTone[row.severity]}>{t("anomalyWorkflow.severitySeverity", { severity: row.severity })}</StatusBadge><StatusBadge tone={statusTone[row.status]}>{row.status}</StatusBadge><span className="text-xs text-muted-foreground">{t("anomalyWorkflow.agedaysDaysOld", { ageDays: row.ageDays })}</span></div>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-6">
            <section aria-label={t("anomalyWorkflow.investigation")} className="grid gap-4 rounded-2xl bg-secondary p-4">
              <p className="flex items-center gap-2 text-sm font-medium">{t("anomalyWorkflow.investigation")}{" "}<Demo /></p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-1.5"><span className="text-xs text-muted-foreground" id="an-status-label">{t("common.status")}</span>
                  <Gated action="anomaly.status" className="flex w-full"><Select value={row.status} onValueChange={(v) => onStatus(row, v as AnomalyStatus)}><SelectTrigger className="h-10 w-full rounded-xl bg-card" aria-labelledby="an-status-label"><SelectValue /></SelectTrigger><SelectContent>{ANOMALY_STATUSES.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select></Gated></div>
                <div className="grid gap-1.5"><span className="text-xs text-muted-foreground" id="an-owner-label">{t("anomalyWorkflow.assignee")}</span>
                  <Gated action="anomaly.assign" className="flex w-full"><Select value={row.assignee ?? UNASSIGNED} onValueChange={(v) => onAssign(row, v)}><SelectTrigger className="h-10 w-full rounded-xl bg-card" aria-labelledby="an-owner-label"><SelectValue /></SelectTrigger><SelectContent><SelectItem value={UNASSIGNED}>{t("anomalyWorkflow.unassigned")}</SelectItem>{members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}{row.assignee && !members.some((m) => m.id === row.assignee) && <SelectItem value={row.assignee}>{row.assigneeName}</SelectItem>}</SelectContent></Select></Gated></div>
              </div>
              <Button asChild variant="secondary" className="h-10 justify-self-start bg-card"><Link to="/resources" search={(p) => ({ ...globalOnly(p), tab: "list", id: row.resourceId })} state={{ drilldown: true } as never}>{t("common.open")}{" "}{row.resourceId}{" "}{t("anomalyWorkflow.onResources")}<ArrowUpRight /></Link></Button>
            </section>

            <section aria-label={t("anomalyWorkflow.expectedBandVsActual")}>
              <div className="flex items-center justify-between"><p className="text-sm font-medium">{t("anomalyWorkflow.expectedBandVsActual21")}</p><TableToggle on={table} onChange={setTable} /></div>
              <div className="mt-3 h-56">
                {table ? <DataTableView caption={t("anomalyWorkflow.dailyActualVsExpectedBand")} columns={[t("label.day"), t("label.actual"), t("label.expectedLow"), t("label.expectedHigh")]} rows={row.series.map((p) => [p.day, fmtMoney(p.actual), fmtMoney(p.low), fmtMoney(p.high)])} /> : (
                  <ChartReveal className="h-full" motionKey={row.id}><ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={row.series.map((p) => ({ ...p, band: [p.low, p.high] }))} margin={{ left: 0, right: 8, top: 4 }}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} interval={4} />
                      <YAxis width={52} tickFormatter={(v: number) => fmtMoneyCompact(Number(v))} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tip} formatter={(v) => (Array.isArray(v) ? `${fmtMoney(Number(v[0]))} – ${fmtMoney(Number(v[1]))}` : fmtMoney(Number(v)))} />
                      <Area dataKey="band" name={t("label.expectedBand")} stroke="none" fill="var(--chart-2)" fillOpacity={0.25} isAnimationActive={false} />
                      <Line dataKey="actual" name={t("label.actual")} stroke="var(--chart-3)" strokeWidth={2} dot={false} isAnimationActive={false} />
                    </ComposedChart>
                  </ResponsiveContainer></ChartReveal>
                )}
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-secondary p-3"><dt className="text-xs text-muted-foreground">{t("anomalyWorkflow.expected3Days")}</dt><dd className="metric-numbers mt-1">{fmtMoney(row.expected)}</dd></div>
                <div className="rounded-xl bg-destructive-soft p-3"><dt className="text-xs text-muted-foreground">{t("anomalyWorkflow.actual3Days")}</dt><dd className="metric-numbers mt-1 text-destructive">{fmtMoney(row.actual)}</dd></div>
              </dl>
              <p className="mt-4 text-sm"><span className="font-medium">{t("anomalyWorkflow.probableCause")}</span> {row.cause}</p>
            </section>

            <section aria-label={t("anomalyWorkflow.comments")} className="grid gap-3">
              <p className="flex items-center gap-2 text-sm font-medium">{t("anomalyWorkflow.comments2")}{" "}{w.comments.length} <Demo /></p>
              <Gated action="anomaly.comment" className="grid w-full gap-2">
                <label htmlFor="an-comment" className="sr-only">{t("anomalyWorkflow.addAComment")}</label>
                <Textarea id="an-comment" value={draft} maxLength={500} rows={3} placeholder={t("anomalyWorkflow.addANoteForYour")} onChange={(e) => setDraft(e.target.value)} className="rounded-xl" />
                <Button className="h-10 justify-self-start" variant="secondary" disabled={!draft.trim()} onClick={addComment}>{t("anomalyWorkflow.addComment")}</Button>
              </Gated>
              {w.comments.length === 0 ? <p className="text-sm text-muted-foreground">{t("anomalyWorkflow.noCommentsYetNotesStay")}</p> : (
                <ul className="grid gap-2">{w.comments.map((c) => <li key={c.id} className="rounded-xl bg-secondary p-3 text-sm"><p className="text-xs text-muted-foreground">{t("anomalyWorkflow.authorDateAtUtc", { author: c.author, date: fmtDemoDate(c.at.slice(0, 10)), at: c.at.slice(11, 16) })}</p><p className="mt-1 whitespace-pre-wrap break-words">{c.text}</p></li>)}</ul>
              )}
            </section>

            <section aria-label={t("anomalyWorkflow.timeline")}>
              <p className="text-sm font-medium">{t("anomalyWorkflow.timeline")}</p>
              <StaggerList className="mt-3 grid gap-0">
                <ol className="grid">{anomalyTimeline(row, w).map((e, i) => { const I = timelineIcon[e.kind]; return (
                  <li key={e.id} tabIndex={0} className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"><StaggerItem index={i} className="flex gap-3 py-2">
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-secondary" aria-hidden><I className="size-3.5 text-muted-foreground" strokeWidth={1.5} /></span>
                    <div className="min-w-0"><p className="break-words text-sm">{e.kind === "comment" ? t("anomalyWorkflow.commentText", { text: e.text }) : e.text}</p><p className="text-xs text-muted-foreground">{t("anomalyWorkflow.dateUtcActor", { date: fmtAuditTime(e.at), actor: e.actor })}</p></div>
                  </StaggerItem></li>
                ); })}</ol>
              </StaggerList>
            </section>
          </div>
        </>)}
      </SheetContent>
    </Sheet>
  );
}
