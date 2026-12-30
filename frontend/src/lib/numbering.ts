// How reference numbers are made. The same rules as backend/app/services/numbering.py:
// the demo uses them as its server, and Settings uses them to show an example while ICT types.

import type { NumberingRule } from "../types";

/** The parts a pattern can have, with what each stands for. */
export const NUMBER_PARTS = {
  council: "Council code",
  code: "Committee code",
  number: "Number",
  year: "Year",
  yy: "Year, 2 digits",
  years: "Numbering year",
  month: "Month",
  meeting: "Meeting's number",
} as const;

const PART = /\[([^[\]]*)\]/g;
const pad = (n: number, width: number) => String(n).padStart(width, "0");

function startYear(day: string, resetMonth: number) {
  const year = Number(day.slice(0, 4));
  return Number(day.slice(5, 7)) >= resetMonth ? year : year - 1;
}

/** Numbers count on within a period and start again in the next. */
export function numberingPeriod(rule: NumberingRule, day: string, meetingId: string | null) {
  if (rule.reset === "Never") return "all";
  if (rule.reset === "Meeting") return `meeting:${meetingId}`;
  return `${startYear(day, rule.resetMonth)}-${pad(rule.resetMonth, 2)}`;
}

export function periodLabel(rule: NumberingRule, day: string) {
  if (rule.reset !== "Yearly") return rule.reset === "Never" ? "All years" : "Each meeting";
  const year = startYear(day, rule.resetMonth);
  return rule.resetMonth === 1 ? String(year) : `${year}-${year + 1}`;
}

export function renderReference(rule: NumberingRule, v: { council: string; code: string; number: number; day: string; meeting?: string }) {
  const year = startYear(v.day, rule.resetMonth);
  const values: Record<string, string> = {
    council: v.council,
    code: v.code,
    number: pad(v.number, rule.width),
    meeting: v.meeting ?? "",
    year: v.day.slice(0, 4),
    yy: v.day.slice(2, 4),
    month: v.day.slice(5, 7),
    years: `${year}-${year + 1}`,
  };
  return rule.pattern.replace(PART, (whole, part: string) => values[part] ?? whole);
}

/** Why this rule could give two records the same number, or null if it is sound. */
export function numberingProblem(rule: NumberingRule): string | null {
  const parts = [...rule.pattern.matchAll(PART)].map((m) => m[1]!);
  const has = (...wanted: string[]) => wanted.some((w) => parts.includes(w));
  const unknown = parts.find((p) => !(p in NUMBER_PARTS));
  if (unknown !== undefined) return `[${unknown}] is not a part the app knows.`;
  if (!/^[A-Za-z0-9 /._-]*$/.test(rule.pattern.replace(PART, ""))) return "Between the parts, use only letters, digits, spaces and / . _ -";
  if (parts.filter((p) => p === "number").length !== 1) return "The pattern needs [number] once.";
  if (!rule.series && !has("code")) return "The pattern for everyone needs [code], so that each committee has its own numbers.";
  if (has("meeting") && rule.recordType !== "Resolution") return "[meeting] is for resolutions only.";
  if (rule.reset === "Meeting") {
    if (rule.recordType !== "Resolution") return "Only resolutions can start again at each meeting.";
    if (!has("meeting") || !has("year", "yy", "years")) return "Numbers that start again at each meeting need [meeting] and [year] in the pattern.";
  }
  if (rule.reset === "Yearly") {
    if (rule.resetMonth === 1 && !has("year", "yy", "years")) return "Numbers that start again every year need the year in the pattern.";
    if (rule.resetMonth !== 1 && !has("years") && !(has("month") && has("year", "yy"))) {
      return "When the numbering year does not start in January, use [years], or [month] with the year.";
    }
  }
  return null;
}
