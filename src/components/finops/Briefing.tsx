import { t } from "@/lib/i18n";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Leaf, ShieldAlert, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/motion";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CardSkeleton, ErrorState } from "@/components/finops/States";
import { useFernScore, useInsights } from "@/lib/queries";
import { useCurrency } from "@/lib/money";
import { formatInsightFigure, formatInsightSentence } from "@/lib/insight-format";
import type { FernScoreDto, InsightLink, InsightType } from "@/types/finops";

const factors: { key: keyof FernScoreDto["subScores"]; label: string; weight: number; rule: string; link: InsightLink }[] = [
  { key: "waste", get label() { return t("briefing.waste"); }, weight: 35, get rule() { return t("label.n100IdleWasteSelectedSpend"); }, link: { to: "/resources", tab: "idle" } },
  { key: "security", get label() { return t("common.security"); }, weight: 25, get rule() { return t("label.theExistingWeightedSecurityScore"); }, link: { to: "/security", tab: "score" } },
  { key: "budget", get label() { return t("briefing.budget"); }, weight: 20, get rule() { return t("label.n100AtOrBelow90"); }, link: { to: "/budgets", tab: "budgets" } },
  { key: "anomaly", get label() { return t("common.anomalies"); }, weight: 20, get rule() { return t("label.n10025PerActiveAnomaly"); }, link: { to: "/budgets", tab: "anomalies" } },
];
const icons = { "cost-mover": TrendingUp, saving: Sparkles, budget: Wallet, security: ShieldAlert, "greener-region": Leaf } satisfies Record<InsightType, typeof Leaf>;

export function FernScoreCard() {
  const q = useFernScore();
  const [open, setOpen] = useState(false);
  if (q.isPending) return <CardSkeleton h="h-40" />;
  if (q.isError) return <ErrorState message={t("briefing.weCouldntLoadYourFern")} onRetry={() => q.refetch()} />;
  const d = q.data;
  return <section className="organic-card h-full p-7" aria-label={t("common.fernScore")}>
    <h2 className="text-base font-semibold">{t("common.fernScore")}</h2>
    <Sheet open={open} onOpenChange={setOpen}>
      <div className="mt-5 flex flex-col items-center gap-4">
        {d.score === null ? <p className="text-5xl" aria-label={t("briefing.fernScoreUnavailable")}>—</p> : <SheetTrigger asChild><Button variant="ghost" aria-label={t("briefing.whatAffectsYourScore")} className="h-auto rounded-full p-2 [&_svg]:size-full!"><ProgressRing value={d.score} size={132} stroke={7} suffix="" label={t("common.fernScore")} /></Button></SheetTrigger>}
        <p className="text-center text-sm text-muted-foreground">{d.score === null ? t("briefing.noMatchingResourcesToAssess") : t("briefing.wasteSecurityBudgetAndAnomalies")}</p>
      </div>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader><SheetTitle>{t("briefing.whatAffectsYourScore")}</SheetTitle><SheetDescription>{t("briefing.fernScoreRound035")}</SheetDescription></SheetHeader>
        <div className="mt-7 space-y-7">{factors.map((factor) => <div key={factor.key} className="space-y-2">
          <div className="flex items-baseline justify-between gap-3"><h3 className="font-medium">{factor.label} <span className="text-xs text-muted-foreground">{t("briefing.weightWeight", { weight: factor.weight })}</span></h3><span className="metric-numbers">{d.subScores[factor.key]?.toFixed(1) ?? "—"} / 100</span></div>
          <p className="text-sm leading-6 text-muted-foreground">{factor.rule}</p>
          <Button asChild variant="link" className="h-10 px-0"><Link to={factor.link.to} search={(prev) => ({ ...prev, tab: factor.link.tab })} onClick={() => setOpen(false)}>{t("briefing.improve")}{" "}{factor.label.toLowerCase()}<ArrowUpRight /></Link></Button>
        </div>)}</div>
        <p className="mt-6 text-xs leading-5 text-muted-foreground">{t("briefing.basedOnTheFilteredAggregates")}</p>
      </SheetContent>
    </Sheet>
  </section>;
}

export function DailyBriefingCard() {
  const q = useInsights();
  useCurrency();
  if (q.isPending) return <CardSkeleton h="h-64" />;
  if (q.isError) return <ErrorState message={t("briefing.weCouldntLoadYourDaily")} onRetry={() => q.refetch()} />;
  return <section className="organic-card h-full p-7" aria-label={t("common.dailyBriefing")}>
    <h2 className="text-base font-semibold">{t("common.dailyBriefing")}</h2>
    {q.data.insights.length === 0 ? <div className="mt-7 flex items-center gap-3 text-sm text-muted-foreground"><Leaf className="size-5 shrink-0" strokeWidth={1.5} />{t("briefing.nothingNeedsAttention")}</div> : <ul className="mt-4 divide-y divide-border/40">{q.data.insights.map((insight) => {
      const Icon = icons[insight.type];
      return <li key={insight.id} className="flex items-start gap-3 py-4">
        <Icon aria-hidden className="mt-1 size-5 shrink-0 text-primary" strokeWidth={1.5} />
        <div className="min-w-0 flex-1"><p className="text-sm leading-6">{formatInsightSentence(insight)}</p><p className="metric-numbers mt-1 text-sm font-semibold">{formatInsightFigure(insight.figure)}</p></div>
        <Button asChild size="icon" variant="ghost" className="size-10 shrink-0"><Link to={insight.link.to} search={(prev) => ({ ...prev, tab: insight.link.tab })} aria-label={t("briefing.viewType", { type: insight.type.replaceAll("-", " ") })}><ArrowUpRight /></Link></Button>
      </li>;
    })}</ul>}
  </section>;
}