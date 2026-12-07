import { t } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { Download, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { AUDIT_ACTIONS, AUDIT_ACTION_LABEL } from "@/data/audit";
import { useAuditLog } from "@/lib/queries";
import { useSession } from "@/lib/session-store";
import { AUDIT_COLUMNS, auditCsv, auditRows, filterAudit, mergeAudit } from "@/lib/workflow";
import type { AuditAction } from "@/types/workflow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CardBoundary, CardSkeleton, EmptyState, ErrorState } from "./States";

const PAGE = 25;
const label = (a: AuditAction) => AUDIT_ACTION_LABEL[a];
const Demo = ({ children = t("common.demo") }: { children?: string }) => <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{children}</span>;

/** Settings › Audit log: seeded demo history plus this session's events. Nothing is persisted. */
export function AuditLog() {
  const q = useAuditLog();
  const session = useSession((s) => s.audit);
  const [action, setAction] = useState("All"), [actor, setActor] = useState("All"), [text, setText] = useState(""), [query, setQuery] = useState(""), [limit, setLimit] = useState(PAGE);
  useEffect(() => { const t = window.setTimeout(() => setQuery(text), 300); return () => window.clearTimeout(t); }, [text]);
  useEffect(() => setLimit(PAGE), [action, actor, query]);
  if (q.isPending) return <CardSkeleton h="h-64" />;
  if (q.isError) return <ErrorState message={t("auditLog.weCouldntLoadTheAudit")} onRetry={() => q.refetch()} />;
  const all = mergeAudit(q.data.events, session);
  const events = filterAudit(all, { action, actor, q: query });
  const rows = auditRows(events, label), shown = events.slice(0, limit);
  const actors = [...new Set(all.map((e) => e.actor))].sort();
  const clear = () => { setAction("All"); setActor("All"); setText(""); setQuery(""); };
  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([auditCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "fern-audit-log.csv" });
    a.click(); URL.revokeObjectURL(url);
    toast.success(t("auditLog.exportedCountAuditEvents", { count: rows.length }));
  };
  return (
    <CardBoundary label={t("common.auditLog")} onReset={() => q.refetch()}>
      <section className="organic-card min-w-0 p-7" aria-label={t("common.auditLog")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><p className="flex items-center gap-2 text-[15px] font-medium">{t("auditLog.auditLog")}{" "}{events.length} <Demo /></p>
            <p className="mt-1 text-[13px] text-muted-foreground">{t("auditLog.whoChangedWhatInThis")}</p></div>
          <Button variant="secondary" className="h-10" disabled={!rows.length} onClick={exportCsv}><Download />{t("common.exportCsv")}</Button>
        </div>
        <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap">
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder={t("auditLog.searchAuditLog")} aria-label={t("auditLog.searchAuditLog")} className="h-10 rounded-xl sm:w-56" />
          <Select value={action} onValueChange={setAction}><SelectTrigger className="h-10 w-full rounded-xl sm:w-60" aria-label={t("auditLog.actionType")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="All">{t("auditLog.allActions")}</SelectItem>{AUDIT_ACTIONS.map((a) => <SelectItem key={a} value={a}>{label(a)}</SelectItem>)}</SelectContent></Select>
          <Select value={actor} onValueChange={setActor}><SelectTrigger className="h-10 w-full rounded-xl sm:w-48" aria-label={t("auditLog.actor")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="All">{t("auditLog.allActors")}</SelectItem>{actors.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent></Select>
        </div>
        {events.length === 0 ? <div className="mt-5"><EmptyState icon={ScrollText} title={t("auditLog.noAuditEventsMatchThese")} action={t("common.clearFilters")} onAction={clear} /></div> : (
          <div className="mt-4 overflow-x-auto">
            <table className="density-table w-full min-w-[760px] text-left text-sm">
              <caption className="sr-only">{t("auditLog.auditEventsNewestFirst")}</caption>
              <thead className="text-xs text-muted-foreground"><tr>{AUDIT_COLUMNS.map((c) => <th key={c} scope="col" className="py-2 pr-3 font-medium">{c}</th>)}</tr></thead>
              <tbody>{shown.map((e, i) => { const r = rows[i]!; return (
                <tr key={e.id} className="border-t border-border/40 align-top">
                  <td className="metric-numbers whitespace-nowrap py-3 pr-3">{r[0]}</td>
                  <td className="whitespace-nowrap py-3 pr-3">{r[1]}</td>
                  <td className="py-3 pr-3">{r[2]}</td>
                  <td className="py-3 pr-3 font-medium">{r[3]}</td>
                  <td className="max-w-[320px] break-words py-3 text-muted-foreground">{e.details} {e.demoHistory && <Demo>{t("auditLog.demoHistory")}</Demo>}</td>
                </tr>
              ); })}</tbody>
            </table>
          </div>
        )}
        {events.length > limit && <div className="flex justify-center border-t border-border/40 pt-3"><Button variant="ghost" size="sm" className="h-10 text-xs text-muted-foreground" onClick={() => setLimit((n) => n + PAGE)}>{t("auditLog.showMoreValueRemaining", { value: events.length - limit })}</Button></div>}
      </section>
    </CardBoundary>
  );
}
