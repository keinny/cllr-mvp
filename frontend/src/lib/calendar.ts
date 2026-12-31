// The Council Calendar: which days a month shows, and what falls on a day.

import { COUNCIL_MEETING_TYPES, type CalendarEvent, type Meeting, type MeetingType } from "../types";
import { daysBetween, todayIso } from "./format";

export type CalendarEntry = { type: "meeting"; meeting: Meeting } | { type: "event"; event: CalendarEvent };

const iso = (date: Date) => date.toISOString().slice(0, 10);

/** "2026-12" and 1 give "2027-01". */
export function addMonths(month: string, count: number): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return iso(new Date(Date.UTC(year, number - 1 + count, 1))).slice(0, 7);
}

/** Whole weeks, Monday first, that cover the month. */
export function monthGrid(month: string): string[] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, i) => iso(new Date(first.getTime() + (i - lead) * 86_400_000)));
}

const firstDay = (e: CalendarEntry) => (e.type === "meeting" ? e.meeting.date : e.event.startDate);
const lastDay = (e: CalendarEntry) => (e.type === "meeting" ? e.meeting.date : (e.event.endDate ?? e.event.startDate));
const startTime = (e: CalendarEntry) => (e.type === "meeting" ? e.meeting.startTime : (e.event.startTime ?? ""));

export const entryId = (e: CalendarEntry) => (e.type === "meeting" ? e.meeting.id : e.event.id);
export const entryTitle = (e: CalendarEntry) => (e.type === "meeting" ? e.meeting.title : e.event.title);
export const entryLabel = (e: CalendarEntry) => [startTime(e), entryTitle(e)].filter(Boolean).join(" ");

/** Meetings and events together, in date order; on one day, those that last all day come first. */
export function calendarEntries(meetings: Meeting[], events: CalendarEvent[]): CalendarEntry[] {
  const entries: CalendarEntry[] = [
    ...meetings.map((meeting) => ({ type: "meeting" as const, meeting })),
    ...events.map((event) => ({ type: "event" as const, event })),
  ];
  return entries.sort((a, b) => `${firstDay(a)} ${startTime(a)}`.localeCompare(`${firstDay(b)} ${startTime(b)}`));
}

/** Entries that touch any day from `from` to `to`, both included. */
export function entriesBetween(entries: CalendarEntry[], from: string, to: string): CalendarEntry[] {
  return entries.filter((e) => firstDay(e) <= to && lastDay(e) >= from);
}

/**
 * Members get written notice of a Council meeting at least 14 days before it: Local Government Act No. 2 of 2019,
 * Third Schedule, paragraph 2(1), as replaced by Act No. 76 of 2026. Special meetings too; committees are not covered.
 */
export const COUNCIL_NOTICE_DAYS = 14;

/** Days left before a coming Council meeting when they are too few for the notice; otherwise null. */
export function shortNotice(type: MeetingType, date: string, today = todayIso()): number | null {
  if (!date || !COUNCIL_MEETING_TYPES.includes(type)) return null;
  const days = daysBetween(today, date);
  return days >= 0 && days < COUNCIL_NOTICE_DAYS ? days : null;
}
