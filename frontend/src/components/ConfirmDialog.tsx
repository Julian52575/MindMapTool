import { useTranslation } from "react-i18next";
import { useApp } from "../state/context";
import { Dialog } from "./Dialog";

/** Answers the store's confirm() requests. Cancel is focused first. */
export function ConfirmDialog() {
  const { t } = useTranslation();
  const req = useApp((s) => s.confirm);
  if (!req) return null;
  return (
    <Dialog title={req.title} onClose={() => req.resolve(false)}>
      <p>{req.message}</p>
      <div className="actions">
        <button type="button" data-autofocus onClick={() => req.resolve(false)}>
          {t("common.cancel")}
        </button>
        <button type="button" className={req.danger ? "danger" : "primary"} onClick={() => req.resolve(true)}>
          {req.confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
