"use client";

import { COMPONENT_CATEGORIES, COMPONENT_DEFS } from "@wiretext/engine";
import type {
  ComponentCategory,
  ComponentType,
  ToolType,
} from "@wiretext/engine";
import { useState } from "react";

import { getCompactPanelClass } from "@/lib/compact-panel";
import type { CompactPanel } from "@/lib/compact-panel";
import { DRAW_TOOLS } from "@/lib/draw-tools";
import { useEditorStore } from "@/store";

import { PanelHeader } from "./compact-panel";
import { LayersPanel } from "./layers-panel";

const categoryLabels: Record<ComponentCategory, string> = {
  display: "Display",
  input: "Input",
  layout: "Layout",
};

const activeToolClass = "bg-accent text-bg";
const inactiveToolClass =
  "text-text-dim hover:bg-surface-hover hover:text-text";

const CollapsibleDrawTools = ({
  activeTool,
  onSelect,
}: {
  activeTool: ToolType;
  onSelect: (type: ToolType) => void;
}) => {
  const [open, setOpen] = useState(true);

  return (
    <div>
      <button
        className="flex w-full items-center gap-1 rounded px-1 py-1 text-left text-[10px] text-text-dim uppercase tracking-wider hover:text-text"
        onClick={() => {
          setOpen((v) => !v);
        }}
        type="button"
      >
        <span className="w-3 text-center text-[9px]">{open ? "▾" : "▸"}</span>
        Draw
      </button>

      {open && (
        <div className="flex flex-col gap-0.5">
          {DRAW_TOOLS.map((tool) => (
            <button
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs ${
                activeTool === tool.type ? activeToolClass : inactiveToolClass
              }`}
              key={tool.type}
              onClick={() => {
                onSelect(tool.type);
              }}
              type="button"
            >
              <span className="w-10 shrink-0 font-mono text-[10px]">
                {tool.preview}
              </span>
              <span className="flex-1">{tool.label}</span>
              <span className="font-mono text-[10px] opacity-40">
                {tool.shortcut}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const CollapsibleCategory = ({
  category,
  label,
  pendingComponent,
  onSelect,
}: {
  category: ComponentCategory;
  label: string;
  pendingComponent: ComponentType | null;
  onSelect: (type: ComponentType) => void;
}) => {
  const [open, setOpen] = useState(true);
  const items = COMPONENT_DEFS.filter((d) => d.category === category);

  return (
    <div className="mb-1">
      <button
        className="flex w-full items-center gap-1 rounded px-1 py-1 text-left text-[10px] text-text-dim uppercase tracking-wider hover:text-text"
        onClick={() => {
          setOpen((v) => !v);
        }}
        type="button"
      >
        <span className="w-3 text-center text-[9px]">{open ? "▾" : "▸"}</span>
        {label}
      </button>

      {open && (
        <div className="flex flex-col gap-0.5 compact:grid compact:grid-cols-2">
          {items.map((def) => (
            <button
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors ${
                pendingComponent === def.type
                  ? activeToolClass
                  : inactiveToolClass
              }`}
              key={def.type}
              onClick={() => {
                onSelect(def.type);
              }}
              type="button"
            >
              <span className="w-10 shrink-0 font-mono text-[10px]">
                {def.preview}
              </span>
              <span>{def.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const CollapsedToolbar = ({
  activeTool,
  onExpand,
  onSelectTool,
}: {
  activeTool: ToolType;
  onExpand: () => void;
  onSelectTool: (type: ToolType) => void;
}) => (
  <div className="flex w-10 flex-col items-center gap-1 border-border border-r bg-surface py-2 compact:hidden">
    {/* Expand */}
    <button
      aria-label="Expand sidebar (P)"
      className="flex h-8 w-8 items-center justify-center rounded text-text-dim text-xs hover:bg-surface-hover hover:text-text"
      onClick={onExpand}
      type="button"
    >
      &rsaquo;
    </button>
    <div className="mx-2 my-1 h-px w-6 bg-border" />
    <button
      aria-label="Select (V)"
      className={`flex h-8 w-8 items-center justify-center rounded text-xs ${
        activeTool === "select" ? activeToolClass : inactiveToolClass
      }`}
      onClick={() => {
        onSelectTool("select");
      }}
      type="button"
    >
      V
    </button>

    <div className="mx-2 my-1 h-px w-6 bg-border" />

    {DRAW_TOOLS.map((tool) => (
      <button
        aria-label={`${tool.label} (${tool.shortcut})`}
        className={`flex h-8 w-8 items-center justify-center rounded text-xs ${
          activeTool === tool.type ? activeToolClass : inactiveToolClass
        }`}
        key={tool.type}
        onClick={() => {
          onSelectTool(tool.type);
        }}
        type="button"
      >
        {tool.shortcut}
      </button>
    ))}
  </div>
);

const LayersSection = ({
  inCompactPanel,
  onToggle,
  open,
}: {
  inCompactPanel: boolean;
  onToggle: () => void;
  open: boolean;
}) => (
  <div
    className={`border-border border-b compact:min-h-0 compact:flex-1 compact:overflow-y-auto compact:border-b-0 ${
      inCompactPanel ? "" : "compact:hidden"
    }`}
  >
    <div className="flex items-center justify-between px-3 py-2 compact:hidden">
      <button
        className="flex items-center gap-1 text-[10px] text-text-dim uppercase tracking-wider hover:text-text"
        onClick={onToggle}
        type="button"
      >
        <span className="w-3 text-center text-[9px]">{open ? "▾" : "▸"}</span>
        Layers
      </button>
    </div>
    <div
      className={`max-h-[50vh] flex-col px-2 pb-2 compact:flex compact:max-h-none compact:py-2 ${
        open ? "flex" : "hidden"
      }`}
    >
      <LayersPanel />
    </div>
  </div>
);

interface ToolbarProps {
  compactPanel: CompactPanel | null;
  onCloseCompactPanel: () => void;
  onOpenAbout: () => void;
}

export const Toolbar = ({
  compactPanel,
  onCloseCompactPanel,
  onOpenAbout,
}: ToolbarProps) => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const expanded = useEditorStore((s) => s.sidebarExpanded);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const pendingComponent = useEditorStore((s) => s.pendingComponent);
  const setPendingComponent = useEditorStore((s) => s.setPendingComponent);
  const [layersOpen, setLayersOpen] = useState(true);

  const panelOpen = compactPanel === "layers" || compactPanel === "components";

  return (
    <>
      {!expanded && (
        <CollapsedToolbar
          activeTool={activeTool}
          onExpand={toggleSidebar}
          onSelectTool={setActiveTool}
        />
      )}
      <div
        className={`${expanded ? "flex" : "hidden"} w-52 flex-col border-border border-r bg-surface ${getCompactPanelClass(panelOpen, "left")}`}
      >
        <PanelHeader
          onClose={onCloseCompactPanel}
          title={compactPanel === "layers" ? "Layers" : "Components"}
        />

        {/* Logo header */}
        <div className="flex items-center justify-between border-border border-b px-3 py-2 compact:hidden">
          <button
            aria-label="About Wiretext"
            className="font-mono text-text text-xs transition-colors hover:text-accent"
            onClick={onOpenAbout}
            type="button"
          >
            ┌─ Wiretext ─┐
          </button>
          <button
            aria-label="Collapse sidebar (P)"
            className="text-text-dim text-xs hover:text-text"
            onClick={toggleSidebar}
            type="button"
          >
            &lsaquo;
          </button>
        </div>

        {/* Layers section (collapsible) */}
        <LayersSection
          inCompactPanel={compactPanel === "layers"}
          onToggle={() => {
            setLayersOpen((v) => !v);
          }}
          open={layersOpen}
        />

        {/* Tools section */}
        <div
          className={`flex-1 overflow-y-auto ${
            compactPanel === "components" ? "" : "compact:hidden"
          }`}
        >
          {/* Select tool — standalone */}
          <div className="p-2 compact:hidden">
            <button
              className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs ${
                activeTool === "select" ? activeToolClass : inactiveToolClass
              }`}
              onClick={() => {
                setActiveTool("select");
              }}
              type="button"
            >
              <span className="w-10 shrink-0 font-mono text-[10px]">↖</span>
              <span className="flex-1">Select</span>
              <span className="font-mono text-[10px] opacity-40">V</span>
            </button>
          </div>

          <div className="mx-2 h-px bg-border compact:hidden" />

          {/* Drawing tools */}
          <div className="p-2 compact:hidden">
            <CollapsibleDrawTools
              activeTool={activeTool}
              onSelect={setActiveTool}
            />
          </div>

          <div className="mx-2 h-px bg-border compact:hidden" />

          {/* Component categories */}
          <div className="p-2">
            {COMPONENT_CATEGORIES.map((cat, i) => (
              <div key={cat}>
                {i > 0 && <div className="mx-0 my-1 h-px bg-border" />}
                <CollapsibleCategory
                  category={cat}
                  label={categoryLabels[cat]}
                  onSelect={(type) => {
                    setPendingComponent(
                      type === pendingComponent ? null : type
                    );
                    onCloseCompactPanel();
                  }}
                  pendingComponent={pendingComponent}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
};
