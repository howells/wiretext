import {
  compose,
  computeRenderGridSize,
  fillDefaults,
  gridToString,
} from "@wiretext/engine";
import type { ComponentObject, GridSize, WireObject } from "@wiretext/engine";
import { describe, expect, it } from "vitest";

import { SHOWCASE_LAYOUTS } from "./showcase-layouts";

/** Every string an object is meant to show, one entry per rendered line. */
const getLines = (obj: WireObject): string[] => {
  switch (obj.type) {
    case "text": {
      return obj.content.split("\n");
    }
    case "box": {
      return (obj.label ?? "").split("\n");
    }
    case "component": {
      return [
        ...(obj.body ?? "").split("\n"),
        ...(obj.items ?? []),
        ...(obj.navItems ?? []),
        ...(obj.tabs ?? []),
        ...(obj.columns ?? []),
        ...(obj.rows ?? []).flat(),
        // Progress bars and avatars don't print their label as written
        ...(obj.componentType === "progress" || obj.componentType === "avatar"
          ? []
          : [obj.label ?? ""]),
      ];
    }
    case "arrow":
    case "connector":
    case "line": {
      return [];
    }
    default: {
      return obj satisfies never;
    }
  }
};

const isModal = (obj: WireObject): obj is ComponentObject =>
  obj.type === "component" && obj.componentType === "modal";

const contains = (
  { height, position, width }: ComponentObject,
  col: number,
  row: number
): boolean =>
  col >= position.col &&
  col < position.col + width &&
  row >= position.row &&
  row < position.row + height;

/** Cells of `obj` that something later drew over, ignoring modals. */
const getDamage = (
  obj: WireObject,
  above: WireObject[],
  size: GridSize,
  grid: string[][]
): string[] => {
  const modals = above.filter(isModal);
  const damage: string[] = [];
  for (const [row, cells] of compose([obj], size).entries()) {
    for (const [col, char] of cells.entries()) {
      const intact = char === " " || grid[row]?.[col] === char;
      if (!(intact || modals.some((modal) => contains(modal, col, row)))) {
        damage.push(`${obj.type} "${char}" at ${col},${row}`);
      }
    }
  }
  return damage;
};

describe.each(SHOWCASE_LAYOUTS)("example: $name", (layout) => {
  const { objects, layer } = fillDefaults(layout.objects);
  const size = computeRenderGridSize(objects);

  it("shows all of its text", () => {
    const missing = objects.flatMap((obj) => {
      const own = gridToString(compose([obj], size));
      return getLines(obj).filter((line) => !own.includes(line));
    });
    expect(missing).toEqual([]);
  });

  it("has nothing drawn over anything else, except by a modal", () => {
    const grid = compose(objects, size, [layer]);
    const damage = objects.flatMap((obj, index) =>
      getDamage(obj, objects.slice(index + 1), size, grid)
    );
    expect(damage).toEqual([]);
  });
});
