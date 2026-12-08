// The logic of the Summary widget: which events happen now, which start soon, the words of each
// countdown, the title filter, and what fits in the strip. This file reads no page and no network,
// so the unit tests of tests/summary.test.js run it in Node.
//
// Each time is in the time zone of the browser, as `new Date()` gives it. A countdown is the real
// time between two moments, so it stays right across midnight and across a clock change.

export const minuteMs = 60_000;
export const hourMs = 3_600_000;
const isoDay = /^\d{4}-\d{2}-\d{2}$/;

/** The limits of the `hideTitles` setting, as in the Calendar widget, so a long setting cannot freeze the widget. */
export const maxPatternLength = 500;
export const maxPatterns = 20;
export const maxTitleLength = 300;
/** The hours to look ahead when the setting is missing, and the range that the widget allows. */
export const defaultHours = 6;
export const maxHours = 24;
/** The longest text of a chat ask (round 3 plan, section 3.1). */
export const maxChatLength = 2000;

/** The day of a date in the browser's time zone, as `YYYY-MM-DD`. */
export function dayOf(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${String(date.getFullYear())}-${month}-${day}`;
}

/** The day `count` days after `day` (before it for a negative count). */
export function addDays(day, count) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** The number of days from `from` to `to`: 1 from today to tomorrow. */
export function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** The `HH:MM` of a date. */
export function clockOf(date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/** A link that a tap may open: an https address only, never a `javascript:` one. */
export function safeLink(value) {
  if (typeof value !== "string") return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

/** The calendars of `calendars.json`, as `{ id, name, color }`, or null for Eva's `null` answer. */
export function readCalendars(value) {
  if (!Array.isArray(value)) return null;
  return value
    .filter((calendar) => typeof calendar?.id === "string")
    .map((calendar) => ({
      id: calendar.id,
      name: typeof calendar.name === "string" && calendar.name !== "" ? calendar.name : "Calendar",
      color: typeof calendar.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(calendar.color) ? calendar.color : null,
    }));
}

/** The title of an event with no title: Google Calendar shows such an event as busy time. */
export const noTitle = "Busy";

function isMidnight(date) {
  return date.getHours() === 0 && date.getMinutes() === 0 && date.getSeconds() === 0 && date.getMilliseconds() === 0;
}

/**
 * The link to a Google Task in the description of an event. Google Calendar shows a task that has
 * a time as such an event, and the Calendar widget draws it as a task (guplem/eva#1198).
 */
const taskLinkPattern = /https:\/\/tasks\.google\.com\/task\/[A-Za-z0-9_-]+/;

/** The address of the Google Task that an event shows, or null when the event is no task. */
export function taskLinkOf(description) {
  return typeof description === "string" ? (taskLinkPattern.exec(description)?.[0] ?? null) : null;
}

/** The project of an event (contract 3), or null: `{ id, title, path }`. */
function projectOf(value) {
  if (typeof value !== "object" || value === null) return null;
  if (typeof value.path !== "string" || value.path === "" || value.path.startsWith("/")) return null;
  const id = typeof value.id === "string" ? value.id : value.path.split("/").pop();
  const title = typeof value.title === "string" && value.title.trim() !== "" ? value.title : id;
  return { id, title, path: value.path };
}

/**
 * The events of `events.json`, or null for Eva's `null` answer. A timed event gets `start` and
 * `end` as dates; an all-day event gets `allDay: true` with `date` and `endDate`. A timed event
 * from a midnight to a later midnight is an all-day event, as Google Calendar shows it. An event
 * that a person or a tool wrote with fewer fields is kept when it can be shown. `task` is true for
 * the event of a Google Task, whose `link` then opens the task. `done` stays false: only the tasks
 * of `eva/google-tasks/` tell a done task (see `withTasks`).
 */
export function readEvents(value) {
  if (!Array.isArray(value)) return null;
  const events = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const taskLink = taskLinkOf(item.description);
    const base = {
      id: typeof item.id === "string" ? item.id : "",
      calendarId: typeof item.calendarId === "string" ? item.calendarId : "",
      title: typeof item.title === "string" && item.title.trim() !== "" ? item.title.trim() : noTitle,
      place: typeof item.place === "string" && item.place !== "" ? item.place : null,
      link: taskLink ?? safeLink(item.link),
      task: taskLink !== null,
      done: false,
      description: typeof item.description === "string" && item.description !== "" ? item.description : null,
      project: projectOf(item.project),
    };
    if (typeof item.date === "string" && isoDay.test(item.date)) {
      const endDate = typeof item.endDate === "string" && item.endDate >= item.date ? item.endDate : item.date;
      events.push({ ...base, allDay: true, date: item.date, endDate });
      continue;
    }
    const start = new Date(typeof item.startAt === "string" ? item.startAt : Number.NaN);
    const end = new Date(typeof item.endAt === "string" ? item.endAt : Number.NaN);
    if (Number.isNaN(start.getTime())) continue;
    // An event with no end, or an end before its start, counts as a short event.
    const safeEnd = Number.isNaN(end.getTime()) || end <= start ? new Date(start.getTime() + 30 * minuteMs) : end;
    if (isMidnight(start) && isMidnight(safeEnd)) {
      events.push({ ...base, allDay: true, date: dayOf(start), endDate: dayOf(new Date(safeEnd.getTime() - 1)) });
      continue;
    }
    events.push({ ...base, allDay: false, start, end: safeEnd });
  }
  return events;
}

/** The calendar id of a task with no time, as in the Calendar widget: no Google calendar has it. */
export const tasksCalendarId = "eva-google-tasks";

/**
 * The tasks of `eva/google-tasks/tasks.json`, as `{ id, title, date, done, link, description }`,
 * or null for Eva's `null` answer. Google keeps only the day of a due date. A task with no due day
 * is dropped.
 */
export function readTasks(value) {
  if (!Array.isArray(value)) return null;
  const tasks = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    if (typeof item.dueDate !== "string" || !isoDay.test(item.dueDate)) continue;
    tasks.push({
      id: typeof item.id === "string" ? item.id : "",
      title: typeof item.title === "string" && item.title.trim() !== "" ? item.title.trim() : "Untitled task",
      date: item.dueDate,
      done: item.completed === true,
      link: safeLink(item.link),
      description: typeof item.notes === "string" && item.notes.trim() !== "" ? item.notes : null,
    });
  }
  return tasks;
}

/**
 * The Tasks API id of the task that an event shows, or null. Its link opens the task by its web id,
 * and the Tasks API id is that web id in base64url with no padding, as the Calendar widget reads it.
 */
function taskIdOf(event) {
  const webId = event.task === true && typeof event.link === "string" ? event.link.split("/").pop() : "";
  if (webId === "") return null;
  try {
    return btoa(webId).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch {
    return null;
  }
}

/**
 * The events with the tasks, as the Calendar widget joins them. The event of a task on its due day
 * keeps its time and takes `done` from the task. Each other task shows as an all-day task of its
 * due day, and an all-day event of a task drops for it, so each task shows once. With no tasks
 * (null: no input, no login or Tasks off), the events stay as they are.
 */
export function withTasks(events, tasks) {
  if (tasks === null) return events;
  const byId = new Map(tasks.map((task) => [task.id.replace(/=+$/, ""), task]));
  const timed = new Set();
  const shown = [];
  for (const event of events) {
    const id = taskIdOf(event);
    const found = id === null ? undefined : byId.get(id);
    const task =
      found !== undefined && (event.allDay ? event.date : dayOf(event.start)) === found.date ? found : undefined;
    if (task === undefined) shown.push(event);
    else if (!event.allDay && !timed.has(task)) {
      timed.add(task);
      shown.push({ ...event, done: task.done });
    }
  }
  for (const task of tasks) {
    if (timed.has(task)) continue;
    shown.push({
      id: `task-${task.id}`,
      calendarId: tasksCalendarId,
      title: task.title,
      place: null,
      link: task.link,
      description: task.description,
      project: null,
      task: true,
      done: task.done,
      allDay: true,
      date: task.date,
      endDate: task.date,
    });
  }
  return shown;
}

/**
 * The patterns of the `hideTitles` setting, as the Calendar widget reads them. A comma separates
 * two patterns, except inside `{}` or `[]`, so `a{2,3}` and `[,;]` stay whole. `\,` is a comma in a
 * pattern too. Empty patterns are dropped.
 */
export function splitPatterns(raw) {
  const parts = [];
  let current = "";
  let braces = 0;
  let inClass = false;
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (char === "\\" && index + 1 < raw.length) {
      current += char + raw[index + 1];
      index += 1;
      continue;
    }
    if (inClass) {
      if (char === "]") inClass = false;
    } else if (char === "[") inClass = true;
    else if (char === "{") braces += 1;
    else if (char === "}") braces = Math.max(0, braces - 1);
    else if (char === "," && braces === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/**
 * Whether a regular expression may take very long on some titles: a repeated group that holds a
 * repeat itself, such as `(a+)+` or `(\w*\s?)*`, can try an exponential number of ways. Such a
 * pattern is matched as plain text instead.
 */
export function isSlowPattern(pattern) {
  const groups = [{ repeats: false }];
  let closed = null;
  let index = 0;
  while (index < pattern.length) {
    const char = pattern[index];
    let repeat = char === "*" || char === "+";
    let length = 1;
    if (char === "{") {
      const bound = /^\{(\d+)(,(\d*))?\}/.exec(pattern.slice(index));
      if (bound !== null) {
        length = bound[0].length;
        const most = bound[2] === undefined ? Number(bound[1]) : bound[3] === "" ? Infinity : Number(bound[3]);
        repeat = most > 1;
      }
    }
    if (repeat) {
      if (closed?.repeats === true) return true;
      groups[groups.length - 1].repeats = true;
      closed = null;
      index += length;
      continue;
    }
    closed = null;
    if (char === "\\") index += 2;
    else if (char === "[") {
      index += 1;
      while (index < pattern.length && pattern[index] !== "]") index += pattern[index] === "\\" ? 2 : 1;
      index += 1;
    } else if (char === "(") {
      groups.push({ repeats: false });
      index += 1;
    } else if (char === ")") {
      if (groups.length > 1) {
        closed = groups.pop();
        if (closed.repeats) groups[groups.length - 1].repeats = true;
      }
      index += 1;
    } else index += 1;
  }
  return false;
}

function escapeExpression(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compilePattern(text) {
  const literal = new RegExp(escapeExpression(text), "i");
  if (isSlowPattern(text)) return literal;
  try {
    return new RegExp(text, "i");
  } catch {
    // An invalid expression is plain text: a typo hides what it says, not every event.
    return literal;
  }
}

/**
 * The `hideTitles` setting as a test of a title: true hides the event. As in the Calendar widget,
 * the setting holds regular expressions, read without case and separated by commas. A pattern that
 * is not valid, or that could be slow, is plain text. An empty setting hides nothing. The widget
 * reads the first `maxPatternLength` characters, the first `maxPatterns` patterns, and the first
 * `maxTitleLength` characters of a title.
 */
export function titleFilter(source) {
  if (typeof source !== "string") return () => false;
  const patterns = splitPatterns(source.slice(0, maxPatternLength)).slice(0, maxPatterns).map(compilePattern);
  if (patterns.length === 0) return () => false;
  return (title) => {
    const text = String(title).slice(0, maxTitleLength);
    return patterns.some((pattern) => pattern.test(text));
  };
}

/** The limits of the `hideCalendars` setting, so a long setting cannot slow the widget. */
export const maxCalendarsLength = 2000;
export const maxCalendars = 100;

/**
 * The `hideCalendars` setting as a test of a calendar id: true hides each event of the calendar. The
 * setting holds calendar names or ids, separated by commas, read whole and without case. A name
 * hides each calendar of `calendars` (`[{ id, name }]`, or null before they load) with that name.
 * An empty setting hides nothing.
 */
export function calendarFilter(source, calendars) {
  if (typeof source !== "string") return () => false;
  const words = new Set(
    source
      .slice(0, maxCalendarsLength)
      .split(",")
      .map((word) => word.trim().toLowerCase())
      .filter((word) => word !== "")
      .slice(0, maxCalendars),
  );
  if (words.size === 0) return () => false;
  const ids = new Set(words);
  for (const calendar of calendars ?? []) {
    if (typeof calendar?.name === "string" && words.has(calendar.name.trim().toLowerCase()))
      ids.add(String(calendar.id).toLowerCase());
  }
  return (calendarId) => ids.has(String(calendarId).toLowerCase());
}

/** The hours to look ahead, from the setting: a whole number from 1 to 24, 6 when not given. */
export function hoursAhead(value) {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) return defaultHours;
  return Math.max(1, Math.min(maxHours, Math.round(number)));
}

/** The mock events move with the clock: the shift, to the minute, from `anchor` to `now`. */
export function exampleShift(anchor, now) {
  const start = new Date(anchor).getTime();
  return Math.floor(now.getTime() / minuteMs) * minuteMs - start;
}

/**
 * The example events of the demo, moved by `shift` milliseconds, so they always sit around now: one
 * runs now, and two start soon. An all-day event and a mock task move by whole days, from the day
 * of `anchor`.
 */
export function moveExample(value, anchor, shift) {
  if (!Array.isArray(value)) return value;
  const anchorDate = new Date(anchor);
  const days = daysBetween(dayOf(anchorDate), dayOf(new Date(anchorDate.getTime() + shift)));
  const moveTime = (text) =>
    typeof text === "string" && !Number.isNaN(Date.parse(text))
      ? new Date(Date.parse(text) + shift).toISOString()
      : text;
  const moveDay = (text) => (typeof text === "string" && isoDay.test(text) ? addDays(text, days) : text);
  return value.map((event) => ({
    ...event,
    ...("date" in event ? { date: moveDay(event.date), endDate: moveDay(event.endDate) } : {}),
    ...("startAt" in event ? { startAt: moveTime(event.startAt), endAt: moveTime(event.endAt) } : {}),
    ...("dueDate" in event ? { dueDate: moveDay(event.dueDate) } : {}),
  }));
}

/**
 * What the widget shows at `now`:
 *
 * - `now`: the timed events that run now, the one that ends first first.
 * - `soon`: the timed events that start within `hours`, the first first.
 * - `allDay`: the all-day events of today, when `showAllDay` is on.
 * - `later`: the first timed event of today or tomorrow after the hours, else null.
 * - `next`: `later` when nothing starts soon, else null.
 *
 * `hidden(title)` hides an event by its title (the `hideTitles` setting), and
 * `hiddenCalendar(calendarId)` by its calendar (the `hideCalendars` setting).
 */
export function agenda(
  events,
  now,
  { hours = defaultHours, showAllDay = false, hidden = () => false, hiddenCalendar = () => false } = {},
) {
  const time = now.getTime();
  const horizon = time + hours * hourMs;
  const today = dayOf(now);
  const shown = events.filter((event) => !hidden(event.title) && !hiddenCalendar(event.calendarId));
  const timed = shown.filter((event) => !event.allDay).sort((a, b) => a.start - b.start || a.end - b.end);
  const running = timed
    .filter((event) => event.start.getTime() <= time && event.end.getTime() > time)
    .sort((a, b) => a.end - b.end);
  const soon = timed.filter((event) => event.start.getTime() > time && event.start.getTime() <= horizon);
  const allDay = showAllDay
    ? shown.filter((event) => event.allDay && event.date <= today && event.endDate >= today)
    : [];
  const tomorrow = addDays(today, 1);
  const later = timed.find((event) => event.start.getTime() > horizon && dayOf(event.start) <= tomorrow) ?? null;
  return { now: running, soon, allDay, next: soon.length > 0 ? null : later, later };
}

/** A span of minutes as words: "25 min", "1 h", "1 h 40 min". */
function spanWords(minutes) {
  if (minutes < 60) return `${String(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`;
}

/** The time until a start: "now", "in 5 min", "in 1 h 40 min". A started minute counts as a whole one. */
export function untilWords(milliseconds) {
  const minutes = Math.ceil(milliseconds / minuteMs);
  return minutes <= 0 ? "now" : `in ${spanWords(minutes)}`;
}

/** The time until an end: "ends in 25 min", "ends in 2 h", or "ends now". */
export function endsWords(milliseconds) {
  const minutes = Math.ceil(milliseconds / minuteMs);
  return minutes <= 0 ? "ends now" : `ends in ${spanWords(minutes)}`;
}

/** The calm line when nothing starts soon: "Nothing in the next 6 hours", "Nothing in the next hour". */
export function calmWords(hours) {
  return hours === 1 ? "Nothing in the next hour" : `Nothing in the next ${String(hours)} hours`;
}

/** The next event after the calm line: "Next: Dinner at 20:00", "Next: Standup tomorrow at 09:00". */
export function nextWords(event, now) {
  if (event === null || event === undefined) return "Nothing else today or tomorrow";
  const day = dayOf(event.start) === dayOf(now) ? "" : " tomorrow";
  return `Next: ${event.title}${day} at ${clockOf(event.start)}`;
}

/** The time span of an event: "10:00–12:45", or "All day". */
export function spanOf(event) {
  return event.allDay ? "All day" : `${clockOf(event.start)}–${clockOf(event.end)}`;
}

/**
 * How many items fit in `space` pixels, each `item` wide with `gap` between, when a "+N" chip of
 * `more` pixels must show after them if some do not fit. Never less than 0.
 */
export function slotsFor(total, space, { item, gap = 0, more = 0 }) {
  if (total <= 0) return 0;
  if (total * item + (total - 1) * gap <= space) return total;
  return Math.max(0, Math.min(total - 1, Math.floor((space - more) / (item + gap))));
}

/** The first `slots` items, and how many stay out for the "+N" chip. */
export function fitSlots(items, slots) {
  const count = Math.max(0, Math.min(items.length, Math.floor(slots)));
  return { shown: items.slice(0, count), more: items.length - count };
}

/**
 * The bars of a timeline from `from` to `to` (dates): each timed event that touches it, with `left`
 * and `width` as shares of the line, in the first lane that is free. Returns `{ bars, lanes }`.
 */
export function timelineBars(events, from, to) {
  const start = from.getTime();
  const span = to.getTime() - start;
  const laneEnds = [];
  const bars = events
    .filter((event) => !event.allDay && event.end.getTime() > start && event.start.getTime() < to.getTime())
    .sort((a, b) => a.start - b.start)
    .map((event) => {
      const left = Math.max(0, (event.start.getTime() - start) / span);
      const right = Math.min(1, (event.end.getTime() - start) / span);
      let lane = laneEnds.findIndex((end) => end <= left);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = right;
      return { event, left, width: Math.max(0, right - left), lane };
    });
  return { bars, lanes: laneEnds.length };
}

/** The text that "Start a chat about this event" puts in Eva's message box, 2000 characters at most. */
export function chatText(event, now) {
  const when = event.allDay
    ? `${event.date === dayOf(now) ? "today" : event.date}, all day`
    : `${dayOf(event.start) === dayOf(now) ? "today" : dayOf(event.start)} ${spanOf(event)}`;
  const parts = [`Let us talk about my ${event.task === true ? "task" : "event"} "${event.title}" (${when}`];
  if (event.place !== null) parts.push(`, ${event.place}`);
  parts.push(").");
  if (event.project !== null) parts.push(` It belongs to my project "${event.project.title}" (${event.project.path}).`);
  if (event.description !== null) parts.push(`\n\nIts description: ${event.description}`);
  const text = parts.join("");
  if (text.length <= maxChatLength) return text;
  // Cut in UTF-16 units, as a JavaScript string counts, never in the middle of a character.
  const cut = text.slice(0, maxChatLength - 1).replace(/[\uD800-\uDBFF]$/, "");
  return `${cut}…`;
}
