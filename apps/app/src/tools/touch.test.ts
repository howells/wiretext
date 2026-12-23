import type { BoxObject, LineObject, ObjectId } from "@wiretext/engine";
import { beforeEach, describe, expect, it } from "vitest";

import { useEditorStore } from "@/store";

import { boxTool } from "./box";
import { connectorTool } from "./connector";
import { getResizeHandle, hitTestNear } from "./geometry";
import { canDragSelection, selectTool } from "./select";
import type { ToolPointer } from "./types";

const REACH = { cols: 4, rows: 2 };

const box = (id: string, col: number, row: number, size = 20): BoxObject => ({
  borderStyle: "single",
  height: size,
  id,
  layerId: "layer-1",
  position: { col, row },
  type: "box",
  width: size,
  zIndex: 0,
});

const line = (id: string, row: number): LineObject => ({
  endPosition: { col: 20, row },
  id,
  layerId: "layer-1",
  position: { col: 0, row },
  type: "line",
  zIndex: 0,
});

const finger = (dragging: boolean, detail = 1): ToolPointer => ({
  altKey: false,
  detail,
  shiftKey: false,
  touch: { dragging, reach: REACH },
});

const layers = [
  { id: "layer-1", locked: false, name: "Layer 1", visible: true },
];

beforeEach(() => {
  useEditorStore.setState({
    activeLayerId: "layer-1",
    activeTool: "select",
    draft: null,
    editingLabelId: null,
    editingTextId: null,
    layers,
    objects: [box("a", 10, 10), box("b", 50, 10)],
    selection: new Set<ObjectId>(),
    snapEnabled: false,
  });
});

describe("hitTestNear", () => {
  it("picks a thin line from half a reach away, but no further", () => {
    const objects = [line("l", 5)];
    expect(hitTestNear(10, 6, objects, layers, REACH)?.id).toBe("l");
    expect(hitTestNear(10, 8, objects, layers, REACH)).toBeNull();
  });

  it("picks the closer of two objects", () => {
    const objects = [line("far", 4), line("near", 7)];
    expect(hitTestNear(10, 6, objects, layers, REACH)?.id).toBe("near");
  });
});

describe("finger reach for resize handles", () => {
  it("grabs a corner from further out than a mouse does", () => {
    const target = box("a", 10, 10);
    expect(getResizeHandle(32, 31, target)).toBeNull();
    expect(getResizeHandle(32, 31, target, REACH)).toBe("se");
  });

  it("leaves the whole of a small object free for moving it", () => {
    const small = box("s", 10, 10, 4);
    expect(getResizeHandle(10, 10, small)).toBe("nw");
    expect(getResizeHandle(10, 10, small, REACH)).toBeNull();
    expect(getResizeHandle(9, 9, small, REACH)).toBe("nw");
  });
});

describe("select tool by touch", () => {
  it("only drags what is already selected", () => {
    expect(canDragSelection(20, 20, REACH)).toBe(false);
    useEditorStore.setState({ selection: new Set(["a"]) });
    expect(canDragSelection(20, 20, REACH)).toBe(true);
    expect(canDragSelection(60, 20, REACH)).toBe(false);
  });

  it("selects on a tap, even on another object's resize handle", () => {
    useEditorStore.setState({
      objects: [box("a", 10, 10), box("b", 31, 10)],
      selection: new Set(["a"]),
    });
    selectTool.onMouseDown?.(32, 20, finger(false));
    selectTool.onMouseUp?.(32, 20);
    expect([...useEditorStore.getState().selection]).toStrictEqual(["b"]);
  });

  it("opens the label for editing on a double-tap", () => {
    selectTool.onMouseDown?.(20, 20, finger(false, 2));
    expect(useEditorStore.getState().editingLabelId).toBe("a");
  });
});

describe("a second finger cancels the drag", () => {
  it("drops a half-drawn box", () => {
    boxTool.onMouseDown?.(0, 0, finger(true));
    boxTool.onMouseMove?.(8, 8, finger(true));
    expect(useEditorStore.getState().draft).not.toBeNull();
    boxTool.onCancel?.();
    boxTool.onMouseUp?.(8, 8);
    expect(useEditorStore.getState().draft).toBeNull();
    expect(useEditorStore.getState().objects).toHaveLength(2);
  });

  it("drops a half-drawn connector", () => {
    connectorTool.onMouseDown?.(20, 20, finger(true));
    connectorTool.onMouseMove?.(60, 20, finger(true));
    connectorTool.onCancel?.();
    connectorTool.onMouseUp?.(60, 20);
    expect(useEditorStore.getState().draft).toBeNull();
    expect(useEditorStore.getState().objects).toHaveLength(2);
  });
});

describe("picking a tool", () => {
  it("abandons a component waiting to be placed", () => {
    useEditorStore.setState({ pendingComponent: "card" });
    useEditorStore.getState().setActiveTool("box");
    expect(useEditorStore.getState().activeTool).toBe("box");
    expect(useEditorStore.getState().pendingComponent).toBeNull();
  });
});
