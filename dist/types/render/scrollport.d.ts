/**
 * Find the scrollport that owns a page-scrolled calendar: the nearest
 * ancestor with a non-visible overflow, a body that is itself the scroll
 * container, or the window when the document scrolls.
 *
 * @param {Element} element
 * @returns {Element | Window}
 */
export declare function findScrollOwner(element: Element): Element | Window;
/**
 * Resolved top offset of the first sticky header row of a time grid, in
 * pixels. Reading the computed style resolves `--calendar-sticky-top` whether
 * the application wrote px, rem or a calc(); the first row always carries the
 * bare sticky offset, while later rows add the heights of the rows above.
 *
 * @param {Element} scroller
 * @returns {number}
 */
export declare function stickyTop(scroller: Element): number;
//# sourceMappingURL=scrollport.d.ts.map