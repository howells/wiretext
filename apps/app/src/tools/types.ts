/** How far, in grid cells, a pointer can be from something and still grab it. */
export interface GridReach {
  cols: number;
  rows: number;
}

/** What tools need from a pointer event, whether it came from a mouse or a finger. */
export interface ToolPointer {
  altKey: boolean;
  /** Click count: 2 for a double-click or double-tap. */
  detail: number;
  shiftKey: boolean;
  /** Set for fingers: whether this starts a drag, and how far the finger reaches. */
  touch?: { dragging: boolean; reach: GridReach };
}

export interface ToolHandler {
  cursor: string;
  name: string;
  onCancel?: () => void;
  onMouseDown?: (col: number, row: number, e: ToolPointer) => void;
  onMouseMove?: (col: number, row: number, e: ToolPointer) => void;
  onMouseUp?: (col: number, row: number) => void;
}
