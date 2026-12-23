"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { WireObject } from "@wiretext/engine";
import { useEffect, useRef, useState } from "react";

import { useEditorStore } from "@/store";

const OBJECT_ICONS: Record<WireObject["type"], string> = {
  arrow: "→",
  box: "□",
  component: "▣",
  connector: "┌",
  line: "─",
  text: "T",
};

const getObjectIcon = (obj: WireObject): string => OBJECT_ICONS[obj.type];

const getDefaultLabel = (obj: WireObject): string => {
  switch (obj.type) {
    case "box": {
      return obj.label ?? "Box";
    }
    case "text": {
      return obj.content.slice(0, 15) || "Text";
    }
    case "line": {
      return "Line";
    }
    case "arrow": {
      return "Arrow";
    }
    case "connector": {
      return obj.label ?? "Connector";
    }
    case "component": {
      return obj.label ?? obj.componentType;
    }
    default: {
      return "Object";
    }
  }
};

const getObjectLabel = (obj: WireObject): string =>
  obj.name ?? getDefaultLabel(obj);

export const InlineRenameInput = ({
  ariaLabel,
  className,
  onCancel,
  onChange,
  onSubmit,
  value,
}: {
  ariaLabel: string;
  className: string;
  onCancel: () => void;
  onChange: (value: string) => void;
  onSubmit: () => void;
  value: string;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <input
      aria-label={ariaLabel}
      className={className}
      onBlur={onSubmit}
      onChange={(e) => {
        onChange(e.target.value);
      }}
      onClick={(e) => {
        e.stopPropagation();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          onSubmit();
        }
        if (e.key === "Escape") {
          onCancel();
        }
      }}
      ref={inputRef}
      value={value}
    />
  );
};

export const SortableObjectRow = ({
  disableSortTransition,
  dragId,
  obj,
  isSelected,
  isLocked,
}: {
  disableSortTransition: boolean;
  dragId: string;
  obj: WireObject;
  isSelected: boolean;
  isLocked: boolean;
}) => {
  const selectObject = useEditorStore((s) => s.selectObject);
  const updateObject = useEditorStore((s) => s.updateObject);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    disabled: isLocked,
    id: dragId,
    transition: disableSortTransition ? null : undefined,
  });

  const style = {
    opacity: isDragging ? 0.5 : 1,
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditName(obj.name ?? getDefaultLabel(obj));
    setEditing(true);
  };

  const renameTo = (value?: string) => {
    updateObject(obj.id, { name: value });
  };

  const handleRenameSubmit = () => {
    const trimmed = editName.trim();
    if (trimmed === "" || trimmed === getDefaultLabel(obj)) {
      if (obj.name !== undefined && obj.name !== "") {
        renameTo();
      }
    } else if (trimmed !== obj.name) {
      renameTo(trimmed);
    }
    setEditing(false);
  };

  const label =
    obj.groupId !== undefined && obj.groupId !== ""
      ? `⫘ ${getObjectLabel(obj)}`
      : getObjectLabel(obj);

  return (
    <div
      className={`flex h-6 w-full touch-manipulation items-center gap-1 rounded pr-1 pl-5 text-left text-[11px] compact:h-11 compact:text-xs ${
        isSelected
          ? "bg-accent/20 text-text"
          : "text-text-dim hover:bg-surface-hover hover:text-text"
      }`}
      ref={setNodeRef}
      style={style}
    >
      {!isLocked && (
        <span
          className="cursor-grab text-text-dim/50 hover:text-text-dim compact:flex compact:size-11 compact:touch-none compact:items-center compact:justify-center"
          suppressHydrationWarning
          {...attributes}
          {...listeners}
        >
          ⋮
        </span>
      )}
      {editing ? (
        <>
          <span className="shrink-0 font-mono text-text-dim">
            {getObjectIcon(obj)}
          </span>
          <InlineRenameInput
            ariaLabel="Rename object"
            className="min-w-0 flex-1 rounded border border-accent bg-bg px-1 py-0 text-[11px] text-text outline-none"
            onCancel={() => {
              setEditing(false);
            }}
            onChange={setEditName}
            onSubmit={handleRenameSubmit}
            value={editName}
          />
        </>
      ) : (
        <button
          className="flex min-w-0 flex-1 items-center gap-1 border-none bg-transparent p-0 text-left text-inherit"
          onClick={(e) => {
            e.stopPropagation();
            selectObject(obj.id, e.metaKey || e.ctrlKey || e.shiftKey);
          }}
          onDoubleClick={handleDoubleClick}
          type="button"
        >
          <span className="shrink-0 font-mono text-text-dim">
            {getObjectIcon(obj)}
          </span>
          <span
            className={`min-w-0 flex-1 truncate ${obj.name !== undefined && obj.name !== "" ? "text-text" : ""}`}
          >
            {label}
          </span>
        </button>
      )}
    </div>
  );
};
