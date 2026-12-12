import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { config } from "./config";
import { GoogleAuth } from "./google/auth";
import "./i18n";
import "./index.css";
import { memoryCache, openCache } from "./storage/cache";
import { createAppStore } from "./state/store";

const app = createAppStore({
  cache: typeof indexedDB === "undefined" ? memoryCache() : openCache(),
  auth: config.googleClientId ? new GoogleAuth(config.googleClientId, config.googleApiKey, config.googleAppId) : null,
  online: () => navigator.onLine,
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App app={app} />
  </StrictMode>,
);
