import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AiImport } from "../ai/importAi";
import { checkAiResult } from "../ai/importAi";
import type { DiffEntry } from "../model/diff";
import { isEmptyDiff } from "../model/diff";
import type { MindMap } from "../model/types";
import { Dialog } from "./Dialog";

interface Props {
  current: MindMap;
  onApply: (map: MindMap) => void;
  onClose: () => void;
}

function DiffList({ title, items }: { title: string; items: DiffEntry[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h3>
        {title} ({items.length})
      </h3>
      <ul className="diff">
        {items.map((d) => (
          <li key={d.id}>{d.label}</li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Imports an AI's JSON (D48): validation, then the list of changes, then
 * confirmation. Validation details stay hidden; the user can copy a message
 * for the AI instead.
 */
export function AiImportDialog({ current, onApply, onClose }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [result, setResult] = useState<AiImport | null>(null);
  const [copied, setCopied] = useState("");

  const check = (value: string) => setResult(checkAiResult(value, current));

  return (
    <Dialog title={t("aiImport.title")} onClose={onClose} wide>
      {!result && (
        <>
          <label htmlFor="ai-reply">{t("aiImport.paste")}</label>
          <textarea id="ai-reply" data-autofocus rows={12} value={text} onChange={(e) => setText(e.target.value)} />
          <label htmlFor="ai-file" className="button-like">
            {t("aiImport.file")}
          </label>
          <input
            id="ai-file"
            type="file"
            accept=".json,application/json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void f.text().then(check);
            }}
          />
          <div className="actions">
            <button type="button" onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" className="primary" disabled={!text.trim()} onClick={() => check(text)}>
              {t("aiImport.check")}
            </button>
          </div>
        </>
      )}

      {result && !result.ok && (
        <>
          <p className="warning" role="alert">
            {t("aiImport.invalid")}
          </p>
          <p>{t("aiImport.sendBack")}</p>
          <div className="actions">
            <button type="button" onClick={() => setResult(null)}>
              {t("common.back")}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() =>
                void navigator.clipboard
                  .writeText(result.feedback)
                  .then(() => setCopied(t("ai.copied")))
                  .catch(() => setCopied(t("ai.copyFailed")))
              }
            >
              {t("aiImport.copyMessage")}
            </button>
          </div>
          <p role="status" className="hint">
            {copied}
          </p>
        </>
      )}

      {result?.ok && (
        <>
          {isEmptyDiff(result.diff) ? (
            <p>{t("aiImport.noChanges")}</p>
          ) : (
            <>
              <p>{t("aiImport.review")}</p>
              <DiffList title={t("aiImport.added")} items={result.diff.added} />
              <DiffList title={t("aiImport.changed")} items={result.diff.changed} />
              <DiffList title={t("aiImport.removed")} items={result.diff.removed} />
            </>
          )}
          <div className="actions">
            <button type="button" data-autofocus onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="primary"
              disabled={isEmptyDiff(result.diff) && result.map.name === current.name}
              onClick={() => {
                onApply(result.map);
                onClose();
              }}
            >
              {t("aiImport.apply")}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
