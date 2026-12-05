/** Freezes page scrolling while a block is being dragged so the page cannot jump. */
export function lockPageScroll(locked: boolean): void {
  if (typeof document === 'undefined') return;
  document.body.style.pointerEvents = locked ? 'none' : '';
}

/** Disables native gestures that fight with custom pointer drags. */
export function blockNativeDrag(event: { preventDefault: () => void }): void {
  event.preventDefault();
}
