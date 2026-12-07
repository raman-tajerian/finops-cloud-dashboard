import { t } from "@/lib/i18n";
import { useState, type ReactNode } from "react";
import { BellRing, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { fmtMoney } from "@/lib/finops-data";
import { useAlerts } from "@/lib/queries";
import { budgetTone } from "@/lib/scenario";
import { parseAmount, scopeKey, validateBudget } from "@/data/budgets";
import { setSession, useSession, type AlertRule, type SessionBudget } from "@/lib/session-store";
import { createBudget, deleteBudget } from "@/lib/workflow";
import { Gated, allowOrExplain } from "./RoleGate";
import type { AlertsDto, ScopeSpendDto } from "@/types/finops";
import { CardBoundary, CardSkeleton, EmptyState, ErrorState, PageHero, StatusBadge } from "./States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { AnimatedNumber, ProgressRing } from "@/components/motion";

const toneColor = { success: "var(--success)", warning: "var(--warning)", critical: "var(--destructive)" } as const;
const Demo = () => <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{t("common.demo")}</span>;
const Title = ({ children, sub, right }: { children: ReactNode; sub?: ReactNode; right?: ReactNode }) => (
  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="text-[15px] font-medium leading-snug">{children}</p>{sub && <p className="mt-1 text-[13px] text-muted-foreground">{sub}</p>}</div>{right}</div>
);
const scopeLabel = (s: ScopeSpendDto["scope"]) => (s.kind === "All" ? t("label.allSpend") : `${s.kind}: ${s.value}`);

/** Built-in budgets shown on load. Amount = default (105% of Q3 ÷ 3) for that scope. */
const seeded = [
  { id: "b-all", name: "Company cloud budget", key: "All:All" },
  { id: "b-aws", name: "AWS", key: "Provider:AWS" },
  { id: "b-azure", name: "Azure", key: "Provider:Azure" },
  { id: "b-platform", name: "Platform team", key: "Team:Platform" },
  { id: "b-prod", name: "Production", key: "Environment:Production" },
];

export function BudgetsAlertsWorkspace({ tab }: { tab: string }) {
  const q = useAlerts();
  if (q.isPending) return <div className="grid gap-7"><CardSkeleton h="h-32" /><CardSkeleton h="h-48" /></div>;
  if (q.isError || !q.data) return <ErrorState message={t("budgetsAlerts.weCouldntLoadBudgetsAnd")} onRetry={() => q.refetch()} />;
  return <CardBoundary onReset={() => q.refetch()}><Workspace d={q.data} tab={tab} /></CardBoundary>;
}

function Workspace({ d, tab }: { d: AlertsDto; tab: string }) {
  return (
    <div className="grid gap-7">
      {tab === "budgets" && <BudgetCards d={d} />}
      {tab === "alerts" && <AlertRules />}
    </div>
  );
}

/* ---------- Budget cards ---------- */
function BudgetCards({ d }: { d: AlertsDto }) {
  const session = useSession((s) => s.budgets);
  const [open, setOpen] = useState(false);
  const [del, setDel] = useState<{ id: string; name: string } | null>(null);
  const byKey = new Map(d.scopes.map((s) => [s.key, s]));
  const cards = [
    ...seeded.map((b) => { const s = byKey.get(b.key)!; return { id: b.id, name: b.name, s, amount: s.defaultAmount, period: "monthly" as const, demo: false }; }),
    ...session.map((b) => ({ id: b.id, name: b.name, s: byKey.get(b.scope)!, amount: b.period === "quarterly" ? b.amount / 3 : b.amount, period: b.period, demo: true })),
  ].filter((c) => c.s);
  const lead = cards[0];
  const leadPct = lead && lead.amount > 0 ? (lead.s.forecast / lead.amount) * 100 : 0;
  return (
    <div className="space-y-8">
    {lead && <PageHero label={t("budgetsAlerts.companyCloudForecast")} value={<AnimatedNumber value={lead.s.forecast} format={fmtMoney} />} change={t("budgetsAlerts.leadpctOfAmountMonthlyBudget", { leadPct: leadPct.toFixed(0), amount: fmtMoney(lead.amount) })} description={t("budgetsAlerts.projectedEndOfMonthSpend")} />}
    <section className="organic-card p-7" aria-label={t("common.budgets")}>
      <Title sub={t("budgetsAlerts.spentUsesTheSameTotals")} right={<Gated action="budget.create"><Button className="h-10" onClick={() => setOpen(true)}><Plus />{t("common.createBudget")}</Button></Gated>}>{t("common.budgets")}</Title>
      {cards.length === 0 ? <div className="mt-5"><EmptyState icon={Wallet} title={t("budgetsAlerts.noBudgetsHaveBeenCreated")} action={t("common.createBudget")} onAction={() => setOpen(true)} /></div> : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => {
            const pct = c.amount > 0 ? (c.s.forecast / c.amount) * 100 : 0, tone = budgetTone(pct);
            return (
              <article key={c.id} className="rounded-2xl border border-border bg-card p-7">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate text-sm font-medium">{c.name}</p><p className="text-xs text-muted-foreground">{scopeLabel(c.s.scope)} · {c.period}</p></div><div className="flex shrink-0 items-center gap-1.5">{c.demo && <Demo />}{c.demo && <Gated action="budget.delete"><Button size="icon" variant="ghost" className="size-10" aria-label={t("budgetsAlerts.deleteBudgetName", { name: c.name })} onClick={() => setDel({ id: c.id, name: c.name })}><Trash2 /></Button></Gated>}<StatusBadge tone={tone}>{c.amount > 0 ? `${pct.toFixed(0)}%` : "—"}</StatusBadge></div></div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-xs"><div><dt className="text-muted-foreground">{t("budgetsAlerts.budgetMo")}</dt><dd className="metric-numbers mt-0.5 text-sm">{fmtMoney(c.amount)}</dd></div><div><dt className="text-muted-foreground">{t("budgetsAlerts.spent")}</dt><dd className="metric-numbers mt-0.5 text-sm">{fmtMoney(c.s.spent)}</dd></div><div><dt className="text-muted-foreground">{t("common.forecast")}</dt><dd className="metric-numbers mt-0.5 text-sm">{fmtMoney(c.s.forecast)}</dd></div></dl>
                <div className="mt-5 flex justify-center" role="progressbar" aria-label={t("budgetsAlerts.nameForecastVsBudget", { name: c.name })} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
                  <ProgressRing value={pct} label={t("budgetsAlerts.nameForecastVsBudget", { name: c.name })} size={84} stroke={7} color={toneColor[tone]} />
                </div>
              </article>
            );
          })}
        </div>
      )}
      <CreateBudgetDialog open={open} onOpenChange={setOpen} scopes={d.scopes} />
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{t("budgetsAlerts.deleteBudget")}</AlertDialogTitle><AlertDialogDescription>{t("budgetsAlerts.demo")}{del?.name}{t("budgetsAlerts.willBeRemovedForThis")}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => { if (del && allowOrExplain("budget.delete") && deleteBudget(del.id)) toast(t("budgetsAlerts.budgetNameDeletedDemo", { name: del.name })); setDel(null); }}>{t("common.delete")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
    </div>
  );
}

const thresholdsAll = [50, 80, 100] as const;
const channelsAll = ["Email", "Slack", "Teams"] as const;
export function CreateBudgetDialog({ open, onOpenChange, scopes }: { open: boolean; onOpenChange: (o: boolean) => void; scopes: ScopeSpendDto[] }) {
  const blank = { name: "", scope: "", amount: "", period: "monthly", thresholds: [80, 100] as number[], channels: ["Email"] as string[] };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const err = (k: string) => errors[k] && <p id={`b-${k}-err`} className="text-xs text-destructive">{errors[k]}</p>;
  const submit = () => {
    const r = validateBudget({ ...f, amount: parseAmount(f.amount) });
    if (!r.ok) { setErrors(r.errors); return; }
    const b: SessionBudget = { id: `b-${Date.now()}`, ...r.data, demo: true };
    if (!allowOrExplain("budget.create") || !createBudget(b)) return;
    toast.success(t("budgetsAlerts.budgetNameCreatedDemo", { name: b.name }));
    setF(blank); setErrors({}); onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setErrors({}); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t("common.createBudget")}</DialogTitle><DialogDescription>{t("budgetsAlerts.demoBudgetsAreKeptFor")}</DialogDescription></DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5"><label htmlFor="b-name" className="text-sm font-medium">{t("common.name")}</label><Input id="b-name" maxLength={60} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={!!errors["name"]} aria-describedby="b-name-err" className="h-10 rounded-xl" />{err("name")}</div>
          <div className="grid gap-1.5"><span className="text-sm font-medium">{t("budgetsAlerts.scope")}</span>
            <Select value={f.scope} onValueChange={(v) => setF({ ...f, scope: v })}><SelectTrigger className="h-10 rounded-xl" aria-label={t("budgetsAlerts.scope")} aria-invalid={!!errors["scope"]}><SelectValue placeholder={t("budgetsAlerts.chooseAScope")} /></SelectTrigger>
              <SelectContent>{scopes.map((s) => <SelectItem key={s.key} value={scopeKey(s.scope)}>{scopeLabel(s.scope)}</SelectItem>)}</SelectContent></Select>{err("scope")}</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><label htmlFor="b-amount" className="text-sm font-medium">{t("budgetsAlerts.amountUsd")}</label><Input id="b-amount" type="number" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} aria-invalid={!!errors["amount"]} aria-describedby="b-amount-err" className="h-10 rounded-xl" />{err("amount")}</div>
            <div className="grid gap-1.5"><span className="text-sm font-medium">{t("budgetsAlerts.period")}</span>
              <Select value={f.period} onValueChange={(v) => setF({ ...f, period: v })}><SelectTrigger className="h-10 rounded-xl" aria-label={t("budgetsAlerts.period")}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="monthly">{t("common.monthly")}</SelectItem><SelectItem value="quarterly">{t("budgetsAlerts.quarterly")}</SelectItem></SelectContent></Select>{err("period")}</div>
          </div>
          <fieldset className="grid gap-1.5"><legend className="text-sm font-medium">{t("budgetsAlerts.alertThresholds")}</legend><div className="flex gap-4">{thresholdsAll.map((t) => <label key={t} className="flex min-h-10 items-center gap-2 text-sm"><Checkbox checked={f.thresholds.includes(t)} onCheckedChange={() => setF({ ...f, thresholds: toggle(f.thresholds, t) })} />{t}%</label>)}</div>{err("thresholds")}</fieldset>
          <fieldset className="grid gap-1.5"><legend className="text-sm font-medium">{t("budgetsAlerts.notificationChannels")}{" "}<span className="font-normal text-muted-foreground">{t("budgetsAlerts.mock")}</span></legend><div className="flex flex-wrap gap-4">{channelsAll.map((c) => <label key={c} className="flex min-h-10 items-center gap-2 text-sm"><Switch checked={f.channels.includes(c)} onCheckedChange={() => setF({ ...f, channels: toggle(f.channels, c) })} />{c}</label>)}</div>{err("channels")}</fieldset>
        </div>
        <DialogFooter><Button variant="secondary" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button><Button onClick={submit}>{t("common.createBudget")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Alert rules ---------- */
function AlertRules() {
  const rules = useSession((s) => s.rules);
  const [edit, setEdit] = useState<AlertRule | null>(null);
  const [del, setDel] = useState<AlertRule | null>(null);
  const update = (r: AlertRule) => allowOrExplain("alerts.manage") && setSession((s) => ({ ...s, rules: s.rules.map((x) => (x.id === r.id ? r : x)) }));
  return (
    <section className="organic-card min-w-0 p-7" aria-label={t("common.alertRules")}>
      <Title sub={t("budgetsAlerts.demoChangesLastForThis")}>{t("common.alertRules")}</Title>
      {rules.length === 0 ? <div className="mt-5"><EmptyState icon={BellRing} title={t("budgetsAlerts.allAlertRulesHaveBeen")} action={t("budgetsAlerts.restoreDefaults")} onAction={() => window.location.reload()} /></div> : (
        <div className="mt-4 overflow-x-auto">
          <table className="density-table w-full min-w-[480px] text-left text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="py-2 font-medium">{t("budgetsAlerts.rule")}</th><th className="py-2 font-medium">{t("budgetsAlerts.channel")}</th><th className="py-2 font-medium">{t("budgetsAlerts.enabled")}</th><th className="py-2"><span className="sr-only">{t("common.actions")}</span></th></tr></thead>
            <tbody>{rules.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="py-3 pr-3"><p className="font-medium">{r.name}</p><p className="text-xs text-muted-foreground">{r.condition}</p></td>
                <td className="py-3 pr-3">{r.channel}</td>
                <td className="py-3 pr-3"><Gated action="alerts.manage"><Switch checked={r.enabled} aria-label={t("budgetsAlerts.enableName", { name: r.name })} onCheckedChange={(v) => { if (update({ ...r, enabled: v }) !== false) toast(t("budgetsAlerts.nameValueDemo", { name: r.name, value: v ? "enabled" : "disabled" })); }} /></Gated></td>
                <td className="py-3 text-right whitespace-nowrap"><Gated action="alerts.manage"><Button size="icon" variant="ghost" className="size-10" aria-label={t("budgetsAlerts.editName", { name: r.name })} onClick={() => setEdit(r)}><Pencil /></Button><Button size="icon" variant="ghost" className="size-10" aria-label={t("common.deleteName", { name: r.name })} onClick={() => setDel(r)}><Trash2 /></Button></Gated></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <EditRuleDialog rule={edit} onClose={() => setEdit(null)} onSave={(r) => { if (update(r) !== false) toast.success(t("budgetsAlerts.ruleUpdatedDemo")); setEdit(null); }} />
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{t("budgetsAlerts.deleteAlertRule")}</AlertDialogTitle><AlertDialogDescription>"{del?.name}{t("budgetsAlerts.willBeRemovedForThis2")}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel><AlertDialogAction onClick={() => { if (allowOrExplain("alerts.manage")) { setSession((s) => ({ ...s, rules: s.rules.filter((x) => x.id !== del!.id) })); toast(t("budgetsAlerts.ruleDeletedDemo")); } setDel(null); }}>{t("common.delete")}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function EditRuleDialog({ rule, onClose, onSave }: { rule: AlertRule | null; onClose: () => void; onSave: (r: AlertRule) => void }) {
  const [draft, setDraft] = useState<AlertRule | null>(null);
  const cur = draft?.id === rule?.id ? draft : rule;
  const [err, setErr] = useState("");
  return (
    <Dialog open={!!rule} onOpenChange={(o) => { if (!o) { onClose(); setDraft(null); setErr(""); } }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("budgetsAlerts.editAlertRule")}</DialogTitle><DialogDescription>{t("budgetsAlerts.demoNothingIsSent")}</DialogDescription></DialogHeader>
        {cur && <div className="grid gap-3">
          <label className="grid gap-1.5 text-sm font-medium">{t("common.name")}<Input value={cur.name} maxLength={60} onChange={(e) => setDraft({ ...cur, name: e.target.value })} aria-invalid={!!err} className="h-10 rounded-xl" /></label>
          {err && <p className="text-xs text-destructive">{err}</p>}
          <div className="grid gap-1.5"><span className="text-sm font-medium">{t("budgetsAlerts.channel")}</span><Select value={cur.channel} onValueChange={(v) => setDraft({ ...cur, channel: v })}><SelectTrigger className="h-10 rounded-xl" aria-label={t("budgetsAlerts.channel")}><SelectValue /></SelectTrigger><SelectContent>{channelsAll.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
        </div>}
        <DialogFooter><Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button><Button onClick={() => { if (!cur || cur.name.trim().length < 2) { setErr(t("label.nameMustBeAtLeast")); return; } onSave({ ...cur, name: cur.name.trim() }); setDraft(null); setErr(""); }}>{t("common.save")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
