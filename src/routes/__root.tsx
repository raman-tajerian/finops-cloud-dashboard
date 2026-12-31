import { t } from "@/lib/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
  retainSearchParams,
  stripSearchParams,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Shell } from "../components/finops/Shell";
import { Toaster } from "../components/ui/sonner";
import { MotionConfig } from "framer-motion";
import { PageTransition } from "../components/motion";
import { reducedMotionMode } from "../lib/motion";
import { useSession } from "../lib/session-store";
import { zodValidator } from "@tanstack/zod-adapter";
import { defaultFilters, filterSearchSchema } from "../lib/filters";
import { loadPageLanguage, normalizeLang } from "../lib/i18n";
import { rootDescription } from "../lib/i18n/head";
import { LanguageSync, useLanguage, useUrlLanguage } from "../lib/i18n/react";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("routes.root.pageNotFound")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("routes.root.thePageYoureLookingFor")}</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >{t("routes.root.goHome")}</Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{t("routes.root.thisPageDidntLoad")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("routes.root.somethingWentWrongOnOur")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >{t("routes.root.tryAgain")}</button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >{t("routes.root.goHome")}</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  validateSearch: zodValidator(filterSearchSchema),
  search: { middlewares: [retainSearchParams(["range", "providers", "env", "team", "cur", "lang"]), stripSearchParams({ ...defaultFilters, cur: "USD", lang: "en" })] },
  // Loads the Swedish dictionary before head() and the first render need it.
  beforeLoad: ({ search, location }) => loadPageLanguage(normalizeLang(search.lang), location.pathname),
  head: ({ match }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Fern" },
      { name: "description", content: rootDescription(match.search) },
      { name: "author", content: "Raman Tajerian" },
      { property: "og:title", content: "Fern" },
      { property: "og:description", content: rootDescription(match.search) },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Instrument+Serif&display=swap" },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon", title: "Fern" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const lang = useUrlLanguage();
  return (
    <html lang={lang}>
      <head>
        {/* Dev bundles can evaluate shared chunks before their refresh preamble. */}
        {import.meta.env.DEV && <script dangerouslySetInnerHTML={{ __html: "window.$RefreshReg$ ||= () => {}; window.$RefreshSig$ ||= () => type => type;" }} />}
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const reduceMotion = useSession((s) => s.settings.reduceMotion);
  const theme = useSession((s) => s.settings.theme) ?? "light";
  // Remount the app chrome when the language changes so every label re-reads the dictionary.
  const { lang } = useLanguage();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
    document.documentElement.dataset["reduceMotion"] = String(reduceMotion);
  }, [theme, reduceMotion]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <MotionConfig reducedMotion={reducedMotionMode(reduceMotion)}>
        <LanguageSync />
        <Shell key={lang}><PageTransition><Outlet /></PageTransition></Shell>
        <Toaster theme={theme} />
      </MotionConfig>
    </QueryClientProvider>
  );
}
