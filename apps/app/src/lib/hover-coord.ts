import type { GridPoint } from "@wiretext/engine";
import { useSyncExternalStore } from "react";

let current: GridPoint = { col: 0, row: 0 };
const listeners = new Set<() => void>();

export const setHoverCoord = (col: number, row: number): void => {
  if (current.col === col && current.row === row) {
    return;
  }
  current = { col, row };
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = (): GridPoint => current;

export const useHoverCoord = (): GridPoint =>
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
