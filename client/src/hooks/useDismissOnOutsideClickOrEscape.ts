import * as React from 'react';

interface UseDismissOnOutsideClickOrEscapeOptions {
  open: boolean;
  onClose: () => void;
  containerRef: React.RefObject<HTMLElement | null>;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function useDismissOnOutsideClickOrEscape({
  open,
  onClose,
  containerRef,
  triggerRef,
}: UseDismissOnOutsideClickOrEscapeOptions) {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;

    let focusRafId: number | null = null;

    const handlePointerDown = (e: MouseEvent) => {
      const container = containerRef.current;
      if (
        !container ||
        !(e.target instanceof Node) ||
        container.contains(e.target) ||
        triggerRef?.current?.contains(e.target)
      ) {
        return;
      }

      onCloseRef.current();
      if (triggerRef) {
        const isInteractiveTarget =
          e.target instanceof Element &&
          Boolean(
            e.target.closest(
              'a, button, input, textarea, select, [tabindex], [role="button"]',
            ),
          );
        if (!isInteractiveTarget) {
          focusRafId = window.requestAnimationFrame(() => {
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
        triggerRef?.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleDocumentKeyDown, true);
    return () => {
      if (focusRafId !== null) {
        window.cancelAnimationFrame(focusRafId);
      }
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleDocumentKeyDown, true);
    };
  }, [open, containerRef, triggerRef]);
}
