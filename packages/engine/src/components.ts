import type { ComponentType, ResizeConstraint, WireObject } from "./types";

export type ComponentCategory = "input" | "layout" | "display";

export interface LabelPaddingRule {
  fallback: number;
  padding: number;
}

/**
 * Authoritative metadata for one component type.
 *
 * Centralises palette defaults, border/resize rules, inline-edit capability,
 * and label-based minimum-width padding so `min-width`, `compose`, `schemas`,
 * and the editor stay in agreement.
 */
export interface ComponentDef {
  borderless: boolean;
  category: ComponentCategory;
  defaultHeight: number;
  defaultWidth: number;
  inlineEditable: boolean;
  labelPadding?: LabelPaddingRule;
  name: string;
  preview: string;
  resize: ResizeConstraint;
  type: ComponentType;
}

export const COMPONENT_BY_TYPE: Record<ComponentType, ComponentDef> = {
  alert: {
    borderless: false,
    category: "display",
    defaultHeight: 5,
    defaultWidth: 40,
    inlineEditable: true,
    labelPadding: { fallback: 5, padding: 6 },
    name: "Alert",
    preview: "⚠ ── ",
    resize: "both",
    type: "alert",
  },
  avatar: {
    borderless: false,
    category: "display",
    defaultHeight: 3,
    defaultWidth: 5,
    inlineEditable: true,
    name: "Avatar",
    preview: "┌DH┐ ",
    resize: "horizontal",
    type: "avatar",
  },
  breadcrumb: {
    borderless: true,
    category: "display",
    defaultHeight: 1,
    defaultWidth: 30,
    inlineEditable: true,
    name: "Breadcrumb",
    preview: "a > b",
    resize: "horizontal",
    type: "breadcrumb",
  },
  browser: {
    borderless: false,
    category: "layout",
    defaultHeight: 20,
    defaultWidth: 40,
    inlineEditable: true,
    labelPadding: { fallback: 12, padding: 12 },
    name: "Browser",
    preview: "◄►⟳ ",
    resize: "both",
    type: "browser",
  },
  button: {
    borderless: false,
    category: "input",
    defaultHeight: 3,
    defaultWidth: 12,
    inlineEditable: true,
    labelPadding: { fallback: 3, padding: 4 },
    name: "Button",
    preview: "[ OK ]",
    resize: "horizontal",
    type: "button",
  },
  card: {
    borderless: false,
    category: "layout",
    defaultHeight: 10,
    defaultWidth: 20,
    inlineEditable: true,
    labelPadding: { fallback: 5, padding: 4 },
    name: "Card",
    preview: "┌───┐",
    resize: "both",
    type: "card",
  },
  checkbox: {
    borderless: true,
    category: "input",
    defaultHeight: 1,
    defaultWidth: 14,
    inlineEditable: true,
    labelPadding: { fallback: 3, padding: 8 },
    name: "Checkbox",
    preview: "[✓] ",
    resize: "horizontal",
    type: "checkbox",
  },
  divider: {
    borderless: true,
    category: "display",
    defaultHeight: 1,
    defaultWidth: 20,
    inlineEditable: true,
    labelPadding: { fallback: 1, padding: 5 },
    name: "Divider",
    preview: "──── ",
    resize: "horizontal",
    type: "divider",
  },
  icon: {
    borderless: true,
    category: "display",
    defaultHeight: 3,
    defaultWidth: 3,
    inlineEditable: true,
    name: "Icon",
    preview: "★    ",
    resize: "none",
    type: "icon",
  },
  image: {
    borderless: false,
    category: "display",
    defaultHeight: 10,
    defaultWidth: 20,
    inlineEditable: true,
    labelPadding: { fallback: 3, padding: 4 },
    name: "Image",
    preview: "░░░░ ",
    resize: "both",
    type: "image",
  },
  input: {
    borderless: false,
    category: "input",
    defaultHeight: 3,
    defaultWidth: 20,
    inlineEditable: true,
    labelPadding: { fallback: 3, padding: 4 },
    name: "Input",
    preview: "[____]",
    resize: "horizontal",
    type: "input",
  },
  list: {
    borderless: true,
    category: "display",
    defaultHeight: 5,
    defaultWidth: 20,
    inlineEditable: true,
    name: "List",
    preview: "• ── ",
    resize: "both",
    type: "list",
  },
  modal: {
    borderless: false,
    category: "layout",
    defaultHeight: 15,
    defaultWidth: 30,
    inlineEditable: true,
    labelPadding: { fallback: 5, padding: 6 },
    name: "Modal",
    preview: "[×] ",
    resize: "both",
    type: "modal",
  },
  navbar: {
    borderless: false,
    category: "display",
    defaultHeight: 3,
    defaultWidth: 40,
    inlineEditable: false,
    name: "Navbar",
    preview: "≡ ── ",
    resize: "horizontal",
    type: "navbar",
  },
  progress: {
    borderless: false,
    category: "display",
    defaultHeight: 3,
    defaultWidth: 20,
    inlineEditable: false,
    name: "Progress",
    preview: "▓░░░ ",
    resize: "horizontal",
    type: "progress",
  },
  radio: {
    borderless: true,
    category: "input",
    defaultHeight: 1,
    defaultWidth: 14,
    inlineEditable: true,
    labelPadding: { fallback: 3, padding: 8 },
    name: "Radio",
    preview: "(●) ",
    resize: "horizontal",
    type: "radio",
  },
  rating: {
    borderless: true,
    category: "display",
    defaultHeight: 1,
    defaultWidth: 5,
    inlineEditable: true,
    name: "Rating",
    preview: "★★★☆☆",
    resize: "horizontal",
    type: "rating",
  },
  select: {
    borderless: false,
    category: "input",
    defaultHeight: 3,
    defaultWidth: 20,
    inlineEditable: true,
    labelPadding: { fallback: 3, padding: 6 },
    name: "Select",
    preview: "[▾  ]",
    resize: "horizontal",
    type: "select",
  },
  skeleton: {
    borderless: true,
    category: "display",
    defaultHeight: 1,
    defaultWidth: 20,
    inlineEditable: false,
    name: "Skeleton",
    preview: "░░░░░",
    resize: "both",
    type: "skeleton",
  },
  stepper: {
    borderless: true,
    category: "display",
    defaultHeight: 1,
    defaultWidth: 30,
    inlineEditable: true,
    name: "Stepper",
    preview: "●─○─○",
    resize: "horizontal",
    type: "stepper",
  },
  table: {
    borderless: false,
    category: "layout",
    defaultHeight: 8,
    defaultWidth: 24,
    inlineEditable: false,
    name: "Table",
    preview: "┌─┬─┐",
    resize: "both",
    type: "table",
  },
  tabs: {
    borderless: false,
    category: "display",
    defaultHeight: 3,
    defaultWidth: 30,
    inlineEditable: false,
    name: "Tabs",
    preview: "┌┐┌┐ ",
    resize: "both",
    type: "tabs",
  },
  toggle: {
    borderless: true,
    category: "input",
    defaultHeight: 1,
    defaultWidth: 14,
    inlineEditable: true,
    labelPadding: { fallback: 5, padding: 6 },
    name: "Toggle",
    preview: "[●━━]",
    resize: "horizontal",
    type: "toggle",
  },
};

const PALETTE_ORDER: ComponentType[] = [
  "button",
  "input",
  "select",
  "checkbox",
  "radio",
  "table",
  "modal",
  "browser",
  "card",
  "navbar",
  "tabs",
  "progress",
  "icon",
  "image",
  "divider",
  "toggle",
  "alert",
  "breadcrumb",
  "avatar",
  "list",
  "stepper",
  "rating",
  "skeleton",
];

export const COMPONENT_DEFS: ComponentDef[] = PALETTE_ORDER.map(
  (type) => COMPONENT_BY_TYPE[type]
);

export const COMPONENT_CATEGORIES: ComponentCategory[] = [
  "input",
  "layout",
  "display",
];

/** Determine what resize axes are allowed for an object. */
export const getResizeConstraint = (obj: WireObject): ResizeConstraint => {
  if (obj.type === "connector") {
    return "none";
  }
  if (obj.type !== "component") {
    return "both";
  }
  return COMPONENT_BY_TYPE[obj.componentType].resize;
};
