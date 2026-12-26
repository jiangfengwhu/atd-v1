import * as React from 'react';

const OPEN_OVERLAY_SELECTOR =
  '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], [role="menu"]';

const INTERACTIVE_ENTER_SELECTOR =
  'a, button, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tagName = target.tagName;
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true;
  }
  return Boolean(
    target.closest('[contenteditable="true"], [contenteditable=""]'),
  );
}

function hasOpenOverlay(): boolean {
  return Boolean(document.querySelector(OPEN_OVERLAY_SELECTOR));
}

function isInteractiveEnterTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(target.closest(INTERACTIVE_ENTER_SELECTOR));
}

export interface UseGlobalKeyboardShortcutsOptions {
  enabled?: boolean;
  isFeedActive: boolean;
  isPostDetailActive: boolean;
  hasFocusedPost: boolean;
  onNavigateNext: () => void;
  onNavigatePrev: () => void;
  onOpenFocusedPost: () => void;
  onToggleLikeFocusedPost: () => void;
  onReplyFocusedPost: () => void;
  onFocusDetailReply: () => void;
  onOpenCompose: () => void;
  onFocusSearch: () => void;
  onToggleShortcutsHelp: () => void;
}

export function useGlobalKeyboardShortcuts(
  options: UseGlobalKeyboardShortcutsOptions,
): void {
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const current = optionsRef.current;
      if (current.enabled === false) {
        return;
      }

      if (e.defaultPrevented) {
        return;
      }

      if (e.isComposing || e.keyCode === 229) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (
        isEditableElement(e.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }

      if (hasOpenOverlay()) {
        return;
      }

      const isHelpKey = e.key === '?' || (e.key === '/' && e.shiftKey);
      if (isHelpKey) {
        e.preventDefault();
        current.onToggleShortcutsHelp();
        return;
      }

      if (e.shiftKey) {
        return;
      }

      if (e.key === 'n') {
        e.preventDefault();
        current.onOpenCompose();
        return;
      }

      if (e.key === '/') {
        e.preventDefault();
        current.onFocusSearch();
        return;
      }

      if (current.isPostDetailActive && e.key === 'r') {
        e.preventDefault();
        current.onFocusDetailReply();
        return;
      }

      if (!current.isFeedActive) {
        return;
      }

      if (e.key === 'j') {
        e.preventDefault();
        current.onNavigateNext();
        return;
      }

      if (e.key === 'k') {
        e.preventDefault();
        current.onNavigatePrev();
        return;
      }

      if (!current.hasFocusedPost) {
        return;
      }

      if (e.key === 'Enter') {
        if (isInteractiveEnterTarget(e.target)) {
          return;
        }
        e.preventDefault();
        current.onOpenFocusedPost();
        return;
      }

      if (e.key === 'l') {
        e.preventDefault();
        current.onToggleLikeFocusedPost();
        return;
      }

      if (e.key === 'r') {
        e.preventDefault();
        current.onReplyFocusedPost();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);
}
