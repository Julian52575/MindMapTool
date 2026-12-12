import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ICONS } from "./icons";

const COLUMNS = 8;

interface Props {
  label: string;
  value: string | undefined;
  onChange: (icon: string | undefined) => void;
}

/** Picks a node's icon from a grid of emoji instead of typing one (D78). Arrow keys move, Enter picks, Escape closes. */
export function IconPicker({ label, value, onChange }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  // "No icon" comes first, then the list.
  const choices: (readonly [string | undefined, string])[] = [[undefined, "none"], ...ICONS];
  const current = Math.max(0, choices.findIndex(([emoji]) => emoji === value));
  const [active, setActive] = useState(current);
  const known = ICONS.find(([emoji]) => emoji === value);
  const name = value ? (known ? t(`icons.${known[1]}`) : value) : t("icons.none");

  useEffect(() => {
    if (!open) return;
    grid.current?.querySelectorAll<HTMLButtonElement>("button")[active]?.focus();
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const pick = (emoji: string | undefined) => {
    onChange(emoji);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS };
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key in moves) {
      e.preventDefault();
      setActive((a) => Math.min(choices.length - 1, Math.max(0, a + moves[e.key])));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : choices.length - 1);
    }
  };

  return (
    <div className="icon-picker" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="icon-trigger"
        aria-expanded={open}
        aria-controls={id}
        aria-label={`${label}: ${name}`}
        onClick={() => {
          setActive(current);
          setOpen(!open);
        }}
      >
        <span aria-hidden="true">{value ?? "∅"}</span> <span aria-hidden="true">▾</span>
      </button>
      <div id={id} className="icon-grid" role="group" aria-label={label} hidden={!open} ref={grid} onKeyDown={onKeyDown}>
        {choices.map(([emoji, key], i) => (
          <button
            key={key}
            type="button"
            tabIndex={i === active ? 0 : -1}
            aria-label={t(`icons.${key}`)}
            aria-pressed={emoji === value}
            title={t(`icons.${key}`)}
            onClick={() => pick(emoji)}
          >
            {emoji ?? "∅"}
          </button>
        ))}
      </div>
    </div>
  );
}
