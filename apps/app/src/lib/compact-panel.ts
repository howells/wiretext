/** The panels a phone or tablet opens over the canvas, one at a time. */
export type CompactPanel = "components" | "inspector" | "layers";

/**
 * Turns a desktop sidebar into a panel over the canvas on small screens: a sheet
 * along the bottom on phones, docked to one side where there is room.
 */
export const getCompactPanelClass = (
  open: boolean,
  side: "left" | "right"
): string =>
  `touch-targets compact:absolute compact:inset-x-0 compact:bottom-0 compact:z-40 compact:max-h-1/2 compact:w-auto compact:border-x-0 compact:border-t compact:sm:top-0 compact:sm:max-h-none compact:sm:w-80 compact:sm:border-t-0 ${
    side === "left"
      ? "compact:sm:right-auto compact:sm:border-r"
      : "compact:sm:left-auto compact:sm:border-l"
  } ${open ? "compact:flex" : "compact:hidden"}`;
