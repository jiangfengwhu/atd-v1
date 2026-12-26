export const WHEEL_SCROLL_CONTAINER_ATTR = 'data-wheel-scroll-container';
export const WHEEL_SCROLL_CONTAINER_SELECTOR =
  '[data-wheel-scroll-container="true"]';

const OVERLAY_ROLE_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

export interface WheelScrollContainerLike {
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
}

export interface WheelTargetElementLike {
  closest(selector: string): WheelScrollContainerLike | null;
}

export interface WheelMainContainerLike extends WheelScrollContainerLike {
  contains(target: unknown): boolean;
}

export interface WheelEventLike {
  defaultPrevented: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  target: unknown;
  preventDefault(): void;
}

function isWheelTargetElement(value: unknown): value is WheelTargetElementLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'closest' in value &&
    typeof (value as WheelTargetElementLike).closest === 'function'
  );
}

function resolveWheelTargetElement(
  target: unknown,
): WheelTargetElementLike | null {
  if (isWheelTargetElement(target)) {
    return target;
  }
  if (
    typeof target === 'object' &&
    target !== null &&
    'parentElement' in target
  ) {
    const parent = (target as { parentElement?: unknown }).parentElement;
    if (isWheelTargetElement(parent)) {
      return parent;
    }
  }
  return null;
}

/**
 * Forward vertical wheel events from desktop outer margins and sidebars to the
 * center `<main>` scroll container without calling `window.getComputedStyle` or
 * reading layout properties on short-circuited paths.
 *
 * Returns `true` when the wheel event was forwarded to `main`.
 */
export function forwardCommunityWheelEvent(
  event: WheelEventLike,
  main: WheelMainContainerLike | null,
): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey) return false;
  if (event.deltaY === 0) return false;
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return false;
  if (!main) return false;

  const target = resolveWheelTargetElement(event.target);
  if (!target) return false;

  if (main.contains(target)) return false;
  if (target.closest(OVERLAY_ROLE_SELECTOR)) return false;

  let deltaY = event.deltaY;
  if (event.deltaMode === 1) {
    deltaY *= 16;
  } else if (event.deltaMode === 2) {
    deltaY *= main.clientHeight;
  }

  const scrollContainer = target.closest(WHEEL_SCROLL_CONTAINER_SELECTOR);
  if (scrollContainer && scrollContainer !== main) {
    if (scrollContainer.scrollHeight > scrollContainer.clientHeight + 1) {
      const canScrollDown =
        deltaY > 0 &&
        scrollContainer.scrollTop + scrollContainer.clientHeight <
          scrollContainer.scrollHeight - 1;
      const canScrollUp = deltaY < 0 && scrollContainer.scrollTop > 1;
      if (canScrollDown || canScrollUp) {
        return false;
      }
    }
  }

  if (main.scrollHeight <= main.clientHeight + 1) return false;

  const canMainScrollDown =
    deltaY > 0 && main.scrollTop + main.clientHeight < main.scrollHeight - 1;
  const canMainScrollUp = deltaY < 0 && main.scrollTop > 0;
  if (!canMainScrollDown && !canMainScrollUp) return false;

  event.preventDefault();
  main.scrollTop += deltaY;
  return true;
}
