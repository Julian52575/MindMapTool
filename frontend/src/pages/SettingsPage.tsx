import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../i18n";
import { useActions, useApp } from "../state/context";
import type { ExportFormat, ThemeSetting } from "../storage/settings";

const THEMES: ThemeSetting[] = ["light", "dark", "system"];
const LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";

/** D16, D34. */
export function SettingsPage() {
  const { t } = useTranslation();
  const app = useActions();
  const settings = useApp((s) => s.settings);
  // Autosave only means something with Google Drive, so it hides like the connection button.
  const drive = useApp((s) => s.auth !== "unavailable");


  return (
    <div className="settings">
      <h1>{t("nav.settings")}</h1>

      <section aria-labelledby="s-appearance">
        <h2 id="s-appearance">{t("settings.appearance")}</h2>
        <fieldset>
          <legend>{t("settings.theme")}</legend>
          {THEMES.map((th) => (
            <label key={th} className="check">
              <input type="radio" name="theme" value={th} checked={settings.theme === th} onChange={() => app.setSettings({ theme: th })} />
              {t(`settings.themes.${th}`)}
            </label>
          ))}
        </fieldset>
        <label htmlFor="s-language">{t("settings.language")}</label>
        <select id="s-language" value={settings.language} onChange={() => app.setSettings({ language: "en" })}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </section>

      <section aria-labelledby="s-saving">
        <h2 id="s-saving">{drive ? t("settings.saving") : t("settings.export")}</h2>
        {drive && (
          <>
            <label htmlFor="s-autosave">{t("settings.autosave", { count: settings.autosaveMinutes })}</label>
            <input
              id="s-autosave"
              type="range"
              min={1}
              max={60}
              step={1}
              value={settings.autosaveMinutes}
              aria-valuetext={t("settings.minutes", { count: settings.autosaveMinutes })}
              onChange={(e) => app.setSettings({ autosaveMinutes: Number(e.target.value) })}
            />
          </>
        )}
        <label htmlFor="s-export">{t("settings.exportFormat")}</label>
        <select id="s-export" value={settings.exportFormat} onChange={(e) => app.setSettings({ exportFormat: e.target.value as ExportFormat })}>
          <option value="png">PNG</option>
          <option value="svg">SVG</option>
        </select>
      </section>


      <section aria-labelledby="s-danger" className="danger-zone">
        <h2 id="s-danger">⚠️ {t("settings.cacheTitle")}</h2>
        <p>{t("settings.cacheWarning")}</p>
        <button type="button" className="danger" onClick={() => void app.clearCache()}>
          {t("settings.clearCache")}
        </button>
      </section>

      <section aria-labelledby="s-tips">
        <h2 id="s-tips">{t("settings.tips")}</h2>
        <p>{LOREM}</p>
      </section>

      <section aria-labelledby="s-about">
        <h2 id="s-about">{t("settings.about")}</h2>
        <p>{LOREM}</p>
      </section>
    </div>
  );
}
