import { t } from "@/lib/i18n";
// Shared filter types and range labels. All cost figures come from the master dataset in src/data.
export type PlatformRange = "7d" | "mtd" | "q3" | "custom";
export type CloudId = "AWS" | "Azure" | "GCP";
export type Env = "Production" | "Staging" | "Development";

export const rangeLabels: Record<PlatformRange, string> = { get "7d"() { return t("label.last7Days"); }, get mtd() { return t("language.monthToDate"); }, get q3() { return t("language.q3Forecast"); }, get custom() { return t("language.customRange"); } };
