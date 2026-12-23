"use client";

import { fillDefaults } from "@wiretext/engine";
import { useEffect, useState } from "react";

import { ModalDialog } from "@/components/editor/modal-dialog";
import type { ShowcaseLayout } from "@/data/showcase-layouts";
import { useEditorStore } from "@/store";

interface ExamplesDialogProps {
  onClose: () => void;
  onLoad: () => void;
  open: boolean;
}

export const ExamplesDialog = ({
  open,
  onClose,
  onLoad,
}: ExamplesDialogProps) => {
  const [layouts, setLayouts] = useState<ShowcaseLayout[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (open && layouts === null) {
      const load = async () => {
        // oxlint-disable-next-line howells/no-runtime-dynamic-imports -- intentionally lazy-loads 68 KB of showcase layouts only when the Examples dialog opens
        const mod = await import("@/data/showcase-layouts");
        if (!cancelled) {
          setLayouts(mod.SHOWCASE_LAYOUTS);
        }
      };
      void load();
    }
    return () => {
      cancelled = true;
    };
  }, [layouts, open]);

  const handleLoadLayout = (layout: ShowcaseLayout) => {
    const { objects: filled, layer } = fillDefaults(layout.objects);
    useEditorStore.getState().loadDocument(filled, [layer], false);
    onLoad();
    onClose();
  };

  return (
    <ModalDialog
      ariaLabel="Examples"
      onClose={onClose}
      open={open}
      subtitle="Load a layout into the editor"
      title="Examples"
    >
      <div className="min-h-0 overflow-y-auto">
        {layouts === null ? (
          <p className="px-5 py-4 text-text-dim text-xs">Loading examples…</p>
        ) : (
          layouts.map((layout) => (
            <button
              className="block w-full border-border border-b px-5 py-3 text-left transition-colors last:border-b-0 hover:bg-surface-hover"
              key={layout.name}
              onClick={() => {
                handleLoadLayout(layout);
              }}
              type="button"
            >
              <span className="text-sm text-text">{layout.name}</span>
              <span className="mt-0.5 block text-[11px] text-text-dim leading-snug">
                {layout.description}
              </span>
            </button>
          ))
        )}
      </div>
    </ModalDialog>
  );
};
