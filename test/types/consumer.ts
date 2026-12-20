import { dates as serverDates } from "@lekoala/calendar/dates";
import type { Temporal } from "temporal-polyfill";
import type {
  CalendarConfig,
  CalendarData,
  CalendarScrollMode,
  CalendarView,
  CornerContentInfo,
  EventContentInfo,
  EventSurface,
  InteractionPolicyInput,
  ResourceGroupContentInfo,
  ResourceHeaderContentInfo,
  SlotLabelContentInfo,
  SourceQuery,
} from "../../dist/types/index.js";
import { CalendarViewElement, dates, defineCalendarView } from "../../dist/types/index.js";

const element = document.createElement("calendar-view") as CalendarViewElement;
element.configure({ timeZone: "Europe/Brussels", monthEventLimit: 3 });

// The public configuration type is nameable from the package root.
const config: CalendarConfig = { pxPerMinute: 2, dayCount: 3 };
element.configure(config);

// Content hooks receive fully typed info objects.
element.configure({
  slotLabelContent: ({ time, minutes, element: label }) => {
    const at: Temporal.PlainTime | null = time;
    void at;
    void minutes;
    void label;
    return null;
  },
  eventContent: (info: EventContentInfo) => info.event.title ?? info.temporalState,
});
element.configure({
  interactionPolicy: (input: InteractionPolicyInput) =>
    input.action === "move" ? true : `refused: ${input.target.date.toString()}`,
});

element.configure({
  resourceHeaderContent: (info: ResourceHeaderContentInfo) => {
    // @ts-expect-error hook resources are canonical read-only objects
    info.resource.title = "Not a supported mutation";
    // @ts-expect-error canonical resource class name arrays are read-only
    info.resource.classNames.push("not-a-supported-mutation");
    return null;
  },
  resourceGroupContent: (info: ResourceGroupContentInfo) => {
    // @ts-expect-error hook resource groups are canonical read-only objects
    info.group.title = "Not a supported mutation";
    return null;
  },
  cornerContent: (info: CornerContentInfo) => {
    const corner: "group" | "resource" = info.corner;
    const resourceIds: string[] = info.resources.map((resource) => resource.id);
    void corner;
    void resourceIds;
    void info.dates;
    return info.corner === "resource" ? "CET" : null;
  },
  scroll: "page",
});

const scrollMode: CalendarScrollMode = "page";
element.configure({ scroll: scrollMode });
// @ts-expect-error scroll mode is a closed union
element.configure({ scroll: "window" });

const source = async ({ start, end, resourceIds, signal }: SourceQuery): Promise<CalendarData> => {
  void start;
  void end;
  void resourceIds;
  void signal;
  return { events: [], backgrounds: [], resources: [] };
};
element.configure({ source });
element.setData({ events: [], backgrounds: [], resources: [] });

const hookView: CalendarView = "resourceThreeDays";
const hookSurface: EventSurface = "timeGrid";
void hookView;
void hookSurface;

// @ts-expect-error eventSource was removed; use `source`
element.configure({ eventSource: async () => [] });

// Misspelled option keys and unknown hook info properties are compile errors.
// @ts-expect-error pxPerMinutez is not a CalendarConfig key
element.configure({ pxPerMinutez: 2 });

// @ts-expect-error EventContentInfo has no `bogus` property
element.configure({ eventContent: ({ bogus }) => bogus });
element.configure({ monthEventOrder: (a, b) => (a.title ?? "").localeCompare(b.title ?? "") });
element.setView("week");
void element.gotoDate("2026-09-03");
void element.revealEvent("event-1", { focus: true, highlight: true });
void element.reveal({ eventId: "event-1", date: "2026-09-03" });
element.prev();
element.next();
element.today();
void element.scrollToTime("10:00");
void element.getVisibleRange();
void element.getEventById("event-1");
const canonicalEvent = element.getEventById("event-1");
if (canonicalEvent) {
  // @ts-expect-error canonical event objects are read-only
  canonicalEvent.title = "Not a supported mutation";
  // @ts-expect-error canonical class name arrays are read-only
  canonicalEvent.classNames.push("not-a-supported-mutation");
  // @ts-expect-error canonical metadata objects are read-only
  canonicalEvent.extendedProps.kind = "not-a-supported-mutation";
  // A canonical object remains valid input for a supported write.
  element.updateEvent(canonicalEvent);
}

const created = element.addEvent({
  id: "event-1",
  title: "Event",
  start: "2026-09-03T09:00:00+02:00[Europe/Brussels]",
  end: "2026-09-03T09:30:00+02:00[Europe/Brussels]",
});
void created;

void element.moveEvent("event-1", { resourceId: "resource-a" });
void element.resizeEvent("event-1", {});
void element.removeEvent("event-1");
element.resources = [{ id: "resource-a", title: "Resource A" }];
void element.refetch();

const anchor = dates.toPlainDate("2026-09-03");
void dates.startOfWeek(anchor);
void dates.getViewRange(anchor, "week", { hiddenDays: [6, 7] });
void dates.getVisibleDates(anchor, "day", { dayCount: 3 });
void dates.stepAnchor(anchor, "month", 1);
void dates.getDayCount("threeDays", { dayCount: 5 });
void dates.isKnownView("week");
void dates.isResourceView("resourceDay");
void dates.isMonthView("month");
void dates.isWeekAnchoredView("week");
const serverRange: ReturnType<typeof serverDates.getViewRange> = serverDates.getViewRange(anchor, "month");
void serverRange;
const weeks: ReturnType<typeof dates.getMonthWeeks> = dates.getMonthWeeks(anchor);
void weeks[0]?.[0]?.toString();

// The slot-label info type is nameable and keeps `time` nullable at 24:00.
const labelInfo: SlotLabelContentInfo = {
  time: null,
  minutes: 1440,
  view: "week",
  element: document.createElement("div"),
};
void labelInfo;

// Classic-script consumers reach the exact same object through a static.
void CalendarViewElement.dates.getMonthWeeks(anchor, { firstDay: 1 });
void CalendarViewElement.dates.startOfWeek(anchor);
void CalendarViewElement.dates.toPlainDate("2026-09-03");
void CalendarViewElement.dates.getViewRange(anchor, "week");
void CalendarViewElement.dates.getVisibleDates(anchor, "week");
void CalendarViewElement.dates.stepAnchor(anchor, "week", -1);

defineCalendarView();
customElements.define("app-calendar-view", class extends CalendarViewElement {});

void CalendarViewElement;
void element;
