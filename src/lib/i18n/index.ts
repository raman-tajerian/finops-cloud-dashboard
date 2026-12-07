// Small typed translation layer. Keys and placeholder names are derived from the
// English dictionary, so a missing or misspelled key (or param) is a TypeScript error.
// Text only: numbers, currency and dates are formatted elsewhere and never change with language.
import { en } from "@/i18n/en";

export type Lang = "en" | "sv";
export const LANGUAGES: Lang[] = ["en", "sv"];
export const DEFAULT_LANG: Lang = "en";

export type TKey = keyof typeof en;
export type PluralEntry = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };
type Entry = string | PluralEntry;
/** A complete dictionary: same keys as English, plural entries stay plural. */
export type Dictionary = { [K in TKey]: (typeof en)[K] extends string ? string : PluralEntry };

type Names<S> = S extends `${string}{${infer P}}${infer R}` ? P | Names<R> : never;
type EntryNames<E> = E extends string ? Names<E> : E extends object ? Names<E[keyof E]> | "count" : never;
export type ParamValue = string | number;
export type TParams<K extends TKey> = [EntryNames<(typeof en)[K]>] extends [never] ? [] : [params: Record<EntryNames<(typeof en)[K]>, ParamValue>];

export const normalizeLang = (raw: unknown): Lang => (raw === "sv" ? "sv" : DEFAULT_LANG);

const dictionaries: Partial<Record<Lang, Record<string, Entry>>> = { en };
const loaders: Record<Exclude<Lang, "en">, () => Promise<Record<string, Entry>>> = {
  sv: () => import("@/i18n/sv").then((m) => m.sv),
};
const pluralRules: Partial<Record<Lang, Intl.PluralRules>> = {};

/** Loads a dictionary on demand (Swedish is a separate chunk). Resolves immediately when cached. */
export async function loadLanguage(lang: Lang): Promise<void> {
  if (dictionaries[lang] || lang === "en") return;
  dictionaries[lang] = await loaders[lang]();
}
export const isLanguageLoaded = (lang: Lang) => Boolean(dictionaries[lang]);

const interpolate = (text: string, params?: Record<string, ParamValue>) =>
  params ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m)) : text;

/** Pure translation for an explicit language; falls back to English when a dictionary or key is missing. */
export function translate(lang: Lang, key: string, params?: Record<string, ParamValue>): string {
  const entry = dictionaries[lang]?.[key] ?? (en as Record<string, Entry>)[key];
  if (entry === undefined) return key;
  if (typeof entry === "string") return interpolate(entry, params);
  const rules = (pluralRules[lang] ??= new Intl.PluralRules(lang));
  const form = entry[rules.select(Number(params?.["count"] ?? 0))] ?? entry.other;
  return interpolate(form, params);
}

// --- Active language store (synced from the ?lang= URL param by LanguageSync in the root) ---
let active: Lang = DEFAULT_LANG;
const subs = new Set<() => void>();
export const getActiveLanguage = (): Lang => active;
export function setActiveLanguage(lang: Lang) {
  if (lang === active) return;
  active = lang;
  subs.forEach((f) => f());
}
export const subscribeLanguage = (cb: () => void): (() => void) => {
  subs.add(cb);
  return () => subs.delete(cb);
};

/** Translates a key in the active language. */
export function t<K extends TKey>(key: K, ...args: TParams<K>): string {
  return translate(active, key, args[0] as Record<string, ParamValue> | undefined);
}
/** Translates a key in an explicit language (route head(), tests). */
export function tFor<K extends TKey>(lang: Lang, key: K, ...args: TParams<K>): string {
  return translate(lang, key, args[0] as Record<string, ParamValue> | undefined);
}

/** Runs fn with a fixed language without notifying subscribers. Exports use this to stay English. */
export function withLanguage<T>(lang: Lang, fn: () => T): T {
  const previous = active;
  active = lang;
  try {
    return fn();
  } finally {
    active = previous;
  }
}

// --- Labels that arrive as English values (API enums such as status or severity) ---
let reverse: Map<string, string> | undefined;
/** Translates a known English label or enum value; unknown text passes through unchanged. */
export function tLabel(text: string): string {
  if (active === DEFAULT_LANG) return text;
  reverse ??= new Map(Object.entries(en as Record<string, Entry>).flatMap(([k, v]) => (typeof v === "string" ? [[v, k] as [string, string]] : [])));
  const key = reverse.get(text);
  return key ? translate(active, key) : text;
}
