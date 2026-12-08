// Route head() helpers: document title and description follow the ?lang= URL param.
import { normalizeLang, tFor, type Lang, type TKey } from "@/lib/i18n";

type Plain = { [K in TKey]: (typeof import("@/i18n/en").en)[K] extends string ? K : never }[TKey];
const langOf = (search: unknown): Lang => normalizeLang((search as { lang?: unknown } | undefined)?.lang);

function metaFor(title: string, description: string, card: string) {
  return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: card }] };
}

/** "<Page> · Fern" title plus description in the language of the URL. */
export function pageHead(search: unknown, titleKey: Plain, descriptionKey: Plain, card = "summary") {
  const lang = langOf(search);
  const tr = tFor as (lang: Lang, key: TKey) => string;
  return metaFor(`${tr(lang, titleKey)} · Fern`, tr(lang, descriptionKey), card);
}

export function teamHead(search: unknown, teamId: string) {
  const lang = langOf(search);
  return metaFor(`${tFor(lang, "head.team.title", { team: teamId })} · Fern`, tFor(lang, "head.team.description", { team: teamId }), "summary");
}

export function rootDescription(search: unknown) {
  return tFor(langOf(search), "head.root.description");
}
