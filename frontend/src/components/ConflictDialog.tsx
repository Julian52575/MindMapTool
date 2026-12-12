import { useTranslation } from "react-i18next";
import { useActions, useApp } from "../state/context";
import { Dialog } from "./Dialog";

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

/** The map changed on another device: the user picks the version to keep (D9). */
export function ConflictDialog() {
  const { t } = useTranslation();
  const conflict = useApp((s) => s.conflict);
  const app = useActions();
  if (!conflict) return null;
  return (
    <Dialog title={t("conflict.title")} onClose={() => app.store.setState({ conflict: null })}>
      <p>{t("conflict.body", { name: conflict.local.name })}</p>
      <ul>
        <li>{t("conflict.mine", { version: conflict.local.version, date: when(conflict.local.updatedAt) })}</li>
        <li>{t("conflict.theirs", { version: conflict.remote.version, date: when(conflict.remote.updatedAt) })}</li>
      </ul>
      <p className="hint">{t("conflict.later")}</p>
      <div className="actions">
        <button type="button" onClick={() => void app.resolveConflict("theirs")}>
          {t("conflict.keepTheirs")}
        </button>
        <button type="button" className="primary" onClick={() => void app.resolveConflict("mine")}>
          {t("conflict.keepMine")}
        </button>
      </div>
    </Dialog>
  );
}
