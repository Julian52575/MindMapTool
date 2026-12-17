import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { imageFileName, toWebp } from "../io/image";
import type { TopicPatch } from "../model/tree";
import { addChild, addSibling, findParent, hasRoom, reorder, updatePointer, updateTopic } from "../model/tree";
import type { Colour, TopicNode } from "../model/types";
import { MAX_CHILDREN, PALETTE } from "../model/types";
import { useActions, useApp } from "../state/context";
import type { Target } from "../state/selectors";
import { toStoredImage } from "../storage/record";
import { deleteNode } from "../state/deleting";
import { allTags } from "../state/selectors";
import { IconPicker } from "./IconPicker";
import { Markdown } from "./Markdown";
import { TagEditor } from "./TagEditor";

// Global so a remounted panel never reuses an earlier field session's undo step.
let focusSession = 0;

interface Props {
  target: Target;
  activeFolder: string;
  /** Opens the title editor on the map for a node, by key. */
  onEditTitle: (key: string) => void;
}

/** Edits the selected node; for a sub-map node, title and note edit the sub-map's own file (requirement 6). */
export function NodePanel({ target, activeFolder, onEditTitle }: Props) {
  const { t } = useTranslation();
  const app = useActions();
  const maps = useApp((s) => s.maps);
  const cached = useApp((s) => s.cached);
  const noteHeight = useApp((s) => s.settings.noteHeight);
  const suggestions = useMemo(() => allTags(maps), [maps]);
  const [preview, setPreview] = useState(false);
  const [linkTarget, setLinkTarget] = useState("");
  const session = useRef(0);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const saveNoteHeight = (h: number) => {
    if (h > 0 && h !== app.store.getState().settings.noteHeight) app.setSettings({ noteHeight: h });
  };
  // The resize grip often fires no pointerup, so watch the size itself; debounced to save once per drag.
  useEffect(() => {
    const el = noteRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => saveNoteHeight(Math.round(el.getBoundingClientRect().height)), 200);
    });
    observer.observe(el);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  });
  const ids = { heading: useId(), full: useId(), title: useId(), colour: useId(), note: useId(), link: useId(), image: useId() };

  const { folder, node, pointer, edit } = target;
  const host = maps[folder];
  const hostRoot = host.map.root;
  const isRoot = hostRoot.id === node.id && folder === activeFolder;

  const editTopic = (patch: TopicPatch, field: string) => {
    if (!edit) return;
    const r = maps[edit.folder];
    const map = { ...r.map, root: updateTopic(r.map.root, edit.node.id, patch) };
    // The root title doubles as the map's display name; the folder name never changes (D10).
    if (patch.title !== undefined && edit.node.id === r.map.root.id) map.name = patch.title.trim() || edit.folder;
    app.commit(t(`panel.change.${field}`), [{ folder: edit.folder, after: map }], `${field} ${edit.folder}/${edit.node.id} ${session.current}`);
  };

  const editHost = (label: string, root: TopicNode, select?: string) => {
    app.commit(label, [{ folder, after: { ...host.map, root } }]);
    if (select) app.select({ kind: "node", key: `${folder}/${select}` });
  };

  const addImages = async (files: Iterable<File>) => {
    if (!edit) return;
    let note = edit.node.note;
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const webp = await toWebp(file);
      const name = imageFileName(webp.type);
      await app.addImage(edit.folder, name, await toStoredImage(webp));
      note = `${note}${note && !note.endsWith("\n") ? "\n\n" : ""}![${file.name.replace(/[[\]]/g, "")}](images/${name})\n`;
    }
    if (note !== edit.node.note) editTopic({ note }, "image");
  };

  const parent = pointer || !isRoot ? findParent(hostRoot, node.id) : null;
  const linkable = cached.filter((f) => f !== activeFolder && f !== folder);
  const fresh = () => (session.current = ++focusSession);
  const childRoom = hasRoom(hostRoot, node.id);
  const siblingRoom = !parent || parent.children.length < MAX_CHILDREN;

  return (
    <section className="panel" aria-labelledby={ids.heading}>
      <h2 id={ids.heading}>{pointer ? t("panel.subMapTitle", { folder: pointer.subMap.folder }) : t("panel.title")}</h2>

      {pointer && !edit && <p className="warning">⚠️ {t("panel.subMapMissing", { folder: pointer.subMap.folder })}</p>}

      {edit && (
        <>
          <label htmlFor={ids.title}>{t("panel.nodeTitle")}</label>
          <input id={ids.title} value={edit.node.title} onFocus={fresh} onChange={(e) => editTopic({ title: e.target.value }, "title")} />

          <div className="row">
            <div>
              <span className="field-label" aria-hidden="true">{t("panel.icon")}</span>
              <IconPicker
                label={t("panel.icon")}
                value={edit.node.icon}
                onChange={(icon) => {
                  fresh();
                  editTopic({ icon }, "icon");
                }}
              />
            </div>
            {!pointer && (
              <div>
                <label htmlFor={ids.colour}>{t("panel.colour")}</label>
                <select id={ids.colour} value={edit.node.colour ?? ""} onChange={(e) => editTopic({ colour: (e.target.value || undefined) as Colour | undefined }, "colour")}>
                  {/* The main node has nothing to inherit from; maps made before it got a colour show "None" until one is picked. */}
                  {!isRoot ? <option value="">{t("panel.inherit")}</option> : !edit.node.colour && <option value="">{t("panel.noColour")}</option>}
                  {PALETTE.map((c) => (
                    <option key={c} value={c}>
                      {t(`colours.${c}`)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {!pointer && (
            <>
              <TagEditor
                tags={edit.node.tags}
                suggestions={suggestions}
                onChange={(tags) => {
                  // Each added or removed tag is its own undo step.
                  fresh();
                  editTopic({ tags }, "tags");
                }}
              />
              <label className="check">
                <input type="checkbox" checked={edit.node.collapsed} onChange={(e) => editTopic({ collapsed: e.target.checked }, "collapsed")} />
                {t("panel.collapsed")}
              </label>
            </>
          )}

          <div className="note-head">
            <label htmlFor={ids.note}>{t("panel.note")}</label>
            <button type="button" className="link" aria-pressed={preview} onClick={() => setPreview(!preview)}>
              {t("panel.preview")}
            </button>
          </div>
          {preview ? (
            <div className="note-preview" style={noteHeight ? { height: noteHeight } : undefined}>
              <Markdown text={edit.node.note || t("panel.emptyNote")} images={maps[edit.folder].images} />
            </div>
          ) : (
            <textarea
              id={ids.note}
              rows={8}
              style={noteHeight ? { height: noteHeight } : undefined}
              ref={noteRef}
              onPointerUp={(e) => saveNoteHeight(Math.round(e.currentTarget.getBoundingClientRect().height))}
              value={edit.node.note}
              onFocus={fresh}
              aria-describedby={`${ids.note}-hint`}
              onChange={(e) => editTopic({ note: e.target.value }, "note")}
              onPaste={(e) => {
                const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
                if (files.length) {
                  e.preventDefault();
                  void addImages(files);
                }
              }}
            />
          )}
          <p id={`${ids.note}-hint`} className="hint">
            {t("panel.noteHint")}
          </p>
          <label htmlFor={ids.image} className="button-like">
            {t("panel.addImage")}
          </label>
          <input id={ids.image} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (void addImages(e.target.files ?? []), (e.target.value = ""))} />
        </>
      )}

      {pointer && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={pointer.subMap.visible}
              onChange={(e) => editHost(t("panel.change.visible"), updatePointer(hostRoot, pointer.id, { visible: e.target.checked }))}
            />
            {t("panel.showSubMap")}
          </label>
          <label htmlFor={ids.colour}>{t("panel.colour")}</label>
          <select
            id={ids.colour}
            value={pointer.colour ?? ""}
            onChange={(e) => editHost(t("panel.change.colour"), updatePointer(hostRoot, pointer.id, { colour: (e.target.value || null) as Colour | null }))}
          >
            <option value="">{t("panel.inherit")}</option>
            {PALETTE.map((c) => (
              <option key={c} value={c}>
                {t(`colours.${c}`)}
              </option>
            ))}
          </select>
          {edit && (
            <button type="button" onClick={() => void app.activate(pointer.subMap.folder)}>
              {t("panel.openSubMap")}
            </button>
          )}
        </>
      )}

      <div className="actions wrap">
        {!pointer && (
          <>
            <button type="button" disabled={!childRoom} aria-describedby={childRoom && siblingRoom ? undefined : ids.full} onClick={() => {
              const r = addChild(hostRoot, node.id);
              if (!r) return;
              editHost(t("panel.change.add"), r.root, r.id);
              onEditTitle(`${folder}/${r.id}`);
            }}>
              {t("panel.addChild")}
            </button>
            {parent && (
              <button type="button" disabled={!siblingRoom} aria-describedby={childRoom && siblingRoom ? undefined : ids.full} onClick={() => {
                const r = addSibling(hostRoot, node.id);
                if (!r) return;
                editHost(t("panel.change.add"), r.root, r.id);
                onEditTitle(`${folder}/${r.id}`);
              }}>
                {t("panel.addSibling")}
              </button>
            )}
            {!(childRoom && siblingRoom) && (
              <p id={ids.full} className="hint">
                {t("panel.full", { count: MAX_CHILDREN })}
              </p>
            )}
          </>
        )}
        {parent && (
          <>
            <button type="button" onClick={() => { const r = reorder(hostRoot, node.id, -1); if (r) editHost(t("panel.change.move"), r); }}>
              {t("panel.moveBack")}
            </button>
            <button type="button" onClick={() => { const r = reorder(hostRoot, node.id, 1); if (r) editHost(t("panel.change.move"), r); }}>
              {t("panel.moveForward")}
            </button>
            <button type="button" className="danger" onClick={() => void deleteNode(app, t, folder, node)}>
              {pointer ? t("panel.detach") : t("panel.delete")}
            </button>
          </>
        )}
      </div>
      {pointer && <p className="hint">{t("panel.detachHint")}</p>}

      {!pointer && linkable.length > 0 && (
        <div className="link-sub">
          <label htmlFor={ids.link}>{t("panel.linkSubMap")}</label>
          <div className="row">
            <select id={ids.link} value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)}>
              <option value="">{t("panel.chooseMap")}</option>
              {linkable.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <button type="button" disabled={!linkTarget} onClick={() => void app.linkSubMap(folder, node.id, linkTarget).then((ok) => ok && setLinkTarget(""))}>
              {t("panel.link")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
