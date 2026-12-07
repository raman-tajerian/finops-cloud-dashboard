import { t } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { FjordLogo, HeroShapes } from "@/components/brand";
import { useState } from "react";
import { TopResourcesCard } from "@/components/finops/Widgets";
import { BudgetForecast, WhatIfSimulator } from "@/components/finops/Operations";
import { AnomalyStrip, CostDistribution, DetailDrawer, K8sHealth, SavingsFeed, type Detail } from "@/components/finops/Platform";
import { GlobalFilters } from "@/components/finops/GlobalFilters";
import { DataGate, useDashboard } from "@/lib/queries";
import { CardBoundary } from "@/components/finops/States";
import { CostTrendCard, OverviewHero, OverviewKpis, TopMovers } from "@/components/finops/Overview";
import { AnomalyForecast, GreenOps, Tilt, Topology3D } from "@/components/finops/Insights";
import { AnomalyAnalyst } from "@/components/finops/AnomalyAnalyst";
import { OnboardingChecklist } from "@/components/finops/Onboarding";
import { Reveal } from "@/components/motion";
import { DailyBriefingCard, FernScoreCard } from "@/components/finops/Briefing";
import { PAGE_TABS, PageTabs, TabContent, usePageTab } from "@/components/finops/PageTabs";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Overview · Fern" },
      { name: "description", content: "Multi-cloud cost and sustainability dashboard" },
      { property: "og:title", content: "Overview · Fern" },
      { property: "og:description", content: "Multi-cloud cost and sustainability dashboard" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const TABS = PAGE_TABS["/"].tabs;

function Index() {
  const [detail, setDetail] = useState<Detail>(null);
  const { tab, setTab } = usePageTab(TABS);
  return (
    <>
      <Reveal><CardBoundary label={t("routes.overview.anomalyBanner")}><AnomalyStrip onOpen={setDetail} /></CardBoundary></Reveal>
      <Reveal delay={0.04} className="relative isolate flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-[1.25rem] px-1 pb-2">
        <HeroShapes />
        <div className="relative z-10 pt-6"><FjordLogo size={24} className="mb-3" /><p className="text-xs text-muted-foreground">{t("routes.overview.cloudFinopsPlatform")}{" "}<ResourceCount />{" "}{t("routes.overview.resources")}</p><h1 className="mt-2 font-display text-[36px] font-normal leading-[1.15] tracking-normal">{t("routes.overview.goodAfternoonRaman")}</h1></div>
      </Reveal>
      <Reveal delay={0.08}><GlobalFilters /></Reveal>
      <Reveal delay={0.12}><OnboardingChecklist /></Reveal>
      <Reveal delay={0.16}><PageTabs tabs={TABS} value={tab} onChange={setTab} ariaLabel={t("routes.overview.overviewSections")} /></Reveal>
      <TabContent tab={tab}>
        {tab === "summary" && (
          <section className="grid gap-8 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-12"><DataGate h="h-20"><OverviewHero /></DataGate></div>
            <Reveal className="min-w-0 xl:col-span-12"><DataGate h="h-16"><OverviewKpis group="summary" /></DataGate></Reveal>
            <Reveal className="min-w-0 xl:col-span-4"><CardBoundary label={t("common.fernScore")}><FernScoreCard /></CardBoundary></Reveal>
            <Reveal className="min-w-0 xl:col-span-8"><CardBoundary label={t("common.dailyBriefing")}><DailyBriefingCard /></CardBoundary></Reveal>
            <Reveal className="min-w-0 xl:col-span-8"><DataGate h="h-72"><CostTrendCard /></DataGate></Reveal>
            <Reveal className="min-w-0 xl:col-span-4"><DataGate h="h-72"><TopMovers /></DataGate></Reveal>
            <Reveal className="min-w-0 xl:col-span-12"><CardBoundary label={t("routes.overview.topResources")}><TopResourcesCard /></CardBoundary></Reveal>
          </section>
        )}
        {tab === "unit-economics" && (
          <section className="grid gap-6 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-12"><DataGate h="h-16"><OverviewKpis group="unit" /></DataGate></div>
            <div className="min-w-0 xl:col-span-7"><DataGate h="h-72"><CostDistribution /></DataGate></div>
            <div className="min-w-0 xl:col-span-5"><DataGate h="h-72"><Tilt><AnomalyForecast /></Tilt></DataGate></div>
            <div className="min-w-0 xl:col-span-12"><DataGate h="h-72"><SavingsFeed /></DataGate></div>
          </section>
        )}
        {tab === "infrastructure" && (
          <section className="grid gap-6 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-7"><DataGate h="h-72"><Tilt><Topology3D /></Tilt></DataGate></div>
            <div className="min-w-0 xl:col-span-5"><DataGate h="h-72"><K8sHealth onOpen={setDetail} /></DataGate></div>
            <div className="min-w-0 xl:col-span-5"><CardBoundary label={t("common.budgetForecast")}><BudgetForecast /></CardBoundary></div>
            <div className="min-w-0 xl:col-span-7"><DataGate h="h-24"><AnomalyAnalyst /></DataGate></div>
          </section>
        )}
        {tab === "carbon" && (
          <section className="grid gap-6 xl:grid-cols-12">
            <div className="min-w-0 xl:col-span-5"><DataGate h="h-72"><Tilt><GreenOps /></Tilt></DataGate></div>
            <div className="min-w-0 xl:col-span-7"><CardBoundary label={t("common.scenarioSimulator")}><Tilt><WhatIfSimulator /></Tilt></CardBoundary></div>
          </section>
        )}
      </TabContent>
      <DetailDrawer detail={detail} onClose={() => setDetail(null)} />
    </>
  );
}

function ResourceCount() {
  const n = useDashboard().data?.resources.length;
  return <>{n ?? "…"}</>;
}
