import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

/**
 * Puts the whole page in full screen, where the CSS keeps only the map and its
 * panel: dialogs live at the page root, so they stay visible (D74).
 */
export function FullscreenButton() {
  const { t } = useTranslation();
  const [full, setFull] = useState(() => Boolean(document.fullscreenElement));

  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (!document.fullscreenEnabled) return null;
  return (
    <button
      type="button"
      aria-pressed={full}
      onClick={() => {
        const request = full ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        // A refusal (no user gesture, iframe policy) just leaves the page as it is.
        request.catch(() => undefined);
      }}
    >
      <span aria-hidden="true">{full ? "🗗" : "⛶"}</span> {t("canvas.fullscreen")}
    </button>
  );
}
