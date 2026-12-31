import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { sv } from "@/i18n/sv";
import { getActiveLanguage, loadLanguage, normalizeLang, setActiveLanguage, t, tFor, tLabel, translate, withLanguage, type Lang } from "@/lib/i18n";
import { applyDocumentLanguage } from "@/lib/i18n/react";
import { routeTree } from "@/routeTree.gen";
import { navItems } from "@/lib/nav";
import { PAGE_TABS } from "@/components/finops/PageTabs";
import { toCsv as explorerCsv } from "@/components/finops/Explorer";
import { toCsv as resourcesCsv } from "@/components/finops/ResourcesTable";
import { buildDashboard, buildExplore, buildResources, buildSustainability } from "@/data/aggregate";
import { buildInsights, buildFernScore } from "@/data/insights";
import { buildReport, reportToCsv, reportToJson } from "@/data/reports";
import { buildTeams } from "@/data/workspaces";
import { fmtMoney } from "@/data/currency";
import { masterResources } from "@/data/resources";
import { defaultFilters, type Filters } from "@/lib/filters";
import { formatInsightFigure, formatInsightSentence } from "@/lib/insight-format";
import { showbackCsv } from "@/lib/showback";

type Entry = string | Record<string, string>;
const E = en as Record<string, Entry>, S = sv as Record<string, Entry>;
const placeholders = (e: Entry) => [...new Set((typeof e === "string" ? e : Object.values(e).join(" ")).match(/\{\w+\}/g) ?? [])].sort();
const combos: Filters[] = [defaultFilters, { ...defaultFilters, providers: ["AWS"], range: "7d" }, { ...defaultFilters, range: "q3", env: "Production" }, { ...defaultFilters, team: "Data" }];

beforeAll(() => Promise.all([loadLanguage("en"), loadLanguage("sv")]));
afterEach(() => setActiveLanguage("en"));

describe("dictionaries", () => {
  it("Swedish has exactly the same keys as English", () => {
    expect(Object.keys(S).sort()).toEqual(Object.keys(E).sort());
  });
  it("every entry keeps the same placeholders and plural shape", () => {
    for (const key of Object.keys(E)) {
      expect(typeof S[key], key).toBe(typeof E[key]);
      expect(placeholders(S[key]!), key).toEqual(placeholders(E[key]!));
      if (typeof S[key] !== "string") expect(S[key], key).toHaveProperty("other");
    }
  });
  it("uses the agreed Swedish terms", () => {
    const terms: [keyof typeof en, string][] = [["common.overview", "Översikt"], ["common.costExplorer", "Kostnadsutforskaren"], ["common.resources", "Resurser"], ["common.recommendations", "Rekommendationer"], ["common.sustainability", "Hållbarhet"], ["common.securityCompliance", "Säkerhet och efterlevnad"], ["common.budgetsAlerts", "Budgetar och larm"], ["common.reports", "Rapporter"], ["common.integrations", "Integrationer"], ["common.settings", "Inställningar"], ["common.modelInsights", "Modellinsikter"], ["common.commitments", "Åtaganden"], ["common.teams", "Team"], ["common.totalSpend", "Total kostnad"], ["common.forecastEndOfMonth", "Prognos för månadsslut"], ["common.dailyBurnRate", "Daglig förbrukning"], ["common.savingsOpportunity", "Besparingspotential"], ["glossary.idleWaste", "Outnyttjade resurser"], ["common.activeAnomalies", "Aktiva avvikelser"], ["common.costPerActiveUser", "Kostnad per aktiv användare"], ["common.costPerApiRequest", "Kostnad per API-anrop"], ["label.monthToDate", "Hittills denna månad"], ["shell.runScan", "Kör skanning"], ["common.export", "Exportera"], ["common.resetFilters", "Återställ filter"]];
    for (const [key, term] of terms) expect(S[key], key).toBe(term);
  });
});

describe("translation", () => {
  it("resolves plural forms in both languages", () => {
    expect(tFor("en", "recommendations.countResourceValue", { count: 1 })).toBe("1 resource");
    expect(tFor("en", "recommendations.countResourceValue", { count: 2 })).toBe("2 resources");
    expect(tFor("sv", "recommendations.countResourceValue", { count: 1 })).toBe("1 resurs");
    expect(tFor("sv", "recommendations.countResourceValue", { count: 2 })).toBe("2 resurser");
  });
  it("interpolates parameters and falls back to English for unknown input", () => {
    expect(tFor("sv", "common.deleteName", { name: "X" })).toBe("Ta bort X");
    expect(translate("sv", "missing.key")).toBe("missing.key");
    expect(tLabel("not a known label")).toBe("not a known label");
  });
  it("an invalid ?lang value falls back to English", () => {
    for (const raw of ["de", "SV", "", undefined, 42, null, "sv-SE"]) expect(normalizeLang(raw)).toBe("en");
    expect(normalizeLang("sv")).toBe("sv");
  });
});

describe("language switch", () => {
  const routes = navItems.map((n) => n.to);
  const router = () => createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: ["/"] }) });
  const titleOf = (path: string, lang: Lang) => {
    const r = router();
    const route = (r.routesByPath as unknown as Record<string, { options: { head?: (ctx: never) => { meta?: { title?: string }[] } } }>)[path]!;
    return route.options.head?.({ match: { search: lang === "sv" ? { lang } : {} }, params: {} } as never).meta?.find((m) => m.title)?.title;
  };
  it("covers every page", () => expect(routes.length).toBeGreaterThanOrEqual(15));
  it.each(routes)("changes document title, html lang and page heading on %s", (path) => {
    const item = navItems.find((n) => n.to === path)!;
    const english = { title: titleOf(path, "en"), heading: item.label };
    expect(english.title).toBe(`${english.heading} · Fern`);
    applyDocumentLanguage("en");
    expect(document.documentElement.lang).toBe("en");
    setActiveLanguage("sv");
    applyDocumentLanguage(getActiveLanguage());
    expect(document.documentElement.lang).toBe("sv");
    expect(titleOf(path, "sv")).toBe(`${item.label} · Fern`);
    if (path !== "/kubernetes" && path !== "/teams") {
      expect(item.label).not.toBe(english.heading);
      expect(titleOf(path, "sv")).not.toBe(english.title);
    }
    const tabs = (PAGE_TABS as Record<string, { tabs: { id: string; label: string }[] }>)[path]?.tabs ?? [];
    for (const tab of tabs) expect(tab.label.length).toBeGreaterThan(0);
  });
  it("keeps filters, currency and tab in the URL", async () => {
    const r = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: ["/cost-explorer?team=Data&cur=SEK&tab=compare&range=7d"] }) });
    await r.load();
    const next = r.buildLocation({ to: ".", search: (prev: Record<string, unknown>) => ({ ...prev, lang: "sv" }) } as never);
    expect(next.pathname).toBe("/cost-explorer");
    expect(next.search).toMatchObject({ team: "Data", cur: "SEK", tab: "compare", range: "7d", lang: "sv" });
    const back = r.buildLocation({ to: ".", search: (prev: Record<string, unknown>) => ({ ...prev, lang: "en" }) } as never);
    expect(back.search).toMatchObject({ team: "Data", cur: "SEK", tab: "compare", range: "7d" });
    expect(back.searchStr).not.toContain("lang");
  });
  it("carries the language to other pages", async () => {
    const r = createRouter({ routeTree, context: { queryClient: new QueryClient() }, history: createMemoryHistory({ initialEntries: ["/?lang=sv&cur=EUR"] }) });
    await r.load();
    const next = r.buildLocation({ to: "/security" } as never);
    expect(next.search).toMatchObject({ lang: "sv", cur: "EUR" });
  });
});

describe.each(combos)("numbers and exports for %o", (f) => {
  const compute = () => {
    const explore = buildExplore(masterResources, f, "team"), resources = buildResources(masterResources, f), report = buildReport(masterResources, f, "executive"), insights = buildInsights(masterResources, f);
    return {
      values: { dashboard: buildDashboard(masterResources, f).overview, explore: explore.rows.map((r) => [r.name, r.current, r.previous, r.changePct, r.share]), total: explore.total, sustainability: buildSustainability(masterResources, f).totalTons, score: buildFernScore(masterResources, f), figures: insights.insights.map((i) => i.figure), money: [fmtMoney(explore.total), fmtMoney(1234.5, { decimals: 2, currency: "SEK" })], insightFigures: insights.insights.map((i) => formatInsightFigure(i.figure)) },
      exports: { explorerCsv: explorerCsv(explore.rows, "team"), resourcesCsv: resourcesCsv(resources.items), showbackCsv: showbackCsv(buildTeams(masterResources, f).teams), reportCsv: reportToCsv(report, "USD"), reportJson: reportToJson(report, "USD") },
      sentences: insights.insights.map(formatInsightSentence),
    };
  };
  it("are identical in English and Swedish", () => {
    const english = withLanguage("en", compute), swedish = withLanguage("sv", compute);
    expect(swedish.values).toEqual(english.values);
    expect(swedish.exports).toEqual(english.exports);
  });
  it("renders insight sentences from translation keys with the same figures", () => {
    const english = withLanguage("en", compute), swedish = withLanguage("sv", compute);
    const built = buildInsights(masterResources, f).insights;
    expect(english.sentences).toEqual(built.map((i) => i.sentence.replace("{figure}", formatInsightFigure(i.figure))));
    swedish.sentences.forEach((s, i) => {
      expect(s).toContain(swedish.values.insightFigures[i]);
      expect(s).not.toBe(english.sentences[i]);
    });
  });
});

it("t() follows the active language", () => {
  expect(t("common.overview")).toBe("Overview");
  setActiveLanguage("sv");
  expect(t("common.overview")).toBe("Översikt");
});
