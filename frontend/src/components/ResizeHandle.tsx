import { useState } from "react";

const STEP = 16;

interface Props {
  label: string;
  /** "horizontal": a horizontal line that changes a height; "vertical": a vertical line that changes a width. */
  orientation: "horizontal" | "vertical";
  value: number;
  min: number;
  max: number;
  /** +1 when moving down/right grows the value, -1 when it shrinks it (a panel on the right). */
  direction: 1 | -1;
  /** The value while dragging, or null when the drag ends. */
  onLive: (value: number | null) => void;
  onCommit: (value: number) => void;
}

/** A focusable separator: drag it, or use the arrow keys, Home and End. */
export function ResizeHandle({ label, orientation, value, min, max, direction, onLive, onCommit }: Props) {
  const [drag, setDrag] = useState<{ id: number; at: number; start: number } | null>(null);
  const clamp = (v: number) => Math.round(Math.min(max, Math.max(min, v)));
  const coord = (e: React.PointerEvent) => (orientation === "horizontal" ? e.clientY : e.clientX);
  const grow = orientation === "horizontal" ? "ArrowDown" : "ArrowRight";
  const shrink = orientation === "horizontal" ? "ArrowUp" : "ArrowLeft";

  return (
    <div
      className={`resize-handle ${orientation}`}
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      onKeyDown={(e) => {
        const next = { [grow]: value + STEP * direction, [shrink]: value - STEP * direction, Home: min, End: max }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        onCommit(clamp(next));
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // the drag still works while the pointer stays on the handle
        }
        setDrag({ id: e.pointerId, at: coord(e), start: value });
      }}
      onPointerMove={(e) => drag?.id === e.pointerId && onLive(clamp(drag.start + (coord(e) - drag.at) * direction))}
      onPointerUp={(e) => {
        if (drag?.id !== e.pointerId) return;
        onCommit(clamp(drag.start + (coord(e) - drag.at) * direction));
        setDrag(null);
        onLive(null);
      }}
      onPointerCancel={() => (setDrag(null), onLive(null))}
    />
  );
}
