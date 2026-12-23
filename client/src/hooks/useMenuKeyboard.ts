import * as React from 'react';

interface UseMenuKeyboardOptions {
  open: boolean;
  onClose: () => void;
  containerRef: React.RefObject<HTMLElement | null>;
  menuRef: React.RefObject<HTMLElement | null>;
  triggerRef: React.RefObject<HTMLElement | null>;
}

const MENU_ITEM_SELECTOR = [
  '[role="menuitem"]',
  '[role="menuitemradio"]',
  '[role="menuitemcheckbox"]',
]
  .map((role) => `${role}:not([disabled]):not([aria-disabled="true"])`)
  .join(', ');

function getEnabledMenuItems(menuEl: HTMLElement | null): HTMLElement[] {
  if (!menuEl) return [];
  return Array.from(menuEl.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR));
}

export function useMenuKeyboard({
  open,
  onClose,
  containerRef,
  menuRef,
  triggerRef,
}: UseMenuKeyboardOptions) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;

    const rafId = window.requestAnimationFrame(() => {
      const items = getEnabledMenuItems(menuRef.current);
      const checkedRadioItem = items.find(
        (item) =>
          item.getAttribute('role') === 'menuitemradio' &&
          item.getAttribute('aria-checked') === 'true',
      );
      (checkedRadioItem ?? items[0])?.focus();
    });

    const handlePointerDown = (e: MouseEvent) => {
      const container = containerRef.current;
      if (
        container &&
        e.target instanceof Node &&
        !container.contains(e.target)
      ) {
        onCloseRef.current();
        const isInteractiveTarget =
          e.target instanceof Element &&
          Boolean(
            e.target.closest(
              'a, button, input, textarea, select, [tabindex], [role="button"]',
            ),
          );
        if (!isInteractiveTarget) {
          window.requestAnimationFrame(() => {
            triggerRef.current?.focus();
          });
        }
      }
    };

    const handleDocumentKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleDocumentKeyDown, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleDocumentKeyDown, true);
    };
  }, [open, containerRef, menuRef, triggerRef]);

  const handleMenuKeyDown = React.useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      e.stopPropagation();

      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        triggerRef.current?.focus();
        return;
      }

      if (e.key === 'Tab') {
        onCloseRef.current();
        return;
      }

      const items = getEnabledMenuItems(menuRef.current);
      if (items.length === 0) return;

      const currentIndex = items.indexOf(document.activeElement as HTMLElement);

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex =
          currentIndex >= 0 ? (currentIndex + 1) % items.length : 0;
        items[nextIndex]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex =
          currentIndex >= 0
            ? (currentIndex - 1 + items.length) % items.length
            : items.length - 1;
        items[prevIndex]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    },
    [menuRef, triggerRef],
  );

  return { handleMenuKeyDown };
}
