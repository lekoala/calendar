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
export declare function createAutoscroller(scroller: Element, { edge, speed, onScroll, page }?: {
    edge?: number;
    speed?: number;
    onScroll?: () => void;
    page?: boolean;
}): {
    /**
     * @param {number} clientX
     * @param {number} clientY
     * @returns {void}
     */
    update(clientX: number, clientY: number): void;
    /** @returns {void} */
    stop(): void;
};
//# sourceMappingURL=autoscroll.d.ts.map