import type { Layer, TextObject, WireObject } from "@wiretext/engine";

import { useEditorStore } from "@/store";

import { getExcludedLayerIds } from "./geometry";
import type { ToolHandler, ToolPointer } from "./types";

let creating = false;

/** Find the topmost text object at a grid position */
const hitTestText = (
  col: number,
  row: number,
  objects: WireObject[],
  layers: Layer[]
): TextObject | null => {
  const excluded = getExcludedLayerIds(layers);
  const sorted = objects.toSorted((a, b) => b.zIndex - a.zIndex);
  for (const obj of sorted) {
    if (obj.type !== "text" || excluded.has(obj.layerId)) {
      continue;
    }
    const lines = obj.content.split("\n");
    const maxWidth = Math.max(...lines.map((l) => l.length), 1);
    if (
      col >= obj.position.col &&
      col < obj.position.col + maxWidth &&
      row >= obj.position.row &&
      row < obj.position.row + lines.length
    ) {
      return obj;
    }
  }
  return null;
};

export const textTool: ToolHandler = {
  cursor: "text",
  onMouseDown(col: number, row: number, e: ToolPointer) {
    // Guard against double-fire (React Strict Mode / event replay)
    if (creating) {
      return;
    }
    creating = true;
    queueMicrotask(() => {
      creating = false;
    });

    const state = useEditorStore.getState();

    const wasEditing =
      state.editingTextId !== null && state.editingTextId !== "";
    if (wasEditing) {
      state.setEditingTextId(null);
    }

    const hit = hitTestText(col, row, state.objects, state.layers);
    if (hit) {
      if (e.detail >= 2) {
        state.setEditingTextId(hit.id);
      }
      state.selectObject(hit.id);
      return;
    }

    // If we just exited editing, don't create new text on click-away
    if (wasEditing) {
      return;
    }

    const obj = state.addObject({
      content: "",
      layerId: state.activeLayerId,
      position: { col, row },
      type: "text",
      zIndex: state.objects.length,
    });

    state.setEditingTextId(obj.id);
    state.selectObject(obj.id);
  },
};
