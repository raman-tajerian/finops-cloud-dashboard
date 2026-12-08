import type { DailyInsightDto } from "@/types/finops";
import { fmtMoney } from "@/lib/money";
import { getActiveLanguage, translate, type TKey } from "@/lib/i18n";

export function formatInsightFigure(figure: DailyInsightDto["figure"]): string {
  if (figure.unit === "USD") return fmtMoney(figure.value);
  if (figure.unit === "tCO2e") return `${figure.value.toFixed(2)} t CO₂e`;
  return `${figure.value}`;
}
/** Renders the insight from its translation key and parameters; the figure is formatted once, language-independently. */
export function formatInsightSentence(insight: DailyInsightDto): string {
  const key: TKey = `insight.${insight.message.id}`;
  return translate(getActiveLanguage(), key, { ...insight.message.params, figure: formatInsightFigure(insight.figure), count: insight.figure.value });
}
