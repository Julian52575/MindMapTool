import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Handoff } from "../ai/prompt";
import type { AiTool } from "../ai/tools";
import { downloadBlob } from "../io/image";
import { Dialog } from "./Dialog";

interface Props {
  tool: AiTool;
  handoff: Handoff;
  onClose: () => void;
  open?: (url: string) => void;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Before leaving for an AI tool (D56): the full prompt with a copy button,
 * the warnings, and two ways to open the tool. Cancel is the default.
 */
export function AiDialog({ tool, handoff, onClose, open = (url) => window.open(url, "_blank", "noopener,noreferrer") }: Props) {
  const { t } = useTranslation();
  const [status, setStatus] = useState("");
  const { prompt, attachment, link } = handoff;
  const canPrefill = link.kind === "link";

  const attach = () => {
    if (attachment) downloadBlob(new Blob([attachment], { type: "application/json" }), "map.json");
  };

  const leave = async (prefill: boolean) => {
    attach();
    if (prefill && canPrefill) {
      open(link.url);
      onClose();
      return;
    }
    // Stays open so the user sees whether the prompt is on the clipboard.
    const copied = await copy(prompt);
    setStatus(copied ? t("ai.copiedOpening", { tool: tool.label }) : t("ai.copyFailed"));
    open(tool.home);
  };

  return (
    <Dialog title={t("ai.dialogTitle", { tool: tool.label })} onClose={onClose} wide>
      <p className="warning">{t("ai.thirdParty", { tool: tool.label })}</p>
      {canPrefill && tool.autoSend !== "never" && (
        <p className="warning">{tool.autoSend === "always" ? t("ai.autoSendAlways", { tool: tool.label }) : t("ai.autoSendSignedOut", { tool: tool.label })}</p>
      )}
      {link.kind === "home" && <p className="hint">{t("ai.noPrefill", { tool: tool.label })}</p>}
      {link.kind === "long" && <p className="hint">{t("ai.tooLong")}</p>}
      {attachment && <p className="hint">{t("ai.attachment")}</p>}
      <label htmlFor="ai-prompt">{t("ai.prompt")}</label>
      <textarea id="ai-prompt" readOnly rows={14} value={prompt} />
      <div className="actions wrap">
        <button type="button" data-autofocus onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button type="button" onClick={() => void copy(prompt).then((ok) => setStatus(ok ? t("ai.copied") : t("ai.copyFailed")))}>
          {t("ai.copy")}
        </button>
        <button type="button" onClick={() => void leave(false)}>
          {t("ai.openWithout")}
        </button>
        {canPrefill && (
          <button type="button" className="primary" onClick={() => void leave(true)}>
            {t("ai.openWith")}
          </button>
        )}
      </div>
      <p role="status" className="hint">
        {status}
      </p>
    </Dialog>
  );
}
