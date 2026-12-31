// React bindings for the translation layer: the language lives in the ?lang= URL param.
import { useEffect, useSyncExternalStore } from "react";
import { useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { DEFAULT_LANG, LANGUAGES, getActiveLanguage, loadPageLanguage, normalizeLang, setActiveLanguage, subscribeLanguage, t, type Lang } from "@/lib/i18n";

/** Language requested by the URL (?lang=sv; anything else is English). */
export function useUrlLanguage(): Lang {
  const search = useSearch({ strict: false }) as { lang?: string };
  return normalizeLang(search.lang);
}

/** Writes the language to the URL; English is the default and is omitted. */
export function useSetLanguage() {
  const navigate = useNavigate();
  return (lang: Lang) => navigate({ to: ".", search: (prev: Record<string, unknown>) => ({ ...prev, lang }), replace: true, resetScroll: false } as never);
}

/** Active language plus t(); re-renders the caller when the language changes. */
export function useLanguage() {
  const lang = useSyncExternalStore(subscribeLanguage, getActiveLanguage, () => DEFAULT_LANG);
  return { lang, setLanguage: useSetLanguage(), t };
}

export function applyDocumentLanguage(lang: Lang, doc: Document = document) {
  doc.documentElement.lang = lang;
}

/** Loads the dictionary for the URL language, then activates it. Mount once in the root. */
export function LanguageSync() {
  const lang = useUrlLanguage();
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    applyDocumentLanguage(lang);
    // Re-run head() once the dictionary is in memory so the document title follows the language.
    void loadPageLanguage(lang, router.state.location.pathname).then(() => { if (cancelled) return; setActiveLanguage(lang); void router.invalidate(); });
    return () => { cancelled = true; };
  }, [lang, router]);
  return null;
}

/** EN / SV switcher used in the user menu and Settings > Appearance. */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { lang, setLanguage } = useLanguage();
  return (
    <div role="group" aria-label={t("language.label")} className={`inline-flex rounded-xl bg-secondary p-1 ${className}`}>
      {LANGUAGES.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} title={t(l === "sv" ? "language.swedish" : "language.english")} onClick={() => setLanguage(l)} className={`min-h-8 rounded-lg px-3 text-xs font-medium uppercase transition-colors ${lang === l ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}
