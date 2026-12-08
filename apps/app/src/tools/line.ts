import { useEditorStore } from "@/store";

import type { ToolHandler } from "./types";

/**
 * Snap to horizontal, vertical, or visual diagonal.
 * Monospace chars are ~2x taller than wide, so a visual 45° diagonal
 * needs a 2:1 col:row ratio to look correct on screen.
 */
const snapDirection = (
  startCol: number,
  startRow: number,
  endCol: number,
  endRow: number
): { col: number; row: number } => {
  const dx = endCol - startCol;
  const dy = endRow - startRow;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);

  if (adx > ady * 3) {
    return { col: endCol, row: startRow };
  }
  if (ady * 2 > adx * 3) {
    return { col: startCol, row: endRow };
  }
  const rowDist = Math.min(Math.floor(adx / 2), ady);
  return {
    col: startCol + rowDist * 2 * Math.sign(dx),
    row: startRow + rowDist * Math.sign(dy),
  };
};

const createLineTool = (kind: "line" | "arrow"): ToolHandler => {
  let dragStart: { col: number; row: number } | null = null;

  return {
    cursor: "crosshair",
    name: kind,
    onCancel() {
      if (!dragStart) {
        return;
      }
      dragStart = null;
      useEditorStore.getState().setDraft(null);
    },
    onMouseDown(col, row) {
      dragStart = { col, row };
      const state = useEditorStore.getState();
      state.setDraft({
        endPosition: { col, row },
        id: "__draft__",
        layerId: state.activeLayerId,
        position: { col, row },
        type: kind,
        zIndex: state.objects.length,
      });
    },
    onMouseMove(col, row) {
      if (!dragStart) {
        return;
      }
      const end = snapDirection(dragStart.col, dragStart.row, col, row);
      const state = useEditorStore.getState();
      state.setDraft({
        endPosition: end,
        id: "__draft__",
        layerId: state.activeLayerId,
        position: { col: dragStart.col, row: dragStart.row },
        type: kind,
        zIndex: state.objects.length,
      });
    },
    onMouseUp(col, row) {
      if (!dragStart) {
        return;
      }
      const end = snapDirection(dragStart.col, dragStart.row, col, row);
      const state = useEditorStore.getState();
      state.setDraft(null);

      if (end.col !== dragStart.col || end.row !== dragStart.row) {
        state.addObject({
          endPosition: end,
          layerId: state.activeLayerId,
          position: { col: dragStart.col, row: dragStart.row },
          type: kind,
          zIndex: state.objects.length,
        });
      }

      dragStart = null;
      state.setActiveTool("select");
    },
  };
};

export const lineTool: ToolHandler = createLineTool("line");
export const arrowTool: ToolHandler = createLineTool("arrow");
