import type { TFunction } from "i18next";
import { countDescendants, findParent, hasGrandchildren, removeNode } from "../model/tree";
import type { MapNode } from "../model/types";
import { isPointer } from "../model/types";
import type { AppActions } from "./store";

/**
 * Deletes a node (or detaches a sub-map node) and selects its parent; a node
 * with grandchildren is confirmed first (D79). The map is read again after
 * the dialog, since a sync may have replaced it meanwhile.
 */
export async function deleteNode(app: AppActions, t: TFunction, folder: string, node: MapNode): Promise<void> {
  if (hasGrandchildren(node)) {
    const ok = await app.confirm({
      title: t("panel.confirmDelete.title"),
      message: t("panel.confirmDelete.message", { title: isPointer(node) ? "" : node.title.trim() || "…", count: countDescendants(node) }),
      confirmLabel: t("panel.confirmDelete.confirm"),
      danger: true,
    });
    if (!ok) return;
  }
  const record = app.store.getState().maps[folder];
  const parent = record && findParent(record.map.root, node.id);
  if (!parent) return;
  app.commit(isPointer(node) ? t("panel.change.detach") : t("panel.change.delete"), [{ folder, after: { ...record.map, root: removeNode(record.map.root, node.id) } }]);
  app.select({ kind: "node", key: `${folder}/${parent.id}` });
}
