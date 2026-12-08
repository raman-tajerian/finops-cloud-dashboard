import { t, tLabel } from "@/lib/i18n";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownUp, Check, Copy, ExternalLink, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { complianceResult, fmtScore, isOpenFinding, SEVERITY_ORDER, securityScore, RULE_META } from "@/data/security";
import type { FindingStatus, SecurityDto, SecurityFindingDto, Severity } from "@/types/finops";
import { useSecurity } from "@/lib/queries";
import { setSession, useSession, type FindingSessionStatus } from "@/lib/session-store";
import { Gated, allowOrExplain } from "./RoleGate";
import { CardBoundary, CardSkeleton, DataTableView, EmptyState, ErrorState, PageHero, SectionHeading, StatusBadge, TableToggle } from "@/components/finops/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { MetricInfo } from "./Help";
import { AnimatedNumber, MotionBar, ProgressRing } from "@/components/motion";

export interface SecSearch { sev: string; fstatus: string; prov: string; rule: string; q: string; sort: string; finding: string }

const sevTone: Record<Severity, "critical" | "warning" | "idle" | "success"> = { Critical: "critical", High: "warning", Medium: "idle", Low: "success" };
const statusTone: Record<FindingStatus, "critical" | "warning" | "success" | "idle"> = { Open: "critical", "In progress": "warning", Resolved: "success", "Accepted risk": "idle" };
const RULE_LABELS: Record<string, string> = Object.fromEntries(Object.entries(RULE_META).map(([k, v]) => [k, v.title]));

/** Gate like DataGate, but for the security query. */
function SecGate({ children, h }: { children: (d: SecurityDto) => ReactNode; h?: string }) {
  const q = useSecurity();
  if (q.isPending) return <CardSkeleton h={h ?? "h-40"} />;
  if (q.isError) return <ErrorState message={t("common.weCouldntLoadThisData")} onRetry={() => q.refetch()} />;
  return <CardBoundary onReset={() => q.refetch()}>{children(q.data!)}</CardBoundary>;
}

function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function SecurityWorkspace({ search, setSearch, tab = "score" }: { search: SecSearch; setSearch: (p: Partial<SecSearch>) => void; tab?: string }) {
  const session = useSession((s) => s.findings);
  return (
    <div className="space-y-6">
      <div className="organic-card flex items-start gap-3 p-4 text-sm text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
        <p>{t("security.findingsOnThisPageAre")}{" "}<span className="font-medium text-foreground">{t("security.simulated")}</span>{" "}{t("security.derivedDeterministicallyFromTheD")}</p>
      </div>
      {tab === "score" && <SecGate h="h-48">{({ scoreTrend }) => <ScoreCard trend={scoreTrend} />}</SecGate>}
      {tab === "compliance" && <SecGate h="h-48">{({ findings, frameworks }) => <ComplianceCards findings={withStatus(findings, session)} frameworks={frameworks} />}</SecGate>}
      {tab === "findings" && <SecGate h="h-72">{({ findings }) => <FindingsTable findings={withStatus(findings, session)} search={search} setSearch={setSearch} />}</SecGate>}
      <SecGate h="h-24">{({ findings }) => <FindingDrawer finding={withStatus(findings, session).find((x) => x.id === search.finding) ?? null} onClose={() => setSearch({ finding: "" })} />}</SecGate>
    </div>
  );
}

/** Overlay session statuses on the fetched findings. */
function withStatus(findings: SecurityFindingDto[], session: Record<string, { status: FindingSessionStatus }>): SecurityFindingDto[] {
  return findings.map((f) => (session[f.id] ? { ...f, status: session[f.id]!.status } : f));
}

function setFindingStatus(id: string, status: FindingSessionStatus, reason?: string) {
  if (!allowOrExplain("finding.status")) return;
  setSession((s) => ({ ...s, findings: { ...s.findings, [id]: { status, ...(reason ? { reason } : {}) } } }));
}

/* ---------- Score ring + 6-month trend ---------- */
function ScoreCard({ trend }: { trend: SecurityDto["scoreTrend"] }) {
  const session = useSession((s) => s.findings);
  const q = useSecurity();
  const findings = withStatus(q.data?.findings ?? [], session);
  const score = securityScore(findings);
  const [asTable, setAsTable] = useState(false);
  const previous = trend.at(-2)?.score ?? score;
  const delta = score - previous;
  return (
    <div className="space-y-8">
    <PageHero label={t("common.securityScore")} value={<><AnimatedNumber value={score} format={fmtScore} /><span className="text-xl text-muted-foreground"> / 100</span></>} change={t("security.valueDeltaVsPreviousMonth", { value: delta >= 0 ? "+" : "", delta: delta.toFixed(1) })} description={t("security.aSimulatedPostureScoreBased")} />
    <article className="organic-card h-full p-7">
      <div className="flex items-start justify-between gap-3">
        <div><p className="flex items-center font-mono text-[10px] text-muted-foreground">{t("common.securityScore")}<MetricInfo label={t("common.securityScore")} /></p><p className="mt-1 text-[13px] text-muted-foreground">{t("security.n100WeightedOpenFindingsCritical")}</p></div>
        <TableToggle on={asTable} onChange={setAsTable} />
      </div>
      <div className="mt-4 flex items-center gap-7">
        <ProgressRing value={score} label={t("common.securityScore")} size={112} stroke={8} decimals={1} suffix="" />
        <div className="min-w-0 flex-1">
          {asTable ? (
            <DataTableView caption={t("security.securityScoreTrendLast6")} columns={[t("label.month"), t("pageTabs.score")]} rows={trend.map((t) => [t.month, fmtScore(t.score)])} />
          ) : (
            <div className="h-28">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
                  <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={11} stroke="var(--muted-foreground)" />
                  <YAxis hide domain={[0, 100]} />
                  <Tooltip formatter={(v) => [fmtScore(Number(v)), t("pageTabs.score")]} cursor={{ fill: "var(--secondary)" }} contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)", fontSize: 12 }} />
                  <Bar dataKey="score" isAnimationActive={false} shape={<MotionBar />} radius={[6, 6, 0, 0]}>{trend.map((t, i) => <Cell key={t.month} fill={i === trend.length - 1 ? "var(--primary)" : "var(--chart-2)"} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">{t("security.n6MonthTrendHistoryIs")}</p>
        </div>
      </div>
    </article>
    </div>
  );
}

/* ---------- Compliance framework cards ---------- */
function ComplianceCards({ findings, frameworks }: { findings: SecurityFindingDto[]; frameworks: SecurityDto["frameworks"] }) {
  const [open, setOpen] = useState<string | null>(null);
  const results = frameworks.map((fw) => ({ fw, r: complianceResult(fw, findings) }));
  const active = results.find((x) => x.fw.id === open);
  return (
    <article className="organic-card h-full p-7">
      <div className="flex items-start gap-1"><SectionHeading title={t("security.compliancePostureIllustrative")} description={t("security.illustrativeTheseControlsAreSimp")} /><MetricInfo label={t("common.complianceControl")} /></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {results.map(({ fw, r }) => (
          <button key={fw.id} onClick={() => setOpen(open === fw.id ? null : fw.id)} aria-expanded={open === fw.id} className={`rounded-xl border p-4 text-left transition-colors ${open === fw.id ? "border-foreground/40 bg-secondary" : "border-border hover:bg-secondary/50"}`}>
            <p className="text-sm font-semibold">{fw.name}</p>
            <p className="metric-numbers mt-1 text-xs text-muted-foreground"><span className="text-success">{r.passed}</span>{" "}{t("security.of")}{" "}{r.assessed}{" "}{t("security.assessedControlsPassing")}{r.notAssessed}{" "}{t("security.notAssessed")}</p>
            <Progress value={r.passPct} className="mt-3 h-1.5" />
          </button>
        ))}
      </div>
      {active && (
        <div className="mt-4 overflow-hidden rounded-xl border border-border">
          <table className="density-table w-full text-left text-sm">
            <caption className="sr-only">{t("security.nameControls", { name: active.fw.name })}</caption>
            <thead className="bg-secondary/60 text-xs text-muted-foreground"><tr><th scope="col" className="px-4 py-2 font-medium">{t("security.control")}</th><th scope="col" className="w-20 px-4 py-2 font-medium">{t("security.result")}</th><th scope="col" className="px-4 py-2 font-medium">{t("security.openFindingsBehindAFailure")}</th></tr></thead>
            <tbody>
              {active.r.controls.map((c) => (
                <tr key={c.id} className="border-t border-border align-top">
                  <td className="px-4 py-2"><span className="font-mono text-xs text-muted-foreground">{c.id}</span> · {c.name}</td>
                  <td className="px-4 py-2">{c.status === "pass" ? <StatusBadge tone="success">{t("common.pass")}</StatusBadge> : c.status === "fail" ? <StatusBadge tone="critical">{t("common.fail")}</StatusBadge> : <StatusBadge tone="idle">{t("security.notAssessed2")}</StatusBadge>}</td>
                  <td className="px-4 py-2 text-xs text-muted-foreground">{c.status !== "fail" ? "—" : c.findings.map((f) => f.title).join("; ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

/* ---------- Findings table ---------- */
function FindingsTable({ findings, search, setSearch }: { findings: SecurityFindingDto[]; search: SecSearch; setSearch: (p: Partial<SecSearch>) => void }) {
  const [qInput, setQInput] = useState(search.q);
  const q = useDebounced(qInput);
  useEffect(() => { if (q !== search.q) setSearch({ q }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    let xs = findings;
    if (search.sev !== "All") xs = xs.filter((x) => x.severity === search.sev);
    if (search.fstatus !== "All") xs = xs.filter((x) => x.status === search.fstatus);
    if (search.prov !== "All") xs = xs.filter((x) => x.provider === search.prov);
    if (search.rule !== "All") xs = xs.filter((x) => x.rule === search.rule);
    const needle = search.q.trim().toLowerCase();
    if (needle) xs = xs.filter((x) => `${x.title} ${x.provider} ${x.resourceId ?? ""}`.toLowerCase().includes(needle));
    const sevRank = (s: Severity) => SEVERITY_ORDER.indexOf(s);
    const sorted = [...xs];
    switch (search.sort) {
      case "sev-asc": sorted.sort((a, b) => sevRank(a.severity) - sevRank(b.severity)); break;
      case "sev-desc": sorted.sort((a, b) => sevRank(b.severity) - sevRank(a.severity)); break;
      case "date-asc": sorted.sort((a, b) => a.detected.localeCompare(b.detected)); break;
      case "date-desc": sorted.sort((a, b) => b.detected.localeCompare(a.detected)); break;
      default: sorted.sort((a, b) => a.title.localeCompare(b.title));
    }
    return sorted;
  }, [findings, search]);

  const counts = useMemo(() => {
    const m = new Map<Severity, number>();
    for (const f of findings) if (isOpenFinding(f.status)) m.set(f.severity, (m.get(f.severity) ?? 0) + 1);
    return m;
  }, [findings]);

  const filterSelect = (label: string, value: string, onChange: (v: string) => void, options: string[]) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-9 w-full min-w-0 sm:w-36" aria-label={label}><SelectValue placeholder={label} /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o} value={o}>{o === "All" ? t("security.filterAll", { label }) : (RULE_LABELS[o] ?? tLabel(o))}</SelectItem>)}</SelectContent>
    </Select>
  );

  return (
    <article className="organic-card p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeading title={t("common.findings")} description={t("security.findingsSummary", { count: findings.length, breakdown: [...counts].map(([s, n]) => `${n} ${tLabel(s)}`).join(" · ") || t("label.noneOpen") })} />
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder={t("security.searchFindings")} className="h-9 pl-8" aria-label={t("security.searchFindings2")} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {filterSelect(t("common.severity"), search.sev, (v) => setSearch({ sev: v }), ["All", ...SEVERITY_ORDER])}
        {filterSelect(t("common.status"), search.fstatus, (v) => setSearch({ fstatus: v }), ["All", "Open", "In progress", "Resolved", "Accepted risk"])}
        {filterSelect(t("common.provider"), search.prov, (v) => setSearch({ prov: v }), ["All", "AWS", "Azure", "GCP"])}
        {filterSelect(t("budgetsAlerts.rule"), search.rule, (v) => setSearch({ rule: v }), ["All", ...Object.keys(RULE_META)])}
        <Select value={search.sort} onValueChange={(v) => setSearch({ sort: v })}>
          <SelectTrigger className="h-9 w-full min-w-0 sm:w-44" aria-label={t("common.sort")}><ArrowDownUp className="size-3.5" /><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="sev-asc">{t("security.severityCriticalFirst")}</SelectItem>
            <SelectItem value="sev-desc">{t("security.severityLowFirst")}</SelectItem>
            <SelectItem value="date-desc">{t("security.newestFirst")}</SelectItem>
            <SelectItem value="date-asc">{t("security.oldestFirst")}</SelectItem>
            <SelectItem value="title">{t("security.titleAZ")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {rows.length === 0 ? (
        <div className="mt-4"><EmptyState icon={ShieldCheck} title={t("security.noFindingsMatchTheCurrent")} action={t("common.clearFilters")} onAction={() => { setQInput(""); setSearch({ sev: "All", fstatus: "All", prov: "All", rule: "All", q: "" }); }} /></div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-border">
          <table className="density-table w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">{t("security.securityFindings")}</caption>
            <thead className="bg-secondary/60 text-xs text-muted-foreground">
              <tr><th scope="col" className="px-4 py-2 font-medium">{t("common.severity")}</th><th scope="col" className="px-4 py-2 font-medium">{t("security.finding")}</th><th scope="col" className="px-4 py-2 font-medium">{t("common.provider")}</th><th scope="col" className="px-4 py-2 font-medium">{t("security.firstDetected")}</th><th scope="col" className="px-4 py-2 font-medium">{t("common.status")}</th></tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.id} onClick={() => setSearch({ finding: f.id })} className="cursor-pointer border-t border-border transition-colors hover:bg-secondary/40">
                  <td className="px-4 py-2.5"><StatusBadge tone={sevTone[f.severity]}>{f.severity}</StatusBadge></td>
                  <td className="max-w-[280px] truncate px-4 py-2.5 font-medium">{f.title}</td>
                  <td className="px-4 py-2.5 text-muted-foreground">{f.provider}{f.resourceId ? ` · ${f.resourceId}` : t("security.account")}</td>
                  <td className="metric-numbers px-4 py-2.5 text-muted-foreground">{f.detected}</td>
                  <td className="px-4 py-2.5"><StatusBadge tone={statusTone[f.status]}>{f.status}</StatusBadge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

/* ---------- Finding drawer ---------- */
function FindingDrawer({ finding, onClose }: { finding: SecurityFindingDto | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const [acceptOpen, setAcceptOpen] = useState(false);
  const [reason, setReason] = useState("");
  const copy = async () => {
    if (!finding) return;
    try { await navigator.clipboard.writeText(finding.snippet); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard unavailable */ }
  };
  const act = (status: FindingSessionStatus, r?: string) => { if (finding) setFindingStatus(finding.id, status, r); };
  return (
    <Sheet open={!!finding} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {finding && (
          <>
            <SheetHeader>
              <div className="flex flex-wrap items-center gap-2"><StatusBadge tone={sevTone[finding.severity]}>{finding.severity}</StatusBadge><StatusBadge tone={statusTone[finding.status]}>{finding.status}</StatusBadge><span className="rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">{t("common.demo")}</span></div>
              <SheetTitle className="text-left">{finding.title}</SheetTitle>
              <SheetDescription className="text-left">{finding.provider}{finding.resourceId ? ` · ${finding.resourceId}` : t("security.accountLevel")}{" "}{t("security.firstDetected2")}{" "}{finding.detected}</SheetDescription>
            </SheetHeader>
            <div className="space-y-5 px-4 pb-6">
              <section><h3 className="text-sm font-semibold">{t("security.description")}</h3><p className="mt-1 text-sm text-muted-foreground">{finding.description}</p></section>
              <section><h3 className="text-sm font-semibold">{t("security.impact")}</h3><p className="mt-1 text-sm text-muted-foreground">{finding.impact}</p></section>
              <section>
                <h3 className="text-sm font-semibold">{t("security.remediation")}</h3>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">{finding.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                <div className="relative mt-3">
                  <pre className="overflow-x-auto rounded-xl border border-border bg-secondary/50 p-3 font-mono text-xs leading-relaxed">{finding.snippet}</pre>
                  <Button size="sm" variant="secondary" className="absolute right-2 top-2 h-7 text-xs" onClick={copy}>{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? t("common.copied") : t("common.copy")}</Button>
                </div>
              </section>
              {finding.resourceId && (
                <Button variant="secondary" asChild><Link to="/resources" search={{ ids: finding.resourceId } as never}><ExternalLink />{t("security.viewResourceOnResources")}</Link></Button>
              )}
              <section>
                <h3 className="text-sm font-semibold">{t("common.actions")}{" "}<span className="font-normal text-muted-foreground">{t("security.sessionOnlyDemo")}</span></h3>
                <Gated action="finding.status" className="flex"><div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" disabled={finding.status === "In progress"} onClick={() => act("In progress")}>{t("security.markInProgress")}</Button>
                  <Button size="sm" disabled={finding.status === "Resolved"} onClick={() => act("Resolved")}>{t("security.resolve")}</Button>
                  <Button size="sm" variant="secondary" disabled={finding.status === "Accepted risk"} onClick={() => { setReason(""); setAcceptOpen(true); }}>{t("security.acceptRisk")}</Button>
                  {finding.status !== "Open" && <Button size="sm" variant="ghost" onClick={() => act("Open")}>{t("common.reopen")}</Button>}
                </div></Gated>
              </section>
            </div>
            <Dialog open={acceptOpen} onOpenChange={setAcceptOpen}>
              <DialogContent>
                <DialogHeader><DialogTitle>{t("security.acceptRisk")}</DialogTitle><DialogDescription>{t("security.documentWhyThisFindingIs")}</DialogDescription></DialogHeader>
                <Textarea rows={3} maxLength={300} placeholder={t("security.reasonEGLegacyBatch")} value={reason} onChange={(e) => setReason(e.target.value)} />
                <DialogFooter>
                  <Button variant="secondary" onClick={() => setAcceptOpen(false)}>{t("common.cancel")}</Button>
                  <Button disabled={!reason.trim()} onClick={() => { act("Accepted risk", reason.trim()); setAcceptOpen(false); }}>{t("security.acceptRisk")}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
