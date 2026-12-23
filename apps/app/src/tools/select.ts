import {
  COMPONENT_BY_TYPE,
  getObjectBounds,
  getResizeConstraint,
  hasRectBounds,
} from "@wiretext/engine";
import type { GridPoint, ObjectId, WireObject } from "@wiretext/engine";

import { computeSnap } from "@/lib/snap";
import type { BoundingRect } from "@/lib/snap";
import { useEditorStore } from "@/store";

import {
  getEndpointHandle,
  getExcludedLayerIds,
  getMinSize,
  getResizeHandle,
  getSelectionBounds,
  hasLineEnds,
  hitTest,
  hitTestNear,
  objectIntersectsRect,
} from "./geometry";
import type { ResizeHandle } from "./geometry";
import type { GridReach, ToolHandler, ToolPointer } from "./types";

export { getResizeCursor, hitTest } from "./geometry";
export type { ResizeHandle } from "./geometry";

type EditorState = ReturnType<typeof useEditorStore.getState>;

type DragMode =
  | { kind: "idle" }
  | { kind: "marquee"; shift: boolean; start: GridPoint }
  | {
      kind: "resize";
      handle: ResizeHandle;
      targetId: ObjectId;
      start: GridPoint;
      originalPos: GridPoint;
      originalSize: { height: number; width: number };
    }
  | {
      kind: "endpoint";
      handle: "start" | "end";
      targetId: ObjectId;
      start: GridPoint;
      originalPos: GridPoint;
      originalEnd: GridPoint;
    }
  | {
      kind: "move";
      start: GridPoint;
      deferredDeselect: ObjectId | null;
      didDrag: boolean;
      originBounds: BoundingRect | null;
      rawDelta: GridPoint;
      appliedDelta: GridPoint;
    };

let drag: DragMode = { kind: "idle" };

/** Check if a grid point is over a resize/endpoint handle of any selected object */
export const getHoveredHandle = (
  col: number,
  row: number,
  reach?: GridReach
): ResizeHandle | "endpoint" | null => {
  const state = useEditorStore.getState();
  if (state.activeTool !== "select") {
    return null;
  }
  const excluded = getExcludedLayerIds(state.layers);
  const selected = state.objects
    .filter((obj) => state.selection.has(obj.id) && !excluded.has(obj.layerId))
    .toSorted((a, b) => b.zIndex - a.zIndex);

  for (const obj of selected) {
    if (hasRectBounds(obj)) {
      const handle = getResizeHandle(col, row, obj, reach);
      if (handle) {
        return handle;
      }
    }
    if (hasLineEnds(obj)) {
      const ep = getEndpointHandle(col, row, obj, reach);
      if (ep) {
        return "endpoint";
      }
    }
  }
  return null;
};

/** Whether a finger here would move or resize something already selected. */
export const canDragSelection = (
  col: number,
  row: number,
  reach: GridReach
): boolean => {
  if (getHoveredHandle(col, row, reach)) {
    return true;
  }
  const { layers, objects, selection } = useEditorStore.getState();
  const hit = hitTestNear(col, row, objects, layers, reach);
  return hit !== null && selection.has(hit.id);
};

// --- onMouseDown helpers ---

/** Try to initiate a resize or endpoint drag on a selected object */
const tryHandleDrag = (
  col: number,
  row: number,
  state: EditorState,
  reach?: GridReach
): boolean => {
  const excluded = getExcludedLayerIds(state.layers);
  const selected = state.objects
    .filter((obj) => state.selection.has(obj.id) && !excluded.has(obj.layerId))
    .toSorted((a, b) => b.zIndex - a.zIndex);

  for (const obj of selected) {
    if (hasRectBounds(obj)) {
      const handle = getResizeHandle(col, row, obj, reach);
      if (handle) {
        drag = {
          handle,
          kind: "resize",
          originalPos: { ...obj.position },
          originalSize: { height: obj.height, width: obj.width },
          start: { col, row },
          targetId: obj.id,
        };
        return true;
      }
    }
    if (hasLineEnds(obj)) {
      const ep = getEndpointHandle(col, row, obj, reach);
      if (ep) {
        drag = {
          handle: ep,
          kind: "endpoint",
          originalEnd: { ...obj.endPosition },
          originalPos: { ...obj.position },
          start: { col, row },
          targetId: obj.id,
        };
        return true;
      }
    }
  }
  return false;
};

/** Whether an object has text that can be edited on the canvas. */
export const canEditText = (obj: WireObject): boolean =>
  obj.type === "component"
    ? COMPONENT_BY_TYPE[obj.componentType].inlineEditable
    : ["box", "connector", "text"].includes(obj.type);

/** Select an object and open its text for editing on the canvas. */
export const startTextEdit = (obj: WireObject): void => {
  const state = useEditorStore.getState();
  if (obj.type === "text") {
    state.setEditingTextId(obj.id);
  } else {
    state.setEditingLabelId(obj.id);
  }
  state.selectObject(obj.id);
};

const startMarquee = (
  col: number,
  row: number,
  e: ToolPointer,
  state: EditorState
) => {
  if (!e.shiftKey) {
    state.clearSelection();
  }
  state.setEditingLabelId(null);
  state.setEditingTextId(null);
  drag = { kind: "marquee", shift: e.shiftKey, start: { col, row } };
  state.setMarquee({ endCol: col, endRow: row, startCol: col, startRow: row });
};

// --- onMouseMove helpers ---

const handleResizeMove = (
  mode: Extract<DragMode, { kind: "resize" }>,
  col: number,
  row: number
) => {
  const deltaCol = col - mode.start.col;
  const deltaRow = row - mode.start.row;

  let newCol = mode.originalPos.col;
  let newRow = mode.originalPos.row;
  let newW = mode.originalSize.width;
  let newH = mode.originalSize.height;

  const state = useEditorStore.getState();
  const obj = state.objects.find((o) => o.id === mode.targetId);
  const { minW, minH } = obj ? getMinSize(obj) : { minH: 3, minW: 3 };

  if (mode.handle.includes("e")) {
    newW = Math.max(minW, mode.originalSize.width + deltaCol);
  }
  if (mode.handle.includes("w")) {
    newW = Math.max(minW, mode.originalSize.width - deltaCol);
    newCol = mode.originalPos.col + (mode.originalSize.width - newW);
  }
  if (mode.handle.includes("s")) {
    newH = Math.max(minH, mode.originalSize.height + deltaRow);
  }
  if (mode.handle.includes("n")) {
    newH = Math.max(minH, mode.originalSize.height - deltaRow);
    newRow = mode.originalPos.row + (mode.originalSize.height - newH);
  }
  if (obj && hasRectBounds(obj)) {
    if (getResizeConstraint(obj) === "horizontal") {
      newH = mode.originalSize.height;
      newRow = mode.originalPos.row;
    }
    state.setDraft({
      ...obj,
      height: newH,
      position: { col: newCol, row: newRow },
      width: newW,
    });
  }
};

const handleEndpointMove = (
  mode: Extract<DragMode, { kind: "endpoint" }>,
  col: number,
  row: number
) => {
  const deltaCol = col - mode.start.col;
  const deltaRow = row - mode.start.row;
  const state = useEditorStore.getState();
  const obj = state.objects.find((o) => o.id === mode.targetId);
  if (!(obj && hasLineEnds(obj))) {
    return;
  }
  const newPos =
    mode.handle === "start"
      ? {
          col: mode.originalPos.col + deltaCol,
          row: mode.originalPos.row + deltaRow,
        }
      : obj.position;
  const newEnd =
    mode.handle === "end"
      ? {
          col: mode.originalEnd.col + deltaCol,
          row: mode.originalEnd.row + deltaRow,
        }
      : obj.endPosition;
  state.setDraft({ ...obj, endPosition: newEnd, position: newPos });
};

/** Resolve the snapped total displacement and update guide lines. */
const applyDragSnap = (
  state: EditorState,
  originBounds: BoundingRect | null,
  rawDelta: GridPoint
): GridPoint => {
  if (!(state.snapEnabled && originBounds)) {
    state.setSnapGuides({ cols: [], rows: [] });
    return { col: rawDelta.col, row: rawDelta.row };
  }

  const proposedBounds: BoundingRect = {
    col: originBounds.col + rawDelta.col,
    height: originBounds.height,
    row: originBounds.row + rawDelta.row,
    width: originBounds.width,
  };

  const excluded = getExcludedLayerIds(state.layers);
  const otherBounds: BoundingRect[] = [];
  for (const obj of state.objects) {
    if (
      state.selection.has(obj.id) ||
      obj.type === "connector" ||
      excluded.has(obj.layerId)
    ) {
      continue;
    }
    const b = getObjectBounds(obj);
    otherBounds.push({
      col: b.col,
      height: b.height,
      row: b.row,
      width: b.width,
    });
  }

  const snap = computeSnap(proposedBounds, otherBounds, 1);
  const cols = snap.guides
    .filter((g) => g.axis === "col")
    .map((g) => g.position);
  const rows = snap.guides
    .filter((g) => g.axis === "row")
    .map((g) => g.position);
  state.setSnapGuides({ cols, rows });

  return {
    col: rawDelta.col + snap.deltaCol,
    row: rawDelta.row + snap.deltaRow,
  };
};

// --- onMouseUp helpers ---

/** Expand a set of hit object IDs to include all members of their groups */
const expandHitsToGroups = (
  hits: WireObject[],
  allObjects: WireObject[],
  excluded: Set<string>
): Set<string> => {
  const ids = new Set(hits.map((o) => o.id));
  const groupIds = new Set<string>();
  for (const obj of hits) {
    if (obj.groupId !== undefined && obj.groupId !== "") {
      groupIds.add(obj.groupId);
    }
  }
  if (groupIds.size > 0) {
    for (const obj of allObjects) {
      if (
        obj.groupId !== undefined &&
        obj.groupId !== "" &&
        groupIds.has(obj.groupId) &&
        !excluded.has(obj.layerId)
      ) {
        ids.add(obj.id);
      }
    }
  }
  return ids;
};

const finalizeMarquee = (mode: Extract<DragMode, { kind: "marquee" }>) => {
  const state = useEditorStore.getState();
  const m = state.marquee;
  if (m) {
    const minCol = Math.min(m.startCol, m.endCol);
    const maxCol = Math.max(m.startCol, m.endCol);
    const minRow = Math.min(m.startRow, m.endRow);
    const maxRow = Math.max(m.startRow, m.endRow);
    if (maxCol > minCol || maxRow > minRow) {
      const excluded = getExcludedLayerIds(state.layers);
      const hits = state.objects.filter(
        (obj) =>
          !excluded.has(obj.layerId) &&
          objectIntersectsRect(
            obj,
            minCol,
            minRow,
            maxCol + 1,
            maxRow + 1,
            state.objects
          )
      );
      const ids = expandHitsToGroups(hits, state.objects, excluded);
      if (mode.shift) {
        for (const id of state.selection) {
          ids.add(id);
        }
      }
      state.setSelection(ids);
    }
  }
  state.setMarquee(null);
};

const finalizeResize = (targetId: ObjectId) => {
  const state = useEditorStore.getState();
  const { draft } = state;
  if (!(draft && hasRectBounds(draft))) {
    return;
  }
  state.setDraft(null);
  state.setRectBounds(
    targetId,
    draft.position.col,
    draft.position.row,
    draft.width,
    draft.height
  );
};

const finalizeEndpoint = (targetId: ObjectId) => {
  const state = useEditorStore.getState();
  const { draft } = state;
  if (!(draft && hasLineEnds(draft))) {
    return;
  }
  state.setDraft(null);
  state.updateObject(targetId, {
    endPosition: draft.endPosition,
    position: draft.position,
  });
};

const resetDragState = () => {
  drag = { kind: "idle" };
  useEditorStore.getState().setSnapGuides({ cols: [], rows: [] });
};

// --- Tool handler ---

export const selectTool: ToolHandler = {
  cursor: "default",
  name: "select",
  onCancel() {
    if (drag.kind === "idle") {
      return;
    }
    const state = useEditorStore.getState();
    if (drag.kind === "marquee") {
      state.setMarquee(null);
    } else if (drag.kind === "resize" || drag.kind === "endpoint") {
      state.setDraft(null);
    } else if (drag.kind === "move" && drag.didDrag) {
      // Revert the transient drag using the single snapshot recorded at drag start
      state.undo();
    }
    resetDragState();
  },
  onMouseDown(col, row, e) {
    const state = useEditorStore.getState();

    // A tap only selects; handles are for mice and for finger drags
    if (
      e.touch?.dragging !== false &&
      tryHandleDrag(col, row, state, e.touch?.reach)
    ) {
      return;
    }

    const hit = e.touch
      ? hitTestNear(col, row, state.objects, state.layers, e.touch.reach)
      : hitTest(col, row, state.objects, state.layers);

    if (!hit) {
      startMarquee(col, row, e, state);
      return;
    }

    if (e.detail === 2 && canEditText(hit)) {
      startTextEdit(hit);
      return;
    }

    const alreadySelected = state.selection.has(hit.id);
    let deferredDeselect: ObjectId | null = null;

    if (e.shiftKey) {
      state.selectObject(hit.id, true);
    } else if (alreadySelected) {
      deferredDeselect = hit.id;
    } else {
      state.selectObject(hit.id);
    }

    // Alt+click: duplicate selection in-place, then drag the clones
    if (e.altKey && !e.shiftKey) {
      useEditorStore.getState().duplicateSelection(0, 0);
      deferredDeselect = null;
    }

    state.setEditingLabelId(null);

    const snapState = useEditorStore.getState();
    const selObjects = snapState.objects.filter(
      (o) => snapState.selection.has(o.id) && o.type !== "connector"
    );

    drag = {
      appliedDelta: { col: 0, row: 0 },
      deferredDeselect,
      didDrag: false,
      kind: "move",
      originBounds:
        selObjects.length > 0 ? getSelectionBounds(selObjects) : null,
      rawDelta: { col: 0, row: 0 },
      start: { col, row },
    };
  },
  onMouseMove(col, row) {
    if (drag.kind === "idle") {
      return;
    }

    if (drag.kind === "marquee") {
      useEditorStore.getState().setMarquee({
        endCol: col,
        endRow: row,
        startCol: drag.start.col,
        startRow: drag.start.row,
      });
      return;
    }

    if (drag.kind === "resize") {
      handleResizeMove(drag, col, row);
      return;
    }

    if (drag.kind === "endpoint") {
      handleEndpointMove(drag, col, row);
      return;
    }

    const deltaCol = col - drag.start.col;
    const deltaRow = row - drag.start.row;
    if (deltaCol === 0 && deltaRow === 0) {
      return;
    }

    const state = useEditorStore.getState();
    // Record a single pre-drag undo snapshot on the first grid-cell movement
    if (!drag.didDrag) {
      state.snapshotHistory();
    }

    const nextRawDelta = {
      col: drag.rawDelta.col + deltaCol,
      row: drag.rawDelta.row + deltaRow,
    };
    const snappedTotal = applyDragSnap(state, drag.originBounds, nextRawDelta);
    const moveCol = snappedTotal.col - drag.appliedDelta.col;
    const moveRow = snappedTotal.row - drag.appliedDelta.row;

    drag = {
      ...drag,
      appliedDelta: snappedTotal,
      deferredDeselect: null,
      didDrag: true,
      rawDelta: nextRawDelta,
      start: { col, row },
    };

    if (moveCol !== 0 || moveRow !== 0) {
      state.moveSelection(moveCol, moveRow, false);
    }
  },
  onMouseUp() {
    if (drag.kind === "idle") {
      return;
    }

    if (drag.kind === "marquee") {
      finalizeMarquee(drag);
      resetDragState();
      return;
    }

    if (drag.kind === "resize") {
      finalizeResize(drag.targetId);
      resetDragState();
      return;
    }

    if (drag.kind === "endpoint") {
      finalizeEndpoint(drag.targetId);
      resetDragState();
      return;
    }

    if (drag.deferredDeselect !== null && !drag.didDrag) {
      useEditorStore.getState().selectObject(drag.deferredDeselect);
    }

    resetDragState();
  },
};
