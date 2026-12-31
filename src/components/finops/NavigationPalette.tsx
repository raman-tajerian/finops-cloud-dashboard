import { getActiveLanguage } from "@/lib/i18n";
import { useSetLanguage } from "@/lib/i18n/react";
import { t, tLabel } from "@/lib/i18n";
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Command, CommandInput, CommandList, CommandGroup, CommandItem } from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { fuzzyMatch, searchTargets, type SearchTarget } from "@/lib/findability";
import { fetchReport, useDashboard, useSecurity } from "@/lib/queries";
import { CURRENCIES, useSetCurrency } from "@/lib/money";
import { useGlobalFilters } from "@/lib/filters";
import { recordSearch, setSession, useSession } from "@/lib/session-store";
import { reportToCsv } from "@/data/reports";
import { motion } from "framer-motion";
import { MOTION } from "@/lib/motion";

export function NavigationPalette({ open, onOpenChange, returnFocus, createBudget, openHelp, scan }: { open: boolean; onOpenChange: (v: boolean) => void; returnFocus: () => void; createBudget: () => void; openHelp: () => void; scan: () => void }) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const dashboard = useDashboard(); const security = useSecurity();
  const navigate = useNavigate(); const setCurrency = useSetCurrency(); const setLanguage = useSetLanguage();
  const { filters, reset } = useGlobalFilters();
  const searches = useSession((s) => s.navigation.searches);
  const recs = useSession((s) => s.recs);
  const remember = () => setSession((s) => ({ ...s, navigation: recordSearch(s.navigation, query) }));
  const run = (fn: () => void) => { remember(); onOpenChange(false); fn(); };
  const go = (t: SearchTarget) => run(() => navigate({ to: t.to, search: (p: Record<string, unknown>) => ({ range: p["range"], providers: p["providers"], env: p["env"], team: p["team"], cur: p["cur"], lang: p["lang"], tab: t.tab ?? "", ...t.search }) } as never));
  const targets = searchTargets(dashboard.data, security.data).map((t) => {
    if (t.group !== "Recommendations") return t;
    const rec = dashboard.data?.recommendations.find((r) => r.title === t.label);
    const status = rec ? recs[rec.id]?.status ?? "Open" : "Open";
    return { ...t, tab: status === "Open" ? "open" : status === "In progress" ? "in-progress" : "done", search: rec ? { cat: rec.category, effort: "All", risk: "All", status: "All" } : {} };
  }).filter((t) => fuzzyMatch(`${t.label} ${t.keywords ?? ""}`, query));
  const exportCsv = async () => {
    setBusy(true);
    try {
      const report = await fetchReport(filters, "executive");
      const url = URL.createObjectURL(new Blob([reportToCsv(report)], { type: "text/csv" }));
      const a = document.createElement("a"); a.href = url; a.download = `fern-${report.range}.csv`; a.click(); URL.revokeObjectURL(url);
      run(() => toast.success(t("navigationPalette.csvExportedForTheActive")));
    } catch { toast.error(t("navigationPalette.couldNotExportTheReport")); } finally { setBusy(false); }
  };
  const actions = [
    { label: `${t("language.switch")} · ${getActiveLanguage() === "sv" ? "English" : "Svenska"}`, fn: () => run(() => setLanguage(getActiveLanguage() === "sv" ? "en" : "sv")) },
    ...CURRENCIES.map((c) => ({ label: t("navigationPalette.changeCurrencyToValue", { value: c }), fn: () => run(() => setCurrency(c)) })),
    { label: t("navigationPalette.toggleReduceMotion"), fn: () => run(() => setSession((s) => ({ ...s, settings: { ...s.settings, reduceMotion: !s.settings.reduceMotion } }))) },
    { label: t("common.resetFilters"), fn: () => run(reset) }, { label: t("common.createBudget"), fn: () => run(createBudget) },
    { label: t("common.exportCsv"), fn: () => { remember(); void exportCsv(); } },
    { label: t("common.helpAndKeyboardShortcuts"), fn: () => run(openHelp) }, { label: t("navigationPalette.runFullScan"), fn: () => run(scan) },
  ].filter((a) => fuzzyMatch(a.label, query));
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-xl overflow-hidden p-0 data-[state=closed]:animate-none data-[state=open]:animate-none" onCloseAutoFocus={(e) => { e.preventDefault(); returnFocus(); }}><DialogTitle className="sr-only">{t("navigationPalette.searchFern")}</DialogTitle><DialogDescription className="sr-only">{t("navigationPalette.findPagesTabsResourcesAnd")}</DialogDescription><motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: MOTION.duration.base, ease: MOTION.easeOut }}><Command shouldFilter={false}><CommandInput aria-label={t("navigationPalette.searchFern")} value={query} onValueChange={setQuery} placeholder={t("navigationPalette.searchPagesResourcesTermsOr")} /><CommandList className="max-h-[60dvh]">
    {!query && searches.length > 0 && <CommandGroup heading={t("navigationPalette.recentSearches")}>{searches.map((s) => <CommandItem key={s} value={`recent:${s}`} onSelect={() => setQuery(s)}>{s}</CommandItem>)}</CommandGroup>}
    {["Pages", "Tabs", "Resources", "Recommendations", "Findings", "Settings"].map((group) => { const rows = targets.filter((t) => t.group === group); return rows.length > 0 && <CommandGroup key={group} heading={tLabel(group)}>{rows.map((t, i) => <CommandItem key={`${group}:${t.to}:${i}`} value={`${group}:${t.to}:${i}`} onSelect={() => go(t)}><span className="min-w-0 flex-1 break-words">{t.label}</span></CommandItem>)}</CommandGroup>; })}
    {actions.length > 0 && <CommandGroup heading={t("common.actions")}>{actions.map((a) => <CommandItem key={a.label} value={a.label} disabled={busy && a.label === "Export CSV"} onSelect={a.fn}>{a.label}{busy && a.label === "Export CSV" && "…"}</CommandItem>)}</CommandGroup>}
    {!targets.length && !actions.length && <div className="space-y-3 p-6 text-center"><p className="text-sm text-muted-foreground">{t("navigationPalette.nothingMatchesThisSearchIn")}</p><Button variant="secondary" onClick={() => setQuery("")}>{t("common.clearSearch")}</Button></div>}
  </CommandList><div className="flex flex-wrap gap-4 border-t border-border p-3 text-xs text-muted-foreground"><span>{t("navigationPalette.navigate")}</span><span>{t("navigationPalette.open")}</span><span>{t("navigationPalette.escClose")}</span></div></Command></motion.div></DialogContent></Dialog>;
}