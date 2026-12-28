/**
 * F-15 — pure ARIA-tabs keyboard movement.
 *
 * A horizontal tablist moves with the arrow keys of the writing direction: in
 * RTL the next tab sits to the LEFT, so ArrowLeft advances and ArrowRight goes
 * back. Home/End jump to the first/last tab and movement wraps around. Returning
 * `null` means the key is not a tab key and the browser keeps its default.
 */
export function nextRovingTabIndex(
  key: string,
  currentIndex: number,
  count: number,
  rtl: boolean,
): number | null {
  if (count <= 0) {
    return null;
  }
  if (key === 'Home') {
    return 0;
  }
  if (key === 'End') {
    return count - 1;
  }
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') {
    return null;
  }
  if (count === 1) {
    return 0;
  }
  const forward = rtl ? key === 'ArrowLeft' : key === 'ArrowRight';
  const delta = forward ? 1 : -1;
  return (currentIndex + delta + count) % count;
}
