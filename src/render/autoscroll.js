import { findScrollOwner, stickyTop } from "./scrollport.js";

/**
 * Viewport autoscroll for pointer drag operations.
 *
 * Kept separate from layout math on purpose: it only reads the viewport
 * geometry and advances the owning scrollport while the pointer rests near an
 * edge. By default the calendar's own scroller owns that movement; in page
 * scroll mode the nearest ancestor scroller (or the window) does instead.
 * Each axis is independent: one stops as soon as the pointer leaves its edge
 * zone, and the loop stops entirely once neither axis wants to scroll.
 *
 * ```js
 * const autoscroll = createAutoscroller(scroller);
 * node.addEventListener("pointermove", (event) => autoscroll.update(event.clientX, event.clientY));
 * node.addEventListener("pointerup", () => autoscroll.stop());
 * ```
 *
 * @param {Element} scroller
 * @param {object} [config]
 * @param {number} [config.edge] distance in pixels from the edge where scrolling starts
 * @param {number} [config.speed] pixels advanced per animation frame
 * @param {() => void} [config.onScroll] notify the drag when the viewport actually moves
 * @param {boolean} [config.page] scroll the nearest ancestor scroller/window instead of `scroller`
 */
export function createAutoscroller(scroller, { edge = 48, speed = 12, onScroll, page = false } = {}) {
  /** @type {Element | Window} */
  const owner = page ? findScrollOwner(scroller) : scroller;
  /** @type {number} */
  let deltaX = 0;
  /** @type {number} */
  let deltaY = 0;
  /** @type {number} */
  let frame = 0;

  /** @returns {{ left: number, top: number, right: number, bottom: number }} */
  const bounds = () => {
    if (owner instanceof Window) {
      // Viewport client dimensions exclude classic scrollbars, so the edge
      // bands sit over scrollable content rather than over the scrollbar
      // gutter. The upper band starts below any sticky application bar.
      const root = scroller.ownerDocument.documentElement;
      return { left: 0, top: stickyTop(scroller), right: root.clientWidth, bottom: root.clientHeight };
    }
    const rect = owner.getBoundingClientRect();
    const left = rect.left + owner.clientLeft;
    const top = rect.top + owner.clientTop;
    return { left, top, right: left + owner.clientWidth, bottom: top + owner.clientHeight };
  };

  /** @returns {{ left: number, top: number }} */
  const position = () =>
    owner instanceof Window
      ? { left: window.scrollX, top: window.scrollY }
      : { left: owner.scrollLeft, top: owner.scrollTop };

  /** @param {number} dx @param {number} dy @returns {void} */
  const advance = (dx, dy) => {
    if (owner instanceof Window) {
      window.scrollBy(dx, dy);
      return;
    }
    owner.scrollLeft += dx;
    owner.scrollTop += dy;
  };

  /** @returns {void} */
  const cancel = () => {
    if (frame === 0) return;
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const tick = () => {
    // Cleanup normally rides on `pointerup`/`pointercancel`, but a scroller
    // can leave the document mid-drag (the calendar is removed, or a render
    // replaces the subtree) and no pointer event follows. The loop owns its
    // own liveness so it never outlives its target.
    if (!scroller.isConnected) {
      deltaX = 0;
      deltaY = 0;
      frame = 0;
      return;
    }
    const before = position();
    advance(deltaX, deltaY);
    const after = position();
    frame = requestAnimationFrame(tick);
    if (onScroll && (after.left !== before.left || after.top !== before.top)) onScroll();
  };

  return {
    /**
     * @param {number} clientX
     * @param {number} clientY
     * @returns {void}
     */
    update(clientX, clientY) {
      const rect = page ? bounds() : scroller.getBoundingClientRect();
      const nextY = clientY < rect.top + edge ? -speed : clientY > rect.bottom - edge ? speed : 0;
      // `scrollLeft` follows the scroll origin, so its numeric direction
      // differs under RTL; adding the delta still moves the content toward
      // the edge the pointer rests on in every engine.
      const nextX = clientX < rect.left + edge ? -speed : clientX > rect.right - edge ? speed : 0;
      if (nextX === deltaX && nextY === deltaY) return;
      deltaX = nextX;
      deltaY = nextY;
      if ((deltaX !== 0 || deltaY !== 0) && frame === 0 && scroller.isConnected) {
        frame = requestAnimationFrame(tick);
      }
      if (deltaX === 0 && deltaY === 0) cancel();
    },
    /** @returns {void} */
    stop() {
      deltaX = 0;
      deltaY = 0;
      cancel();
    },
  };
}
