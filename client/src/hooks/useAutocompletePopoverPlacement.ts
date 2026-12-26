import * as React from 'react';

export type AutocompletePopoverPlacement = 'bottom' | 'top';

export interface UseAutocompletePopoverPlacementOptions<T> {
  anchorRef: React.RefObject<HTMLElement | null>;
  isOpen: boolean;
  candidates: T[];
  activeIndex: number;
  idPrefix?: string;
  listboxSuffix: string;
  getCandidateKey: (candidate: T) => string;
}

export interface UseAutocompletePopoverPlacementResult {
  popoverRef: React.MutableRefObject<HTMLDivElement | null>;
  placement: AutocompletePopoverPlacement;
  listboxId: string;
  getOptionId: (key: string) => string;
  activeDescendantId: string | undefined;
}

export function useAutocompletePopoverPlacement<T>({
  anchorRef,
  isOpen,
  candidates,
  activeIndex,
  idPrefix,
  listboxSuffix,
  getCandidateKey,
}: UseAutocompletePopoverPlacementOptions<T>): UseAutocompletePopoverPlacementResult {
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const placementRafRef = React.useRef<number | null>(null);
  const generatedId = React.useId();
  const listboxId = `${idPrefix ?? generatedId}-${listboxSuffix}`;
  const [placement, setPlacement] =
    React.useState<AutocompletePopoverPlacement>('bottom');

  const updatePopoverPlacement = React.useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedHeight = Math.max(
      popoverRef.current?.offsetHeight ?? 0,
      240,
    );
    const gap = 12;
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const nextPlacement: AutocompletePopoverPlacement =
      spaceBelow < estimatedHeight + gap && spaceAbove > spaceBelow
        ? 'top'
        : 'bottom';
    setPlacement((prev) => (prev === nextPlacement ? prev : nextPlacement));
  }, [anchorRef]);

  React.useLayoutEffect(() => {
    if (!isOpen) {
      setPlacement('bottom');
      return;
    }
    void candidates.length;
    updatePopoverPlacement();
  }, [isOpen, candidates.length, updatePopoverPlacement]);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleViewportChange = () => {
      if (placementRafRef.current !== null) return;
      placementRafRef.current = window.requestAnimationFrame(() => {
        placementRafRef.current = null;
        updatePopoverPlacement();
      });
    };

    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      if (placementRafRef.current !== null) {
        window.cancelAnimationFrame(placementRafRef.current);
        placementRafRef.current = null;
      }
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isOpen, updatePopoverPlacement]);

  const getOptionId = React.useCallback(
    (key: string) => `${listboxId}-option-${encodeURIComponent(key)}`,
    [listboxId],
  );

  const activeCandidate =
    isOpen && candidates.length > 0
      ? (candidates[activeIndex] ?? candidates[0])
      : null;
  const activeDescendantId = activeCandidate
    ? getOptionId(getCandidateKey(activeCandidate))
    : undefined;

  return {
    popoverRef,
    placement,
    listboxId,
    getOptionId,
    activeDescendantId,
  };
}
