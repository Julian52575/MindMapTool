import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { ConflictDialog } from "./components/ConflictDialog";
import { config } from "./config";
import { MindMapPage } from "./pages/MindMapPage";
import { ParserPage } from "./pages/ParserPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StoreProvider, useActions, useApp } from "./state/context";
import { useResolvedTheme } from "./state/selectors";
import type { AppActions } from "./state/store";

type Route = "mindmap" | "parser" | "settings";

function routeOf(hash: string): Route {
  const r = hash.replace(/^#\/?/, "");
  return r === "parser" || r === "settings" ? r : "mindmap";
}

/** Hash routing, so GitHub Pages serves every page from index.html (D19). */
function useRoute(): Route {
  const [route, setRoute] = useState(() => routeOf(location.hash));
  useEffect(() => {
    const on = () => setRoute(routeOf(location.hash));
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

function Shell() {
  const { t } = useTranslation();
  const app = useActions();
  const route = useRoute();
  const theme = useResolvedTheme(useApp((s) => s.settings.theme));
  const message = useApp((s) => s.message);
  const auth = useApp((s) => s.auth);
  const lastSaved = useApp((s) => s.lastSaved);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const online = () => void app.setOnline(true);
    const offline = () => void app.setOnline(false);
    // The cache already holds every edit; this gets them to Drive sooner.
    const hidden = () => document.visibilityState === "hidden" && void app.flush();
    addEventListener("online", online);
    addEventListener("offline", offline);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      removeEventListener("online", online);
      removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [app]);

  const links: [Route, string, string][] = [
    ["mindmap", "#/", t("nav.mindmap")],
    ["parser", "#/parser", t("nav.parser")],
    ["settings", "#/settings", t("nav.settings")],
  ];

  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => (e.preventDefault(), document.getElementById("main")?.focus())}>
        {t("nav.skip")}
      </a>
      <header>
        <span className="brand">{t("app.name")}</span>
        <nav aria-label={t("nav.label")}>
          <ul>
            {links.map(([r, href, label]) => (
              <li key={r}>
                <a href={href} aria-current={route === r ? "page" : undefined}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        {route === "mindmap" && <MindMapPage theme={theme} />}
        {route === "parser" && <ParserPage />}
        {route === "settings" && <SettingsPage />}
      </main>
      <footer>
        <span className="drive-status">
          {t(auth === "signedIn" ? "footer.connected" : auth === "unavailable" ? "footer.unavailable" : "footer.disconnected")}
          {" · "}
          {lastSaved ? t("footer.lastSaved", { time: new Date(lastSaved).toLocaleTimeString() }) : t("footer.neverSaved")}
        </span>
        <span role="status" className="message">
          {message}
        </span>
        <span>{t("app.build", { commit: config.commit })}</span>
      </footer>
      <ConfirmDialog />
      <ConflictDialog />
    </div>
  );
}

export default function App({ app }: { app: AppActions }) {
  useEffect(() => {
    void app.init();
  }, [app]);
  return (
    <StoreProvider app={app}>
      <Shell />
    </StoreProvider>
  );
}
