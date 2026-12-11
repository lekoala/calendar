import { getDayCount, getMonthWeeks, getViewRange, getVisibleDates, isKnownView, isMonthView, isResourceView, isWeekAnchoredView, startOfWeek, stepAnchor, toPlainDate } from "./core/dates.js";
/**
 * Civil date and view-classification helpers shared with the main grid,
 * exposed for external navigators, toolbars and server-side generation.
 *
 * This module is DOM-free: importing it never evaluates the custom-element
 * class, so it also runs in server JavaScript. The package root re-exports
 * the very same object, and `CalendarViewElement.dates` is the same reference
 * for classic-script consumers.
 */
export declare const dates: {
    getDayCount: typeof getDayCount;
    getMonthWeeks: typeof getMonthWeeks;
    getViewRange: typeof getViewRange;
    getVisibleDates: typeof getVisibleDates;
    isKnownView: typeof isKnownView;
    isMonthView: typeof isMonthView;
    isResourceView: typeof isResourceView;
    isWeekAnchoredView: typeof isWeekAnchoredView;
    startOfWeek: typeof startOfWeek;
    stepAnchor: typeof stepAnchor;
    toPlainDate: typeof toPlainDate;
};
//# sourceMappingURL=dates.d.ts.map