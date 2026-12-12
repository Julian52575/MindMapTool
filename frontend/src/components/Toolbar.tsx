import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useTranslation } from "react-i18next";
import { prepareHandoff, type Handoff } from "../ai/prompt";
import type { AiTool } from "../ai/tools";
import { AI_TOOLS } from "../ai/tools";
import { hasFolderAccess, loadFromDirectory, pickDirectory } from "../io/localFolder";
import { importZip, ZIP_SUFFIX } from "../io/zip";
import { folderNameFor } from "../model/folder";
import { parseMap } from "../model/schema";
import type { MindMap } from "../model/types";
import type { ResolvedTheme } from "../render/palette";
import { useActions, useApp } from "../state/context";
import { exportMap, saveMapToDirectory, type ExportKind } from "../state/exporting";
import { config } from "../config";
import { AiDialog } from "./AiDialog";
import { AiImportDialog } from "./AiImportDialog";
import { NewMapDialog, OpenMapDialog } from "./MapDialogs";
import { Menu } from "./Menu";

function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

function Badge({ tool }: { tool: AiTool }) {
  return (
    <span className="badge" aria-hidden="true" style={{ background: tool.badge.bg, color: tool.badge.fg }}>
      {tool.badge.text}
    </span>
  );
}

/** Import, export, AI and Google connection for the Mind mapping page (requirement 4, D52). */
export function Toolbar({ active, theme }: { active: MindMap | null; theme: ResolvedTheme }) {
  const { t } = useTranslation();
  const app = useActions();
  const s = useApp(useShallow((st) => ({ settings: st.settings, auth: st.auth, authError: st.authError, sync: st.sync, syncError: st.syncError, online: st.online, past: st.history.past.length, future: st.history.future.length, cached: st.cached, driveMaps: st.driveMaps })));
  const [dialog, setDialog] = useState<"new" | "open" | "ai" | "aiImport" | null>(null);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const folder = s.settings.activeTab;
  const tool = AI_TOOLS.find((x) => x.id === s.settings.aiTool) ?? AI_TOOLS[0];

  const fail = (e: unknown) => app.announce(t("toolbar.failed", { error: (e as Error).message }));

  const importJson = async () => {
    const file = await pickFile(".json,application/json");
    if (!file) return;
    const parsed = parseMap(await file.text());
    if (!parsed.ok) return app.announce(t("toolbar.invalidMap", { error: parsed.errors[0] }));
    const name = folderNameFor(parsed.map.name, [...s.cached, ...s.driveMaps.map((m) => m.folder)]);
    await app.importRecords([{ folder: name, map: parsed.map, images: {}, pendingSync: true }]);
  };

  const importProject = async () => {
    const file = await pickFile(`${ZIP_SUFFIX},.zip,application/zip`);
    if (!file) return;
    const base = file.name.replace(/\.mindmap\.zip$|\.zip$/i, "");
    const { records, errors } = importZip(new Uint8Array(await file.arrayBuffer()), folderNameFor(base, []));
    if (errors.length) app.announce(t("toolbar.skipped", { folders: errors.map((e) => e.folder).join(", ") }));
    await app.importRecords(records);
  };

  const importFolder = async () => {
    const { records, errors } = await loadFromDirectory(await pickDirectory("read"));
    if (errors.length) app.announce(t("toolbar.skipped", { folders: errors.map((e) => e.folder).join(", ") }));
    await app.importRecords(records);
  };

  const run = (fn: () => Promise<unknown>) => () => void fn().catch((e: unknown) => (e instanceof DOMException && e.name === "AbortError" ? undefined : fail(e)));
  const exp = (kind: ExportKind) => run(() => exportMap(app, folder as string, kind, theme));
  const defaultFirst: ExportKind[] = s.settings.exportFormat === "svg" ? ["svg", "png"] : ["png", "svg"];

  const syncLabel = !s.online
    ? t("sync.offline")
    : s.sync === "error"
      ? t("sync.error", { error: s.syncError })
      : t(`sync.${s.sync}`);

  return (
    <div className="toolbar" role="toolbar" aria-label={t("toolbar.label")}>
      <div className="group file">
        <button type="button" onClick={() => setDialog("new")}>
          {t("toolbar.new")}
        </button>
        <button type="button" onClick={() => setDialog("open")}>
          {t("toolbar.open")}
        </button>
        <Menu
          label={t("toolbar.import")}
          items={[
            { label: t("toolbar.importJson"), onSelect: run(importJson) },
            { label: t("toolbar.importZip"), onSelect: run(importProject) },
            ...(hasFolderAccess() ? [{ label: t("toolbar.importFolder"), onSelect: run(importFolder) }] : []),
            ...(s.auth === "signedIn" && config.googleApiKey ? [{ label: t("toolbar.importDrive"), onSelect: run(() => app.importFromPicker()) }] : []),
          ]}
        />
        <Menu
          label={t("toolbar.export")}
          items={[
            ...defaultFirst.map((k, i) => ({ label: t(`toolbar.export_${k}`) + (i === 0 ? ` (${t("toolbar.default")})` : ""), onSelect: exp(k), disabled: !folder })),
            { label: t("toolbar.export_json"), onSelect: exp("json"), disabled: !folder },
            { label: t("toolbar.export_zip"), onSelect: exp("zip"), disabled: !folder },
            ...(hasFolderAccess() ? [{ label: t("toolbar.saveFolder"), disabled: !folder, onSelect: run(async () => saveMapToDirectory(app, folder as string, await pickDirectory("readwrite"))) }] : []),
          ]}
        />
      </div>

      <div className="group ai">
        <label htmlFor="ai-tool" className="sr-only">
          {t("toolbar.aiTool")}
        </label>
        <select id="ai-tool" value={tool.id} onChange={(e) => app.setSettings({ aiTool: e.target.value })}>
          {AI_TOOLS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="ai-button"
          disabled={!active}
          onClick={() => {
            if (!active) return;
            setHandoff(prepareHandoff(tool, active, navigator.language || "en"));
            setDialog("ai");
          }}
        >
          <Badge tool={tool} />
          {t("toolbar.askAi", { tool: tool.label })}
        </button>
        <button type="button" disabled={!active} onClick={() => setDialog("aiImport")}>
          {t("toolbar.importAi")}
        </button>
      </div>

      <div className="group edit">
        <button type="button" onClick={() => app.undo()} disabled={!s.past} aria-keyshortcuts="Control+Z">
          {t("toolbar.undo")}
        </button>
        <button type="button" onClick={() => app.redo()} disabled={!s.future} aria-keyshortcuts="Control+Y">
          {t("toolbar.redo")}
        </button>
        <button type="button" onClick={() => void app.saveNow()} disabled={!folder}>
          {t("toolbar.save")}
        </button>
        {folder && (
          <button type="button" className="danger" onClick={() => void app.deleteMap(folder)}>
            {t("toolbar.delete")}
          </button>
        )}
      </div>

      <div className="group google">
        {s.auth === "unavailable" ? (
          <span className="hint">{t("google.unavailable")}</span>
        ) : s.auth === "signedIn" ? (
          <button type="button" onClick={() => app.signOut()}>
            {t("google.disconnect")}
          </button>
        ) : (
          <button type="button" className="primary" disabled={s.auth === "signingIn"} onClick={() => void app.signIn()}>
            {s.auth === "signingIn" ? t("google.connecting") : t("google.connect")}
          </button>
        )}
        <span className="sync" role="status">
          {syncLabel}
        </span>
        {s.authError && <span className="warning">{t("google.error", { error: s.authError })}</span>}
      </div>

      {dialog === "new" && <NewMapDialog onClose={() => setDialog(null)} />}
      {dialog === "open" && <OpenMapDialog onClose={() => setDialog(null)} />}
      {dialog === "ai" && handoff && <AiDialog tool={tool} handoff={handoff} onClose={() => setDialog(null)} />}
      {dialog === "aiImport" && active && folder && (
        <AiImportDialog current={active} onClose={() => setDialog(null)} onApply={(map) => app.commit(t("toolbar.aiChange"), [{ folder, after: map }])} />
      )}
    </div>
  );
}
