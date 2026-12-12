import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Markdown } from "../components/Markdown";
import type { WalkOrder } from "../model/tree";
import { pathTo, walk } from "../model/tree";
import { isPointer } from "../model/types";
import { useActions, useApp } from "../state/context";

const ORDERS: WalkOrder[] = ["in", "pre", "post"];

/**
 * Walks the current map node by node (D8): every topic node, empty notes
 * included; sub-maps are skipped but named on their parent (D33).
 */
export function ParserPage() {
  const { t } = useTranslation();
  const app = useActions();
  const folder = useApp((s) => s.settings.activeTab);
  const record = useApp((s) => (folder ? s.maps[folder] : undefined));
  const [order, setOrder] = useState<WalkOrder>("in");
  const [index, setIndex] = useState(0);

  const nodes = useMemo(() => (record ? walk(record.map.root, order) : []), [record, order]);
  useEffect(() => setIndex((i) => Math.min(i, Math.max(0, nodes.length - 1))), [nodes.length]);

  const go = (i: number) => setIndex(Math.min(nodes.length - 1, Math.max(0, i)));

  if (!record || !folder) {
    return (
      <div className="parser">
        <h1>{t("nav.parser")}</h1>
        <p>{t("parser.noMap")}</p>
      </div>
    );
  }

  const node = nodes[index];
  const path = pathTo(record.map.root, node.id) ?? [];
  const subMaps = node.children.filter(isPointer);

  return (
    <div
      className="parser"
      onKeyDown={(e) => {
        if (e.target instanceof HTMLSelectElement) return;
        if (e.key === "ArrowRight") go(index + 1);
        else if (e.key === "ArrowLeft") go(index - 1);
      }}
    >
      <h1>{t("nav.parser")}</h1>
      <div className="parser-controls">
        <label htmlFor="walk-order">{t("parser.order")}</label>
        <select id="walk-order" value={order} onChange={(e) => (setOrder(e.target.value as WalkOrder), setIndex(0))}>
          {ORDERS.map((o) => (
            <option key={o} value={o}>
              {t(`parser.orders.${o}`)}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-keyshortcuts="ArrowLeft">
          {t("parser.previous")}
        </button>
        <span className="counter" aria-live="polite">
          {t("parser.counter", { n: index + 1, total: nodes.length })}
        </span>
        <button type="button" onClick={() => go(index + 1)} disabled={index === nodes.length - 1} aria-keyshortcuts="ArrowRight">
          {t("parser.next")}
        </button>
      </div>

      <article className="focus-node" aria-labelledby="focus-title">
        {path.length > 0 && (
          <nav aria-label={t("parser.path")}>
            <ol className="breadcrumb">
              {path.map((p) => (
                <li key={p.id}>{p.title || "…"}</li>
              ))}
            </ol>
          </nav>
        )}
        <h2 id="focus-title">
          {node.icon && <span aria-hidden="true">{node.icon} </span>}
          {node.title || t("parser.untitled")}
        </h2>
        {node.tags.length > 0 && (
          <ul className="tags" aria-label={t("parser.tags")}>
            {node.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        )}
        {node.note.trim() ? <Markdown text={node.note} images={record.images} /> : <p className="hint">{t("parser.noNote")}</p>}
        {subMaps.length > 0 && (
          <aside className="submaps">
            <p>{t("parser.hasSubMaps")}</p>
            <ul>
              {subMaps.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => void app.activate(p.subMap.folder).then(() => setIndex(0))}>
                    {t("parser.openSubMap", { folder: p.subMap.folder })}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </article>
    </div>
  );
}
