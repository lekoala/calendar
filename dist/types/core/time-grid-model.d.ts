import { Temporal } from "temporal-polyfill";
export type ProjectedRange = {
    startZoned: Temporal.ZonedDateTime;
    endZoned: Temporal.ZonedDateTime;
    startKey: number;
    endKey: number;
    startWall: number;
    endWall: number;
};
/**
 * Clip timed ranges to every column in one pass over events and backgrounds.
 *
 * The renderer used to ask every column to scan the complete collections.
 * This derivation instead indexes the rendered dates/resources once, projects
 * each Temporal boundary once, then writes each overlapping slice directly
 * into its target columns. Input order inside every column is unchanged,
 * which keeps layout ties deterministic.
 *
 * @param {import("./resources.js").TimeGridColumn[]} columns
 * @param {import("./model.js").NormalizedEvent[]} events
 * @param {import("./model.js").NormalizedBackground[]} backgrounds
 * @param {{ timeZone: string, slotMin: number, slotMax: number, pxPerMinute: number }} options
 */
export declare function deriveTimedColumns(columns: import("./resources.js").TimeGridColumn[], events: import("./model.js").NormalizedEvent[], backgrounds: import("./model.js").NormalizedBackground[], options: {
    timeZone: string;
    slotMin: number;
    slotMax: number;
    pxPerMinute: number;
}): {
    events: {
        event: Readonly<Required<Pick<import("./model.js").CalendarEvent, "allDay" | "classNames" | "extendedProps" | "id">> & import("./model.js").CalendarEvent>;
        start: number;
        end: number;
        column: number;
        columns: number;
        left: number;
        width: number;
        geometry: {
            top: number;
            height: number;
        };
    }[];
    backgrounds: {
        background: import("./model.js").NormalizedBackground;
        start: number;
        end: number;
        geometry: {
            top: number;
            height: number;
        };
    }[];
}[];
//# sourceMappingURL=time-grid-model.d.ts.map