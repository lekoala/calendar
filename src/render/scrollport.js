/**
 * Find the scrollport that owns a page-scrolled calendar: the nearest
 * ancestor with a non-visible overflow, a body that is itself the scroll
 * container, or the window when the document scrolls.
 *
 * @param {Element} element
 * @returns {Element | Window}
 */
export function findScrollOwner(element) {
  const document = element.ownerDocument;
  const root = document.documentElement;
  const body = document.body;
  let node = element.parentElement;
  while (node && node !== body && node !== root) {
    const overflowY = getComputedStyle(node).overflowY;
    if (overflowY !== "visible" && overflowY !== "clip") return node;
    node = node.parentElement;
  }
  // Body overflow normally propagates to the viewport while html scrolls.
  // An app shell that hides html and scrolls body instead makes body the real
  // scrollport; returning window there would target an element that never
  // moves. Document scrolling is still driven through window.
  if (body && root) {
    const rootOverflow = getComputedStyle(root).overflowY;
    const bodyOverflow = getComputedStyle(body).overflowY;
    if (
      (rootOverflow === "hidden" || rootOverflow === "clip") &&
      bodyOverflow !== "visible" &&
      bodyOverflow !== "clip"
    ) {
      return body;
    }
  }
  return window;
}

/**
 * Resolved top offset of the first sticky header row of a time grid, in
 * pixels. Reading the computed style resolves `--calendar-sticky-top` whether
 * the application wrote px, rem or a calc(); the first row always carries the
 * bare sticky offset, while later rows add the heights of the rows above.
 *
 * @param {Element} scroller
 * @returns {number}
 */
export function stickyTop(scroller) {
  const row = scroller.querySelector(
    ":scope > .cv-group-row, :scope > .cv-resource-row, :scope > .cv-grid > .cv-day-header",
  );
  if (!row) return 0;
  const top = Number.parseFloat(getComputedStyle(row).top);
  return Number.isFinite(top) ? top : 0;
}
