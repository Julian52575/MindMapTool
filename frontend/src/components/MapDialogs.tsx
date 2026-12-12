import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useActions, useApp } from "../state/context";
import { Dialog } from "./Dialog";

export function NewMapDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const app = useActions();
  const [name, setName] = useState("");
  return (
    <Dialog title={t("newMap.title")} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onClose();
          void app.newMap(name);
        }}
      >
        <label htmlFor="new-map-name">{t("newMap.name")}</label>
        <input id="new-map-name" data-autofocus value={name} onChange={(e) => setName(e.target.value)} required aria-describedby="new-map-hint" />
        <p id="new-map-hint" className="hint">
          {t("newMap.hint")}
        </p>
        <div className="actions">
          <button type="button" onClick={onClose}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="primary">
            {t("newMap.create")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Maps on this device and on Drive; opening one adds a tab. */
export function OpenMapDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const app = useActions();
  const cached = useApp((s) => s.cached);
  const driveMaps = useApp((s) => s.driveMaps);
  const onlyDrive = driveMaps.filter((m) => !cached.includes(m.folder));
  return (
    <Dialog title={t("openMap.title")} onClose={onClose}>
      {cached.length + onlyDrive.length === 0 && <p>{t("openMap.none")}</p>}
      {cached.length > 0 && (
        <>
          <h3>{t("openMap.device")}</h3>
          <ul className="map-list">
            {cached.map((f) => (
              <li key={f}>
                <button type="button" onClick={() => (onClose(), void app.activate(f))}>
                  {f}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {onlyDrive.length > 0 && (
        <>
          <h3>{t("openMap.drive")}</h3>
          <ul className="map-list">
            {onlyDrive.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => (onClose(), void app.openFromDrive(m))}>
                  {m.folder}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="actions">
        <button type="button" onClick={onClose}>
          {t("common.close")}
        </button>
      </div>
    </Dialog>
  );
}
