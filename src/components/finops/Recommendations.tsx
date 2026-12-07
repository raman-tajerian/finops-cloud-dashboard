import { t } from "@/lib/i18n";
import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BellOff, Check, Copy, EyeOff, Lightbulb, PlayCircle, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { fmtMoney, fmtMoneyCompact } from "@/lib/finops-data";
import { useSavings } from "@/lib/queries";
import { teams } from "@/lib/filters";
import { useGlobalFilters } from "@/lib/filters";
import { useNavigate } from "@tanstack/react-router";
import { fmtDemoDate, snoozeUntil, SNOOZE_OPTIONS } from "@/data/resources";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { recStatus, useSession, type RecStatus } from "@/lib/session-store";
import { setRecommendationStatus } from "@/lib/workflow";
import { Gated, allowOrExplain } from "./RoleGate";
import type { Level, SavingCategory, SavingItemDto, SavingsDto } from "@/types/finops";
import { CardBoundary, CardSkeleton, DataTableView, EmptyState, ErrorState, PageHero, TableToggle } from "./States";
import { Button } from "@/components/ui/button";
import { AnimatedNumber, MotionBar } from "@/components/motion";
import { motion } from "framer-motion";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export interface RecSearch { cat: string; effort: string; risk: string; status: string; sort: string }
export const categories: SavingCategory[] = ["Idle resources", "Right-sizing", "Reserved / Savings Plans", "Storage tiering", "Unused volumes and IPs", "Scheduling"];
const levels: Level[] = ["Low", "Medium", "High"];
const statuses: RecStatus[] = ["Open", "In progress", "Done", "Ignored", "Snoozed"];
const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12, color: "var(--foreground)" };
const Demo = () => <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{t("common.demo")}</span>;
const Pill = ({ c, children }: { c: string; children: ReactNode }) => <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${c}`}>{children}</span>;
const levelTone: Record<Level, string> = { Low: "bg-success-soft text-success", Medium: "bg-warning-soft text-warning", High: "bg-destructive-soft text-destructive" };
const statusTone: Record<RecStatus, string> = { Open: "bg-secondary text-foreground", "In progress": "bg-warning-soft text-warning", Done: "bg-success-soft text-success", Ignored: "bg-secondary text-muted-foreground", Snoozed: "bg-secondary text-muted-foreground" };

/** Status sets locked by the page sub-tabs; "tracker" shows the summary instead of a list. */
const tabStatuses: Record<string, RecStatus[]> = { open: ["Open"], "in-progress": ["In progress"], done: ["Done", "Ignored", "Snoozed"] };

export function RecommendationsWorkspace({ search, setSearch, tab }: { search: RecSearch; setSearch: (p: Partial<RecSearch>) => void; tab: string }) {
  const q = useSavings();
  if (q.isPending) return <div className="grid gap-7"><CardSkeleton h="h-20" /><CardSkeleton h="h-64" /></div>;
  if (q.isError || !q.data) return <ErrorState message={t("recommendations.weCouldntLoadRecommendationsChec")} onRetry={() => q.refetch()} />;
  return <CardBoundary onReset={() => q.refetch()}><Workspace d={q.data} search={search} setSearch={setSearch} tab={tab} /></CardBoundary>;
}

function Workspace({ d, search, setSearch, tab }: { d: SavingsDto; search: RecSearch; setSearch: (p: Partial<RecSearch>) => void; tab: string }) {
  const { reset } = useGlobalFilters();
  const navigate = useNavigate();
  const recs = useSession((s) => s.recs);
  const [review, setReview] = useState<SavingItemDto | null>(null);
  const [ignore, setIgnore] = useState<SavingItemDto | null>(null);
  const [assign, setAssign] = useState<SavingItemDto | null>(null);
  const st = (id: string) => recStatus(recs, id);
  const open = d.items.filter((i) => st(i.id) === "Open" || st(i.id) === "In progress").reduce((a, b) => a + b.savings, 0);
  const done = d.items.filter((i) => st(i.id) === "Done").reduce((a, b) => a + b.savings, 0);
  /** Guarded and audited in src/lib/workflow.ts; returns false when the demo role may not change statuses. */
  const setStatus = (id: string, status: RecStatus, extra: { team?: string; reason?: string; snoozedUntil?: string } = {}) => allowOrExplain("recommendation.status") && setRecommendationStatus({ id, title: d.items.find((i) => i.id === id)?.title ?? id }, status, extra);

  const lock = tabStatuses[tab];
  const list = d.items
    .filter((i) => (search.cat === "All" || i.category === search.cat) && (search.effort === "All" || i.effort === search.effort) && (search.risk === "All" || i.risk === search.risk) && (lock ? lock.includes(st(i.id)) : search.status === "All" || st(i.id) === search.status))
    .sort((a, b) => (search.sort === "savings-asc" ? a.savings - b.savings : b.savings - a.savings));
  const filtersOn = search.cat !== "All" || search.effort !== "All" || search.risk !== "All" || search.status !== "All";

  const summary = (
      <section className="organic-card p-7 md:p-8" aria-label={t("recommendations.savingsSummary")}>
        <div className="grid gap-7 sm:grid-cols-3">
          <div><p className="text-[13px] text-muted-foreground">{t("recommendations.openSavings")}</p><p className="mt-1 metric-numbers text-[30px] leading-none">{fmtMoney(open)}<span className="text-base text-muted-foreground">/mo</span></p></div>
          <div><p className="flex items-center gap-2 text-[13px] text-muted-foreground">{t("recommendations.doneThisSession")}{" "}<Demo /></p><p className="mt-1 metric-numbers text-[30px] leading-none text-success">{fmtMoney(done)}</p></div>
          <div><p className="text-[13px] text-muted-foreground">{t("recommendations.monthlyTarget")}</p><p className="mt-1 metric-numbers text-[30px] leading-none">{fmtMoney(d.target)}</p></div>
        </div>
        <div className="mt-6">
          <div className="mb-2 flex justify-between text-xs text-muted-foreground"><span>{t("recommendations.progressTowardTarget")}</span><span className="tabular-nums">{d.target ? Math.round((done / d.target) * 100) : 0}%</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={d.target ? Math.round((done / d.target) * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full origin-left rounded-full bg-success transition-transform duration-500" style={{ transform: `scaleX(${d.target ? Math.min(100, (done / d.target) * 100) / 100 : 0})` }} />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{t("recommendations.targetValueOfTotalPotential", { value: Math.round(d.targetShare * 100), amount: fmtMoney(d.total) })}</p>
        </div>
      </section>
  );

  const listSection = (
        <section className="organic-card min-w-0 p-7" aria-label={t("common.recommendations")}>
          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect label={t("recommendations.category")} value={search.cat} options={categories} onChange={(v) => setSearch({ cat: v })} />
            <FilterSelect label={t("recommendations.effort")} value={search.effort} options={levels} onChange={(v) => setSearch({ effort: v })} />
            <FilterSelect label={t("recommendations.risk")} value={search.risk} options={levels} onChange={(v) => setSearch({ risk: v })} />
            {!lock && <FilterSelect label={t("common.status")} value={search.status} options={statuses} onChange={(v) => setSearch({ status: v })} />}
            <Select value={search.sort} onValueChange={(v) => setSearch({ sort: v })}>
              <SelectTrigger className="h-10 w-auto min-w-40 rounded-xl" aria-label={t("common.sort")}><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="savings-desc">{t("recommendations.savingsHighToLow")}</SelectItem><SelectItem value="savings-asc">{t("recommendations.savingsLowToHigh")}</SelectItem></SelectContent>
            </Select>
          </div>
          {list.length === 0 ? (
            <div className="mt-5"><EmptyState icon={Lightbulb} title={d.items.length ? t("recommendations.noRecommendationsHaveTheStatus") : t("recommendations.noSavingsFoundForThe")} action={!d.items.length ? t("common.resetFilters") : filtersOn ? t("common.clearFilters") : t("recommendations.viewSavingsTracker")} onAction={() => { if (!d.items.length) reset(); else if (filtersOn) setSearch({ cat: "All", effort: "All", risk: "All", status: "All" }); else navigate({ to: "/recommendations", search: (p: Record<string, unknown>) => ({ ...p, tab: "tracker" }) } as never); }} /></div>
          ) : (
            <ul className="mt-5 divide-y divide-border">
              {list.map((i, index) => {
                const s = st(i.id);
                return (
                  <motion.li layout={index < 25 ? "position" : false} key={i.id} className={`flex flex-col gap-3 py-4 lg:flex-row lg:items-center ${s === "Ignored" || s === "Snoozed" ? "opacity-60" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><motion.p layoutId={`recommendation-${i.id}`} className="text-sm font-medium">{i.title}</motion.p><Pill c={statusTone[s]}>{s}</Pill>{s === "Snoozed" && recs[i.id]?.snoozedUntil && <Pill c="bg-secondary text-muted-foreground">{t("recommendations.snoozedUntilDateDemo", { date: fmtDemoDate(recs[i.id]!.snoozedUntil!) })}</Pill>}{recs[i.id]?.team && <Pill c="bg-secondary text-muted-foreground">{recs[i.id]!.team}</Pill>}</div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{i.category}</span>
                        <Link to="/resources" search={(prev: Record<string, unknown>) => ({ ...prev, ids: i.resourceIds.join(","), tab: "list" }) as never} className="underline-offset-2 hover:underline">{t("recommendations.countResourceValue", { count: i.resourceIds.length, value: i.resourceIds.length > 1 ? "s" : "" })}</Link>
                        <span>{t("recommendations.effort")}{" "}<Pill c={levelTone[i.effort]}>{i.effort}</Pill></span>
                        <span>{t("recommendations.risk")}{" "}<Pill c={levelTone[i.risk]}>{i.risk}</Pill></span>
                        <span className="tabular-nums">{t("recommendations.confidenceConfidence", { confidence: i.confidence })}</span>
                      </p>
                    </div>
                    <p className="metric-numbers shrink-0 text-sm font-medium">{fmtMoney(i.savings)}/mo</p>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      <Button size="sm" className="h-10" onClick={() => setReview(i)}>{t("recommendations.review")}</Button>
                      <Gated action="recommendation.status" className="inline-flex flex-wrap gap-1.5">
                      {s === "Open" && <Button size="sm" variant="secondary" className="h-10" onClick={() => { if (setStatus(i.id, "In progress")) toast(t("recommendations.markedInProgressDemo")); }}><PlayCircle />{t("common.inProgress")}</Button>}
                      {s === "In progress" && <Button size="sm" variant="secondary" className="h-10" onClick={() => { if (setStatus(i.id, "Done")) toast.success(t("recommendations.markedDoneDemo")); }}><Check />{t("common.done")}</Button>}
                      {(s === "Open" || s === "In progress") && <>
                        <Button size="icon" variant="ghost" className="size-10" aria-label={t("common.assignToTeam")} onClick={() => setAssign(i)}><UserPlus /></Button>
                        <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-10" aria-label={t("recommendations.snooze")}><BellOff /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{SNOOZE_OPTIONS.map((d) => <DropdownMenuItem key={d} onSelect={() => { const until = snoozeUntil(d); if (setStatus(i.id, "Snoozed", { snoozedUntil: until })) toast(t("recommendations.snoozedUntilDateDemo2", { date: fmtDemoDate(until) })); }}>{t("recommendations.snoozeValueDays", { value: d })}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
                        <Button size="icon" variant="ghost" className="size-10" aria-label={t("common.ignore")} onClick={() => setIgnore(i)}><EyeOff /></Button>
                      </>}
                      {(s === "Ignored" || s === "Snoozed" || s === "Done") && <Button size="sm" variant="ghost" className="h-10" onClick={() => setStatus(i.id, "Open")}>{t("common.reopen")}</Button>}
                      </Gated>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </section>
  );

  return (
    <div className="grid gap-8">
      {tab === "open" && <PageHero label={t("recommendations.openSavingsOpportunity")} value={<><AnimatedNumber value={open} format={fmtMoney} /><span className="text-xl text-muted-foreground">/mo</span></>} change={`${d.items.filter((i) => st(i.id) === "Open" || st(i.id) === "In progress").length} actions to review`} description={t("recommendations.prioritizedActionsWithClearEffor")} />}
      {summary}
      {tab === "tracker" ? (
        <div className="grid gap-7 xl:grid-cols-2">
          <Tracker d={d} open={open} />
          <Rules d={d} />
        </div>
      ) : (
        listSection
      )}

      <ReviewDrawer item={review} onClose={() => setReview(null)} />
      <IgnoreDialog item={ignore} onClose={() => setIgnore(null)} onConfirm={(reason) => { if (setStatus(ignore!.id, "Ignored", { reason })) toast(t("recommendations.ignoredDemo")); setIgnore(null); }} />
      <AssignDialog item={assign} onClose={() => setAssign(null)} onConfirm={(team) => { if (setStatus(assign!.id, recStatus(recs, assign!.id), { team })) toast(t("recommendations.assignedToTeamDemo", { team })); setAssign(null); }} />
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-10 w-auto min-w-32 rounded-xl" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="All">{t("recommendations.allLabel", { label: label.toLowerCase() })}</SelectItem>{options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function Tracker({ d, open }: { d: SavingsDto; open: number }) {
  const [table, setTable] = useState(false);
  const data = d.tracker.map((m, i) => (i === d.tracker.length - 1 ? { ...m, potential: open } : m));
  return (
    <section className="organic-card p-7" aria-label={t("common.savingsTracker")}>
      <div className="flex items-start justify-between gap-3">
        <div><p className="flex items-center gap-2 text-[15px] font-medium">{t("common.savingsTracker")}{" "}<Demo /></p><p className="mt-1 text-[13px] text-muted-foreground">{t("recommendations.realizedSeededDemoVsPotential")}</p></div>
        <TableToggle on={table} onChange={setTable} />
      </div>
      <div className="mt-4 flex gap-5 text-xs text-muted-foreground"><span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-chart-2" />{t("recommendations.potential")}</span><span className="inline-flex items-center gap-2"><span className="size-2 rounded-full bg-chart-1" />{t("recommendations.realizedDemo")}</span></div>
      <div className="mt-3 h-60">
        {table ? <DataTableView caption={t("recommendations.savingsPerMonth")} columns={[t("label.month"), t("recommendations.realizedDemo"), t("recommendations.potential")]} rows={data.map((m) => [m.month, fmtMoney(m.realized), fmtMoney(m.potential)])} /> : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: 0, right: 8, top: 4 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="month" tickFormatter={(v: string) => v.slice(0, 3)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
              <YAxis width={48} tickFormatter={(v: number) => fmtMoneyCompact(Number(v))} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tip} formatter={(v) => fmtMoney(Number(v))} cursor={{ fill: "var(--secondary)" }} />
              <Bar dataKey="potential" name={t("recommendations.potential")} fill="var(--chart-2)" fillOpacity={0.78} isAnimationActive={false} shape={<MotionBar />} radius={[6, 6, 0, 0]} />
              <Bar dataKey="realized" name={t("recommendations.realizedDemo")} fill="var(--chart-1)" isAnimationActive={false} shape={<MotionBar />} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

function Rules({ d }: { d: SavingsDto }) {
  return (
    <details className="organic-card p-7">
      <summary className="cursor-pointer text-[15px] font-medium">{t("recommendations.howSavingsAreCalculated")}</summary>
      <ul className="mt-4 space-y-3 text-[13px] text-muted-foreground">
        {d.rules.map((r) => <li key={r.category}><span className="font-medium text-foreground">{r.category}</span> — {r.rule}{" "}{t("recommendations.effort")}{" "}{r.effort}{t("recommendations.risk2")}{" "}{r.risk}{t("recommendations.confidence")}{" "}{r.confidence}%.</li>)}
        <li>{t("recommendations.eachResourceCountsInOne")}</li>
      </ul>
    </details>
  );
}

function snippet(i: SavingItemDto) {
  return `# ${i.title}
resource "fern_optimization" "${i.id}" {
  category    = "${i.category}"
  owner_team  = "${i.team}"
  resources   = [${i.resourceIds.map((r) => `"${r}"`).join(", ")}]
  est_savings = ${i.savings}
}

$ fern optimize apply --id ${i.id} --dry-run`;
}

function ReviewDrawer({ item, onClose }: { item: SavingItemDto | null; onClose: () => void }) {
  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {item && (<>
          <motion.div layoutId={`recommendation-${item.id}`}><SheetHeader><SheetTitle>{item.title}</SheetTitle><SheetDescription>{item.category} · {item.detail}</SheetDescription></SheetHeader></motion.div>
          <div className="space-y-5 px-4 pb-6">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-success-soft p-4"><p className="text-xs text-muted-foreground">{t("recommendations.estimatedSaving")}</p><p className="metric-numbers mt-1 text-xl text-success">{fmtMoney(item.savings)}/mo</p></div>
              <div className="rounded-xl bg-secondary p-4"><p className="text-xs text-muted-foreground">{t("recommendations.effortRiskConfidence")}</p><p className="mt-1 text-sm font-medium">{item.effort} · {item.risk} · {item.confidence}%</p></div>
            </div>
            <div>
              <p className="text-sm font-medium">{t("recommendations.affectedResourcesCount", { count: item.resourceIds.length })}</p>
              <ul className="mt-2 flex flex-wrap gap-1.5">{item.resourceIds.map((r) => <li key={r}><Link to="/resources" search={{ id: r } as never} className="inline-flex rounded-full bg-secondary px-2.5 py-1 font-mono text-[11px] hover:bg-muted">{r}</Link></li>)}</ul>
              <Button asChild size="sm" variant="secondary" className="mt-3 h-10"><Link to="/resources" search={{ ids: item.resourceIds.join(",") } as never}>{t("recommendations.openOnResources")}</Link></Button>
            </div>
            <div>
              <div className="flex items-center justify-between"><p className="text-sm font-medium">{t("recommendations.terraformCli")}</p>
                <Button size="sm" variant="ghost" className="h-10" onClick={() => { navigator.clipboard?.writeText(snippet(item)).then(() => toast.success(t("common.copied")), () => toast.error(t("recommendations.couldntCopy"))); }}><Copy />{t("common.copy")}</Button></div>
              <pre className="mt-2 overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">{snippet(item)}</pre>
            </div>
            <p className="text-xs text-muted-foreground">{t("recommendations.demoNoChangesAreApplied")}</p>
          </div>
        </>)}
      </SheetContent>
    </Sheet>
  );
}

function IgnoreDialog({ item, onClose, onConfirm }: { item: SavingItemDto | null; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  return (
    <Dialog open={!!item} onOpenChange={(o) => { if (!o) { onClose(); setReason(""); setErr(""); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("recommendations.ignoreRecommendation")}</DialogTitle><DialogDescription>{item?.title}</DialogDescription></DialogHeader>
        <label className="text-sm font-medium" htmlFor="ignore-reason">{t("recommendations.reason")}</label>
        <Textarea id="ignore-reason" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!err} placeholder={t("recommendations.eGCapacityReservedFor")} />
        {err && <p className="text-sm text-destructive">{err}</p>}
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button><Button onClick={() => { if (reason.trim().length < 3) { setErr(t("label.addAShortReasonAt")); return; } onConfirm(reason.trim()); setReason(""); setErr(""); }}>{t("common.ignore")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AssignDialog({ item, onClose, onConfirm }: { item: SavingItemDto | null; onClose: () => void; onConfirm: (team: string) => void }) {
  const [team, setTeam] = useState<string>(teams[0]!);
  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("common.assignToTeam")}</DialogTitle><DialogDescription>{item?.title}</DialogDescription></DialogHeader>
        <Select value={team} onValueChange={setTeam}><SelectTrigger className="h-10 rounded-xl" aria-label={t("common.team")}><SelectValue /></SelectTrigger><SelectContent>{teams.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select>
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button><Button onClick={() => onConfirm(team)}>{t("common.assign")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
