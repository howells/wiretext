"use client";

import { version } from "@/../package.json";
import { ModalDialog } from "@/components/editor/modal-dialog";

interface AboutDialogProps {
  onClose: () => void;
  open: boolean;
}

const KEYBOARD_SHORTCUTS = [
  { action: "Select", keys: "V" },
  { action: "Box", keys: "B" },
  { action: "Text", keys: "T" },
  { action: "Line", keys: "L" },
  { action: "Arrow", keys: "A" },
  { action: "Connector", keys: "C" },
  { action: "Undo", keys: "⌘Z" },
  { action: "Redo", keys: "⌘⇧Z" },
  { action: "Select All", keys: "⌘A" },
  { action: "Copy", keys: "⌘C" },
  { action: "Cut", keys: "⌘X" },
  { action: "Paste", keys: "⌘V" },
  { action: "Duplicate", keys: "⌘D" },
  { action: "Group", keys: "⌘G" },
  { action: "Ungroup", keys: "⌘⇧G" },
  { action: "Delete", keys: "⌫" },
  { action: "Reorder", keys: "[ ]" },
  { action: "Export", keys: "⌘E" },
  { action: "Sidebar", keys: "P" },
  { action: "Snap", keys: ";" },
] as const;

export const AboutDialog = ({ open, onClose }: AboutDialogProps) => (
  <ModalDialog
    ariaLabel="About Wiretext"
    footer={
      <div className="flex items-center justify-between border-border border-t px-5 py-3">
        <span className="font-mono text-[10px] text-text-dim">v{version}</span>
        <span className="font-mono text-[10px] text-text-dim">
          └────────────────┘
        </span>
      </div>
    }
    onClose={onClose}
    open={open}
    subtitle="Unicode wireframe design tool"
    title="┌─ Wiretext ─┐"
  >
    <div className="flex-1 overflow-y-auto">
      <div className="border-border border-b px-5 py-4">
        <p className="text-text-dim text-xs leading-relaxed">
          Figma, but everything is text. What started as a joke turns out to be
          useful. Draw the simplest possible wireframe, and export as pure text
          or markdown — share quick thoughts with Claude Code, or drop a diagram
          into a GitHub issue. An experiment by{" "}
          <a
            className="text-accent underline decoration-accent/30 hover:decoration-accent"
            href="https://danielhowells.com"
            rel="noopener noreferrer"
            target="_blank"
          >
            Howells
          </a>
          .
        </p>
      </div>

      <div className="px-5 py-4">
        <h3 className="mb-3 text-[10px] text-text-dim uppercase tracking-wider">
          Keyboard Shortcuts
        </h3>
        <div className="grid grid-cols-3 gap-x-4 gap-y-1.5">
          {KEYBOARD_SHORTCUTS.map((item) => (
            <div className="flex items-center gap-2" key={item.action}>
              <kbd className="shrink-0 rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-[10px] text-text">
                {item.keys}
              </kbd>
              <span className="text-[11px] text-text-dim">{item.action}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  </ModalDialog>
);
