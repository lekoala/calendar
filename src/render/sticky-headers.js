/**
 * Stack sticky rows using their actual border-box heights. Custom content
 * can change those heights after render, for example when an image loads.
 *
 * @param {HTMLElement} scroller
 * @returns {(() => void) | null}
 */
export function observeStickyHeaders(scroller) {
  const resourceRow = scroller.querySelector(":scope > .cv-resource-row");
  if (!resourceRow) return null;
  const groupRow = scroller.querySelector(":scope > .cv-group-row");
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const property = entry.target === groupRow ? "--cv-group-row-height" : "--cv-resource-row-height";
      // `borderBoxSize` is absent or empty on engines at the older end of
      // the browser floor: fall back to the content rect instead of
      // throwing inside the observer callback and losing the stacking.
      const blockSize = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
      scroller.style.setProperty(property, `${blockSize}px`);
    }
  });
  observer.observe(resourceRow, { box: "border-box" });
  if (groupRow) observer.observe(groupRow, { box: "border-box" });
  return () => observer.disconnect();
}
