import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  tags: string[];
  selected: ReadonlySet<string>;
  onChange: (selected: Set<string>) => void;
}

/** A dropdown of the map's tags; nodes carrying a checked tag are highlighted. */
export function TagFilter({ tags, selected, onChange }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const toggle = (tag: string) => {
    const next = new Set(selected);
    if (next.has(tag)) next.delete(tag);
    else next.add(tag);
    onChange(next);
  };

  return (
    <div
      className="tag-filter"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button ref={button} type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {selected.size ? t("filter.active", { count: selected.size }) : t("filter.label")} <span aria-hidden="true">▾</span>
      </button>
      <div id={id} className="tag-filter-panel" hidden={!open}>
        {tags.length === 0 ? (
          <p className="hint">{t("filter.none")}</p>
        ) : (
          <fieldset>
            <legend>{t("filter.legend")}</legend>
            {tags.map((tag) => (
              <label key={tag} className="check">
                <input type="checkbox" checked={selected.has(tag)} onChange={() => toggle(tag)} />
                {tag}
              </label>
            ))}
          </fieldset>
        )}
        {selected.size > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange(new Set());
              // This button disappears; keep focus inside the filter.
              button.current?.focus();
            }}
          >
            {t("filter.clear")}
          </button>
        )}
      </div>
    </div>
  );
}
