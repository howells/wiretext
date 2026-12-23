import { useGesture } from "@use-gesture/react";
import { useEffect, useRef } from "react";

import type { useTouchTools } from "@/lib/use-touch-tools";
import { useEditorStore } from "@/store";

/** Fingers and pens. Mouse events reach the tools directly from the canvas. */
const isTouch = (event: Event): boolean =>
  "pointerType" in event && event.pointerType !== "mouse";

interface PinchMemo {
  distance: number;
  origin: readonly [number, number];
}

const isPinchMemo = (memo: unknown): memo is PinchMemo =>
  typeof memo === "object" && memo !== null && "distance" in memo;

/**
 * Centralised viewport gesture handling via @use-gesture/react.
 *
 * Normalises scroll-to-pan, pinch-to-zoom (Safari GestureEvent + Chrome
 * ctrl+wheel), space+drag pan, and middle-click pan across all browsers. Two
 * fingers pan and zoom together; one finger is handed to `touch`.
 *
 * Returns `bind` (spread onto the overlay div), plus stable refs that canvas
 * reads to guard tool dispatch.
 */
export const useViewportGestures = (
  touch: ReturnType<typeof useTouchTools>
) => {
  const isPanning = useRef(false);
  const spaceHeld = useRef(false);

  const panViewport = useEditorStore((s) => s.panViewport);
  const zoomViewport = useEditorStore((s) => s.zoomViewport);

  // --- Space key tracking (skip when focus is in a text input) -----------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        const { target } = e;
        if (target instanceof HTMLElement) {
          const isFormTag =
            target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT";
          if (isFormTag || target.isContentEditable) {
            return;
          }
        }
        spaceHeld.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceHeld.current = false;
      }
    };
    const onBlur = () => {
      spaceHeld.current = false;
      isPanning.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  const bind = useGesture(
    {
      // Space+left-click or middle-click → pan.
      // For any other drag, cancel immediately so mouse events reach tools.
      onDrag: ({ event, ...state }) => {
        if (isTouch(event)) {
          touch.onTouchDrag(state);
          return;
        }
        const {
          buttons,
          cancel,
          delta: [dx, dy],
          first,
        } = state;
        if (first) {
          const isMiddle = buttons === 4;
          const isSpaceDrag = buttons === 1 && spaceHeld.current;
          if (!(isMiddle || isSpaceDrag)) {
            cancel();
            return;
          }
          isPanning.current = true;
          event.preventDefault();
        }

        panViewport(dx, dy);
      },

      onDragEnd: () => {
        isPanning.current = false;
      },

      // Safari trackpad pinch (GestureEvent) + Chrome ctrl+wheel fallback.
      // The library's `da` field gives [distance, angle]; `delta` gives the
      // frame-to-frame change. We use `offset` which accumulates from the
      // gesture start so we can derive a smooth multiplicative delta.
      onPinch: ({ da: [distance], event, memo, offset: [scale], origin }) => {
        event?.preventDefault();
        if (isTouch(event)) {
          const previous = isPinchMemo(memo) ? memo : { distance, origin };
          const root =
            event.target instanceof Element
              ? event.target.closest("[data-gesture-root]")
              : null;
          if (root) {
            const bounds = root.getBoundingClientRect();
            panViewport(
              origin[0] - previous.origin[0],
              origin[1] - previous.origin[1]
            );
            const { zoom } = useEditorStore.getState().viewport;
            zoomViewport(
              zoom * (distance / previous.distance - 1),
              origin[0] - bounds.left,
              origin[1] - bounds.top
            );
          }
          return { distance, origin };
        }
        const prevScale = typeof memo === "number" ? memo : 1;
        const delta = scale - prevScale;

        if ("clientX" in event) {
          const node = event.currentTarget ?? event.target;
          const rect =
            node instanceof Element
              ? node.closest("[data-gesture-root]")
              : null;
          if (rect) {
            const bounds = rect.getBoundingClientRect();
            const centerX = event.clientX - bounds.left;
            const centerY = event.clientY - bounds.top;
            zoomViewport(delta * 0.5, centerX, centerY);
          }
        }

        // memo for next frame
        return scale;
      },

      onPointerDown: ({ event }) => {
        if (isTouch(event)) {
          // Without this most browsers replay each tap as mouse events
          event.preventDefault();
          touch.onTouchStart([event.clientX, event.clientY], event.isPrimary);
        }
      },

      // Scroll-to-pan + ctrl/cmd+scroll zoom
      onWheel: ({ event, delta: [dx, dy], ctrlKey }) => {
        event.preventDefault();
        if (ctrlKey || event.metaKey) {
          const node = event.currentTarget ?? event.target;
          const target = node instanceof Element ? node : null;
          const rect = target?.getBoundingClientRect();
          const centerX = rect ? event.clientX - rect.left : event.clientX;
          const centerY = rect ? event.clientY - rect.top : event.clientY;
          zoomViewport(-dy * 0.005, centerX, centerY);
        } else {
          panViewport(-dx, -dy);
        }
      },
    },
    {
      drag: {
        // Listen for left-button (1) and middle-button (4)
        filterTaps: true,
        pointer: { buttons: [1, 4] },
        // A resting fingertip wobbles more than the default 3px
        tapsThreshold: 8,
      },
      pinch: {
        eventOptions: { passive: false },
      },
      wheel: {
        eventOptions: { passive: false },
      },
    }
  );

  return { bind, isPanning, spaceHeld };
};
