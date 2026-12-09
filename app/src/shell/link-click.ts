/** The parts of a click that say where the browser will open a link. */
export interface ClickKeys {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/**
 * True when a click on a link opens it in this tab: the main button with no modifier key. A
 * Ctrl, Cmd or Shift click or a middle click opens a new tab or window, and Alt saves the link,
 * so work that belongs to leaving this tab (saving a drill pause or a return ticket) must not run.
 */
export function opensInThisTab(click: ClickKeys): boolean {
  return click.button === 0 && !click.ctrlKey && !click.metaKey && !click.shiftKey && !click.altKey;
}
