import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ResizeHandle } from "./ResizeHandle";

interface Props {
  children: ReactNode;
  label: string;
  /** Saved height in pixels; null means the content's full height. */
  height: number | null;
  onHeight: (height: number | null) => void;
}

/** A panel whose bottom line resizes it from its full height down to nothing but the line itself. */
export function ResizableTop({ children, label, height, onHeight }: Props) {
  const inner = useRef<HTMLDivElement>(null);
  const [max, setMax] = useState(0);
  const [live, setLive] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => setMax(el.scrollHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const current = live ?? (height === null ? max : Math.min(max, height));
  const full = live === null && height === null;
  return (
    <>
      <div className="resizable-top" style={full ? undefined : { height: current, overflow: "hidden" }} inert={current === 0}>
        <div ref={inner}>{children}</div>
      </div>
      <ResizeHandle
        label={label}
        orientation="horizontal"
        value={current}
        min={0}
        max={max}
        direction={1}
        onLive={setLive}
        // Full height is stored as null so the panel follows its content when it rewraps.
        onCommit={(h) => onHeight(h >= max ? null : h)}
      />
    </>
  );
}
