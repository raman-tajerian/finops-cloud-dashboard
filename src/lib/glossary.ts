import { t } from "@/lib/i18n";
export interface GlossaryTerm { id: string; name: string; definition: string; to: string; tab: string; anchor?: string }
export const GLOSSARY: GlossaryTerm[] = [
  { id: "spend", get name() { return t("common.totalSpend"); }, get definition() { return t("glossary.theCloudChargesAddedTogether"); }, to: "/cost-explorer", tab: "explore", anchor: "calculation-spend" },
  { id: "idle", get name() { return t("glossary.idleWaste"); }, get definition() { return t("glossary.moneySpentOnResourcesMarked"); }, to: "/resources", tab: "idle", anchor: "calculation-idle" },
  { id: "rightsizing", get name() { return t("glossary.rightSizing"); }, get definition() { return t("glossary.choosingASmallerResourceWhen"); }, to: "/recommendations", tab: "tracker", anchor: "calculation-savings" },
  { id: "savings", get name() { return t("common.savingsOpportunity"); }, get definition() { return t("glossary.estimatedMonthlySavingsFromThe"); }, to: "/recommendations", tab: "tracker", anchor: "calculation-savings" },
  { id: "forecast", get name() { return t("common.forecastEndOfMonth"); }, get definition() { return t("glossary.anEstimateOfTheFinal"); }, to: "/budgets", tab: "forecast", anchor: "calculation-forecast" },
  { id: "band", get name() { return t("glossary.forecastBand"); }, get definition() { return t("glossary.theShadedRangeAroundA"); }, to: "/budgets", tab: "forecast", anchor: "calculation-forecast" },
  { id: "unit", get name() { return t("common.unitEconomics"); }, get definition() { return t("glossary.costForOneUnitOf"); }, to: "/cost-explorer", tab: "unit-economics", anchor: "calculation-unit" },
  { id: "co2e", name: "CO2e", get definition() { return t("glossary.carbonDioxideEquivalentACommon"); }, to: "/sustainability", tab: "how" },
  { id: "control", get name() { return t("common.complianceControl"); }, get definition() { return t("glossary.oneCheckInAStandard"); }, to: "/security", tab: "compliance", anchor: "calculation-compliance" },
  { id: "score", get name() { return t("common.securityScore"); }, get definition() { return t("glossary.startsAt100AndSubtracts"); }, to: "/security", tab: "score", anchor: "calculation-security" },
  { id: "anomaly", get name() { return t("common.activeAnomalies"); }, get definition() { return t("glossary.unexpectedCostIncreasesDetectedI"); }, to: "/budgets", tab: "anomalies", anchor: "calculation-anomaly" },
  { id: "burn", get name() { return t("common.dailyBurnRate"); }, get definition() { return t("glossary.averageCloudSpendPerDay"); }, to: "/cost-explorer", tab: "explore", anchor: "calculation-spend" },
  { id: "region", get name() { return t("common.carbonIntensity"); }, get definition() { return t("glossary.theAmountOfGreenhouseGases"); }, to: "/sustainability", tab: "how" },
  { id: "reserved", get name() { return t("glossary.reservedCapacity"); }, get definition() { return t("glossary.aDiscountInExchangeFor"); }, to: "/budgets", tab: "forecast", anchor: "calculation-forecast" },
];
export function metricTerm(label: string) {
  const s = label.toLowerCase();
  return GLOSSARY.find((t) => t.name.toLowerCase() === s) ?? ((s.includes("cost per") || s.includes("kostnad per")) ? GLOSSARY.find((t) => t.id === "unit") : (s.includes("idle waste") || s.includes("outnyttjade resurser")) ? GLOSSARY.find((t) => t.id === "idle") : s.includes("co₂") || s.includes("co2") ? GLOSSARY.find((t) => t.id === "co2e") : undefined);
}