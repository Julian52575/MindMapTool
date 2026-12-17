import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Layout } from "../render/layout";
import type { Selection } from "../render/navigation";
import { directionOfKey, navigate } from "../render/navigation";
import type { ResolvedTheme } from "../render/palette";
import { plusAngle, plusPosition, plusRadius, shapes } from "../render/shapes";
import type { Viewport } from "../render/viewport";
import { ensureVisible, fit, frame, pan, zoomAt } from "../render/viewport";
import { FullscreenButton } from "./FullscreenButton";

export type CanvasCommand = "edit" | "addChild" | "addSibling" | "delete" | "toggle" | "undo" | "redo";

interface Props {
  layout: Layout;
  theme: ResolvedTheme;
  label: string;
  /** Changes when another map is shown, to refit the view. */
  fitKey: string;
  selection: Selection | null;
  onSelect: (s: Selection) => void;
  onCommand: (c: CanvasCommand) => void;
  onMove: (fromKey: string, toKey: string) => void;
  /** A node's "+" bubble was clicked: add a child there. */
  onAdd: (key: string) => void;
  /** A character typed on a selected node: it becomes the start of a new title. */
  onType: (text: string) => void;
  /** The node whose title is being edited in place, and the text it starts from when typing began it. */
  editing: { key: string; initial?: string } | null;
  /** The in-place editor closed: the new title, or null when cancelled. */
  onEditDone: (title: string | null) => void;
  /** Tags picked in the filter: nodes with one of them stand out, the others fade. */
  highlight: ReadonlySet<string>;
  /** Focus mode: the view follows the selected node, its parent and its latest child, never zooming in. */
  focus: boolean;
  onFocus: (on: boolean) => void;
  /** Drawn over the top-right corner, such as the tag filter. */
  overlay?: ReactNode;
}

// Tab is left alone so keyboard users can always leave the canvas. Letters,
// digits and signs are kept free for typing a title (D73).
const COMMAND_KEYS: Record<string, CanvasCommand> = { " ": "edit", F2: "edit", Enter: "addChild", Insert: "addChild", Delete: "delete" };

interface Drag {
  pointerId: number;
  kind: "pan" | "node";
  key?: string;
  x: number;
  y: number;
  moved: boolean;
}

/** The radial map as SVG (D27): pan, zoom, click or arrow keys to select, drag a node onto another to reparent. */
export function MapCanvas({ layout, theme, label, fitKey, selection, onSelect, onCommand, onMove, onAdd, onType, editing, onEditDone, highlight, focus, onFocus, overlay }: Props) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const [view, setView] = useState<Viewport>({ x: 400, y: 300, scale: 1 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (width > 0 && height > 0) setSize({ width, height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bounds = useRef(layout.bounds);
  bounds.current = layout.bounds;
  // Refit only for another map or a resize, not on every edit.
  useEffect(() => setView(fit(bounds.current, size.width, size.height)), [fitKey, size.width, size.height]);

  // Keep the keyboard selection on screen.
  const selectedKey = !selection ? undefined : selection.kind === "link" ? selection.to : selection.key;
  useEffect(() => {
    const n = selectedKey ? layout.byKey.get(selectedKey) : undefined;
    if (!n) return;
    if (focus) {
      const parent = n.parentKey ? layout.byKey.get(n.parentKey) : undefined;
      // Children are drawn in data order, where new ones are appended.
      const child = layout.nodes.filter((c) => c.parentKey === n.key).at(-1);
      const shown = [n, parent, child].filter((x) => x !== undefined);
      setView((v) => frame(v, shown, size.width, size.height));
    } else setView((v) => ensureVisible(v, n.x, n.y, size.width, size.height));
  }, [selectedKey, layout, size, focus]);

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setView((v) => zoomAt(v, Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const toWorld = (clientX: number, clientY: number) => {
    const r = (svg.current as SVGSVGElement).getBoundingClientRect();
    return { x: (clientX - r.left - view.x) / view.scale, y: (clientY - r.top - view.y) / view.scale };
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      onCommand(e.shiftKey ? "redo" : "undo");
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      onCommand("redo");
      return;
    }
    if (mod || e.altKey) return;
    const dir = directionOfKey(e.key);
    if (dir && selection) {
      e.preventDefault();
      onSelect(navigate(layout, selection, dir));
      return;
    }
    if (e.key === "Escape" && selection && selection.kind !== "node") {
      e.preventDefault();
      onSelect({ kind: "node", key: selection.kind === "link" ? selection.from : selection.key });
      return;
    }
    if (selection?.kind === "plus") {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onAdd(selection.key);
      }
      return;
    }
    if (e.key.length === 1 && e.key !== " " && !e.nativeEvent.isComposing && selection?.kind === "node") {
      e.preventDefault();
      onType(e.key);
      return;
    }
    if (e.key === "PageUp") setView((v) => zoomAt(v, 1.2, size.width / 2, size.height / 2));
    else if (e.key === "PageDown") setView((v) => zoomAt(v, 1 / 1.2, size.width / 2, size.height / 2));
    else if (e.key === "Home") setView(fit(layout.bounds, size.width, size.height));
    else if (e.key === " " && e.shiftKey) {
      e.preventDefault();
      onCommand("toggle");
    } else if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      onCommand("addSibling");
    } else if (COMMAND_KEYS[e.key]) {
      e.preventDefault();
      onCommand(COMMAND_KEYS[e.key]);
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // A "+" bubble handles its own click; it must not start a drag.
    if ((e.target as Element).closest("[data-plus]")) return;
    const key = (e.target as Element).closest("[data-key]")?.getAttribute("data-key") ?? undefined;
    if (!key) {
      try {
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
      } catch {
        // the pointer may already be gone; panning just stops at the edge
      }
    }
    setDrag({ pointerId: e.pointerId, kind: key ? "node" : "pan", key, x: e.clientX, y: e.clientY, moved: false });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (drag.kind === "pan") {
      setView((v) => pan(v, dx, dy));
      setDrag({ ...drag, x: e.clientX, y: e.clientY, moved: true });
    } else {
      if (!drag.moved) setDrag({ ...drag, moved: true });
      setGhost(toWorld(e.clientX, e.clientY));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.kind === "node" && drag.key) {
      if (drag.moved) {
        const hit = document.elementFromPoint?.(e.clientX, e.clientY)?.closest("[data-key]")?.getAttribute("data-key");
        if (hit && hit !== drag.key) onMove(drag.key, hit);
      } else onSelect({ kind: "node", key: drag.key });
    }
    setDrag(null);
    setGhost(null);
  };

  const { nodes, links } = shapes(layout, theme);
  const editShape = editing ? nodes.find((n) => n.node.key === editing.key) : undefined;
  const dragged = drag?.kind === "node" && drag.key ? layout.byKey.get(drag.key) : undefined;
  const zoom = (f: number) => setView((v) => zoomAt(v, f, size.width / 2, size.height / 2));

  return (
    <div className="canvas" ref={box}>
      <svg
        ref={svg}
        role="application"
        aria-roledescription={t("canvas.role")}
        aria-label={label}
        aria-describedby="canvas-help"
        tabIndex={0}
        width="100%"
        height="100%"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (setDrag(null), setGhost(null))}
        onDoubleClick={(e) => (e.target as Element).closest("[data-key]") && onCommand("edit")}
        style={{ cursor: drag?.moved ? "grabbing" : "default" }}
      >
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          {links.map((l) => {
            const active = selection?.kind === "link" && ((selection.from === l.from && selection.to === l.to) || (selection.from === l.to && selection.to === l.from));
            return <path key={`${l.from}>${l.to}`} d={l.d} fill="none" stroke={active ? "var(--accent)" : l.stroke} strokeWidth={active ? 5 : 2} />;
          })}
          {dragged && ghost && <line x1={dragged.x} y1={dragged.y} x2={ghost.x} y2={ghost.y} stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" />}
          {nodes.map((s) => {
            const selected = selection !== null && selection.kind !== "link" && selection.key === s.node.key;
            const filtering = highlight.size > 0;
            const match = filtering && s.node.tags.some((tag) => highlight.has(tag));
            const classes = ["node", selected && "selected", filtering && (match ? "match" : "faded")].filter(Boolean).join(" ");
            const angle = plusAngle(layout, s.node.key);
            const plus = angle === null ? null : plusPosition(s, angle);
            const plusActive = selection?.kind === "plus" && selection.key === s.node.key;
            const r = plusRadius(s);
            const pad = r * 2.4 + 4;
            return (
              <g key={s.node.key} data-key={s.node.key} className={classes}>
                <title>{s.node.title || s.node.pointer?.folder}</title>
                {/* Keeps the hover alive on the way to the bubble, which may not touch a rounded node. */}
                {plus && <rect className="hover-pad" x={s.x - pad} y={s.y - pad} width={s.width + pad * 2} height={s.height + pad * 2} fill="transparent" />}
                {match && <rect x={s.x - 9} y={s.y - 9} width={s.width + 18} height={s.height + 18} rx={s.rx + 9} fill="var(--accent)" opacity={0.3} />}
                {selected && <rect x={s.x - 5} y={s.y - 5} width={s.width + 10} height={s.height + 10} rx={s.rx + 5} fill="none" stroke="var(--accent)" strokeWidth={3} />}
                <rect x={s.x} y={s.y} width={s.width} height={s.height} rx={s.rx} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} strokeDasharray={s.dashed ? "5 3" : undefined} />
                <text x={s.node.x} y={s.node.y} fill={s.textColour} textAnchor="middle" dominantBaseline="central" fontSize={s.fontSize} fontWeight={s.bold ? 700 : undefined}>
                  {s.text}
                  {s.badge && ` ${s.badge}`}
                </text>
                {s.node.hasNote && <circle cx={s.x + 8} cy={s.y + 8} r={3.5} fill={s.stroke} />}
                {s.count && (
                  <text className="count" x={s.x + s.width - 4} y={s.y} textAnchor="middle" dominantBaseline="central" fontSize={13}>
                    {s.count}
                  </text>
                )}
                {plus && (
                  <g
                    className={plusActive ? "plus active" : "plus"}
                    data-plus=""
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdd(s.node.key);
                    }}
                  >
                    <title>{t("canvas.addHere")}</title>
                    {plusActive && <circle cx={plus.x} cy={plus.y} r={r + 4} fill="none" stroke="var(--accent)" strokeWidth={2.5} />}
                    <circle cx={plus.x} cy={plus.y} r={r} fill="var(--accent)" />
                    <path d={`M${plus.x - r * 0.45},${plus.y}h${r * 0.9}M${plus.x},${plus.y - r * 0.45}v${r * 0.9}`} stroke="var(--accent-text)" strokeWidth={r * 0.23} strokeLinecap="round" />
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="zoom" role="group" aria-label={t("canvas.zoom")}>
        <button type="button" onClick={() => zoom(1.2)} aria-label={t("canvas.zoomIn")}>
          +
        </button>
        <button type="button" onClick={() => zoom(1 / 1.2)} aria-label={t("canvas.zoomOut")}>
          −
        </button>
        <button type="button" aria-pressed={focus} title={t("canvas.focusHelp")} onClick={() => onFocus(!focus)}>
          {t("canvas.focus")}
        </button>
        <button
          type="button"
          onClick={() => {
            // Fitting the whole map means leaving focus mode, or it would snap straight back.
            onFocus(false);
            setView(fit(layout.bounds, size.width, size.height));
          }}
        >
          {t("canvas.fit")}
        </button>
        <FullscreenButton />
      </div>
      {editing && editShape && (
        <TitleEditor
          key={editing.key}
          label={t("canvas.titleEdit")}
          initial={editing.initial ?? editShape.node.title}
          selectAll={editing.initial === undefined}
          box={{
            left: view.x + editShape.x * view.scale,
            top: view.y + editShape.y * view.scale,
            width: editShape.width * view.scale,
            height: editShape.height * view.scale,
          }}
          fontSize={editShape.fontSize * view.scale}
          bold={editShape.bold}
          onDone={(title, refocus) => {
            onEditDone(title);
            if (refocus) svg.current?.focus();
          }}
        />
      )}
      {overlay && <div className="canvas-overlay">{overlay}</div>}
      <p id="canvas-help" className="sr-only">
        {t("canvas.help")}
      </p>
    </div>
  );
}

interface EditorProps {
  label: string;
  initial: string;
  selectAll: boolean;
  box: { left: number; top: number; width: number; height: number };
  fontSize: number;
  bold: boolean;
  onDone: (title: string | null, refocus: boolean) => void;
}

/** The title field drawn over its node. Edits a draft, so the whole rename is one undo step; Escape cancels. */
function TitleEditor({ label, initial, selectAll, box, fontSize, bold, onDone }: EditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(initial);
  const closed = useRef(false);

  useLayoutEffect(() => {
    const el = input.current as HTMLInputElement;
    el.focus();
    if (selectAll) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  }, [selectAll]);

  const close = (title: string | null, refocus: boolean) => {
    if (closed.current) return;
    closed.current = true;
    onDone(title, refocus);
  };

  // Grows with the text, never narrower than the node.
  const width = Math.max(box.width, (draft.length + 2) * fontSize * 0.6);
  return (
    <input
      ref={input}
      className="title-edit"
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          close(draft, true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          close(null, true);
        }
      }}
      onBlur={() => close(draft, false)}
      style={{ left: box.left + box.width / 2 - width / 2, top: box.top, width, height: box.height, fontSize, fontWeight: bold ? 700 : undefined }}
    />
  );
}
