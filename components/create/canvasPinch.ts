import { useEffect, useEffectEvent, type RefObject } from 'react';

export interface PinchEnd {
  scale: number;
  /** Point of the sheet under the fingers, as a share of its size. */
  focus: { x: number; y: number };
  /** Where that point must end up on the screen. */
  at: { x: number; y: number };
}

interface PinchState {
  distance: number;
  start: { x: number; y: number };
  scroll: { x: number; y: number };
  box: DOMRect;
  scale: number;
  mid: { x: number; y: number };
}

const middle = (a: Touch, b: Touch) => ({
  x: (a.clientX + b.clientX) / 2,
  y: (a.clientY + b.clientY) / 2,
});

const spread = (a: Touch, b: Touch) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

/** Two fingers scale and move the sheet; the new size is committed once they lift. */
export function useCanvasPinch(
  containerRef: RefObject<HTMLDivElement | null>,
  sheetRef: RefObject<HTMLDivElement | null>,
  onEnd: (end: PinchEnd) => void,
): void {
  const finish = useEffectEvent(onEnd);

  useEffect(() => {
    let pinch: PinchState | null = null;

    const inside = (touch: Touch, view: DOMRect) =>
      touch.clientX >= view.left &&
      touch.clientX <= view.right &&
      touch.clientY >= view.top &&
      touch.clientY <= view.bottom;

    const onMove = (event: TouchEvent) => {
      const [a, b] = event.touches;
      const container = containerRef.current;
      const sheet = sheetRef.current;
      if (!pinch || !a || !b || !container || !sheet) return;
      if (event.cancelable) event.preventDefault();
      pinch.scale = spread(a, b) / pinch.distance;
      pinch.mid = middle(a, b);
      const dx = pinch.mid.x - pinch.start.x + container.scrollLeft - pinch.scroll.x;
      const dy = pinch.mid.y - pinch.start.y + container.scrollTop - pinch.scroll.y;
      sheet.style.transform = `translate(${dx}px, ${dy}px) scale(${pinch.scale})`;
    };

    const stop = () => {
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onLift);
      document.removeEventListener('touchcancel', onLift);
      const sheet = sheetRef.current;
      if (sheet) {
        sheet.style.transform = '';
        sheet.style.transformOrigin = '';
      }
      const done = pinch;
      pinch = null;
      return done;
    };

    const onLift = () => {
      const done = stop();
      if (!done) return;
      finish({
        scale: done.scale,
        focus: {
          x: (done.start.x - done.box.left) / done.box.width,
          y: (done.start.y - done.box.top) / done.box.height,
        },
        at: done.mid,
      });
    };

    const onStart = (event: TouchEvent) => {
      const container = containerRef.current;
      const sheet = sheetRef.current;
      const [a, b] = event.touches;
      if (!container || !sheet || !a || !b || event.touches.length !== 2) return;
      const first = event.touches[0]?.target;
      if (!(first instanceof Node) || !container.contains(first)) return;
      const view = container.getBoundingClientRect();
      if (!inside(a, view) || !inside(b, view)) return;
      if (event.cancelable) event.preventDefault();
      stop();
      const box = sheet.getBoundingClientRect();
      const start = middle(a, b);
      pinch = {
        distance: Math.max(1, spread(a, b)),
        start,
        scroll: { x: container.scrollLeft, y: container.scrollTop },
        box,
        scale: 1,
        mid: start,
      };
      sheet.style.transformOrigin = `${start.x - box.left}px ${start.y - box.top}px`;
      document.addEventListener('touchmove', onMove, { passive: false });
      document.addEventListener('touchend', onLift);
      document.addEventListener('touchcancel', onLift);
    };

    document.addEventListener('touchstart', onStart, { passive: false });
    return () => {
      document.removeEventListener('touchstart', onStart);
      stop();
    };
  }, [containerRef, sheetRef]);
}
