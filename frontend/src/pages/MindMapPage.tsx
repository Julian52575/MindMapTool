import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { MapCanvas, type CanvasCommand } from "../components/MapCanvas";
import { NewMapDialog } from "../components/MapDialogs";
import { NodePanel } from "../components/NodePanel";
import { ResizableTop } from "../components/ResizableTop";
import { ResizeHandle } from "../components/ResizeHandle";
import { TagFilter } from "../components/TagFilter";
import { Toolbar } from "../components/Toolbar";
import { collectIds, newId } from "../model/ids";
import { addChild, addSibling, emptyTopic, findParent, hasRoom, insertChild, moveNode, updatePointer, updateTopic } from "../model/tree";
import { isPointer, MAX_CHILDREN } from "../model/types";
import { layoutMap } from "../render/layout";
import { anchorKey } from "../render/navigation";
import type { ResolvedTheme } from "../render/palette";
import { insertionIndex, plusAngle } from "../render/shapes";
import { useActions, useApp } from "../state/context";
import { deleteNode } from "../state/deleting";
import { allTags, renameChange, resolveTarget, splitKey } from "../state/selectors";

const PANEL_DEFAULT = 340;
const PANEL_MIN = 240;
const PANEL_MIN_HEIGHT = 80;

function TabBar() {
  const { t } = useTranslation();
  const app = useActions();
  const tabs = useApp((s) => s.settings.openTabs);
  const active = useApp((s) => s.settings.activeTab);
  if (!tabs.length) return null;
  return (
    <nav aria-label={t("tabs.label")}>
      <ul className="tabs">
        {tabs.map((f) => (
          <li key={f} className={f === active ? "active" : undefined}>
            <button type="button" aria-current={f === active ? "true" : undefined} onClick={() => f !== active && void app.activate(f)}>
              {f}
            </button>
            <button type="button" className="close" aria-label={t("tabs.close", { name: f })} onClick={() => void app.closeTab(f)}>
              ×
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function MindMapPage({ theme }: { theme: ResolvedTheme }) {
  const { t } = useTranslation();
  const app = useActions();
  const maps = useApp((s) => s.maps);
  const folder = useApp((s) => s.settings.activeTab);
  const selection = useApp((s) => s.selection);
  const toolbarHeight = useApp((s) => s.settings.toolbarHeight);
  const focusMode = useApp((s) => s.settings.focusMode);
  const panelWidth = useApp((s) => s.settings.panelWidth) ?? PANEL_DEFAULT;
  const [livePanel, setLivePanel] = useState<number | null>(null);
  const savedHeight = useApp((s) => s.settings.panelHeight);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const [filter, setFilter] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<{ key: string; initial?: string } | null>(null);

  const active = folder ? maps[folder] : undefined;
  const layout = useMemo(() => (folder && active ? layoutMap(folder, (f) => maps[f]?.map ?? null) : null), [folder, active, maps]);
  const anchor = selection ? anchorKey(selection) : null;
  const target = anchor ? resolveTarget(maps, anchor) : null;
  const tags = useMemo(() => allTags(maps), [maps]);
  // A tag that no node carries any more drops out of the filter by itself.
  const highlight = useMemo(() => new Set(tags.filter((tag) => filter.has(tag))), [tags, filter]);
  const panelMax = Math.max(PANEL_MIN, Math.round(window.innerWidth * 0.7));

  const width = Math.min(livePanel ?? panelWidth, panelMax);
  const heightMax = Math.max(PANEL_MIN_HEIGHT, Math.round(window.innerHeight * 0.6));
  const heightDefault = Math.round(window.innerHeight * 0.3);
  const panelHeight = Math.min(liveHeight ?? savedHeight ?? heightDefault, heightMax);

  const addAt = (key: string) => {
    const angle = layout && plusAngle(layout, key);
    if (!layout || angle === null) return;
    const { folder: f, id } = splitKey(key);
    const host = maps[f];
    if (!host || !hasRoom(host.map.root, id)) return;
    const child = newId(collectIds(host.map.root));
    const root = insertChild(host.map.root, id, emptyTopic(child), insertionIndex(layout, key, angle));
    app.commit(t("panel.change.add"), [{ folder: f, after: { ...host.map, root } }]);
    app.select({ kind: "node", key: `${f}/${child}` });
    setEditing({ key: `${f}/${child}` });
  };

  // An undo or a closed tab can take the edited node away; its editor must not come back later.
  const editingGone = editing !== null && !layout?.byKey.has(editing.key);
  useEffect(() => {
    if (editingGone) setEditing(null);
  }, [editingGone]);

  const finishEdit = (title: string | null) => {
    const edited = editing && resolveTarget(maps, editing.key);
    setEditing(null);
    const change = edited && title !== null ? renameChange(maps, edited, title) : null;
    if (change) app.commit(t("panel.change.title"), [change]);
  };

  const command = (c: CanvasCommand) => {
    if (c === "undo") return app.undo();
    if (c === "redo") return app.redo();
    if (!target) return;
    if (c === "edit") return target.edit && setEditing({ key: target.key });
    const host = maps[target.folder];
    const root = host.map.root;
    const commit = (label: string, next: typeof root, select?: string, rename = false) => {
      app.commit(label, [{ folder: target.folder, after: { ...host.map, root: next } }]);
      if (select) app.select({ kind: "node", key: `${target.folder}/${select}` });
      if (select && rename) setEditing({ key: `${target.folder}/${select}` });
    };
    if (c === "addChild" && !target.pointer) {
      const r = addChild(root, target.node.id);
      if (r) commit(t("panel.change.add"), r.root, r.id, true);
      else app.announce(t("panel.full", { count: MAX_CHILDREN }));
    } else if (c === "addSibling") {
      const r = addSibling(root, target.node.id);
      if (r) commit(t("panel.change.add"), r.root, r.id, true);
      else if (findParent(root, target.node.id)) app.announce(t("panel.full", { count: MAX_CHILDREN }));
    } else if (c === "delete") {
      void deleteNode(app, t, target.folder, target.node);
    } else if (c === "toggle") {
      if (target.pointer) commit(t("panel.change.visible"), updatePointer(root, target.node.id, { visible: !target.pointer.subMap.visible }));
      else if (!isPointer(target.node) && target.node.children.length)
        commit(t("panel.change.collapsed"), updateTopic(root, target.node.id, { collapsed: !target.node.collapsed }));
    }
  };

  const move = (fromKey: string, toKey: string) => {
    const from = splitKey(fromKey);
    const to = splitKey(toKey);
    const host = maps[from.folder];
    // Reparenting stays within one file: a node cannot move into another map.
    const next = from.folder === to.folder && host ? moveNode(host.map.root, from.id, to.id) : null;
    if (!next) return app.announce(t("canvas.cannotMove"));
    app.commit(t("panel.change.move"), [{ folder: from.folder, after: { ...host.map, root: next } }]);
  };

  const describe = () => {
    if (!selection || !layout) return "";
    if (selection.kind === "node") return t("canvas.selectedNode", { title: layout.byKey.get(selection.key)?.title || "…" });
    if (selection.kind === "plus") return t("canvas.selectedPlus", { title: layout.byKey.get(selection.key)?.title || "…" });
    return t("canvas.selectedLink", { from: layout.byKey.get(selection.from)?.title || "…", to: layout.byKey.get(selection.to)?.title || "…" });
  };

  return (
    <div className="mindmap">
      <h1 className="sr-only">{t("nav.mindmap")}</h1>
      <ResizableTop label={t("toolbar.resize")} height={toolbarHeight} onHeight={(h) => app.setSettings({ toolbarHeight: h })}>
        <Toolbar active={active?.map ?? null} theme={theme} />
      </ResizableTop>
      <TabBar />
      {!folder || !active || !layout ? (
        <div className="empty">
          <p>{folder ? t("mindmap.unavailable", { folder }) : t("mindmap.empty")}</p>
          <button type="button" className="primary" onClick={() => setCreating(true)}>
            {t("toolbar.new")}
          </button>
          {creating && <NewMapDialog onClose={() => setCreating(false)} />}
        </div>
      ) : (
        <div
          className={`workspace${width ? "" : " no-width"}${panelHeight ? "" : " no-height"}`}
          style={{ gridTemplateColumns: `minmax(0, 1fr) auto ${width}px`, "--panel-height": `${panelHeight}px` } as CSSProperties}
        >
          <MapCanvas
            layout={layout}
            theme={theme}
            label={t("canvas.label", { name: active.map.name })}
            fitKey={folder}
            selection={selection}
            onSelect={(s) => app.select(s)}
            onCommand={command}
            onMove={move}
            onAdd={addAt}
            onType={(text) => target?.edit && setEditing({ key: target.key, initial: text })}
            editing={editing}
            onEditDone={finishEdit}
            highlight={highlight}
            focus={focusMode}
            onFocus={(on) => app.setSettings({ focusMode: on })}
            overlay={<TagFilter tags={tags} selected={highlight} onChange={setFilter} />}
          />
          <ResizeHandle
            label={t("panel.resize")}
            orientation="vertical"
            value={width}
            min={PANEL_MIN}
            max={panelMax}
            full={PANEL_DEFAULT}
            direction={-1}
            onLive={setLivePanel}
            onCommit={(w) => app.setSettings({ panelWidth: w })}
          />
          {/* Only one of the two handles is displayed, depending on the window's width. */}
          <ResizeHandle
            label={t("panel.resizeHeight")}
            orientation="horizontal"
            value={panelHeight}
            min={PANEL_MIN_HEIGHT}
            max={heightMax}
            full={heightDefault}
            direction={-1}
            onLive={setLiveHeight}
            onCommit={(h) => app.setSettings({ panelHeight: h })}
          />
          <p className="sr-only" role="status" aria-live="polite">
            {describe()}
          </p>
          {target ? <NodePanel key={target.key} target={target} activeFolder={folder} onEditTitle={(key) => setEditing({ key })} /> : <section className="panel"><p>{t("panel.nothing")}</p></section>}
        </div>
      )}
    </div>
  );
}
