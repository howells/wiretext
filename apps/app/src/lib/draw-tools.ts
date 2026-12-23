import type { ToolType } from "@wiretext/engine";

export const DRAW_TOOLS: {
  type: ToolType;
  label: string;
  shortcut: string;
  preview: string;
}[] = [
  { label: "Box", preview: "┌─┐", shortcut: "B", type: "box" },
  { label: "Text", preview: "Aa", shortcut: "T", type: "text" },
  { label: "Line", preview: "───", shortcut: "L", type: "line" },
  { label: "Arrow", preview: "──▸", shortcut: "A", type: "arrow" },
  { label: "Connector", preview: "┌─▸", shortcut: "C", type: "connector" },
];
