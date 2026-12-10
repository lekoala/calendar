import type { Temporal } from "temporal-polyfill";
import type {
  CalendarConfig,
  EventContentInfo,
  InteractionPolicyInput,
  SlotLabelContentInfo,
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
element.batch(() => {
  element.resources = [{ id: "resource-a", title: "Resource A" }];
});
void element.refetchEvents();

const anchor = dates.toPlainDate("2026-09-03");
void dates.startOfWeek(anchor);
const weeks: ReturnType<typeof dates.getMonthWeeks> = dates.getMonthWeeks(anchor);
void weeks[0]?.[0]?.toString();

// The slot-label info type is nameable and keeps `time` nullable at 24:00.
const labelInfo: SlotLabelContentInfo = {
  time: null,
  minutes: 1440,
  element: document.createElement("div"),
};
void labelInfo;

// Classic-script consumers reach the exact same object through a static.
void CalendarViewElement.dates.getMonthWeeks(anchor, { firstDay: 1 });
void CalendarViewElement.dates.startOfWeek(anchor);
void CalendarViewElement.dates.toPlainDate("2026-09-03");

defineCalendarView();
customElements.define("app-calendar-view", class extends CalendarViewElement {});

void CalendarViewElement;
void element;
