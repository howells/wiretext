"use client";

import type { CharMetrics, DecodedDocument, ObjectId } from "@wiretext/engine";
import {
  decodeDocument,
  encodeDocument,
  getConnectorBounds,
  getObjectBounds,
} from "@wiretext/engine";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { trackDocumentLoaded, trackShare } from "@/lib/analytics";
import { copyToClipboard } from "@/lib/clipboard";
import { getCompactPanelClass } from "@/lib/compact-panel";
import type { CompactPanel } from "@/lib/compact-panel";
import { fitViewport, getTextEditViewport } from "@/lib/coordinates";
import { isTouchFirst } from "@/lib/focus-editor";
import { getShareUrl } from "@/lib/sharing";
import { useCanvasEvents } from "@/lib/use-canvas-events";
import { useCharMetrics } from "@/lib/use-char-metrics";
import { useKeyboard } from "@/lib/use-keyboard";
import { useTheme } from "@/lib/use-theme";
import { useEditorStore } from "@/store";

import { AboutDialog } from "./about-dialog";
import { Canvas } from "./canvas";
import {
  CompactCanvasControls,
  CompactHeader,
  CompactMenu,
  CompactToolbar,
} from "./compact-chrome";
import { PanelHeader } from "./compact-panel";
import { ContextMenu } from "./context-menu";
import { ExamplesDialog } from "./examples-dialog";
import { ExportDialog } from "./export-dialog";
import { LabelEditorOverlay } from "./label-editor-overlay";
import { McpDialog } from "./mcp-dialog";
import { PropertiesPanel } from "./properties-panel";
import { StatusBar } from "./status-bar";
import { TextEditorOverlay } from "./text-editor-overlay";
import { Toolbar } from "./toolbar";

interface EditorShellProps {
  initialDocument?: DecodedDocument | null;
}

const isShareResponse = (
  value: unknown
): value is { id: string; url: string } => {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  if (!("id" in value) || !("url" in value)) {
    return false;
  }
  return typeof value.id === "string" && typeof value.url === "string";
};

// Load document: from prop (short URL) or hash (hash URL)
const loadInitialDocument = (
  initialDocument: DecodedDocument | null
): "hash" | "none" | "short" => {
  const store = useEditorStore.getState();

  if (initialDocument) {
    store.loadDocument(initialDocument.objects, initialDocument.layers);
    return "short";
  }

  const hash = window.location.hash.slice(1);
  if (!hash) {
    return "none";
  }
  const decoded = decodeDocument(hash);
  if (decoded && decoded.objects.length > 0) {
    store.loadDocument(decoded.objects, decoded.layers);
    return "hash";
  }
  return "none";
};

const fitToLoadedContent = (
  canvasArea: HTMLDivElement,
  metrics: CharMetrics
): void => {
  const { objects: loadedObjects } = useEditorStore.getState();
  if (loadedObjects.length === 0) {
    return;
  }
  const rect = canvasArea.getBoundingClientRect();
  const viewport = fitViewport(loadedObjects, rect.width, rect.height, metrics);
  useEditorStore.setState({ viewport });
};

/** On touch screens, bring the text being edited up to a readable size. */
const zoomToEditedText = (
  editingId: ObjectId,
  canvasArea: HTMLDivElement,
  metrics: CharMetrics
): void => {
  const { objects, viewport } = useEditorStore.getState();
  const obj = objects.find((o) => o.id === editingId);
  if (!(obj && isTouchFirst())) {
    return;
  }
  const bounds =
    obj.type === "connector"
      ? getConnectorBounds(obj, objects)
      : getObjectBounds(obj);
  const { height, width } = canvasArea.getBoundingClientRect();
  useEditorStore.setState({
    viewport: getTextEditViewport(
      {
        col: bounds.col + bounds.width / 2,
        row: bounds.row + bounds.height / 2,
      },
      viewport.zoom,
      width,
      height,
      metrics
    ),
  });
};

/**
 * Subscribes rather than using an effect so the zoom lands in the same render
 * as the editor: iOS zooms the whole page if small text takes focus even once.
 */
const useTouchTextEditViewport = (
  canvasAreaRef: React.RefObject<HTMLDivElement | null>,
  metrics: CharMetrics | null
): void => {
  useEffect(
    () =>
      useEditorStore.subscribe((state, previous) => {
        const editingId = state.editingTextId ?? state.editingLabelId;
        const previousId = previous.editingTextId ?? previous.editingLabelId;
        if (
          editingId !== null &&
          editingId !== previousId &&
          metrics &&
          canvasAreaRef.current
        ) {
          zoomToEditedText(editingId, canvasAreaRef.current, metrics);
        }
      }),
    [canvasAreaRef, metrics]
  );
};

// Clear short URL from browser bar when document content changes
const subscribeShortUrlReset = (shortUrlActive: {
  current: boolean;
}): (() => void) => {
  let prevObjects = useEditorStore.getState().objects;
  let prevLayers = useEditorStore.getState().layers;

  return useEditorStore.subscribe((state) => {
    if (!shortUrlActive.current) {
      prevObjects = state.objects;
      prevLayers = state.layers;
      return;
    }
    if (state.objects !== prevObjects || state.layers !== prevLayers) {
      shortUrlActive.current = false;
      window.history.replaceState(null, "", "/");
    }
    prevObjects = state.objects;
    prevLayers = state.layers;
  });
};

const shareDocument = async (
  markShortUrl: () => void,
  showCopied: () => void
): Promise<void> => {
  const state = useEditorStore.getState();
  const encoded = encodeDocument(state.objects, state.layers);

  // Try short URL first
  try {
    const res = await fetch("/api/share", {
      body: JSON.stringify({ data: encoded }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    if (res.ok) {
      const payload: unknown = await res.json();
      if (isShareResponse(payload)) {
        const { id, url } = payload;
        await copyToClipboard(url);
        window.history.replaceState(null, "", `/w/${id}`);
        markShortUrl();
        showCopied();
        trackShare();
        return;
      }
    }
  } catch {
    // Fall through to hash URL
  }

  // Fallback: hash URL
  const url = getShareUrl(state.objects, state.layers);
  const ok = await copyToClipboard(url);
  if (ok) {
    window.history.replaceState(null, "", url);
    showCopied();
    trackShare();
  }
};

const EmptyStatePrompt = () => (
  <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
    <p className="text-sm text-text-dim opacity-60">
      <span className="compact:hidden">
        Press <kbd className="text-accent">B</kbd> to draw a box, or{" "}
        <kbd className="text-accent">T</kbd> to add text
      </span>
      <span className="hidden compact:inline">
        Choose <span className="text-accent">Box</span> or{" "}
        <span className="text-accent">Text</span> below, then draw here
      </span>
    </p>
  </div>
);

interface ActionButtonsProps {
  onShare: () => Promise<void>;
  resolvedTheme: "dark" | "light";
  setExamplesOpen: (open: boolean) => void;
  setExportOpen: (open: boolean) => void;
  setMcpOpen: (open: boolean) => void;
  setTheme: (theme: "dark" | "light") => void;
  shareMsg: string;
}

const ActionButtons = ({
  onShare,
  resolvedTheme,
  setExamplesOpen,
  setExportOpen,
  setMcpOpen,
  setTheme,
  shareMsg,
}: ActionButtonsProps) => (
  <div className="absolute top-3 right-3 flex gap-2 compact:hidden">
    <button
      className="rounded border border-border bg-surface px-3 py-1.5 text-text-dim text-xs transition-colors hover:bg-surface-hover hover:text-text"
      onClick={() => {
        setExamplesOpen(true);
      }}
      type="button"
    >
      Examples
    </button>
    <button
      className="rounded border border-border bg-surface px-3 py-1.5 text-text-dim text-xs transition-colors hover:bg-surface-hover hover:text-text"
      onClick={() => {
        setMcpOpen(true);
      }}
      type="button"
    >
      MCP
    </button>
    <button
      className="rounded border border-border bg-surface px-3 py-1.5 text-text-dim text-xs transition-colors hover:bg-surface-hover hover:text-text"
      onClick={() => {
        useEditorStore.getState().clearAll();
      }}
      type="button"
    >
      Clear All
    </button>
    <button
      className="rounded border border-border bg-surface px-3 py-1.5 text-text-dim text-xs transition-colors hover:bg-surface-hover hover:text-text"
      onClick={() => {
        setExportOpen(true);
      }}
      type="button"
    >
      Export
    </button>
    <button
      className="rounded border border-border bg-surface px-3 py-1.5 text-text-dim text-xs transition-colors hover:bg-surface-hover hover:text-text"
      onClick={() => {
        void onShare();
      }}
      type="button"
    >
      {shareMsg || "Share"}
    </button>
    <button
      aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
      className="rounded border border-border bg-surface px-3 py-1.5 text-text-dim text-xs transition-colors hover:bg-surface-hover hover:text-text"
      onClick={() => {
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
      }}
      type="button"
    >
      {resolvedTheme === "dark" ? "☾" : "☀"}
    </button>
  </div>
);

const InspectorSidebar = ({
  compactOpen,
  onCloseCompact,
}: {
  compactOpen: boolean;
  onCloseCompact: () => void;
}) => (
  <div
    className={`flex w-52 flex-col border-border border-l bg-surface ${getCompactPanelClass(compactOpen, "right")}`}
  >
    <PanelHeader onClose={onCloseCompact} title="Inspector" />
    <div className="flex items-center border-border border-b px-3 py-2 compact:hidden">
      <span className="text-[10px] text-text-dim uppercase tracking-wider">
        Inspector
      </span>
    </div>
    <div className="flex-1 overflow-auto p-3">
      <PropertiesPanel />
    </div>
  </div>
);

export const EditorShell = ({ initialDocument }: EditorShellProps) => {
  const { cursor, onCancel, onMouseDown, onMouseMove, onMouseUp } =
    useCanvasEvents();
  const objects = useEditorStore((s) => s.objects);
  const metrics = useCharMetrics();
  const [exportOpen, setExportOpen] = useState(false);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [compactPanel, setCompactPanel] = useState<CompactPanel | null>(null);
  const [shareMsg, setShareMsg] = useState("");
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const toggleExport = () => {
    setExportOpen((v) => !v);
  };
  useKeyboard(toggleExport);

  // Tracks whether the browser bar currently shows a short URL (/w/...)
  const shortUrlActive = useRef(false);
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const documentLoaded = useRef(false);
  useTouchTextEditViewport(canvasAreaRef, metrics);

  useLayoutEffect(() => {
    const mode = loadInitialDocument(initialDocument ?? null);
    if (mode === "none") {
      return;
    }
    if (mode === "short") {
      shortUrlActive.current = true;
    }
    documentLoaded.current = true;
    trackDocumentLoaded();
  }, [initialDocument]);

  const fitToContent = () => {
    if (metrics && canvasAreaRef.current) {
      fitToLoadedContent(canvasAreaRef.current, metrics);
    }
  };

  // Fit viewport to content after loading a document (once metrics are ready)
  useEffect(() => {
    if (!(documentLoaded.current && metrics && canvasAreaRef.current)) {
      return;
    }
    documentLoaded.current = false;
    fitToLoadedContent(canvasAreaRef.current, metrics);
  }, [metrics]);

  useEffect(() => subscribeShortUrlReset(shortUrlActive), []);

  useEffect(
    () => () => {
      if (shareTimerRef.current !== null) {
        clearTimeout(shareTimerRef.current);
      }
    },
    []
  );

  const showCopiedMessage = () => {
    setShareMsg("URL copied!");
    if (shareTimerRef.current !== null) {
      clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = setTimeout(() => {
      setShareMsg("");
      shareTimerRef.current = null;
    }, 2000);
  };

  const handleShare = async () => {
    await shareDocument(() => {
      shortUrlActive.current = true;
    }, showCopiedMessage);
  };

  const openAbout = () => {
    setAboutOpen(true);
  };
  const closeCompactPanel = () => {
    setCompactPanel(null);
  };

  const menuActions = [
    {
      label: "Examples",
      onSelect: () => {
        setExamplesOpen(true);
      },
    },
    {
      label: "Export",
      onSelect: () => {
        setExportOpen(true);
      },
    },
    {
      label: "MCP",
      onSelect: () => {
        setMcpOpen(true);
      },
    },
    {
      label: resolvedTheme === "dark" ? "Light mode" : "Dark mode",
      onSelect: () => {
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
      },
    },
    {
      label: "Clear All",
      onSelect: () => {
        useEditorStore.getState().clearAll();
      },
    },
  ];

  return (
    <div className="fixed inset-0 flex flex-col bg-bg">
      <h1 className="sr-only">
        Wiretext: Unicode wireframe design tool — draw with text
      </h1>
      <CompactHeader
        onOpenAbout={openAbout}
        onOpenMenu={() => {
          setMenuOpen(true);
        }}
        onShare={() => {
          void handleShare();
        }}
        shareMsg={shareMsg}
      />
      <div className="relative flex flex-1 overflow-hidden">
        <Toolbar
          compactPanel={compactPanel}
          onCloseCompactPanel={closeCompactPanel}
          onOpenAbout={openAbout}
        />

        <div className="relative flex-1" ref={canvasAreaRef} style={{ cursor }}>
          <Canvas
            metrics={metrics}
            onCancel={onCancel}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
          />
          {metrics && <TextEditorOverlay metrics={metrics} />}
          {metrics && <LabelEditorOverlay metrics={metrics} />}

          {/* Empty state prompt */}
          {objects.length === 0 && <EmptyStatePrompt />}

          {/* Top-right action buttons */}
          <ActionButtons
            onShare={handleShare}
            resolvedTheme={resolvedTheme}
            setExamplesOpen={setExamplesOpen}
            setExportOpen={setExportOpen}
            setMcpOpen={setMcpOpen}
            setTheme={setTheme}
            shareMsg={shareMsg}
          />
          <CompactCanvasControls
            onFit={fitToContent}
            onInspect={() => {
              setCompactPanel("inspector");
            }}
          />
        </div>

        {/* Inspector sidebar */}
        <InspectorSidebar
          compactOpen={compactPanel === "inspector"}
          onCloseCompact={closeCompactPanel}
        />
      </div>

      <CompactToolbar panel={compactPanel} setPanel={setCompactPanel} />

      <StatusBar
        onOpenMcp={() => {
          setMcpOpen(true);
        }}
      />
      <ExportDialog
        onClose={() => {
          setExportOpen(false);
        }}
        open={exportOpen}
      />
      <ExamplesDialog
        onClose={() => {
          setExamplesOpen(false);
        }}
        onLoad={fitToContent}
        open={examplesOpen}
      />
      <McpDialog
        onClose={() => {
          setMcpOpen(false);
        }}
        open={mcpOpen}
      />
      <AboutDialog
        onClose={() => {
          setAboutOpen(false);
        }}
        open={aboutOpen}
      />
      <CompactMenu
        actions={menuActions}
        onClose={() => {
          setMenuOpen(false);
        }}
        open={menuOpen}
      />
      <ContextMenu />
    </div>
  );
};
