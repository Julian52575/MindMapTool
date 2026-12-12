import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  tags: string[];
  /** Tags used anywhere in the open maps, offered while typing. */
  suggestions: string[];
  onChange: (tags: string[]) => void;
}

/**
 * The node's tags as removable chips, plus a field that adds a tag on Enter,
 * a comma, leaving the field, or picking a suggestion. A tag exists only while
 * a node carries it, so nothing else needs cleaning up.
 */
export function TagEditor({ tags, suggestions, onChange }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState("");
  const offered = suggestions.filter((s) => !tags.includes(s));

  const add = (raw: string) => {
    const tag = raw.replace(/,/g, " ").trim();
    setText("");
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
  };

  return (
    <div className="tag-editor">
      <label htmlFor={`${id}-input`}>{t("panel.tags")}</label>
      {tags.length > 0 && (
        <ul className="tag-list" aria-label={t("panel.currentTags")}>
          {tags.map((tag) => (
            <li key={tag}>
              {tag}
              <button type="button" aria-label={t("panel.removeTag", { tag })} onClick={() => onChange(tags.filter((x) => x !== tag))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={`${id}-input`}
        list={`${id}-list`}
        value={text}
        autoComplete="off"
        placeholder={t("panel.addTag")}
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          const value = e.target.value;
          const inputType = (e.nativeEvent as InputEvent).inputType;
          // Picking from the suggestion list replaces the text in one go.
          if (value.endsWith(",") || ((inputType === undefined || inputType === "insertReplacementText") && offered.includes(value))) add(value);
          else setText(value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(text);
          } else if (e.key === "Backspace" && text === "" && tags.length) onChange(tags.slice(0, -1));
        }}
        onBlur={() => text.trim() && add(text)}
      />
      <datalist id={`${id}-list`}>
        {offered.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <p id={`${id}-hint`} className="hint">
        {t("panel.tagsHint")}
      </p>
    </div>
  );
}
