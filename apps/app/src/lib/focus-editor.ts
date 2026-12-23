/** Whether the main pointer is a finger. */
export const isTouchFirst = (): boolean =>
  window.matchMedia("(pointer: coarse)").matches;

/**
 * Focus an in-canvas editor that has just appeared.
 *
 * With a mouse this waits a frame, because the browser's own mousedown moves
 * focus after our handlers run. By touch it must happen straight away: iOS only
 * opens the keyboard for focus given during the tap itself.
 */
export const focusEditor = (focus: () => void): void => {
  if (isTouchFirst()) {
    focus();
  } else {
    requestAnimationFrame(focus);
  }
};
