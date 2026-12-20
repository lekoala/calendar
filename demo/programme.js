// programme.js - read-only, long-scroll conference timetable for demo/programme.html.
//
// Classic script (file:// compatible). Four `resourceDay` calendars are stacked
// on the page; each day's five tracks are resources. Every session lives in
// its own track column and gets a wide coloured time band through
// `eventContent`. The fixture is entirely fictitious.
"use strict";

const FP_TIME_ZONE = "Europe/Brussels";
const FP_PX_PER_MINUTE = 2.95;
const FP_DAY_START = "10:00";

const FP_TRACKS = [
  { id: "systems", title: "Systems" },
  { id: "networks", title: "Networks" },
  { id: "data", title: "Data" },
  { id: "interfaces", title: "Interfaces" },
  { id: "practice", title: "Practice" },
];

const FP_TONES = [
  "fern",
  "amber",
  "coral",
  "violet",
  "indigo",
  "teal",
  "rose",
  "slate",
  "clay",
];

// [trackId, start (HH:MM), duration (minutes), title, speakers, tone]
const FP_DAYS = [
  {
    id: "day-1",
    date: "2026-12-27",
    weekday: "Sunday",
    monthDay: "December 27",
    shortWeekday: "Sun",
    shortDate: "27",
    label: "Day 1",
    theme: "Arrival & opening",
    end: "24:00",
    sessions: [
      // Systems
      ["systems", "11:00", 60, "Opening: What we maintain when we build tools", ["Mira Okafor", "Tomas Lind"], "fern"],
      ["systems", "12:30", 40, "The quiet cost of clever compilers", ["Ravi Sen"], "amber"],
      ["systems", "13:40", 60, "Making a laptop last fifteen years", ["Joonas Vik", "Clara Weiss"], "teal"],
      ["systems", "15:15", 80, "A tour of a one-person data centre", ["Pablo Ibarra"], "indigo"],
      ["systems", "17:00", 40, "Debugging power delivery at 3 a.m.", ["Nadia Kovač"], "coral"],
      ["systems", "19:00", 60, "Small systems, long lives", ["Amara Diallo"], "violet"],
      ["systems", "22:30", 45, "Night lab: replacing a capacitor", ["Elias Brandt"], "slate"],
      // Networks
      ["networks", "11:30", 40, "Mesh networks that survive a festival", ["Noor Haddad"], "teal"],
      ["networks", "12:30", 60, "What DNS actually remembers", ["Sofia Marchetti"], "indigo"],
      ["networks", "14:00", 40, "Radio for people who hate antennas", ["Tomasz Nowak"], "amber"],
      ["networks", "15:00", 60, "BGP outages: a field guide", ["Keiko Mori"], "coral"],
      ["networks", "16:30", 80, "Build a LoRa sensor in ninety minutes", ["Leo Martins", "Ines Varga"], "violet"],
      ["networks", "19:00", 40, "The case for slower packets", ["Anika Bose"], "fern"],
      ["networks", "21:30", 60, "Community fibre, five years later", ["Jonas Vik"], "clay"],
      // Data
      ["data", "11:15", 40, "Archives that outlive their databases", ["Lena Brandt"], "violet"],
      ["data", "12:15", 60, "SQLite is probably enough", ["Omar Haddad"], "amber"],
      ["data", "13:40", 40, "Privacy budgets in plain language", ["Elif Kaya"], "rose"],
      ["data", "14:45", 80, "From spreadsheets to a data commons", ["Zuri Ndlovu", "Piet Vermeer"], "indigo"],
      ["data", "16:30", 40, "Backups you can actually restore", ["Hana Suzuki"], "teal"],
      ["data", "18:00", 60, "Memory is a design material", ["Sofia Marchetti"], "coral"],
      ["data", "20:00", 45, "Reading the planet from open data", ["Mateo Ríos"], "fern"],
      // Interfaces
      ["interfaces", "11:40", 40, "Text interfaces for constrained screens", ["Ines Varga"], "coral"],
      ["interfaces", "12:40", 60, "Designing forms people can finish", ["Clara Weiss"], "amber"],
      ["interfaces", "14:00", 40, "The lost art of the status bar", ["Eli Moreno"], "indigo"],
      ["interfaces", "15:00", 60, "Accessible by default, not by audit", ["Aiko Tanaka"], "violet"],
      ["interfaces", "16:30", 40, "Type that behaves in ten languages", ["Nadine Haddad"], "teal"],
      ["interfaces", "18:00", 45, "Paper prototypes at scale", ["Ravi Sen"], "rose"],
      ["interfaces", "19:30", 60, "Interfaces of care", ["Aiko Tanaka", "Eli Moreno"], "fern"],
      // Practice
      ["practice", "12:00", 40, "A conference without a vendor", ["Mira Okafor"], "fern"],
      ["practice", "13:00", 60, "Funding maintainers you will never meet", ["Amara Diallo"], "violet"],
      ["practice", "14:30", 40, "Writing docs people read twice", ["Lena Brandt"], "amber"],
      ["practice", "15:40", 80, "Your first governance charter", ["Noor Haddad", "Piet Vermeer"], "coral"],
      ["practice", "17:30", 40, "The ethics of the changelog", ["Keiko Mori"], "indigo"],
      ["practice", "19:00", 60, "Communities are infrastructure", ["Zuri Ndlovu"], "teal"],
      ["practice", "21:30", 45, "Open mic: lessons from year one", ["Hosted by Eli Moreno"], "slate"],
    ],
  },
  {
    id: "day-2",
    date: "2026-12-28",
    weekday: "Monday",
    monthDay: "December 28",
    shortWeekday: "Mon",
    shortDate: "28",
    label: "Day 2",
    theme: "Systems in depth",
    end: "24:00",
    sessions: [
      // Systems
      ["systems", "11:00", 40, "The workshop of a compiler", ["Ravi Sen"], "indigo"],
      ["systems", "11:50", 60, "Rebuilding a kernel module from memory", ["Nadia Kovač"], "amber"],
      ["systems", "13:00", 40, "Thermals, noise, and patience", ["Pablo Ibarra"], "teal"],
      ["systems", "14:00", 80, "Build systems that say no", ["Tomas Lind"], "rose"],
      ["systems", "15:40", 40, "A tiny hypervisor for a big problem", ["Clara Weiss"], "violet"],
      ["systems", "16:40", 60, "Right to repair in practice", ["Joonas Vik"], "fern"],
      ["systems", "18:00", 60, "Hardware is a social object", ["Amara Diallo"], "coral"],
      ["systems", "20:00", 40, "Quiz: Name that bus", ["Elias Brandt"], "slate"],
      ["systems", "21:00", 60, "Late session: Soldering clinic", ["Pablo Ibarra", "Joonas Vik"], "clay"],
      // Networks
      ["networks", "11:15", 40, "Self-hosting your first AS", ["Jonas Vik"], "fern"],
      ["networks", "12:15", 60, "QUIC without the marketing", ["Sofia Marchetti"], "amber"],
      ["networks", "13:30", 40, "When the tower loses power", ["Tomasz Nowak"], "coral"],
      ["networks", "14:40", 80, "Mesh routing on a shoestring", ["Noor Haddad"], "teal"],
      ["networks", "16:20", 40, "Measuring latency you cannot see", ["Anika Bose"], "indigo"],
      ["networks", "17:20", 60, "The afterlife of an IP address", ["Keiko Mori"], "violet"],
      ["networks", "19:00", 60, "Undersea cables and local choices", ["Leo Martins"], "clay"],
      ["networks", "21:30", 45, "Packet radio for beginners", ["Ines Varga"], "rose"],
      // Data
      ["data", "11:00", 60, "A gentle introduction to CRDTs", ["Zuri Ndlovu"], "violet"],
      ["data", "12:20", 40, "Versioning a public dataset", ["Hana Suzuki"], "teal"],
      ["data", "13:20", 60, "What your logs refuse to say", ["Mateo Ríos"], "coral"],
      ["data", "14:40", 40, "Small models on small machines", ["Elif Kaya"], "amber"],
      ["data", "15:40", 80, "Data withdrawal, not just deletion", ["Piet Vermeer"], "indigo"],
      ["data", "17:20", 40, "Paper maps as a database", ["Lena Brandt"], "fern"],
      ["data", "18:30", 60, "Counting what matters", ["Omar Haddad"], "slate"],
      ["data", "20:00", 45, "Open data, closed doors", ["Elif Kaya"], "rose"],
      // Interfaces
      ["interfaces", "11:30", 40, "Icons without a legend", ["Eli Moreno"], "fern"],
      ["interfaces", "12:30", 60, "Designing for the second visit", ["Clara Weiss"], "indigo"],
      ["interfaces", "14:00", 40, "Charts that admit uncertainty", ["Nadine Haddad"], "amber"],
      ["interfaces", "15:00", 60, "Keyboard-first is not niche", ["Aiko Tanaka"], "coral"],
      ["interfaces", "16:30", 40, "The colour of disabled states", ["Ines Varga"], "violet"],
      ["interfaces", "17:30", 60, "Localising numbers is hard", ["Sofia Marchetti"], "teal"],
      ["interfaces", "19:00", 40, "Sketching with constraints", ["Ravi Sen"], "rose"],
      ["interfaces", "20:00", 60, "Evening panel: Tools we deserve", ["Eli Moreno", "Aiko Tanaka"], "clay"],
      // Practice
      ["practice", "11:00", 40, "A budget for the unglamorous", ["Amara Diallo"], "amber"],
      ["practice", "12:00", 60, "Handover notes that survive", ["Mira Okafor"], "teal"],
      ["practice", "13:20", 40, "Saying no in open source", ["Keiko Mori"], "coral"],
      ["practice", "14:20", 80, "Facilitating a hard decision", ["Noor Haddad"], "violet"],
      ["practice", "16:00", 40, "The volunteer onboarding curve", ["Lena Brandt"], "fern"],
      ["practice", "17:00", 60, "Money, mission, and meetings", ["Zuri Ndlovu"], "indigo"],
      ["practice", "19:00", 60, "Public money for public code", ["Amara Diallo", "Piet Vermeer"], "rose"],
      ["practice", "21:00", 45, "Story hour: The worst release ever", ["Tomas Lind"], "slate"],
    ],
  },
  {
    id: "day-3",
    date: "2026-12-29",
    weekday: "Tuesday",
    monthDay: "December 29",
    shortWeekday: "Tue",
    shortDate: "29",
    label: "Day 3",
    theme: "Networks of care",
    end: "24:00",
    sessions: [
      // Systems
      ["systems", "11:00", 40, "The case against the latest version", ["Tomas Lind"], "teal"],
      ["systems", "11:50", 60, "Cooperative multitasking, revisited", ["Clara Weiss"], "coral"],
      ["systems", "13:00", 40, "Your build cache is lying", ["Ravi Sen"], "amber"],
      ["systems", "14:00", 80, "Porting an OS to a toy chip", ["Nadia Kovač", "Pablo Ibarra"], "indigo"],
      ["systems", "15:40", 40, "Firmware updates without the fear", ["Joonas Vik"], "fern"],
      ["systems", "16:40", 60, "What a crash dump can teach you", ["Elias Brandt"], "violet"],
      ["systems", "18:00", 60, "Keynote: Repair is a protocol", ["Amara Diallo"], "rose"],
      ["systems", "20:00", 45, "Show and tell: Homemade hardware", ["Pablo Ibarra"], "clay"],
      ["systems", "21:00", 60, "Midnight maintenance window", ["Nadia Kovač"], "slate"],
      // Networks
      ["networks", "11:15", 40, "NAT: the good, the bad, the ugly", ["Sofia Marchetti"], "violet"],
      ["networks", "12:15", 60, "Building a community IXP", ["Jonas Vik"], "fern"],
      ["networks", "13:30", 40, "Wi-Fi in a warehouse", ["Tomasz Nowak"], "amber"],
      ["networks", "14:30", 60, "Store-and-forward for the last mile", ["Noor Haddad"], "teal"],
      ["networks", "15:50", 40, "TLS certificates without panic", ["Keiko Mori"], "coral"],
      ["networks", "16:50", 80, "A small CDN on a shelf", ["Leo Martins"], "indigo"],
      ["networks", "18:30", 40, "Spectrum commons, ten years on", ["Anika Bose"], "rose"],
      ["networks", "19:30", 60, "When the internet leaves town", ["Ines Varga"], "clay"],
      ["networks", "21:15", 45, "Late lab: Crimping party", ["Jonas Vik", "Tomasz Nowak"], "slate"],
      // Data
      ["data", "11:00", 60, "Schemas are a conversation", ["Piet Vermeer"], "indigo"],
      ["data", "12:20", 40, "The dataset nobody documented", ["Hana Suzuki"], "amber"],
      ["data", "13:20", 60, "Searching without a search engine", ["Zuri Ndlovu"], "coral"],
      ["data", "14:40", 40, "Anonymity is a spectrum", ["Elif Kaya"], "violet"],
      ["data", "15:40", 80, "Offline-first field notebooks", ["Mateo Ríos"], "fern"],
      ["data", "17:20", 40, "Small data, long memory", ["Lena Brandt"], "teal"],
      ["data", "18:30", 60, "Keynote: The right to be forgotten, locally", ["Omar Haddad"], "rose"],
      ["data", "20:00", 45, "Reading logs like a detective", ["Hana Suzuki"], "clay"],
      // Interfaces
      ["interfaces", "11:30", 40, "Empty states that help", ["Eli Moreno"], "amber"],
      ["interfaces", "12:30", 60, "Making a CLI feel human", ["Aiko Tanaka"], "teal"],
      ["interfaces", "14:00", 40, "Typography for dense tables", ["Nadine Haddad"], "coral"],
      ["interfaces", "15:00", 60, "Testing with a keyboard only", ["Ines Varga"], "violet"],
      ["interfaces", "16:30", 40, "Motion with a mute button", ["Clara Weiss"], "indigo"],
      ["interfaces", "17:30", 60, "Designing a printable calendar", ["Ravi Sen"], "fern"],
      ["interfaces", "19:00", 40, "The interface of a public archive", ["Lena Brandt"], "rose"],
      ["interfaces", "20:00", 60, "Critique circle: Real screens", ["Eli Moreno", "Nadine Haddad"], "clay"],
      // Practice
      ["practice", "11:00", 40, "Burnout is a systems problem", ["Amara Diallo"], "coral"],
      ["practice", "12:00", 60, "Writing a code of conduct that works", ["Mira Okafor"], "indigo"],
      ["practice", "13:20", 40, "The maintainer's calendar", ["Keiko Mori"], "teal"],
      ["practice", "14:20", 80, "Succession planning for small projects", ["Zuri Ndlovu", "Noor Haddad"], "amber"],
      ["practice", "16:00", 40, "Documentation as hospitality", ["Lena Brandt"], "violet"],
      ["practice", "17:00", 60, "Charging for free software, honestly", ["Piet Vermeer"], "fern"],
      ["practice", "19:00", 60, "Keynote: The next ten years of care", ["Mira Okafor"], "rose"],
      ["practice", "21:15", 45, "Open space: What do we leave behind?", ["All participants"], "slate"],
    ],
  },
  {
    id: "day-4",
    date: "2026-12-30",
    weekday: "Wednesday",
    monthDay: "December 30",
    shortWeekday: "Wed",
    shortDate: "30",
    label: "Day 4",
    theme: "Closing & next steps",
    end: "19:00",
    sessions: [
      // Systems
      ["systems", "11:30", 40, "Small teams, large systems", ["Clara Weiss"], "amber"],
      ["systems", "12:20", 60, "A postmortem of my home server", ["Pablo Ibarra"], "coral"],
      ["systems", "13:40", 40, "The last mile of a hardware project", ["Joonas Vik"], "teal"],
      ["systems", "14:40", 60, "What we learned from 100 releases", ["Tomas Lind"], "indigo"],
      ["systems", "16:00", 40, "Closing keynote: Build for repair", ["Amara Diallo"], "fern"],
      ["systems", "17:30", 60, "Town hall: What comes next?", ["Mira Okafor", "Tomas Lind"], "slate"],
      // Networks
      ["networks", "11:15", 40, "Field notes from a rural ISP", ["Jonas Vik"], "coral"],
      ["networks", "12:15", 60, "The network after the network", ["Noor Haddad"], "indigo"],
      ["networks", "13:30", 40, "Debugging with a packet capture", ["Sofia Marchetti"], "amber"],
      ["networks", "14:30", 60, "Low-power radios, high-power opinions", ["Tomasz Nowak"], "violet"],
      ["networks", "16:00", 40, "Closing keynote: Keep the wires", ["Anika Bose"], "fern"],
      ["networks", "17:30", 60, "Town hall: What comes next?", ["Mira Okafor", "Tomas Lind"], "slate"],
      // Data
      ["data", "11:30", 40, "Backing up the unbackupable", ["Hana Suzuki"], "violet"],
      ["data", "12:20", 60, "Open data for small municipalities", ["Mateo Ríos"], "teal"],
      ["data", "13:40", 40, "When your model forgets", ["Elif Kaya"], "rose"],
      ["data", "14:40", 60, "The archive at the end of the world", ["Lena Brandt"], "amber"],
      ["data", "16:00", 40, "Closing keynote: Data with a memory", ["Zuri Ndlovu"], "fern"],
      ["data", "17:30", 60, "Town hall: What comes next?", ["Mira Okafor", "Tomas Lind"], "slate"],
      // Interfaces
      ["interfaces", "11:15", 40, "A calendar is a hard interface", ["Eli Moreno"], "coral"],
      ["interfaces", "12:15", 60, "Designing for the long scroll", ["Nadine Haddad"], "violet"],
      ["interfaces", "13:30", 40, "The session card, dissected", ["Ines Varga"], "teal"],
      ["interfaces", "14:30", 60, "What paper teaches screens", ["Aiko Tanaka"], "amber"],
      ["interfaces", "16:00", 40, "Closing keynote: Interfaces that last", ["Clara Weiss"], "fern"],
      ["interfaces", "17:30", 60, "Town hall: What comes next?", ["Mira Okafor", "Tomas Lind"], "slate"],
      // Practice
      ["practice", "11:00", 40, "Thank-you notes at scale", ["Mira Okafor"], "teal"],
      ["practice", "12:00", 60, "The conference after the conference", ["Amara Diallo"], "violet"],
      ["practice", "13:20", 40, "Volunteer retrospectives", ["Noor Haddad"], "amber"],
      ["practice", "14:20", 60, "Passing the keys", ["Zuri Ndlovu"], "coral"],
      ["practice", "16:00", 40, "Closing keynote: Leave it better", ["Keiko Mori"], "fern"],
      ["practice", "17:30", 60, "Town hall: What comes next?", ["Mira Okafor", "Tomas Lind"], "slate"],
    ],
  },
];

const fpTrackById = new Map(FP_TRACKS.map((track) => [track.id, track]));
const fpDayById = new Map(FP_DAYS.map((day) => [day.id, day]));

/** @param {string} clock @param {number} minutes @returns {string} */
function fpAddMinutes(clock, minutes) {
  const [hours, mins] = clock.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** @param {number} minutes @returns {string} */
function fpFormatSlot(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** @param {string} date @param {string} clock @returns {string} */
function fpZoned(date, clock) {
  // The fixture sits in late December, when Europe/Brussels is on CET (+01:00).
  return `${date}T${clock}:00+01:00[${FP_TIME_ZONE}]`;
}

/** @param {string} text @param {string} [className] @returns {HTMLSpanElement} */
function fpSpan(text, className) {
  const node = document.createElement("span");
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

/**
 * Build the calendar events for one fixture day.
 * @param {(typeof FP_DAYS)[number]} day
 */
function fpBuildEvents(day) {
  return day.sessions.map(([trackId, start, minutes, title, speakers, tone], index) => {
    const end = fpAddMinutes(start, minutes);
    const track = fpTrackById.get(trackId);
    if (!track) throw new Error(`Unknown track: ${trackId}`);
    return {
      id: `${day.id}-${trackId}-${index + 1}`,
      resourceId: trackId,
      title,
      start: fpZoned(day.date, start),
      end: fpZoned(day.date, end),
      classNames: [`fp-event`, `fp-tone-${tone}`],
      extendedProps: {
        dayId: day.id,
        trackId,
        trackTitle: track.title,
        start,
        end,
        minutes,
        speakers,
        tone,
      },
    };
  });
}

/** @param {any} event */
function fpRenderSession({ event }) {
  const meta = event.extendedProps;
  const card = fpSpan("", "fp-card");

  const time = fpSpan("", "fp-time");
  time.append(fpSpan(meta.start, "fp-time-start"), fpSpan(`${meta.minutes}m`, "fp-time-duration"));

  const body = fpSpan("", "fp-body");
  body.append(
    fpSpan(event.title, "fp-title"),
    fpSpan(meta.speakers.join(", "), "fp-speakers"),
    fpSpan(meta.trackTitle, "fp-track"),
  );

  card.append(time, body);
  return card;
}

/**
 * @param {any} resource
 * @param {Record<string, number>} counts
 */
function fpRenderTrackHeader(resource, counts) {
  const wrap = fpSpan("", "fp-track-head");
  wrap.append(fpSpan("", `fp-track-dot fp-track-dot-${resource.id}`), fpSpan(resource.title, "fp-track-name"));
  const count = fpSpan(String(counts[resource.id] ?? 0), "fp-track-count");
  count.setAttribute("aria-label", `${counts[resource.id] ?? 0} sessions`);
  wrap.append(count);
  return wrap;
}

function fpRenderCorner() {
  const wrap = fpSpan("", "fp-corner");
  wrap.append(fpSpan("CET", "fp-corner-zone"), fpSpan("UTC+1", "fp-corner-offset"));
  return wrap;
}

/** @param {string} dayId */
function fpSetActiveDay(dayId) {
  for (const link of document.querySelectorAll("[data-day-link]")) {
    if (link.dataset.dayLink === dayId) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

function fpInit() {
  const daysRoot = document.getElementById("programme-days");
  const navRoot = document.getElementById("day-nav");
  const sessionCount = document.getElementById("fact-sessions");
  const dialog = /** @type {HTMLDialogElement} */ (document.getElementById("session-dialog"));
  if (!daysRoot || !navRoot || !dialog) return;

  // The half-hour rule painted by CSS follows the same px-per-minute scale as
  // the calendar's hour lines and event geometry.
  document.documentElement.style.setProperty("--fp-half-slot", `${FP_PX_PER_MINUTE * 30}px`);

  let totalSessions = 0;
  let rendered = 0;
  /** @type {HTMLElement[]} */
  const sections = [];

  for (const day of FP_DAYS) {
    const events = fpBuildEvents(day);
    totalSessions += events.length;

    /** @type {Record<string, number>} */
    const counts = {};
    for (const event of events) counts[event.resourceId] = (counts[event.resourceId] ?? 0) + 1;

    // --- Topbar day link ------------------------------------------------
    const navLink = document.createElement("a");
    navLink.className = "fp-topnav-link";
    navLink.href = `#${day.id}`;
    navLink.dataset.dayLink = day.id;
    navLink.setAttribute("aria-label", `Jump to ${day.weekday}, ${day.monthDay}`);
    navLink.append(fpSpan(day.shortWeekday, "fp-topnav-weekday"), fpSpan(day.shortDate, "fp-topnav-date"));
    navRoot.append(navLink);

    // --- Day section ----------------------------------------------------
    const section = document.createElement("section");
    section.className = "fp-day";
    section.id = day.id;
    section.dataset.day = day.id;
    section.setAttribute("aria-labelledby", `${day.id}-title`);

    const head = document.createElement("header");
    head.className = "fp-day-head";

    const heading = document.createElement("div");
    heading.className = "fp-day-heading";
    const kicker = document.createElement("p");
    kicker.className = "fp-day-kicker";
    kicker.append(fpSpan(day.label, "fp-day-label"), fpSpan(day.theme, "fp-day-theme"));
    const title = document.createElement("h2");
    title.id = `${day.id}-title`;
    title.textContent = `${day.weekday}, ${day.monthDay}`;
    heading.append(kicker, title);

    const count = document.createElement("p");
    count.className = "fp-day-count";
    count.append(fpSpan(String(events.length), "fp-day-count-value"), fpSpan("sessions · 5 tracks", "fp-day-count-label"));

    head.append(heading, count);

    // --- Read-only resourceDay calendar ---------------------------------
    const board = document.createElement("div");
    board.className = "fp-board";

    const calendar = document.createElement("calendar-view");
    calendar.className = "fp-calendar";
    calendar.setAttribute("view", "resourceDay");
    calendar.setAttribute("date", day.date);
    calendar.setAttribute("slot-min", FP_DAY_START);
    calendar.setAttribute("slot-max", day.end);
    calendar.configure({
      timeZone: FP_TIME_ZONE,
      locale: "en",
      editable: false,
      scroll: "page",
      allDaySlot: false,
      slotLabelInterval: 30,
      pxPerMinute: FP_PX_PER_MINUTE,
      labels: {
        calendarRegion: `Programme for ${day.weekday}, ${day.monthDay}`,
      },
      eventContent: fpRenderSession,
      resourceHeaderContent: ({ resource }) => fpRenderTrackHeader(resource, counts),
      cornerContent: ({ corner }) => (corner === "resource" ? fpRenderCorner() : null),
      slotLabelContent: ({ minutes, element }) => {
        element.dataset.hour = String(minutes % 60 === 0);
        return fpFormatSlot(minutes);
      },
    });
    calendar.resources = FP_TRACKS.map((track) => ({
      id: track.id,
      title: track.title,
      selectable: false,
      droppable: false,
    }));
    calendar.events = events;

    calendar.addEventListener(
      "calendar:render",
      () => {
        rendered += 1;
        if (rendered === FP_DAYS.length) document.documentElement.dataset.calendarReady = "";
      },
      { once: true },
    );

    board.append(calendar);
    section.append(head, board);
    daysRoot.append(section);
    sections.push(section);
  }

  if (sessionCount) sessionCount.textContent = String(totalSessions);

  // --- Active day link while the page scrolls ---------------------------
  fpSetActiveDay(FP_DAYS[0].id);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) fpSetActiveDay(entry.target.id);
        }
      },
      { rootMargin: "-35% 0px -60% 0px", threshold: 0 },
    );
    for (const section of sections) observer.observe(section);
  }

  // --- Read-only session details ---------------------------------------
  const dialogTime = document.getElementById("session-time");
  const dialogDuration = document.getElementById("session-duration");
  const dialogTrack = document.getElementById("session-track");
  const dialogTitle = document.getElementById("session-title");
  const dialogSpeakers = document.getElementById("session-speakers");
  const dialogWhen = document.getElementById("session-when");

  /**
   * @param {any} session
   */
  function openSession(session) {
    const meta = session.extendedProps;
    const day = fpDayById.get(meta.dayId);
    if (!day) return;
    dialog.classList.remove(...FP_TONES.map((tone) => `fp-tone-${tone}`));
    dialog.classList.add(`fp-tone-${meta.tone}`);
    if (dialogTime) dialogTime.textContent = meta.start;
    if (dialogDuration) dialogDuration.textContent = `${meta.minutes} min · CET`;
    if (dialogTrack) dialogTrack.textContent = `${meta.trackTitle} track`;
    if (dialogTitle) dialogTitle.textContent = session.title;
    if (dialogSpeakers) dialogSpeakers.textContent = meta.speakers.join(", ");
    if (dialogWhen) dialogWhen.textContent = `${day.weekday}, ${day.monthDay} · ${meta.start}–${meta.end}`;
    if (!dialog.open) dialog.showModal();
  }

  daysRoot.addEventListener("calendar:eventclick", (event) => {
    openSession(event.detail.event);
  });

  const closeButton = dialog.querySelector("[data-close-dialog]");
  closeButton?.addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}

fpInit();
