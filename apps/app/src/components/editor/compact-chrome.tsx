"use client";

import { COMPONENT_BY_TYPE } from "@wiretext/engine";
import type { ToolType } from "@wiretext/engine";
import type { ReactNode } from "react";

import { ModalDialog } from "@/components/editor/modal-dialog";
import type { CompactPanel } from "@/lib/compact-panel";
import { DRAW_TOOLS } from "@/lib/draw-tools";
import { useEditorStore } from "@/store";
import { canEditText, startTextEdit } from "@/tools/select";

const BUTTON_CLASS =
  "flex min-h-11 min-w-11 items-center justify-center text-text-dim text-xs transition-colors hover:text-text disabled:opacity-40";

/** Top bar on phones and tablets: what the desktop puts in its corners. */
export const CompactHeader = ({
  onOpenAbout,
  onOpenMenu,
  onShare,
  shareMsg,
}: {
  onOpenAbout: () => void;
  onOpenMenu: () => void;
  onShare: () => void;
  shareMsg: string;
}) => {
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  return (
    <header className="hidden shrink-0 items-center border-border border-b bg-surface px-1 compact:flex">
      <button
        aria-label="About Wiretext"
        className="mr-auto min-h-11 min-w-0 truncate px-2 text-text text-xs"
        onClick={onOpenAbout}
        type="button"
      >
        ┌─ Wiretext ─┐
      </button>
      <button
        aria-label="Undo"
        className={`${BUTTON_CLASS} text-base`}
        disabled={!canUndo}
        onClick={undo}
        type="button"
      >
        ↶
      </button>
      <button
        aria-label="Redo"
        className={`${BUTTON_CLASS} text-base`}
        disabled={!canRedo}
        onClick={redo}
        type="button"
      >
        ↷
      </button>
      <button
        className={`${BUTTON_CLASS} shrink-0 px-2`}
        onClick={onShare}
        type="button"
      >
        {shareMsg || "Share"}
      </button>
      <button
        aria-label="Menu"
        className={`${BUTTON_CLASS} text-base`}
        onClick={onOpenMenu}
        type="button"
      >
        ≡
      </button>
    </header>
  );
};

export interface MenuAction {
  label: string;
  onSelect: () => void;
}

export const CompactMenu = ({
  actions,
  onClose,
  open,
}: {
  actions: MenuAction[];
  onClose: () => void;
  open: boolean;
}) => (
  <ModalDialog
    ariaLabel="Menu"
    onClose={onClose}
    open={open}
    title="Menu"
    widthClass="w-[320px]"
  >
    <div className="min-h-0 overflow-y-auto">
      {actions.map(({ label, onSelect }) => (
        <button
          className="block w-full border-border border-b px-5 text-left text-sm text-text last:border-b-0 hover:bg-surface-hover"
          key={label}
          onClick={() => {
            onClose();
            onSelect();
          }}
          type="button"
        >
          {label}
        </button>
      ))}
    </div>
  </ModalDialog>
);

const TOOL_LABELS: Partial<Record<ToolType, string>> = { connector: "Connect" };

const ToolbarButton = ({
  active,
  label,
  onClick,
  preview,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  preview: string;
}) => (
  <button
    aria-pressed={active}
    className={`flex h-11 min-w-0 flex-col items-center justify-center gap-1 rounded text-[10px] min-[352px]:h-14 ${
      active ? "bg-accent text-bg" : "text-text-dim hover:text-text"
    }`}
    onClick={onClick}
    type="button"
  >
    <span aria-hidden className="text-xs leading-none">
      {preview}
    </span>
    {label}
  </button>
);

/** Bottom bar on phones and tablets: drawing tools, components and layers. */
export const CompactToolbar = ({
  panel,
  setPanel,
}: {
  panel: CompactPanel | null;
  setPanel: (panel: CompactPanel | null) => void;
}) => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const placing = useEditorStore((s) => s.pendingComponent !== null);

  const selectTool = (tool: ToolType) => {
    setPanel(null);
    setActiveTool(tool);
  };
  const togglePanel = (next: CompactPanel) => {
    setPanel(panel === next ? null : next);
  };

  return (
    <nav
      aria-label="Tools"
      className="hidden shrink-0 grid-cols-4 border-border border-t bg-surface min-[352px]:grid-cols-8 compact:grid"
    >
      <ToolbarButton
        active={activeTool === "select" && !placing && panel === null}
        label="Select"
        onClick={() => {
          selectTool("select");
        }}
        preview="↖"
      />
      {DRAW_TOOLS.map(({ label, preview, type }) => (
        <ToolbarButton
          active={activeTool === type && !placing && panel === null}
          key={type}
          label={TOOL_LABELS[type] ?? label}
          onClick={() => {
            selectTool(type);
          }}
          preview={preview}
        />
      ))}
      <ToolbarButton
        active={panel === "components" || (placing && panel === null)}
        label="Add"
        onClick={() => {
          togglePanel("components");
        }}
        preview="+"
      />
      <ToolbarButton
        active={panel === "layers"}
        label="Layers"
        onClick={() => {
          togglePanel("layers");
        }}
        preview="▣"
      />
    </nav>
  );
};

const TOOL_HINTS: Record<ToolType, string> = {
  arrow: "Drag to draw an arrow",
  box: "Drag to draw a box",
  connector: "Drag from one box to another",
  line: "Drag to draw a line",
  select: "Tap to select. Drag to pan, pinch to zoom.",
  text: "Tap where the text should go",
};

const HintText = ({ children }: { children: ReactNode }) => (
  <p className="rounded bg-bg/80 px-2 py-1 text-text-dim text-xs">{children}</p>
);

const Hint = () => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const pendingComponent = useEditorStore((s) => s.pendingComponent);
  const isEmpty = useEditorStore((s) => s.objects.length === 0);
  const hasSelection = useEditorStore((s) => s.selection.size > 0);

  // The empty canvas already says how to begin
  if (isEmpty && activeTool === "select" && !pendingComponent) {
    return null;
  }
  if (hasSelection && activeTool === "select" && !pendingComponent) {
    return <HintText>Hold others to add them</HintText>;
  }
  return (
    <HintText>
      {pendingComponent
        ? `Tap to place the ${COMPONENT_BY_TYPE[pendingComponent].name.toLowerCase()}`
        : TOOL_HINTS[activeTool]}
    </HintText>
  );
};

const SelectionBar = ({ onInspect }: { onInspect: () => void }) => {
  const selection = useEditorStore((s) => s.selection);
  const objects = useEditorStore((s) => s.objects);
  const duplicateSelection = useEditorStore((s) => s.duplicateSelection);
  const deleteSelection = useEditorStore((s) => s.deleteSelection);
  const setContextMenu = useEditorStore((s) => s.setContextMenu);

  const [selected, ...others] = objects.filter((o) => selection.has(o.id));
  if (!selected) {
    return null;
  }

  return (
    <div className="pointer-events-auto flex max-w-full overflow-x-auto rounded border border-border bg-surface">
      {others.length === 0 && canEditText(selected) && (
        <button
          className={`${BUTTON_CLASS} shrink-0 whitespace-nowrap px-1 min-[375px]:px-2.5`}
          onClick={() => {
            startTextEdit(selected);
          }}
          type="button"
        >
          Edit text
        </button>
      )}
      <button
        className={`${BUTTON_CLASS} shrink-0 whitespace-nowrap px-1 min-[375px]:px-2.5`}
        onClick={onInspect}
        type="button"
      >
        Inspect
      </button>
      <button
        className={`${BUTTON_CLASS} shrink-0 whitespace-nowrap px-1 min-[375px]:px-2.5`}
        onClick={() => {
          duplicateSelection();
        }}
        type="button"
      >
        Duplicate
      </button>
      <button
        className={`${BUTTON_CLASS} shrink-0 whitespace-nowrap px-1 min-[375px]:px-2.5`}
        onClick={deleteSelection}
        type="button"
      >
        Delete
      </button>
      <button
        className={`${BUTTON_CLASS} shrink-0 whitespace-nowrap px-1 min-[375px]:px-2.5`}
        onClick={(e) => {
          const { left, top } = e.currentTarget.getBoundingClientRect();
          setContextMenu({ targetObjectId: selected.id, x: left, y: top });
        }}
        type="button"
      >
        More
      </button>
    </div>
  );
};

/** Floating controls over the canvas: a hint, zoom to fit, selection actions. */
export const CompactCanvasControls = ({
  onFit,
  onInspect,
}: {
  onFit: () => void;
  onInspect: () => void;
}) => {
  const zoom = useEditorStore((s) => s.viewport.zoom);
  const hasSelection = useEditorStore((s) => s.selection.size > 0);

  return (
    <div className="pointer-events-none absolute inset-x-2 bottom-2 hidden flex-col items-center gap-2 compact:flex">
      <div className="flex w-full items-end gap-2">
        <Hint />
        <button
          aria-label="Fit drawing to screen"
          className={`${BUTTON_CLASS} pointer-events-auto ml-auto shrink-0 rounded border border-border bg-surface px-2`}
          onClick={onFit}
          type="button"
        >
          {Math.round(zoom * 100)}%
        </button>
      </div>
      {hasSelection && <SelectionBar onInspect={onInspect} />}
    </div>
  );
};
