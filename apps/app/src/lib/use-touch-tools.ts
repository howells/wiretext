import type { FullGestureState } from "@use-gesture/react";
import type { CharMetrics, GridPoint } from "@wiretext/engine";
import { useRef } from "react";

import { screenToGrid } from "@/lib/coordinates";
import { useEditorStore } from "@/store";
import { hitTestNear } from "@/tools/geometry";
import { canDragSelection } from "@/tools/select";
import type { GridReach, ToolPointer } from "@/tools/types";

type TouchDragState = Omit<FullGestureState<"drag">, "event">;

interface TouchToolsOptions {
  metrics: CharMetrics | null;
  onToolCancel: () => void;
  onToolDown: (col: number, row: number, e: ToolPointer) => void;
  onToolMove: (col: number, row: number, e: ToolPointer) => void;
  onToolUp: (col: number, row: number) => void;
  overlayRef: React.RefObject<HTMLDivElement | null>;
}

/** Tools that act on a drag. The rest pan when dragged and act on a tap. */
const DRAG_TOOLS = new Set(["arrow", "box", "connector", "line"]);

/** A fingertip covers about 44px, so reach this far past an edge to grab it. */
const REACH_PX = 36;
const DOUBLE_TAP_MS = 350;
const HOLD_MS = 450;

/**
 * One-finger touch on the canvas.
 *
 * A tap acts where the finger was; two quick taps count as a double-click. A
 * drag belongs to the active drawing tool, or moves and resizes what is already
 * selected. Anywhere else it pans, so exploring a drawing never moves it.
 * Holding still on something adds it to the selection, or takes it out.
 */
export const useTouchTools = ({
  metrics,
  onToolCancel,
  onToolDown,
  onToolMove,
  onToolUp,
  overlayRef,
}: TouchToolsOptions) => {
  const mode = useRef<"idle" | "pan" | "tool">("idle");
  const endedEdit = useRef(false);
  const holdTimer = useRef(0);
  const held = useRef(false);
  const lastTap = useRef({ time: 0, x: 0, y: 0 });

  const locate = ([x, y]: readonly [number, number]): {
    point: GridPoint;
    reach: GridReach;
  } | null => {
    if (!(metrics && overlayRef.current)) {
      return null;
    }
    const rect = overlayRef.current.getBoundingClientRect();
    const { viewport } = useEditorStore.getState();
    return {
      point: screenToGrid(x - rect.left, y - rect.top, viewport, metrics),
      reach: {
        cols: Math.ceil(REACH_PX / (metrics.charWidth * viewport.zoom)),
        rows: Math.ceil(REACH_PX / (metrics.lineHeight * viewport.zoom)),
      },
    };
  };

  const handleHold = (xy: readonly [number, number]) => {
    const { activeTool, layers, objects, pendingComponent } =
      useEditorStore.getState();
    const at = locate(xy);
    if (!at || activeTool !== "select" || pendingComponent) {
      return;
    }
    const { col, row } = at.point;
    const hit = hitTestNear(col, row, objects, layers, at.reach);
    if (hit) {
      held.current = true;
      useEditorStore.getState().selectObject(hit.id, true);
    }
  };

  const onTouchStart = (xy: readonly [number, number], isPrimary: boolean) => {
    window.clearTimeout(holdTimer.current);
    held.current = false;
    const { editingLabelId, editingTextId } = useEditorStore.getState();
    // The tap that closes a text editor does nothing else
    endedEdit.current = editingLabelId !== null || editingTextId !== null;
    if (document.activeElement instanceof HTMLElement) {
      // oxlint-disable-next-line github/no-blur -- closing the keyboard is the point, and there is no earlier focus to restore
      document.activeElement.blur();
    }
    // A second finger means a pinch, not a hold
    if (isPrimary && !endedEdit.current) {
      holdTimer.current = window.setTimeout(() => {
        handleHold(xy);
      }, HOLD_MS);
    }
  };

  const handleTap = (xy: readonly [number, number]) => {
    const at = locate(xy);
    if (!at || endedEdit.current) {
      return;
    }
    const [x, y] = xy;
    const now = performance.now();
    const isDouble =
      now - lastTap.current.time < DOUBLE_TAP_MS &&
      Math.hypot(x - lastTap.current.x, y - lastTap.current.y) < REACH_PX;
    lastTap.current = { time: isDouble ? 0 : now, x, y };
    const { col, row } = at.point;
    onToolDown(col, row, {
      altKey: false,
      detail: isDouble ? 2 : 1,
      shiftKey: false,
      touch: { dragging: false, reach: at.reach },
    });
    onToolUp(col, row);
  };

  const startDrag = (initial: readonly [number, number]) => {
    const at = locate(initial);
    if (!at) {
      return;
    }
    const { col, row } = at.point;
    const { activeTool, pendingComponent } = useEditorStore.getState();
    const usesTool =
      pendingComponent === null &&
      (DRAG_TOOLS.has(activeTool) ||
        (activeTool === "select" && canDragSelection(col, row, at.reach)));
    mode.current = usesTool ? "tool" : "pan";
    if (usesTool) {
      onToolDown(col, row, {
        altKey: false,
        detail: 1,
        shiftKey: false,
        touch: { dragging: true, reach: at.reach },
      });
    }
  };

  const onTouchDrag = ({
    canceled,
    cancel,
    delta: [dx, dy],
    first,
    initial,
    last,
    pinching,
    tap,
    xy,
  }: TouchDragState) => {
    if (first || last || canceled || pinching === true) {
      window.clearTimeout(holdTimer.current);
    }
    if (pinching === true || canceled) {
      // A second finger landed: the gesture is a pinch, so undo the drag
      if (mode.current === "tool") {
        onToolCancel();
      }
      mode.current = "idle";
      if (!canceled) {
        cancel();
      }
      return;
    }
    if (tap) {
      if (!held.current) {
        handleTap(xy);
      }
      return;
    }
    if (first) {
      startDrag(initial);
    }
    if (mode.current === "pan") {
      useEditorStore.getState().panViewport(dx, dy);
    } else if (mode.current === "tool") {
      const at = locate(xy);
      if (at) {
        onToolMove(at.point.col, at.point.row, {
          altKey: false,
          detail: 1,
          shiftKey: false,
        });
        if (last) {
          onToolUp(at.point.col, at.point.row);
        }
      }
    }
    if (last) {
      mode.current = "idle";
    }
  };

  return { onTouchDrag, onTouchStart };
};
