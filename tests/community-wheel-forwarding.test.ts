import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  forwardCommunityWheelEvent,
  WHEEL_SCROLL_CONTAINER_SELECTOR,
  type WheelEventLike,
  type WheelMainContainerLike,
  type WheelScrollContainerLike,
  type WheelTargetElementLike,
} from '../client/src/lib/communityWheelForwarding';

interface MockTargetOptions {
  overlayMatch?: boolean;
  scrollContainer?: WheelScrollContainerLike | null;
}

function createMockTarget(
  options: MockTargetOptions = {},
): WheelTargetElementLike {
  return {
    closest(selector: string): WheelScrollContainerLike | null {
      if (selector === WHEEL_SCROLL_CONTAINER_SELECTOR) {
        return options.scrollContainer ?? null;
      }
      if (
        options.overlayMatch &&
        (selector.includes('role="dialog"') ||
          selector.includes('role="alertdialog"') ||
          selector.includes('role="menu"') ||
          selector.includes('role="listbox"'))
      ) {
        return { scrollHeight: 0, clientHeight: 0, scrollTop: 0 };
      }
      return null;
    },
  };
}

function createMockMain(
  overrides: {
    scrollHeight?: number;
    clientHeight?: number;
    scrollTop?: number;
    containedTargets?: Set<unknown>;
  } = {},
) {
  let layoutReadCount = 0;
  let scrollTopValue = overrides.scrollTop ?? 0;
  const scrollHeightValue = overrides.scrollHeight ?? 2000;
  const clientHeightValue = overrides.clientHeight ?? 800;
  const contained = overrides.containedTargets ?? new Set<unknown>();

  const main: WheelMainContainerLike = {
    get scrollHeight() {
      layoutReadCount += 1;
      return scrollHeightValue;
    },
    get clientHeight() {
      layoutReadCount += 1;
      return clientHeightValue;
    },
    get scrollTop() {
      layoutReadCount += 1;
      return scrollTopValue;
    },
    set scrollTop(next: number) {
      scrollTopValue = next;
    },
    contains(target: unknown) {
      return contained.has(target);
    },
  };

  return {
    main,
    getLayoutReadCount: () => layoutReadCount,
    getScrollTop: () => scrollTopValue,
  };
}

function createMockWheelEvent(
  target: unknown,
  overrides: Partial<WheelEventLike> = {},
) {
  let preventDefaultCalls = 0;
  const event: WheelEventLike = {
    defaultPrevented: false,
    ctrlKey: false,
    metaKey: false,
    deltaX: 0,
    deltaY: 120,
    deltaMode: 0,
    target,
    preventDefault() {
      preventDefaultCalls += 1;
    },
    ...overrides,
  };
  return {
    event,
    getPreventDefaultCalls: () => preventDefaultCalls,
  };
}

describe('communityWheelForwarding', () => {
  it('short-circuits inside <main> with 0 getComputedStyle calls and 0 layout reads', () => {
    let getComputedStyleCalls = 0;
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      getComputedStyle: () => {
        getComputedStyleCalls += 1;
        return { overflowY: 'auto' };
      },
    };

    try {
      const target = createMockTarget();
      const { main, getLayoutReadCount, getScrollTop } = createMockMain({
        containedTargets: new Set([target]),
      });
      const { event, getPreventDefaultCalls } = createMockWheelEvent(target, {
        deltaY: 160,
      });

      const forwarded = forwardCommunityWheelEvent(event, main);
      assert.equal(forwarded, false);
      assert.equal(getPreventDefaultCalls(), 0);
      assert.equal(getScrollTop(), 0);
      assert.equal(getComputedStyleCalls, 0);
      assert.equal(getLayoutReadCount(), 0);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('short-circuits on defaultPrevented, ctrlKey, metaKey, zero deltaY, and horizontal scroll before layout reads', () => {
    const target = createMockTarget();
    const cases: Array<Partial<WheelEventLike>> = [
      { defaultPrevented: true },
      { ctrlKey: true },
      { metaKey: true },
      { deltaY: 0 },
      { deltaX: 200, deltaY: 40 },
    ];

    for (const overrides of cases) {
      const { main, getLayoutReadCount, getScrollTop } = createMockMain();
      const { event, getPreventDefaultCalls } = createMockWheelEvent(
        target,
        overrides,
      );
      const forwarded = forwardCommunityWheelEvent(event, main);
      assert.equal(forwarded, false);
      assert.equal(getPreventDefaultCalls(), 0);
      assert.equal(getScrollTop(), 0);
      assert.equal(getLayoutReadCount(), 0);
    }
  });

  it('does not forward wheel events originating inside dialog/menu/listbox overlays', () => {
    const target = createMockTarget({ overlayMatch: true });
    const { main, getLayoutReadCount, getScrollTop } = createMockMain();
    const { event, getPreventDefaultCalls } = createMockWheelEvent(target, {
      deltaY: 180,
    });

    const forwarded = forwardCommunityWheelEvent(event, main);
    assert.equal(forwarded, false);
    assert.equal(getPreventDefaultCalls(), 0);
    assert.equal(getScrollTop(), 0);
    assert.equal(getLayoutReadCount(), 0);
  });

  it('lets a scrollable sidebar scroll itself until reaching its boundary, then forwards to <main>', () => {
    let getComputedStyleCalls = 0;
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      getComputedStyle: () => {
        getComputedStyleCalls += 1;
        return { overflowY: 'auto' };
      },
    };

    try {
      // 1. Sidebar can still scroll down -> do not forward
      const sidebarMid: WheelScrollContainerLike = {
        scrollHeight: 1200,
        clientHeight: 600,
        scrollTop: 100,
      };
      const targetMid = createMockTarget({ scrollContainer: sidebarMid });
      const mainMid = createMockMain({ scrollTop: 50 });
      const wheelDownMid = createMockWheelEvent(targetMid, { deltaY: 120 });

      assert.equal(
        forwardCommunityWheelEvent(wheelDownMid.event, mainMid.main),
        false,
      );
      assert.equal(wheelDownMid.getPreventDefaultCalls(), 0);
      assert.equal(mainMid.getScrollTop(), 50);

      // 2. Sidebar can still scroll up -> do not forward
      const wheelUpMid = createMockWheelEvent(targetMid, { deltaY: -120 });
      assert.equal(
        forwardCommunityWheelEvent(wheelUpMid.event, mainMid.main),
        false,
      );
      assert.equal(wheelUpMid.getPreventDefaultCalls(), 0);
      assert.equal(mainMid.getScrollTop(), 50);

      // 3. Sidebar at bottom & scrolling down -> forward to <main>
      const sidebarBottom: WheelScrollContainerLike = {
        scrollHeight: 1200,
        clientHeight: 600,
        scrollTop: 600,
      };
      const targetBottom = createMockTarget({ scrollContainer: sidebarBottom });
      const mainBottom = createMockMain({ scrollTop: 100 });
      const wheelDownBottom = createMockWheelEvent(targetBottom, {
        deltaY: 150,
      });

      assert.equal(
        forwardCommunityWheelEvent(wheelDownBottom.event, mainBottom.main),
        true,
      );
      assert.equal(wheelDownBottom.getPreventDefaultCalls(), 1);
      assert.equal(mainBottom.getScrollTop(), 250);

      // 4. Sidebar at top & scrolling up -> forward to <main>
      const sidebarTop: WheelScrollContainerLike = {
        scrollHeight: 1200,
        clientHeight: 600,
        scrollTop: 0,
      };
      const targetTop = createMockTarget({ scrollContainer: sidebarTop });
      const mainTop = createMockMain({ scrollTop: 300 });
      const wheelUpTop = createMockWheelEvent(targetTop, { deltaY: -100 });

      assert.equal(
        forwardCommunityWheelEvent(wheelUpTop.event, mainTop.main),
        true,
      );
      assert.equal(wheelUpTop.getPreventDefaultCalls(), 1);
      assert.equal(mainTop.getScrollTop(), 200);

      assert.equal(getComputedStyleCalls, 0);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('forwards outer margin wheel events, handles deltaMode scaling, and resolves text-node targets', () => {
    const parentTarget = createMockTarget({ scrollContainer: null });
    const textNodeTarget = { parentElement: parentTarget };

    // Pixel mode (deltaMode = 0)
    const mainPixel = createMockMain({ scrollTop: 0 });
    const pixelWheel = createMockWheelEvent(textNodeTarget, {
      deltaY: 200,
      deltaMode: 0,
    });
    assert.equal(
      forwardCommunityWheelEvent(pixelWheel.event, mainPixel.main),
      true,
    );
    assert.equal(pixelWheel.getPreventDefaultCalls(), 1);
    assert.equal(mainPixel.getScrollTop(), 200);

    // Line mode (deltaMode = 1 -> * 16)
    const mainLine = createMockMain({ scrollTop: 0 });
    const lineWheel = createMockWheelEvent(parentTarget, {
      deltaY: 3,
      deltaMode: 1,
    });
    assert.equal(
      forwardCommunityWheelEvent(lineWheel.event, mainLine.main),
      true,
    );
    assert.equal(mainLine.getScrollTop(), 48);

    // Page mode (deltaMode = 2 -> * clientHeight)
    const mainPage = createMockMain({ clientHeight: 500, scrollTop: 0 });
    const pageWheel = createMockWheelEvent(parentTarget, {
      deltaY: 1,
      deltaMode: 2,
    });
    assert.equal(
      forwardCommunityWheelEvent(pageWheel.event, mainPage.main),
      true,
    );
    assert.equal(mainPage.getScrollTop(), 500);

    // Respects <main> scroll boundary (at top scrolling up -> do not preventDefault)
    const mainAtTop = createMockMain({ scrollTop: 0 });
    const upAtTop = createMockWheelEvent(parentTarget, { deltaY: -100 });
    assert.equal(
      forwardCommunityWheelEvent(upAtTop.event, mainAtTop.main),
      false,
    );
    assert.equal(upAtTop.getPreventDefaultCalls(), 0);
  });
});
