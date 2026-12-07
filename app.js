"use strict";

const STORE_KEY = "daymark.planner.v1";
const MINUTES_PER_DAY = 24 * 60;
const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const NEAR_DEADLINE_LABELS = ["Tomorrow", "Overmorrow"];
const POMODORO_DURATIONS = { focus: 25 * 60_000, short: 5 * 60_000, long: 15 * 60_000 };
const DEFAULT_POMODORO = {
  phase: "focus",
  taskId: "",
  startedAt: null,
  remainingMs: POMODORO_DURATIONS.focus,
  intervals: [],
  completedFocus: 0,
};
const views = {
  tasks: { title: "Tasks", primaryAction: "new-task" },
  calendar: { title: "Calendar", primaryAction: "new-event" },
  habits: { title: "Habits", primaryAction: "new-habit" },
  pomodoro: { title: "Pomodoro", primaryAction: "pomodoro-action" },
};

const icons = {
  brand: '<rect x="5" y="6.5" width="14" height="13" rx="2.5"/><path d="M8 4v5m8-5v5m-7 5 2 2 4-4"/>',
  list: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="m7 11.5 2.5 2.5 6-6"/>',
  calendar: '<rect x="3.5" y="5.5" width="17" height="15" rx="3"/><path d="M7.5 3.5v4m9-4v4M3.5 10h17"/>',
  repeat: '<path d="m17 3 4 4-4 4m4-4H7a3 3 0 0 0-3 3v1m3 10-4-4 4-4m-4 4h14a3 3 0 0 0 3-3v-1"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9m-8 12a2 2 0 0 0 4 0"/>',
  workspace: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M9 4.5v15"/>',
  folder: '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2H18.5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  inbox: '<path d="M4 12 6.5 6h11l2.5 6v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 12h5l1.5 2h3l1.5-2h5"/>',
  device: '<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M8 20h8m-4-3.5V20"/>',
  sparkles: '<path d="M12 2.5 13.9 8l5.6 2-5.6 2-1.9 5.5-2-5.5-5.5-2L10 8zM19 14v6m-3-3h6M5 13v6m-3-3h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
  done: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  edit: '<path d="m14 5 5 5m-13 8-1 1 1-5 9.5-9.5a2.8 2.8 0 0 1 4 4L10 18z"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  trash: '<path d="M4.5 6.5h15m-10-2h5m-8 2 .8 13h9.4l.8-13M10 10v6m4-6v6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

const byId = (id) => document.getElementById(id);
const habitDayInputs = [...byId("habit-repeat").querySelectorAll("input")];
const makeId = () => crypto.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);

const dateFormat = {
  full: new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
  top: new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }),
  weekday: new Intl.DateTimeFormat("en-GB", { weekday: "long" }),
  agenda: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }),
  month: new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }),
  monthShort: new Intl.DateTimeFormat("en-GB", { month: "short" }),
  weekdayShort: new Intl.DateTimeFormat("en-GB", { weekday: "short" }),
  short: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }),
  shortYear: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }),
};

function dateAt(year, month, day) {
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
}

function dateKey(date) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function fromKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return dateAt(year, month - 1, day);
}

function addDays(date, amount) {
  return dateAt(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}

function inDateRange(date) {
  return date.getFullYear() >= 1 && date.getFullYear() <= 9999;
}

let today = dateKey(new Date());
let selectedDate = today;
let calendarMode = "month";
let taskFilter = "all";
let taskScope = { kind: "all", id: "" };
let view = "tasks";
let storageAvailable = true;
let editing = null;
let editorOpener = null;
let undoAction = null;
let habitReminderDate = "";
const dismissedHabitReminders = new Set();
let visibleHabitReminders = [];
let cloud = null;
let cloudAccount = null;
let authReady = false;
let authBusy = false;
let authMessage = "";
let plannerGeneration = 0;

function emptyPlanner() {
  return { version: 1, tasks: [], events: [], habits: [], areas: [], projects: [] };
}

function exampleState() {
  const inDays = (days) => dateKey(addDays(fromKey(today), days));
  return {
    version: 1,
    tasks: [
      { id: "example-task-1", title: "Review project notes", date: today, done: false, sample: true },
      { id: "example-task-2", title: "Send weekly update", date: today, done: false, sample: true },
      { id: "example-task-3", title: "Review next week’s priorities", date: inDays(2), done: false, sample: true },
      { id: "example-task-4", title: "Book a project check-in", date: inDays(5), done: false, sample: true },
      { id: "example-task-5", title: "Organise reading list", date: "", done: false, sample: true },
      { id: "example-task-6", title: "Outline project milestones", date: inDays(-1), done: true, sample: true },
      { id: "example-task-7", title: "Set up weekly planner", date: "", done: true, sample: true },
    ],
    events: [
      { id: "example-event-1", title: "Weekly planning", date: inDays(1), start: "10:00", end: "10:30", sample: true },
      { id: "example-event-2", title: "Team check-in", date: inDays(4), start: "14:00", end: "", sample: true },
    ],
  };
}

function readGuestState() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE_KEY));
    if (stored?.version === 1 && Array.isArray(stored.tasks) && Array.isArray(stored.events)) {
      return stored;
    }
  } catch {
    storageAvailable = false;
  }
  return null;
}

function saveGuestState(value) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(value));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
}

const storedState = readGuestState();
let guestState = storedState ?? exampleState();
let state = guestState;
if (!storedState) saveGuestState(guestState);

function applyChange(current, change) {
  const now = Date.now();
  const details = {};
  const planner = change(completePomodoro(current, now), now, details);
  return { planner, details };
}

function acceptCloudPlanner(account, snapshot) {
  if (snapshot.revision <= account.revision) return;
  account.revision = snapshot.revision;
  state = snapshot.planner;
  render();
  refreshTaskTime();
  if (editing) validateEditor();
}

function showSaveError(message) {
  const error = byId("editor-error");
  if (byId("editor").open && error) {
    error.textContent = message;
    error.hidden = false;
  } else if (undoAction) {
    byId("toast-message").textContent = message;
  } else {
    showToast(message);
  }
}

function clearEditorError() {
  const error = byId("editor-error");
  if (error) error.hidden = true;
}

async function updateCloudState(account, change, quiet) {
  if (!account.online || account.revision < 0 || navigator.onLine === false) {
    if (!quiet) {
      render();
      showSaveError(account.revision < 0 && !account.failed
        ? "Wait for your account planner to load."
        : "Reconnect to sync before saving.");
    }
    return null;
  }

  account.pending++;
  renderSyncStatus();
  try {
    const result = await cloud.update(account.uid, (current) => applyChange(current, change));
    if (cloudAccount !== account) return null;
    const displayedRevision = account.revision;
    acceptCloudPlanner(account, result);
    if (account.revision === displayedRevision) render();
    return result.details;
  } catch (error) {
    if (cloudAccount === account && !quiet) {
      render();
      showSaveError(error?.code === "planner-too-large" ? error.message : "Couldn’t save to your account. Try again.");
    }
    return null;
  } finally {
    account.pending--;
    renderSyncStatus();
  }
}

async function updateState(change, { quiet = false } = {}) {
  if (cloudAccount) return updateCloudState(cloudAccount, change, quiet);
  const generation = plannerGeneration;
  let applied = false;
  const apply = () => {
    applied = true;
    if (generation !== plannerGeneration) return null;
    const latest = storageAvailable ? (readGuestState() ?? guestState) : guestState;
    const result = applyChange(latest, change);
    state = guestState = result.planner;
    saveGuestState(guestState);
    render();
    return result.details;
  };
  if (navigator.locks) {
    try {
      return await navigator.locks.request(STORE_KEY, apply);
    } catch (error) {
      if (applied) throw error;
    }
  }
  return apply();
}

function pomodoroFor(planner = state) {
  return planner.pomodoro ?? DEFAULT_POMODORO;
}

function pomodoroRemaining(timer, now) {
  if (timer.startedAt === null) return timer.remainingMs;
  return Math.max(0, timer.remainingMs - Math.max(0, now - timer.startedAt));
}

function pausePomodoro(timer, now) {
  if (timer.startedAt === null) return timer;
  const remainingMs = pomodoroRemaining(timer, now);
  const end = timer.startedAt + timer.remainingMs - remainingMs;
  const intervals = timer.phase === "focus" && end > timer.startedAt
    ? [...timer.intervals, [timer.startedAt, end]]
    : timer.intervals;
  return { ...timer, startedAt: null, remainingMs, intervals };
}

function newPomodoroPhase(timer, phase) {
  return { ...timer, phase, startedAt: null, remainingMs: POMODORO_DURATIONS[phase], intervals: [] };
}

function focusRecord(timer) {
  return { id: makeId(), taskId: timer.taskId, intervals: timer.intervals };
}

function recordPomodoro(planner, timer) {
  const next = { ...planner, pomodoro: { ...timer, intervals: [] } };
  if (timer.intervals.length && planner.tasks.some((task) => task.id === timer.taskId)) {
    next.focusSessions = [...(planner.focusSessions ?? []), focusRecord(timer)];
  }
  return next;
}

function completePomodoro(planner, now) {
  const timer = pomodoroFor(planner);
  if (timer.startedAt === null || pomodoroRemaining(timer, now) > 0) return planner;
  const complete = pausePomodoro(timer, now);
  if (timer.phase === "focus") complete.completedFocus++;
  return recordPomodoro(planner, complete);
}

function resetPomodoro(planner, now, phase) {
  const timer = pomodoroFor(planner);
  const saved = recordPomodoro(planner, pausePomodoro(timer, now));
  return { ...saved, pomodoro: newPomodoroPhase(saved.pomodoro, phase) };
}

function dueLabel(key) {
  if (key === today) return "Today";
  const current = fromKey(today);
  const soon = NEAR_DEADLINE_LABELS.find((_, index) => key === dateKey(addDays(current, index + 1)));
  if (soon) return soon;
  const date = fromKey(key);
  const format = date.getFullYear() === current.getFullYear() ? "short" : "shortYear";
  return dateFormat[format].format(date);
}

function eventTime(event) {
  if (!event.start) return "All day";
  return event.end ? `${event.start}–${event.end}` : event.start;
}

function sessionTimestamp(day, time) {
  const date = fromKey(day);
  const [hours, minutes] = time.split(":").map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date.getHours() === hours && date.getMinutes() === minutes ? date.getTime() : NaN;
}

// Merge overlapping blocks so each second is counted once for a task.
function coveredTime(blocks, until = Infinity) {
  let duration = 0;
  let coveredUntil = -Infinity;
  for (const [start, end] of blocks.sort((a, b) => a[0] - b[0])) {
    const from = Math.max(start, coveredUntil);
    const to = Math.min(end, until);
    if (to <= from) continue;
    duration += to - from;
    coveredUntil = to;
  }
  return Math.floor(duration / 1_000);
}

function taskTimes(now = Date.now()) {
  const groups = new Map();
  const blocksFor = (taskId) => {
    if (!groups.has(taskId)) groups.set(taskId, { booked: [], focused: [] });
    return groups.get(taskId);
  };
  for (const { taskId, date, start, end } of state.events) {
    if (!taskId || !date || !start || !end) continue;
    const from = sessionTimestamp(date, start);
    const to = sessionTimestamp(date, end);
    if (!(to > from)) continue;
    blocksFor(taskId).booked.push([from, to]);
  }
  for (const record of state.focusSessions ?? []) {
    blocksFor(record.taskId).focused.push(...record.intervals);
  }
  const timer = pomodoroFor();
  if (timer.phase === "focus" && timer.taskId && (timer.startedAt !== null || timer.intervals.length)) {
    blocksFor(timer.taskId).focused.push(...pausePomodoro(timer, now).intervals);
  }

  const times = new Map();
  for (const [taskId, { booked, focused }] of groups) {
    const scheduled = coveredTime(booked);
    const elapsed = coveredTime([...booked, ...focused], now);
    times.set(taskId, { scheduled, elapsed, remaining: Math.max(0, scheduled - elapsed) });
  }
  return times;
}

function durationLabel(seconds) {
  if (seconds > 0 && seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest}m`;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function timeBreakdown({ scheduled = 0, elapsed = 0, remaining = 0 } = {}) {
  return `
    <div><dt>Scheduled</dt><dd>${durationLabel(scheduled)}</dd></div>
    <div><dt>Elapsed</dt><dd>${durationLabel(elapsed)}</dd></div>
    <div><dt>Remaining</dt><dd>${durationLabel(remaining)}</dd></div>`;
}

function refreshTaskTime(now = Date.now()) {
  const summaries = document.querySelectorAll("[data-time-task]");
  if (!summaries.length) return;
  const times = taskTimes(now);
  for (const summary of summaries) {
    const content = timeBreakdown(times.get(summary.dataset.timeTask));
    if (summary.innerHTML !== content) summary.innerHTML = content;
  }
}

function entryMeta(entry) {
  if (entry.kind === "session") return `Task session · ${eventTime(entry)}`;
  if (entry.kind === "event") return `Event · ${eventTime(entry)}`;
  if (entry.kind === "focus") return `Focus time · ${eventTime(entry)}`;
  if (entry.kind === "habit") {
    const label = entry.type === "action" ? "Habit reminder" : "Habit";
    return `${label} · ${eventTime(entry)}${habitRepeatLabel(entry)}${entry.done ? " · Done" : ""}`;
  }
  return entry.done ? "Completed task" : "Task deadline";
}

function compareEntries(a, b) {
  return a.date.localeCompare(b.date) ||
    (a.start || "").localeCompare(b.start || "") ||
    a.title.localeCompare(b.title);
}

function datedEntries() {
  const taskTitles = new Map(state.tasks.map((task) => [task.id, task.title]));
  const events = state.events
    .filter((event) => !event.taskId || taskTitles.has(event.taskId))
    .map((event) => event.taskId
      ? { ...event, title: taskTitles.get(event.taskId), kind: "session" }
      : { ...event, kind: "event" });
  return [
    ...state.tasks.filter((task) => task.date).map((task) => ({ ...task, kind: "task" })),
    ...events,
  ];
}

function habitOccursOn(habit, date, weekday = fromKey(date).getDay()) {
  return habit.startDate <= date && date <= habit.endDate && habit.weekdays.includes(weekday);
}

function habitRepetitions(habit) {
  return [{
    id: habit.repetitionId ?? habit.id,
    start: habit.start,
    end: habit.type === "action" ? "" : habit.end,
    completedDates: habit.completedDates ?? [],
  }, ...(habit.additionalRepetitions ?? [])];
}

function withHabitRepetitions(habit, repetitions) {
  const [first, ...additionalRepetitions] = repetitions;
  // The first repetition uses the original habit fields for existing planners.
  return {
    ...habit,
    repetitionId: first.id,
    start: first.start,
    end: first.end || first.start,
    completedDates: first.completedDates,
    additionalRepetitions,
  };
}

function habitEntries(date, weekday = fromKey(date).getDay()) {
  return (state.habits ?? [])
    .filter((habit) => habitOccursOn(habit, date, weekday))
    .flatMap((habit) => {
      const repetitions = habitRepetitions(habit);
      return repetitions.map((repetition, index) => ({
        id: habit.id,
        title: habit.title,
        start: repetition.start,
        end: repetition.end,
        date,
        kind: "habit",
        type: habit.type ?? "activity",
        repetitionId: repetition.id,
        repetitionNumber: index + 1,
        repetitionCount: repetitions.length,
        done: repetition.completedDates.includes(date),
      }));
    });
}

function habitRepeatLabel(entry) {
  return entry.repetitionCount > 1 ? ` · Repeat ${entry.repetitionNumber} of ${entry.repetitionCount}` : "";
}

function minuteOfDay(date) {
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60 + date.getMilliseconds() / 60_000;
}

function minuteFromTime(time) {
  const [hours, minutes, seconds = 0] = time.split(":").map(Number);
  return hours * 60 + minutes + seconds / 60;
}

function calendarTime(minutes, showSeconds = false) {
  const seconds = Math.floor(minutes * 60 + 0.000001);
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60];
  if (showSeconds) parts.push(seconds % 60);
  return parts.map((part) => String(part).padStart(2, "0")).join(":");
}

function midnight(date) {
  const start = new Date(date);
  return start.setHours(0, 0, 0, 0);
}

function calendarFocusEntries(first, last, now) {
  const taskTitles = new Map(state.tasks.map((task) => [task.id, task.title]));
  const records = [...(state.focusSessions ?? [])];
  const timer = pomodoroFor();
  if (timer.phase === "focus" && timer.taskId) records.push(pausePomodoro(timer, now));

  const from = midnight(first);
  const until = Math.min(midnight(addDays(last, 1)), now);
  const entries = [];
  for (const { taskId, intervals } of records) {
    if (!taskTitles.has(taskId)) continue;
    for (const [start, end] of intervals) {
      const limit = Math.min(end, until);
      let cursor = Math.max(start, from);
      while (cursor < limit) {
        const date = new Date(cursor);
        const dayEnd = midnight(addDays(date, 1));
        const to = Math.min(limit, dayEnd);
        const startMinute = minuteOfDay(date);
        const endMinute = to === dayEnd ? MINUTES_PER_DAY : minuteOfDay(new Date(to));
        const showSeconds = Math.floor(startMinute) === Math.floor(endMinute);
        entries.push({
          id: `${taskId}:${cursor}`,
          taskId,
          title: taskTitles.get(taskId),
          kind: "focus",
          date: dateKey(date),
          start: calendarTime(startMinute, showSeconds),
          end: calendarTime(endMinute, showSeconds),
          startMinute,
          // A focus interval can span the repeated hour when clocks go back.
          endMinute: endMinute > startMinute ? endMinute : Math.min(MINUTES_PER_DAY, startMinute + (to - cursor) / 60_000),
        });
        cursor = to;
      }
    }
  }
  return entries;
}

function renderMetrics(tasks) {
  const open = tasks.filter((task) => !task.done);
  const completed = tasks.length - open.length;
  const dueToday = open.filter((task) => task.date === today).length;
  const percent = tasks.length ? Math.round(completed * 100 / tasks.length) : 0;

  byId("task-metrics").innerHTML = [
    { title: "Open tasks", value: open.length, icon: "list", tone: "violet" },
    { title: "Due today", value: dueToday, icon: "clock", tone: "amber" },
    { title: "Completed", value: completed, icon: "done", tone: "green" },
  ].map((metric) => `
    <div class="metric">
      <span class="metric-icon tone-${metric.tone}">${icon(metric.icon)}</span>
      <div class="metric-details"><span class="metric-label">${metric.title}</span><strong class="metric-value">${metric.value}</strong></div>
    </div>`).join("");

  byId("task-progress").innerHTML = `
    <div><h2 id="progress-title">Task progress</h2><p>${completed} of ${tasks.length} tasks completed</p></div>
    <div class="progress-ring" style="--progress: ${percent}%" aria-hidden="true"><span>${percent}%</span></div>`;
}

function taskGroupIndex(task) {
  if (task.done) return 4;
  if (!task.date) return 3;
  if (task.date < today) return 0;
  return task.date === today ? 1 : 2;
}

function tasksInScope() {
  if (taskScope.kind === "all") return state.tasks;
  if (taskScope.kind === "project") return state.tasks.filter((task) => task.projectId === taskScope.id);
  const projects = state.projects ?? [];
  if (taskScope.kind === "unassigned") {
    const projectIds = new Set(projects.map((project) => project.id));
    return state.tasks.filter((task) => !projectIds.has(task.projectId));
  }
  const projectIds = new Set(projects.filter((project) => project.areaId === taskScope.id).map((project) => project.id));
  return state.tasks.filter((task) => projectIds.has(task.projectId));
}

function organizationScope(kind, id, title, count, symbol) {
  const active = taskScope.kind === kind && taskScope.id === id;
  const name = escapeHtml(title);
  const taskCount = count === 1 ? "open task" : "open tasks";
  return `<button type="button" class="organization-scope" data-task-scope="${kind}" data-scope-id="${escapeHtml(id)}"
    data-focus-key="${escapeHtml(`scope:${kind}:${id}`)}" aria-pressed="${active}" title="${name}" aria-label="${name}, ${count} ${taskCount}">
    ${icon(symbol)}<span class="organization-name">${name}</span><span class="organization-count" aria-hidden="true">${count}</span>
  </button>`;
}

function organizationEdit(kind, item) {
  return `<button type="button" class="icon-button edit-button" ${itemEditorAttrs({ ...item, kind }, "organization")}
    aria-label="Edit ${kind} ${escapeHtml(item.title)}">${icon("edit")}</button>`;
}

function renderOrganization() {
  const areas = [...(state.areas ?? [])].sort((a, b) => a.title.localeCompare(b.title));
  const projects = [...(state.projects ?? [])].sort((a, b) => a.title.localeCompare(b.title));
  const areaIds = new Set(areas.map((area) => area.id));
  const projectIds = new Set(projects.map((project) => project.id));
  const open = state.tasks.filter((task) => !task.done);
  const counts = new Map();
  for (const task of open) {
    const key = projectIds.has(task.projectId) ? task.projectId : "";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const projectRows = (items) => items.map((project) => `<div class="organization-line">
      ${organizationScope("project", project.id, project.title, counts.get(project.id) ?? 0, "folder")}
      ${organizationEdit("project", project)}
    </div>`).join("");
  const groups = areas.map((area) => {
    const children = projects.filter((project) => project.areaId === area.id);
    const count = children.reduce((total, project) => total + (counts.get(project.id) ?? 0), 0);
    const areaId = escapeHtml(area.id);
    const addProject = `data-new-project="${areaId}" data-focus-key="new-project:${areaId}"`;
    return `<div class="organization-group" role="group" aria-label="${escapeHtml(area.title)}">
      <div class="organization-line area">
        ${organizationScope("area", area.id, area.title, count, "workspace")}
        ${children.length ? `<button type="button" class="icon-button" ${addProject} aria-label="New project in ${escapeHtml(area.title)}" title="New project">${icon("plus")}</button>` : "<span></span>"}
        ${organizationEdit("area", area)}
      </div>
      <div class="organization-projects">
        ${children.length ? projectRows(children) : `<button type="button" class="organization-scope organization-add" ${addProject}>${icon("plus")}New project</button>`}
      </div>
    </div>`;
  }).join("");
  const unfiled = projects.filter((project) => !areaIds.has(project.areaId));
  byId("task-organization").innerHTML = `
    ${organizationScope("all", "", "All tasks", open.length, "list")}
    ${organizationScope("unassigned", "", "Unassigned", counts.get("") ?? 0, "inbox")}
    <div class="organization-areas">
      ${groups || '<p class="organization-empty">No areas yet.</p>'}
      ${unfiled.length ? `<div class="organization-group" role="group" aria-label="Projects without an area">
        <h3 class="organization-unfiled">No area</h3><div class="organization-projects">${projectRows(unfiled)}</div>
      </div>` : ""}
    </div>`;
}

function setOrganizationExpanded(expanded) {
  byId("task-organization").classList.toggle("expanded", expanded);
  byId("organization-toggle").setAttribute("aria-expanded", String(expanded));
}

function taskRow(task, time, project) {
  const title = escapeHtml(task.title);
  const id = escapeHtml(task.id);
  const label = task.date ? dueLabel(task.date) : "";
  let dateTone = "";
  if (!task.done && task.date) {
    if (task.date === today) dateTone = "is-today";
    else if (task.date < today) dateTone = "is-overdue";
    else if (NEAR_DEADLINE_LABELS.includes(label)) dateTone = "is-soon";
  }
  const fullDate = task.date ? dateFormat.full.format(fromKey(task.date)) : "";
  const deadline = task.date
    ? `<time class="date-badge ${dateTone}" datetime="${task.date}" title="${fullDate}" aria-label="Deadline ${label}, ${fullDate}">${icon("calendar")}${label}</time>`
    : "<span></span>";
  return `
    <li class="task-row ${task.done ? "is-done" : ""}">
      <input class="task-check" type="checkbox" data-task-id="${id}" aria-label="${title}" ${task.done ? "checked" : ""}>
      <span class="task-description"><span class="item-title">${title}</span>${project ? `<span class="item-meta">${escapeHtml(project)}</span>` : ""}</span>
      ${deadline}
      <button type="button" class="icon-button edit-button" data-edit="task" data-id="${id}" aria-label="Edit ${title}">${icon("edit")}</button>
      ${time ? `<dl class="task-time task-time-inline" data-time-task="${id}" aria-label="Task time for ${title}">${timeBreakdown(time)}</dl>` : ""}
    </li>`;
}

function renderTaskList(tasks) {
  for (const button of byId("task-filters").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === taskFilter));
  }
  const visible = tasks.filter((task) => taskFilter === "all" || Boolean(task.done) === (taskFilter === "completed"))
    .sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || (a.date || "9999-12-31").localeCompare(b.date || "9999-12-31"));
  const projects = state.projects ?? [];
  const projectLabels = new Map();
  if (taskScope.kind === "all") {
    const areaNames = new Map((state.areas ?? []).map((area) => [area.id, area.title]));
    for (const project of projects) projectLabels.set(project.id, [areaNames.get(project.areaId), project.title].filter(Boolean).join(" / "));
  }
  let groups;
  if (taskScope.kind === "area") {
    groups = projects.filter((project) => project.areaId === taskScope.id)
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((project) => ({ label: project.title, tasks: visible.filter((task) => task.projectId === project.id) }));
  } else {
    groups = ["Overdue", "Today", "Upcoming", "No deadline", "Completed"].map((label) => ({ label, tasks: [] }));
    for (const task of visible) groups[taskGroupIndex(task)].tasks.push(task);
  }
  const times = taskTimes();
  const content = groups.filter((group) => group.tasks.length).map((group) => `
    <section class="task-group">
      <h3>${escapeHtml(group.label)}</h3><ul class="task-rows">${group.tasks.map((task) => taskRow(task, times.get(task.id), projectLabels.get(task.projectId))).join("")}</ul>
    </section>`).join("");
  const emptyMessage = {
    all: "No tasks yet",
    open: "No open tasks",
    completed: "No completed tasks",
  }[taskFilter];

  byId("task-list").innerHTML = content || `
    <div class="empty"><strong>${emptyMessage}</strong>
      ${taskFilter === "completed" ? "" : '<button type="button" class="button secondary" data-new-task>Add a task</button>'}
    </div>`;
}

function renderUpcoming(entries) {
  const upcoming = entries.filter((entry) => entry.date >= today && !entry.done).slice(0, 4);
  byId("upcoming-list").innerHTML = upcoming.length
    ? `<div class="upcoming-list">${upcoming.map((entry) => {
        const date = fromKey(entry.date);
        const label = entry.kind === "task" ? dueLabel(entry.date) : "";
        const soon = NEAR_DEADLINE_LABELS.includes(label);
        const tile = soon ? `<span class="date-tile">${icon("clock")}</span>`
          : `<time class="date-tile ${entry.kind}" datetime="${entry.date}">
            <strong>${date.getDate()}</strong><span>${dateFormat.monthShort.format(date)}</span>
          </time>`;
        return `<button class="upcoming-item" type="button" data-jump="${entry.date}"
          aria-label="${escapeHtml(entry.title)}, ${soon ? `${label}, ` : ""}${dateFormat.full.format(date)}, ${escapeHtml(entryMeta(entry))}">
          ${tile}
          <span class="upcoming-details"><span class="item-title">${escapeHtml(entry.title)}</span><span class="item-meta">${soon ? label : escapeHtml(entryMeta(entry))}</span></span>
        </button>`;
      }).join("")}</div>`
    : '<p class="empty">No upcoming deadlines or events.</p>';
}

function renderTasks() {
  const kind = taskScope.kind;
  const item = kind === "area" || kind === "project"
    ? (state[collectionKey(kind)] ?? []).find(({ id }) => id === taskScope.id)
    : null;
  if ((kind === "area" || kind === "project") && !item) taskScope = { kind: "all", id: "" };
  const focusKey = document.activeElement?.dataset.focusKey;
  byId("task-list-title").textContent = item?.title ?? (taskScope.kind === "unassigned" ? "Unassigned" : "My tasks");
  const tasks = tasksInScope();
  const ids = new Set(tasks.map((task) => task.id));
  const entries = datedEntries().filter((entry) =>
    taskScope.kind === "all" || (entry.kind === "task" && ids.has(entry.id)) || (entry.kind === "session" && ids.has(entry.taskId))
  );
  renderOrganization();
  renderMetrics(tasks);
  renderTaskList(tasks);
  renderUpcoming(entries.sort(compareEntries));
  restoreItemFocus(byId("tasks-view"), focusKey);
}

function habitCheckbox(entry, scope) {
  const label = escapeHtml(`${entry.title} · ${eventTime(entry)}${habitRepeatLabel(entry)} · ${dateFormat.full.format(fromKey(entry.date))}`);
  const key = escapeHtml(`${scope}:habit-check:${entry.id}:${entry.repetitionId}:${entry.date}`);
  return `<label class="habit-toggle">
    <input type="checkbox" class="task-check" data-habit-check="${escapeHtml(entry.id)}" data-habit-date="${entry.date}"
      data-repetition-id="${escapeHtml(entry.repetitionId)}" data-focus-key="${key}" aria-label="${label}" ${entry.done ? "checked" : ""}>
  </label>`;
}

function habitTime(repetition) {
  const time = eventTime(repetition);
  if (!repetition.end) return time;
  const seconds = (minuteFromTime(repetition.end) - minuteFromTime(repetition.start)) * 60;
  return `${time} · ${durationLabel(seconds)}`;
}

function habitRow(habit, showSchedule) {
  const action = habit.type === "action";
  let times;
  let schedule = "";
  if (showSchedule) {
    const repetitions = habitRepetitions(habit);
    const timing = repetitions.length === 1 ? habitTime(repetitions[0])
      : `${repetitions.length} ${action ? "reminders" : "time blocks"} per day`;
    times = `${action ? "Short action" : "Prolonged activity"} · ${timing}`;
    const days = habit.weekdays.length === 7 ? "Daily" : habit.weekdays.map((day) => WEEKDAY_NAMES[day]).join(", ");
    const dates = dateFormat.shortYear.formatRange(fromKey(habit.startDate), fromKey(habit.endDate));
    schedule = `<span class="item-meta">${days} · ${dates}</span>`;
  } else {
    times = `${habitTime(habit)}${habitRepeatLabel(habit)}${habit.due ? " · Due" : ""}`;
  }
  return `<li class="habit-row ${habit.done ? "is-done" : ""}">
    ${showSchedule ? `<span class="agenda-icon tone-habit">${icon(action ? "bell" : "repeat")}</span>` : habitCheckbox(habit, "today")}
    <span class="upcoming-details">
      <span class="item-title">${escapeHtml(habit.title)}</span>
      <span class="item-meta">${escapeHtml(times)}</span>
      ${schedule}
    </span>
    <button type="button" class="icon-button edit-button"
      ${itemEditorAttrs({ ...habit, kind: "habit" }, showSchedule ? "schedules" : "today")}
      aria-label="Edit ${escapeHtml(habit.title)}">${icon("edit")}</button>
  </li>`;
}

function habitReminderDue(entry, minutes) {
  return entry.type === "action" && !entry.done && minuteFromTime(entry.start) <= minutes;
}

function renderHabits(now = Date.now()) {
  const focusKey = document.activeElement?.dataset.focusKey;
  const minutes = minuteOfDay(new Date(now));
  const scheduled = habitEntries(today).sort(compareEntries);
  const progress = byId("habit-progress");
  const summary = scheduled.length ? `${scheduled.filter((entry) => entry.done).length} of ${scheduled.length} done` : "";
  if (progress.textContent !== summary) progress.textContent = summary;
  byId("habit-today-list").innerHTML = scheduled.length
    ? `<ul class="habit-rows">${scheduled.map((habit) => habitRow({ ...habit, due: habitReminderDue(habit, minutes) }, false)).join("")}</ul>`
    : '<p class="empty">No habits scheduled today.</p>';

  const habits = [...(state.habits ?? [])].sort((a, b) =>
    Number(a.endDate < today) - Number(b.endDate < today) ||
    a.startDate.localeCompare(b.startDate) ||
    a.title.localeCompare(b.title)
  );
  byId("habit-schedule-list").innerHTML = habits.length
    ? `<ul class="habit-rows">${habits.map((habit) => habitRow(habit, true)).join("")}</ul>`
    : '<p class="empty">No habits yet.</p>';
  restoreItemFocus(byId("habits-view"), focusKey);
}

function renderHabitReminders(now = Date.now()) {
  const clock = new Date(now);
  const date = dateKey(clock);
  if (habitReminderDate !== date) {
    habitReminderDate = date;
    dismissedHabitReminders.clear();
  }

  const minutes = minuteOfDay(clock);
  const account = cloudAccount?.uid ?? "";
  visibleHabitReminders = habitEntries(date)
    .filter((entry) => habitReminderDue(entry, minutes))
    .map((entry) => ({ entry, key: JSON.stringify([account, entry.id, entry.repetitionId, entry.start]) }))
    .filter(({ key }) => !dismissedHabitReminders.has(key));
  const notice = byId("habit-reminder");
  const text = byId("habit-reminder-message");
  const count = visibleHabitReminders.length;
  let message = "";
  if (count === 1) {
    const { entry } = visibleHabitReminders[0];
    message = `${entry.title} · ${entry.start}`;
  } else if (count) {
    message = `${count} habit reminders due`;
  }
  if (text.textContent !== message) text.textContent = message;
  notice.hidden = !count;
}

function weekStart(date) {
  return addDays(date, -((date.getDay() + 6) % 7));
}

function calendarDates(selected) {
  if (calendarMode === "day") return [selected];
  if (calendarMode === "week") {
    const monday = weekStart(selected);
    return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  }
  const year = selected.getFullYear();
  const month = selected.getMonth();
  const first = weekStart(dateAt(year, month, 1));
  const last = dateAt(year, month + 1, 0);
  const dates = [];
  for (let date = first; date <= last || date.getDay() !== 1; date = addDays(date, 1)) dates.push(date);
  return dates;
}

function adjacentPeriod(date, direction) {
  if (calendarMode === "month") {
    const first = dateAt(date.getFullYear(), date.getMonth() + direction, 1);
    if (!inDateRange(first)) return null;
    const last = dateAt(first.getFullYear(), first.getMonth() + 1, 0);
    return dateAt(first.getFullYear(), first.getMonth(), Math.min(date.getDate(), last.getDate()));
  }
  if (calendarMode === "day") {
    const next = addDays(date, direction);
    return inDateRange(next) ? next : null;
  }
  if (!inDateRange(addDays(weekStart(date), direction < 0 ? -1 : 7))) return null;
  const next = addDays(date, direction * 7);
  if (inDateRange(next)) return next;
  return direction < 0 ? dateAt(1, 0, 1) : dateAt(9999, 11, 31);
}

function renderMonth(dates, entriesByDate, month) {
  byId("calendar-grid").innerHTML = dates.map((date) => {
    if (!inDateRange(date)) return '<span class="calendar-day outside-month" aria-hidden="true"></span>';
    const key = dateKey(date);
    const items = entriesByDate.get(key) ?? [];
    const countLabel = items.length ? `, ${items.length} ${items.length === 1 ? "item" : "items"}` : "";
    return `<button type="button" class="calendar-day ${date.getMonth() !== month ? "outside-month" : ""}"
      data-date="${key}" data-focus-key="date:${key}" aria-label="${dateFormat.full.format(date)}${countLabel}"
      aria-pressed="${key === selectedDate}"
      tabindex="${key === selectedDate ? 0 : -1}" ${key === today ? 'aria-current="date"' : ""}>
      <span class="day-number">${date.getDate()}</span>
      ${items.slice(0, 2).map((entry) => `<span class="calendar-entry ${entry.kind} ${entry.done ? "completed" : ""}" aria-hidden="true">
        ${entry.start ? `${escapeHtml(entry.start)} ` : ""}${escapeHtml(entry.title)}</span>`).join("")}
      ${items.length > 2 ? `<span class="more-entries" aria-hidden="true">+${items.length - 2} more</span>` : ""}
    </button>`;
  }).join("");
}

function itemEditorAttrs(entry, scope) {
  const kind = entry.kind === "focus" ? "task" : entry.kind;
  const id = entry.kind === "focus" ? entry.taskId : entry.id;
  const repetition = entry.kind === "habit" && entry.repetitionId;
  const occurrence = repetition ? `:${repetition}:${entry.date}` : "";
  const key = escapeHtml(`${scope}:${entry.kind}:${entry.id}${occurrence}`);
  const repeatAttr = repetition ? ` data-repetition-id="${escapeHtml(repetition)}"` : "";
  return `data-edit="${kind}" data-id="${escapeHtml(id)}" data-focus-key="${key}"${repeatAttr}`;
}

function restoreItemFocus(container, key) {
  if (key) container.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
}

function timelineSlots(entries) {
  const slots = [];
  for (const entry of entries) {
    if (!entry.start) continue;
    const start = entry.startMinute ?? minuteFromTime(entry.start);
    const end = entry.endMinute ?? (entry.end ? minuteFromTime(entry.end) : start);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= MINUTES_PER_DAY) continue;
    // An event with only a start time gets a marker instead of a duration.
    const bottom = Math.min(MINUTES_PER_DAY, end > start ? end : start + 15);
    slots.push({ entry, start, end, bottom });
  }
  slots.sort((a, b) => a.start - b.start || b.bottom - a.bottom);
  let group;
  for (const slot of slots) {
    if (!group || slot.start >= group.end) group = { end: 0, laneEnds: [] };
    const freeLane = group.laneEnds.findIndex((end) => end <= slot.start);
    slot.lane = freeLane < 0 ? group.laneEnds.length : freeLane;
    group.laneEnds[slot.lane] = slot.bottom;
    group.end = Math.max(group.end, slot.bottom);
    slot.group = group;
  }
  return slots;
}

function timelineBlock(slot, elapsedThrough) {
  const { entry, start, end, bottom, lane, group } = slot;
  const width = 100 / group.laneEnds.length;
  const elapsed = entry.kind === "session" ? Math.max(0, Math.min(end, elapsedThrough) - start) : 0;
  const label = escapeHtml(`${entry.title}, ${entryMeta(entry)}`);
  const compact = bottom - start < 13;
  const text = entry.end ? entry.title : `${entry.start} ${entry.title}`;
  const action = entry.kind === "habit" && entry.type === "action";
  return `<button type="button" class="timeline-block ${entry.kind} ${action ? "action" : ""} ${compact ? "compact" : ""} ${entry.done ? "completed" : ""}"
    ${itemEditorAttrs(entry, "timeline")}
    title="${label}" aria-label="${label}"
    style="--top:${start / MINUTES_PER_DAY * 100}%;--height:${(bottom - start) / MINUTES_PER_DAY * 100}%;--left:${lane * width}%;--width:${width}%;--elapsed:${elapsed / (bottom - start) * 100}%">
    ${compact ? "" : `<span class="timeline-block-title">${escapeHtml(text)}</span>`}
    ${bottom - start >= 24 ? `<span class="timeline-block-time">${escapeHtml(eventTime(entry))}</span>` : ""}
  </button>`;
}

function renderTimeline(dates, entriesByDate, now) {
  const scroll = byId("calendar-timeline");
  const content = byId("timeline-content");
  const clock = new Date(now);
  const clockMinutes = minuteOfDay(clock);
  const days = dates.map((date) => {
    const key = dateKey(date);
    const entries = entriesByDate.get(key) ?? [];
    return {
      date, key,
      allDay: entries.filter((entry) => !entry.start),
      slots: timelineSlots(entries),
    };
  });
  const rangeKey = `${calendarMode}:${days[0].key}`;
  const rangeChanged = scroll.dataset.range !== rangeKey;
  const previousTop = scroll.scrollTop;
  const previousLeft = scroll.scrollLeft;
  content.style.setProperty("--days", dates.length);
  content.innerHTML = `
    <div class="timeline-header">
      <div class="timeline-row">
        <span class="timeline-corner" aria-hidden="true"></span>
        ${days.map(({ date, key }) => inDateRange(date) ? `<button type="button" class="timeline-date"
          data-date="${key}" data-focus-key="timeline-date:${key}" aria-label="${dateFormat.full.format(date)}"
          aria-pressed="${key === selectedDate}" ${key === today ? 'aria-current="date"' : ""}>
          <span>${dateFormat.weekdayShort.format(date)}</span><span class="day-number">${date.getDate()}</span>
        </button>` : '<span class="timeline-all-day-cell" aria-hidden="true"></span>').join("")}
      </div>
      <div class="timeline-row timeline-all-day">
        <span class="timeline-corner">All day</span>
        ${days.map(({ allDay, key }) => `<div class="timeline-all-day-cell">
          ${allDay.slice(0, 2).map((entry) => {
            const label = escapeHtml(`${entry.title}, ${entryMeta(entry)}`);
            return `<button type="button" class="timeline-chip calendar-entry ${entry.kind} ${entry.done ? "completed" : ""}"
              ${itemEditorAttrs(entry, "timeline")} title="${label}" aria-label="${label}">${escapeHtml(entry.title)}</button>`;
          }).join("")}
          ${allDay.length > 2 ? `<button type="button" class="timeline-more more-entries" data-date="${key}">+${allDay.length - 2} more</button>` : ""}
        </div>`).join("")}
      </div>
    </div>
    <div class="timeline-row timeline-body">
      <div class="timeline-hours" aria-hidden="true">
        ${Array.from({ length: 24 }, (_, hour) => `<span>${calendarTime(hour * 60)}</span>`).join("")}
      </div>
      ${days.map(({ date, key, slots }) => {
        const weekend = date.getDay() === 0 || date.getDay() === 6;
        const elapsedThrough = key === today ? clockMinutes : key < today ? MINUTES_PER_DAY : 0;
        return `<div class="timeline-day ${weekend ? "weekend" : ""}" role="group" aria-label="${dateFormat.full.format(date)}">
          ${slots.map((slot) => timelineBlock(slot, elapsedThrough)).join("")}
          ${key === today ? `<span class="timeline-now" style="--top:${clockMinutes / MINUTES_PER_DAY * 100}%" aria-hidden="true"></span>` : ""}
        </div>`;
      }).join("")}
    </div>`;
  scroll.scrollTop = previousTop;
  scroll.scrollLeft = previousLeft;
  if (rangeChanged) {
    const earliest = days.reduce((start, { slots }) => Math.min(start, slots[0]?.start ?? Infinity), Infinity);
    const firstHour = Number.isFinite(earliest) ? Math.max(0, Math.floor(earliest / 60) - 1) : 8;
    scroll.scrollTop = content.querySelector(".timeline-body").offsetHeight * firstHour / 24;
  }
  if (rangeChanged || scroll.dataset.selected !== selectedDate) {
    const column = content.querySelector('.timeline-date[aria-pressed="true"]');
    const gutter = content.querySelector(".timeline-corner").offsetWidth;
    scroll.scrollLeft = Math.max(0, column.offsetLeft - gutter);
  }
  scroll.dataset.range = rangeKey;
  scroll.dataset.selected = selectedDate;
}

function renderCalendar(now = Date.now()) {
  const selected = fromKey(selectedDate);
  const dates = calendarDates(selected);
  const validDates = dates.filter(inDateRange);
  const first = validDates[0];
  const last = validDates.at(-1);
  const firstKey = dateKey(first);
  const lastKey = dateKey(last);
  const entries = [
    ...datedEntries(),
    ...calendarFocusEntries(first, last, now),
    ...validDates.flatMap((date) => habitEntries(dateKey(date), date.getDay())),
  ].sort(compareEntries);
  const entriesByDate = new Map();
  for (const entry of entries) {
    if (entry.date < firstKey || entry.date > lastKey) continue;
    if (!entriesByDate.has(entry.date)) entriesByDate.set(entry.date, []);
    entriesByDate.get(entry.date).push(entry);
  }

  const calendar = byId("calendar-view");
  const focusKey = document.activeElement?.dataset.focusKey;
  const isMonth = calendarMode === "month";
  calendar.dataset.mode = calendarMode;
  byId("calendar-month").hidden = !isMonth;
  byId("calendar-timeline").hidden = isMonth;
  for (const button of byId("calendar-views").querySelectorAll("[data-calendar-view]")) {
    button.setAttribute("aria-pressed", button.dataset.calendarView === calendarMode);
  }
  const title = byId("calendar-period");
  const period = isMonth ? dateFormat.month.format(selected)
    : calendarMode === "day" ? dateFormat.full.format(selected)
    : dateFormat.shortYear.formatRange(first, last);
  if (title.textContent !== period) title.textContent = period;
  for (const [id, label, direction] of [["calendar-previous", "Previous", -1], ["calendar-next", "Next", 1]]) {
    const button = byId(id);
    button.setAttribute("aria-label", `${label} ${calendarMode}`);
    button.disabled = !adjacentPeriod(selected, direction);
  }
  if (isMonth) renderMonth(dates, entriesByDate, selected.getMonth());
  else renderTimeline(dates, entriesByDate, now);
  renderAgenda(entriesByDate.get(selectedDate) ?? [], selected);
  restoreItemFocus(calendar, focusKey);
}

function renderAgenda(entries, date) {
  const styles = {
    task: { tone: "violet", icon: "list" },
    event: { tone: "green", icon: "calendar" },
    session: { tone: "blue", icon: "clock" },
    focus: { tone: "amber", icon: "clock" },
  };
  const title = byId("agenda-title");
  const label = dateFormat.agenda.format(date);
  if (title.textContent !== label) title.textContent = label;
  byId("agenda-subtitle").textContent = `${dateFormat.weekday.format(date)}${selectedDate === today ? " · Today" : ""}`;
  byId("day-agenda").innerHTML = entries.length
    ? `<ul class="agenda-list">${entries.map((entry) => {
        const habit = entry.kind === "habit";
        const style = styles[entry.kind];
        return `<li${habit ? ' class="agenda-habit"' : ""}>
          ${habit ? habitCheckbox(entry, "agenda") : ""}
          <button type="button" class="agenda-item" ${itemEditorAttrs(entry, "agenda")}>
            ${habit ? "" : `<span class="agenda-icon tone-${style.tone}">${icon(entry.done ? "done" : style.icon)}</span>`}
            <span class="upcoming-details"><span class="item-title">${escapeHtml(entry.title)}</span><span class="item-meta">${escapeHtml(entryMeta(entry))}</span></span>
            <span class="edit-symbol">${icon("edit")}</span>
          </button></li>`;
      }).join("")}</ul>`
    : '<p class="empty">Nothing scheduled for this day.</p>';
}

function taskOptions(placeholder) {
  const tasks = [...state.tasks].sort((a, b) => Number(a.done) - Number(b.done) || a.title.localeCompare(b.title));
  return `<option value="">${placeholder}</option>` + tasks.map((task) =>
    `<option value="${escapeHtml(task.id)}">${escapeHtml(task.title)}${task.done ? " (completed)" : ""}</option>`
  ).join("");
}

function nextPomodoroPhase(timer) {
  if (timer.phase !== "focus") return "focus";
  return timer.completedFocus % 4 === 0 ? "long" : "short";
}

function pomodoroAction(timer) {
  if (timer.startedAt !== null) return "pause";
  return timer.remainingMs === 0 ? "next" : "start";
}

function renderPomodoroCountdown(timer, now = Date.now()) {
  const seconds = Math.ceil(pomodoroRemaining(timer, now) / 1_000);
  const minutesText = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secondsText = String(seconds % 60).padStart(2, "0");
  const label = `${minutesText}:${secondsText}`;
  const digits = byId("pomodoro-digits");
  const clock = byId("pomodoro-clock");
  const badge = byId("pomodoro-nav-time");
  const duration = POMODORO_DURATIONS[timer.phase];

  if (digits.textContent !== label) digits.textContent = label;
  clock.dataset.phase = timer.phase;
  clock.style.setProperty("--timer-progress", `${seconds * 1_000 / duration * 100}%`);
  badge.hidden = timer.startedAt === null && timer.remainingMs === duration;
  if (badge.textContent !== label) badge.textContent = label;
}

function renderPomodoro(timer) {
  const picker = byId("pomodoro-task");
  picker.innerHTML = taskOptions("No task selected");
  picker.value = state.tasks.some((task) => task.id === timer.taskId) ? timer.taskId : "";
  for (const button of byId("pomodoro-modes").querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(button.dataset.phase === timer.phase));
  }

  const action = pomodoroAction(timer);
  const ready = action === "start" && timer.remainingMs === POMODORO_DURATIONS[timer.phase];
  const nextLabel = { focus: "Start focus", short: "Start short break", long: "Start long break" };
  const button = byId("pomodoro-action");
  button.dataset.action = action;
  button.textContent = { pause: "Pause", next: nextLabel[nextPomodoroPhase(timer)], start: ready ? "Start" : "Resume" }[action];
  byId("pomodoro-reset").disabled = ready;

  const status = byId("pomodoro-status");
  const label = {
    pause: timer.phase === "focus" ? "Focusing" : "On a break",
    next: timer.phase === "focus" ? "Focus complete" : "Break complete",
    start: ready ? "Ready" : "Paused",
  }[action];
  if (status.textContent !== label) status.textContent = label;
}

function renderSyncStatus() {
  const status = byId("sync-status");
  const button = byId("sync-account");
  if (!status || !button) return;
  let label = authMessage;
  if (!label) {
    if (!window.DAYMARK_FIREBASE_CONFIG) label = "Sync unavailable";
    else if (!authReady) label = "Connecting to sync…";
    else if (authBusy) label = cloudAccount ? "Signing out…" : "Signing in…";
    else if (cloudAccount?.failed) label = "Sync unavailable";
    else if (cloudAccount && navigator.onLine === false) label = "Offline";
    else if (cloudAccount?.revision === -1) label = "Loading planner…";
    else if (cloudAccount && !cloudAccount.online) label = "Reconnecting…";
    else if (cloudAccount?.pending) label = "Saving…";
    else if (cloudAccount) label = "Synced";
  }
  if (status.textContent !== label) status.textContent = label;
  status.title = cloudAccount?.email ?? "";
  button.textContent = cloudAccount ? "Sign out" : "Sign in with Google";
  button.disabled = !authReady || authBusy;
}

function switchCloudAccount(user) {
  authReady = true;
  authMessage = "";
  if ((cloudAccount?.uid ?? null) === (user?.uid ?? null)) {
    renderSyncStatus();
    return;
  }
  cloudAccount?.stop?.();
  plannerGeneration++;
  if (byId("editor").open) byId("editor").close();
  dismissToast();
  taskFilter = "all";
  taskScope = { kind: "all", id: "" };

  if (!user) {
    cloudAccount = null;
    guestState = readGuestState() ?? guestState;
    state = guestState;
    render();
    return;
  }

  const account = { uid: user.uid, email: user.email, revision: -1, online: false, failed: false, pending: 0 };
  cloudAccount = account;
  state = emptyPlanner();
  render();
  account.stop = cloud.watch(account.uid, (snapshot, online) => {
    if (cloudAccount !== account) return;
    account.online = online;
    account.failed = false;
    if (online || snapshot.revision > 0) acceptCloudPlanner(account, snapshot);
    renderSyncStatus();
  }, () => {
    if (cloudAccount !== account) return;
    account.online = false;
    account.failed = true;
    renderSyncStatus();
  });
}

async function startCloudSync() {
  const config = window.DAYMARK_FIREBASE_CONFIG;
  const controls = byId("sync-controls");
  if (!config || !controls) return;
  controls.hidden = false;
  renderSyncStatus();
  try {
    const { connectCloud } = await import("./cloud-sync.mjs?v=2");
    cloud = connectCloud(config, emptyPlanner);
    cloud.onAccount(switchCloudAccount, () => {
      authMessage = "Sync unavailable";
      renderSyncStatus();
    });
  } catch {
    authMessage = "Sync unavailable";
    renderSyncStatus();
  }
}

function render() {
  const date = fromKey(today);
  byId("today-label").dateTime = today;
  byId("today-label").textContent = dateFormat.top.format(date);
  byId("clear-examples").hidden = ![...state.tasks, ...state.events].some((item) => item.sample);
  byId("storage-label").textContent = cloudAccount
    ? "Account planner"
    : storageAvailable ? "Saved on this device" : "Browser storage unavailable";
  byId("task-count").textContent = state.tasks.filter((task) => !task.done).length;
  byId("task-count").hidden = byId("task-count").textContent === "0";
  renderSyncStatus();
  renderHabitReminders();

  const timer = pomodoroFor();
  renderPomodoroCountdown(timer);
  if (view === "pomodoro") {
    renderPomodoro(timer);
    return;
  }

  if (view === "calendar") {
    renderCalendar();
  } else if (view === "habits") {
    renderHabits();
  } else {
    renderTasks();
  }
}

function showView(focusHeading = false) {
  const requested = location.hash.slice(1);
  view = Object.hasOwn(views, requested) ? requested : "tasks";
  for (const name of Object.keys(views)) {
    byId(`${name}-view`).hidden = name !== view;
    byId(`${name}-link`).toggleAttribute("aria-current", name === view);
    if (name === view) byId(`${name}-link`).setAttribute("aria-current", "page");
  }
  document.title = `Daymark · ${views[view].title}`;
  render();
  if (focusHeading) byId(`${view}-title`).focus();
}

function selectDate(date, focusDay = false) {
  if (!inDateRange(date)) return;
  selectedDate = dateKey(date);
  renderCalendar();
  if (focusDay) {
    const grid = byId(calendarMode === "month" ? "calendar-grid" : "calendar-timeline");
    grid.querySelector('[data-date][aria-pressed="true"]')?.focus();
  }
}

function shiftCalendar(direction) {
  const date = adjacentPeriod(fromKey(selectedDate), direction);
  if (date) selectDate(date);
}

function collectionKey(kind) {
  if (kind === "area") return "areas";
  if (kind === "project") return "projects";
  if (kind === "habit") return "habits";
  return kind === "task" ? "tasks" : "events";
}

const itemLabels = { task: "Task", event: "Event", session: "Session", habit: "Habit", area: "Area", project: "Project" };
const itemPlaceholders = {
  task: "e.g. Review project notes",
  event: "e.g. Team meeting",
  habit: "e.g. Morning walk",
  area: "e.g. Homework",
  project: "e.g. Physics",
};

function projectOptions() {
  const areas = [...(state.areas ?? [])].sort((a, b) => a.title.localeCompare(b.title));
  const projects = [...(state.projects ?? [])].sort((a, b) => a.title.localeCompare(b.title));
  const areaIds = new Set(areas.map((area) => area.id));
  const options = (items) => items.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.title)}</option>`).join("");
  const groups = areas.map((area) => {
    const children = options(projects.filter((project) => project.areaId === area.id));
    return children ? `<optgroup label="${escapeHtml(area.title)}">${children}</optgroup>` : "";
  }).join("");
  const unfiled = options(projects.filter((project) => !areaIds.has(project.areaId)));
  return '<option value="">Unassigned</option>' + groups + (unfiled ? `<optgroup label="No area">${unfiled}</optgroup>` : "");
}

function areaOptions() {
  const areas = [...(state.areas ?? [])].sort((a, b) => a.title.localeCompare(b.title));
  return '<option value="">No area</option>' + areas.map((area) =>
    `<option value="${escapeHtml(area.id)}">${escapeHtml(area.title)}</option>`
  ).join("");
}

function defaultTaskProject() {
  if (view !== "tasks") return "";
  if (taskScope.kind === "project") return taskScope.id;
  if (taskScope.kind === "area") {
    const projects = (state.projects ?? []).filter((project) => project.areaId === taskScope.id);
    if (projects.length === 1) return projects[0].id;
  }
  return "";
}

function openEditor(kind, id, opener) {
  if (cloudAccount && cloudAccount.revision < 0) {
    showSaveError(cloudAccount.failed ? "Sync is unavailable." : "Wait for your account planner to load.");
    return;
  }
  const item = id ? (state[collectionKey(kind)] ?? []).find((record) => record.id === id) : null;
  if (id && !item) return;
  const isSession = kind === "session";
  const isHabit = kind === "habit";
  const isTask = kind === "task";
  const isProject = kind === "project";
  const isArea = kind === "area";
  if (isSession && !state.tasks.length) {
    showToast("Create a task before scheduling a session.");
    return;
  }
  editing = { kind, id, draftId: id ?? makeId() };
  editorOpener = opener;
  const timed = !isTask && !isArea && !isProject;
  const title = byId("item-title");
  const taskSelect = byId("linked-task");
  byId("editor-form").reset();
  clearEditorError();
  byId("save-item").disabled = false;
  byId("delete-item").disabled = false;
  byId("editor-title").textContent = isSession && !item ? "Schedule task" : `${item ? "Edit" : "New"} ${kind}`;
  byId("title-field").hidden = isSession;
  title.disabled = isSession;
  title.value = item?.title ?? "";
  title.placeholder = itemPlaceholders[kind] ?? "";
  byId("linked-task-field").hidden = !isSession;
  taskSelect.disabled = !isSession;
  taskSelect.required = isSession;
  if (isSession) {
    taskSelect.innerHTML = taskOptions("Select a task");
    taskSelect.value = item?.taskId ?? (state.tasks.length === 1 ? state.tasks[0].id : "");
  }
  const projectSelect = byId("task-project");
  byId("task-project-field").hidden = projectSelect.disabled = !isTask;
  if (isTask) {
    projectSelect.innerHTML = projectOptions();
    projectSelect.value = item ? item.projectId ?? "" : defaultTaskProject();
    if (projectSelect.selectedIndex < 0) projectSelect.value = "";
  }
  const areaSelect = byId("project-area");
  byId("project-area-field").hidden = areaSelect.disabled = !isProject;
  if (isProject) {
    areaSelect.innerHTML = areaOptions();
    areaSelect.value = item?.areaId ?? opener?.dataset.newProject ?? "";
    if (areaSelect.selectedIndex < 0) areaSelect.value = "";
  }
  byId("date-label").textContent = isHabit ? "Start date" : timed ? "Date" : "Deadline (optional)";
  byId("editor-dates").hidden = isArea || isProject;
  byId("item-date").disabled = isArea || isProject;
  byId("item-date").required = timed;
  byId("item-date").value = isHabit ? item?.startDate ?? today : item?.date ?? (timed ? selectedDate : "");
  byId("editor-dates").classList.toggle("date-range", isHabit);
  byId("habit-end-field").hidden = !isHabit;
  const endDate = byId("habit-end-date");
  endDate.disabled = !isHabit;
  endDate.required = isHabit;
  endDate.value = item?.endDate ?? "";
  for (const field of ["habit-repeat", "habit-type", "habit-times"]) {
    const group = byId(field);
    group.hidden = group.disabled = !isHabit;
  }
  if (isHabit) prepareHabitEditor(item);
  const eventTimes = timed && !isHabit;
  byId("event-times").hidden = !eventTimes;
  byId("time-hint").hidden = kind !== "event";
  for (const [time, field] of [["start", "start-time"], ["end", "end-time"]]) {
    const input = byId(field);
    input.value = eventTimes ? item?.[time] ?? "" : "";
    input.disabled = !eventTimes;
    input.required = isSession;
  }
  const timeDetail = byId("task-time-detail");
  timeDetail.hidden = kind !== "task" || !item;
  if (!timeDetail.hidden) {
    timeDetail.dataset.timeTask = item.id;
    timeDetail.innerHTML = timeBreakdown(taskTimes().get(item.id));
  } else {
    delete timeDetail.dataset.timeTask;
  }
  byId("delete-item").hidden = !item;
  byId("delete-label").textContent = isHabit || isArea || isProject ? `Delete ${kind}` : "Delete";
  const deleteHint = byId("organization-delete-hint");
  let hint = "";
  if (item && isArea && (state.projects ?? []).some((project) => project.areaId === item.id)) {
    hint = "Deleting this area moves its projects to No area.";
  }
  if (item && isProject && state.tasks.some((task) => task.projectId === item.id)) {
    hint = "Deleting this project moves its tasks to Unassigned.";
  }
  deleteHint.textContent = hint;
  deleteHint.hidden = !hint;
  byId("save-item").textContent = item ? "Save changes" : isSession ? "Schedule session" : `Add ${kind}`;
  validateEditor();
  byId("editor").showModal();
  const repetitionId = opener?.dataset.repetitionId;
  const repetitionStart = isHabit && repetitionId
    ? byId("habit-time-rows").querySelector(`[data-repetition-id="${CSS.escape(repetitionId)}"] [data-habit-start]`)
    : null;
  (repetitionStart ?? (isSession ? taskSelect : title)).focus();
}

function selectedHabitType() {
  return byId("habit-action").checked ? "action" : "activity";
}

function habitTimeRow({ id, start = "", end = "" }) {
  return `<div class="habit-time-row" data-repetition-id="${escapeHtml(id)}">
    <label class="field"><span data-habit-start-label>Starts</span><input type="time" data-habit-start value="${escapeHtml(start)}" required></label>
    <label class="field"><span>Ends</span><input type="time" data-habit-end value="${escapeHtml(end)}"></label>
    <button type="button" class="icon-button" data-remove-repetition aria-label="Remove repetition">${icon("close")}</button>
  </div>`;
}

function prepareHabitEditor(habit) {
  const action = habit?.type === "action";
  byId("habit-action").checked = action;
  byId("habit-activity").checked = !action;
  if (habit) {
    for (const input of habitDayInputs) input.checked = habit.weekdays.includes(Number(input.value));
  }
  const repetitions = habit ? habitRepetitions(habit) : [{ id: makeId() }];
  byId("habit-time-rows").innerHTML = repetitions.map(habitTimeRow).join("");
  refreshHabitTimeFields();
}

function refreshHabitTimeFields() {
  const type = selectedHabitType();
  const action = type === "action";
  const list = byId("habit-time-rows");
  const rows = [...list.children];
  list.dataset.type = type;
  byId("habit-times-title").textContent = action ? "Reminders" : "Time blocks";
  byId("habit-add-time-label").textContent = action ? "Add reminder" : "Add time block";
  byId("habit-reminder-hint").hidden = !action;
  byId("habit-repetition-count").textContent = `${rows.length} ${rows.length === 1 ? "repetition" : "repetitions"} per day`;
  rows.forEach((row, index) => {
    const number = index + 1;
    const start = row.querySelector("[data-habit-start]");
    const end = row.querySelector("[data-habit-end]");
    row.querySelector("[data-habit-start-label]").textContent = action ? "Time" : "Starts";
    start.setAttribute("aria-label", `${action ? "Reminder" : "Start"} time for repetition ${number}`);
    end.setAttribute("aria-label", `End time for repetition ${number}`);
    end.disabled = action;
    end.required = !action;
    end.closest("label").hidden = action;
    const remove = row.querySelector("[data-remove-repetition]");
    remove.disabled = rows.length === 1;
    remove.setAttribute("aria-label", `Remove repetition ${number}`);
  });
}

function readHabitTimes() {
  return [...byId("habit-time-rows").children].map((row) => ({
    id: row.dataset.repetitionId,
    start: row.querySelector("[data-habit-start]").value,
    end: row.querySelector("[data-habit-end]:enabled")?.value ?? "",
  })).sort((a, b) => a.start.localeCompare(b.start));
}

function selectedHabitDays() {
  return habitDayInputs.filter((input) => input.checked).map((input) => Number(input.value));
}

function validateHabitSchedule(startDate) {
  const end = byId("habit-end-date");
  const reversed = startDate && end.value && end.value < startDate;
  end.min = startDate || "0001-01-01";
  end.setCustomValidity(reversed ? "Choose an end date on or after the start date." : "");

  const weekdays = selectedHabitDays();
  let message = weekdays.length ? "" : "Choose at least one repeat day.";
  if (weekdays.length && startDate && end.value && !reversed) {
    const first = fromKey(startDate);
    const last = fromKey(end.value);
    const occurs = weekdays.some((day) => addDays(first, (day - first.getDay() + 7) % 7) <= last);
    if (!occurs) message = "Choose a repeat day within these dates.";
  }
  habitDayInputs[0].setCustomValidity(message);
  const error = byId("habit-repeat-error");
  if (error.textContent !== message) error.textContent = message;
  error.hidden = !message;

  for (const row of byId("habit-time-rows").children) {
    const start = row.querySelector("[data-habit-start]");
    const endTime = row.querySelector("[data-habit-end]");
    const invalidTime = !endTime.disabled && endTime.value && start.value && minuteFromTime(endTime.value) <= minuteFromTime(start.value);
    endTime.setCustomValidity(invalidTime ? "Choose an end time after the start time." : "");
  }
}

function validateEditor() {
  const kind = editing?.kind;
  const title = byId("item-title");
  title.setCustomValidity(title.value && !title.value.trim() ? "Enter a title." : "");
  const taskSelect = byId("linked-task");
  const missingTask = kind === "session" && taskSelect.value && !state.tasks.some((task) => task.id === taskSelect.value);
  taskSelect.setCustomValidity(missingTask ? "Select a task that still exists." : "");
  for (const [field, key, label] of [["task-project", "projects", "project"], ["project-area", "areas", "area"]]) {
    const select = byId(field);
    const missing = !select.disabled && select.value && !(state[key] ?? []).some((item) => item.id === select.value);
    select.setCustomValidity(missing ? `Choose an existing ${label}.` : "");
  }
  const date = byId("item-date").value;
  const start = byId("start-time");
  const end = byId("end-time");
  const invalidStart = kind === "session" && date && start.value && !Number.isFinite(sessionTimestamp(date, start.value));
  const unavailableEnd = kind === "session" && date && end.value && !Number.isFinite(sessionTimestamp(date, end.value));
  const invalidEnd = !end.disabled && end.value && (!start.value || end.value <= start.value);
  start.setCustomValidity(invalidStart ? "That time does not exist on this date." : "");
  end.setCustomValidity(invalidEnd ? "Choose an end time after the start time." : "");
  if (unavailableEnd) end.setCustomValidity("That time does not exist on this date.");
  if (kind === "habit") validateHabitSchedule(date);
}

async function restoreItems(removed) {
  const result = await updateState((latest, now, details) => {
    const restored = { ...latest };
    let count = 0;
    for (const key of ["areas", "projects", "tasks", "events", "habits", "focusSessions"]) {
      if (!removed[key]?.length) continue;
      restored[key] = [...(latest[key] ?? [])];
      for (const { item, index } of removed[key]) {
        if (item.taskId && !restored.tasks.some((task) => task.id === item.taskId)) continue;
        if (restored[key].some((record) => record.id === item.id)) continue;
        let record = item;
        if (key === "projects" && item.areaId && !(restored.areas ?? []).some((area) => area.id === item.areaId)) {
          record = { ...item, areaId: "" };
        }
        if (key === "tasks" && item.projectId && !(restored.projects ?? []).some((project) => project.id === item.projectId)) {
          record = { ...item, projectId: "" };
        }
        restored[key].splice(index, 0, record);
        count++;
      }
    }
    if (count && removed.detached) {
      const { collection, field, parentId, ids } = removed.detached;
      const originalIds = new Set(ids);
      restored[collection] = (restored[collection] ?? []).map((record) =>
        originalIds.has(record.id) && !record[field] ? { ...record, [field]: parentId } : record
      );
    }
    details.restored = count;
    return count ? restored : latest;
  });
  return result?.restored;
}

function showToast(message, undo = null) {
  undoAction = undo;
  byId("toast").hidden = false;
  byId("toast-message").textContent = cloudAccount || storageAvailable ? message : `${message} Browser storage is unavailable.`;
  byId("undo-action").hidden = !undo;
}

function dismissToast() {
  undoAction = null;
  byId("toast").hidden = true;
}

for (const element of document.querySelectorAll("[data-icon]")) {
  element.innerHTML = icon(element.dataset.icon);
}

window.addEventListener("hashchange", () => showView(true));
window.addEventListener("online", renderSyncStatus);
window.addEventListener("offline", renderSyncStatus);
byId("sync-account")?.addEventListener("click", async () => {
  if (!authReady || authBusy) return;
  authBusy = true;
  authMessage = "";
  renderSyncStatus();
  try {
    if (cloudAccount) await cloud.signOut();
    else await cloud.signIn();
  } catch (error) {
    if (error?.code === "auth/popup-blocked") authMessage = "Allow pop-ups to sign in.";
    else if (error?.code !== "auth/popup-closed-by-user") authMessage = cloudAccount ? "Couldn’t sign out." : "Couldn’t sign in.";
  } finally {
    authBusy = false;
    renderSyncStatus();
  }
});

byId("new-task").addEventListener("click", (event) => openEditor("task", null, event.currentTarget));
byId("new-area").addEventListener("click", (event) => openEditor("area", null, event.currentTarget));
byId("new-habit").addEventListener("click", (event) => openEditor("habit", null, event.currentTarget));
byId("new-event").addEventListener("click", (event) => openEditor("event", null, event.currentTarget));
byId("schedule-task").addEventListener("click", (event) => openEditor("session", null, event.currentTarget));
byId("agenda-add").addEventListener("click", (event) => openEditor("event", null, event.currentTarget));

byId("pomodoro-modes").addEventListener("click", (event) => {
  const phase = event.target.closest("[data-phase]")?.dataset.phase;
  if (!Object.hasOwn(POMODORO_DURATIONS, phase)) return;
  return updateState((latest, now) =>
    phase === pomodoroFor(latest).phase ? latest : resetPomodoro(latest, now, phase)
  );
});

byId("pomodoro-action").addEventListener("click", (event) => {
  const action = event.currentTarget.dataset.action;
  return updateState((latest, now) => {
    const timer = pomodoroFor(latest);
    if (action !== pomodoroAction(timer)) return latest;
    if (action === "pause") return { ...latest, pomodoro: pausePomodoro(timer, now) };
    const ready = action === "next" ? newPomodoroPhase(timer, nextPomodoroPhase(timer)) : timer;
    return { ...latest, pomodoro: { ...ready, startedAt: now } };
  });
});

byId("pomodoro-reset").addEventListener("click", () =>
  updateState((latest, now) => resetPomodoro(latest, now, pomodoroFor(latest).phase))
);

byId("pomodoro-task").addEventListener("change", (event) => {
  const taskId = event.currentTarget.value;
  return updateState((latest) => {
    const task = latest.tasks.find((record) => record.id === taskId);
    const next = { ...latest, pomodoro: { ...pomodoroFor(latest), taskId: task?.id ?? "" } };
    if (task?.sample) {
      next.tasks = latest.tasks.map((record) => record.id === task.id ? { ...record, sample: false } : record);
    }
    return next;
  });
});

byId("task-filters").addEventListener("click", (event) => {
  const filter = event.target.closest("[data-filter]")?.dataset.filter;
  if (!filter) return;
  taskFilter = filter;
  renderTaskList(tasksInScope());
});

byId("organization-toggle").addEventListener("click", (event) => {
  setOrganizationExpanded(event.currentTarget.getAttribute("aria-expanded") !== "true");
});

byId("task-organization").addEventListener("click", (event) => {
  const create = event.target.closest("[data-new-project]");
  if (create) {
    openEditor("project", null, create);
    return;
  }
  const scope = event.target.closest("[data-task-scope]");
  if (!scope) return;
  taskScope = { kind: scope.dataset.taskScope, id: scope.dataset.scopeId };
  renderTasks();
  if (window.matchMedia("(max-width: 900px)").matches) {
    setOrganizationExpanded(false);
    byId("task-list-title").focus();
  }
});

byId("task-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-new-task]");
  if (button) openEditor("task", null, button);
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-edit]");
  if (button) openEditor(button.dataset.edit, button.dataset.id, button);
});

byId("task-list").addEventListener("change", async (event) => {
  const { taskId } = event.target.dataset;
  if (!taskId) return;
  const done = event.target.checked;
  await updateState((latest) => ({
    ...latest,
    tasks: latest.tasks.map((task) => task.id === taskId ? { ...task, done } : task),
  }));
  if (view === "tasks" && (document.activeElement === document.body || !document.activeElement)) {
    const checkbox = byId("task-list").querySelector(`[data-task-id="${CSS.escape(taskId)}"]`);
    (checkbox ?? byId("task-filters").querySelector('[aria-pressed="true"]'))?.focus();
  }
});

document.addEventListener("change", (event) => {
  const { habitCheck: id, habitDate: date, repetitionId } = event.target.dataset;
  if (!id) return;
  const done = event.target.checked;
  return updateState((latest) => {
    const habits = latest.habits ?? [];
    const habit = habits.find((record) => record.id === id);
    if (!habit || !habitOccursOn(habit, date)) return latest;
    const repetitions = habitRepetitions(habit);
    const repetition = repetitions.find((entry) => entry.id === repetitionId);
    if (!repetition) return latest;
    const completed = repetition.completedDates;
    if (completed.includes(date) === done) return latest;
    const completedDates = done ? [...completed, date] : completed.filter((day) => day !== date);
    const updated = withHabitRepetitions(habit, repetitions.map((entry) =>
      entry.id === repetitionId ? { ...entry, completedDates } : entry
    ));
    return {
      ...latest,
      habits: habits.map((record) => record.id === id ? updated : record),
    };
  });
});

byId("upcoming-list").addEventListener("click", (event) => {
  const date = event.target.closest("[data-jump]")?.dataset.jump;
  if (!date) return;
  selectedDate = date;
  location.hash = "calendar";
});

byId("calendar-views").addEventListener("click", (event) => {
  const mode = event.target.closest("[data-calendar-view]")?.dataset.calendarView;
  if (!mode || mode === calendarMode) return;
  calendarMode = mode;
  renderCalendar();
});
byId("calendar-previous").addEventListener("click", () => shiftCalendar(-1));
byId("calendar-next").addEventListener("click", () => shiftCalendar(1));
byId("calendar-today").addEventListener("click", () => selectDate(fromKey(today)));
byId("calendar-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-date]");
  if (button) selectDate(fromKey(button.dataset.date), true);
});
byId("calendar-grid").addEventListener("keydown", (event) => {
  const movement = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (!Object.hasOwn(movement, event.key)) return;
  event.preventDefault();
  selectDate(addDays(fromKey(selectedDate), movement[event.key]), true);
});
byId("calendar-timeline").addEventListener("click", (event) => {
  const button = event.target.closest("[data-date]");
  if (!button) return;
  const showAgenda = button.classList.contains("timeline-more");
  selectDate(fromKey(button.dataset.date), !showAgenda);
  if (showAgenda) byId("agenda-title").focus();
});

byId("habit-type").addEventListener("change", () => {
  refreshHabitTimeFields();
  validateEditor();
});
byId("habit-add-time").addEventListener("click", () => {
  const list = byId("habit-time-rows");
  list.insertAdjacentHTML("beforeend", habitTimeRow({ id: makeId() }));
  refreshHabitTimeFields();
  list.lastElementChild.querySelector("[data-habit-start]").focus();
});
byId("habit-time-rows").addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove-repetition]");
  if (!remove || remove.disabled) return;
  const row = remove.closest(".habit-time-row");
  const next = row.nextElementSibling ?? row.previousElementSibling;
  row.remove();
  refreshHabitTimeFields();
  validateEditor();
  next?.querySelector("[data-habit-start]").focus();
});
byId("dismiss-habit-reminder").addEventListener("click", () => {
  for (const { key } of visibleHabitReminders) dismissedHabitReminders.add(key);
  renderHabitReminders();
});
byId("view-habit-reminders").addEventListener("click", () => {
  if (view === "habits") byId("habits-title").focus();
});

byId("editor-form").addEventListener("input", validateEditor);
byId("editor-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!editing || byId("save-item").disabled) return;
  validateEditor();
  if (!event.currentTarget.reportValidity()) return;

  const activeEditor = editing;
  const { kind, id } = activeEditor;
  const key = collectionKey(kind);
  const date = byId("item-date").value;
  const repetitions = kind === "habit" ? readHabitTimes() : null;
  const item = {
    id: activeEditor.draftId,
    ...(kind === "habit" ? {
      startDate: date,
      endDate: byId("habit-end-date").value,
      weekdays: selectedHabitDays(),
      type: selectedHabitType(),
    } : {}),
    ...((kind === "task" || kind === "event" || kind === "session") && { date }),
    ...(kind === "task" && { projectId: byId("task-project").value }),
    ...(kind === "project" && { areaId: byId("project-area").value }),
    ...(kind === "session" ? { taskId: byId("linked-task").value } : { title: byId("item-title").value.trim() }),
    ...((kind === "session" || kind === "event") && { start: byId("start-time").value, end: byId("end-time").value }),
  };
  byId("save-item").disabled = true;
  byId("delete-item").disabled = true;
  clearEditorError();
  const result = await updateState((latest, now, details) => {
    const records = latest[key] ?? [];
    const existing = records.find((record) => record.id === item.id);
    if (id && !existing) return latest;
    const task = item.taskId ? latest.tasks.find((record) => record.id === item.taskId) : null;
    if (kind === "session" && !task) {
      details.missingTask = true;
      return latest;
    }
    if (item.projectId && !(latest.projects ?? []).some((project) => project.id === item.projectId)) {
      details.missingLink = "task-project";
      return latest;
    }
    if (item.areaId && !(latest.areas ?? []).some((area) => area.id === item.areaId)) {
      details.missingLink = "project-area";
      return latest;
    }
    let updated = item;
    if (kind === "task") updated = { ...item, done: existing?.done ?? false };
    if (kind === "habit") {
      const previous = existing ? habitRepetitions(existing) : [];
      const completions = new Map(previous.map((entry) => [entry.id, entry.completedDates]));
      updated = withHabitRepetitions(item, repetitions.map((entry) => ({
        ...entry, completedDates: completions.get(entry.id) ?? [],
      })));
    }
    details.saved = true;
    const next = {
      ...latest,
      [key]: existing ? records.map((record) => record.id === item.id ? updated : record) : [...records, updated],
    };
    if (task?.sample) {
      next.tasks = latest.tasks.map((record) => record.id === task.id ? { ...record, sample: false } : record);
    }
    return next;
  });
  if (editing !== activeEditor || !byId("editor").open) return;
  byId("save-item").disabled = false;
  byId("delete-item").disabled = false;
  if (!result) return;
  if (result.missingTask || result.missingLink) {
    validateEditor();
    byId(result.missingLink ?? "linked-task").reportValidity();
    return;
  }
  if (result.saved && item.date && kind !== "task" && view === "calendar") selectDate(fromKey(item.date));
  if (result.saved && view === "tasks") {
    if (!id && (kind === "project" || kind === "area")) {
      taskScope = { kind, id: item.id };
      setOrganizationExpanded(true);
      renderTasks();
    } else if (kind === "task") {
      const resetFilter = !id && taskFilter === "completed";
      const moved = !tasksInScope().some((task) => task.id === item.id);
      if (resetFilter) taskFilter = "all";
      if (moved) {
        taskScope = item.projectId ? { kind: "project", id: item.projectId } : { kind: "unassigned", id: "" };
      }
      if (resetFilter || moved) renderTasks();
    }
  }
  byId("editor").close();
  const label = itemLabels[kind];
  const action = id ? "updated" : kind === "session" ? "scheduled" : "added";
  showToast(result.saved ? `${label} ${action}.` : `${label} was already removed.`);
});

for (const id of ["close-editor", "cancel-editor"]) {
  byId(id).addEventListener("click", () => byId("editor").close());
}
byId("editor").addEventListener("close", () => {
  if (!editing || byId("editor").open) return;
  if (editorOpener?.isConnected) {
    editorOpener.focus();
  } else {
    const key = editorOpener?.dataset.focusKey;
    const selector = key ? `[data-focus-key="${CSS.escape(key)}"]`
      : editing.id ? `[data-edit="${editing.kind}"][data-id="${CSS.escape(editing.id)}"]` : "";
    const button = selector ? byId(`${view}-view`).querySelector(selector) : null;
    (button && !button.closest("[hidden]") ? button : byId(views[view].primaryAction)).focus();
  }
  editing = null;
  editorOpener = null;
  delete byId("task-time-detail").dataset.timeTask;
});

byId("delete-item").addEventListener("click", async () => {
  if (!editing || byId("delete-item").disabled) return;
  const activeEditor = editing;
  const { kind, id } = activeEditor;
  const key = collectionKey(kind);
  byId("delete-item").disabled = true;
  byId("save-item").disabled = true;
  clearEditorError();
  const result = await updateState((latest, now, details) => {
    const records = latest[key] ?? [];
    const index = records.findIndex((item) => item.id === id);
    if (index < 0) return latest;
    const removed = { [key]: [{ item: records[index], index }] };
    details.removed = removed;
    const next = { ...latest, [key]: records.filter((item) => item.id !== id) };
    if (kind === "area" || kind === "project") {
      const collection = kind === "area" ? "projects" : "tasks";
      const field = kind === "area" ? "areaId" : "projectId";
      const items = latest[collection] ?? [];
      const ids = items.filter((item) => item[field] === id).map((item) => item.id);
      if (ids.length) {
        removed.detached = { collection, field, parentId: id, ids };
        next[collection] = items.map((item) => item[field] === id ? { ...item, [field]: "" } : item);
      }
    }
    if (kind === "task") {
      removed.events = latest.events.flatMap((event, index) => event.taskId === id ? [{ item: event, index }] : []);
      next.events = latest.events.filter((event) => event.taskId !== id);
      const focusRecords = latest.focusSessions ?? [];
      removed.focusSessions = focusRecords.flatMap((item, index) => item.taskId === id ? [{ item, index }] : []);
      if (removed.focusSessions.length) next.focusSessions = focusRecords.filter((record) => record.taskId !== id);

      const timer = pomodoroFor(latest);
      if (timer.taskId === id) {
        const paused = pausePomodoro(timer, now);
        if (paused.intervals.length) {
          removed.focusSessions.push({ item: focusRecord(paused), index: focusRecords.length });
        }
        next.pomodoro = { ...paused, taskId: "", intervals: [], startedAt: timer.startedAt === null ? null : now };
      }
    }
    return next;
  });
  if (editing !== activeEditor || !byId("editor").open) return;
  byId("delete-item").disabled = false;
  byId("save-item").disabled = false;
  if (!result) return;
  byId("editor").close();
  const label = itemLabels[kind];
  const removed = result.removed;
  const hasSessions = removed?.events?.length || removed?.focusSessions?.length;
  let message = hasSessions ? "Task and its sessions deleted." : `${label} deleted.`;
  if (removed?.detached) {
    message = kind === "area" ? "Area deleted. Projects moved to No area." : "Project deleted. Tasks moved to Unassigned.";
  }
  showToast(removed ? message : `${label} was already removed.`, removed ? () => restoreItems(removed) : null);
});

byId("clear-examples").addEventListener("click", async () => {
  const result = await updateState((latest, now, details) => {
    const removed = {};
    details.removed = removed;
    const updated = { ...latest };
    for (const key of ["tasks", "events"]) {
      removed[key] = latest[key].flatMap((item, index) => item.sample ? [{ item, index }] : []);
      updated[key] = latest[key].filter((item) => !item.sample);
    }
    return updated;
  });
  if (!result) return;
  showToast("Examples cleared.", () => restoreItems(result.removed));
  byId(views[view].primaryAction).focus();
});

byId("undo-action").addEventListener("click", async () => {
  if (!undoAction) return;
  const undo = undoAction;
  byId("undo-action").disabled = true;
  try {
    const restored = await undo();
    if (undoAction === undo && restored !== undefined) {
      showToast(restored ? "Restored." : "Nothing to restore.");
    }
  } finally {
    byId("undo-action").disabled = false;
  }
});
byId("dismiss-toast").addEventListener("click", dismissToast);

window.addEventListener("storage", (event) => {
  if (event.key !== STORE_KEY && event.key !== null) return;
  guestState = readGuestState() ?? emptyPlanner();
  if (cloudAccount) return;
  state = guestState;
  render();
  refreshTaskTime();
  if (editing) validateEditor();
});

function refreshClock() {
  const now = Date.now();
  const date = dateKey(new Date(now));
  if (today !== date) {
    if (selectedDate === today) selectedDate = date;
    today = date;
    render();
  } else {
    renderHabitReminders(now);
    const editorOpen = byId("editor").open;
    if (view === "habits" && !editorOpen) renderHabits(now);
    if (view === "calendar" && !editorOpen) {
      const timer = pomodoroFor();
      const recordingFocus = timer.phase === "focus" && timer.taskId && timer.startedAt !== null;
      if (calendarMode !== "month" || recordingFocus) renderCalendar(now);
    }
  }
  refreshTaskTime(now);
  tickPomodoro();
}

let finishingPomodoro = false;
let retryPomodoroAt = 0;
async function tickPomodoro() {
  const timer = pomodoroFor();
  if (timer.startedAt === null) return;
  const now = Date.now();
  renderPomodoroCountdown(timer, now);
  if (pomodoroRemaining(timer, now) === 0) {
    if (finishingPomodoro || (cloudAccount && (!cloudAccount.online || now < retryPomodoroAt))) return;
    finishingPomodoro = true;
    try {
      const result = await updateState((latest) => latest, { quiet: true });
      retryPomodoroAt = result ? 0 : now + 30_000;
      refreshTaskTime();
    } finally {
      finishingPomodoro = false;
    }
    return;
  }
  if (timer.phase === "focus" && timer.taskId && (view === "tasks" || editing?.kind === "task")) {
    refreshTaskTime(now);
  }
}

function scheduleClockRefresh() {
  window.setTimeout(() => {
    refreshClock();
    scheduleClockRefresh();
  }, 60_000 - Date.now() % 60_000);
}

scheduleClockRefresh();
window.setInterval(tickPomodoro, 1_000);
window.addEventListener("focus", refreshClock);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshClock();
});
showView();
tickPomodoro();
startCloudSync();
