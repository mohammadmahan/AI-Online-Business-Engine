'use client';

import { useCallback, useRef } from 'react';

import { focusOpenerOnClose } from '@/lib/focus-return';

/**
 * D-198 Milestone 3 (E-03) — focus return for an admin dialog whose opener is
 * NOT a Radix `Dialog.Trigger`.
 *
 * The order workspace opens its status and tracking dialogs from buttons inside
 * table rows, and Radix can only restore focus to a real trigger. Without one it
 * drops focus on `<body>` on close, so a keyboard user loses their place in a
 * long order list. The hook remembers the active element when the dialog opens
 * and hands it back through Radix's own `onCloseAutoFocus`; the decision itself
 * lives in `lib/focus-return` and is unit tested there.
 */
export interface OpenerFocusHandlers {
  onOpenAutoFocus: () => void;
  onCloseAutoFocus: (event: Event) => void;
}

export function useOpenerFocusReturn(): OpenerFocusHandlers {
  const opener = useRef<HTMLElement | null>(null);

  const onOpenAutoFocus = useCallback(() => {
    // Runs BEFORE Radix moves focus into the dialog, so the active element is
    // still the control the merchant used.
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement ? active : null;
  }, []);

  const onCloseAutoFocus = useCallback((event: Event) => {
    const target = opener.current;
    opener.current = null;
    focusOpenerOnClose(event, target);
  }, []);

  return { onOpenAutoFocus, onCloseAutoFocus };
}
