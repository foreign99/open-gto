const TEXT_INPUT = /^(text|search|number|date|email|tel|url|password)$/;

/** True when the key was typed into a field that takes text, so shortcuts must stay out of the way. */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable) return true;
  return target instanceof HTMLInputElement && TEXT_INPUT.test(target.type);
}
