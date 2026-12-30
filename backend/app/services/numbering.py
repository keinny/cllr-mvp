"""How meetings, minutes and resolutions get their reference numbers.

ICT writes a pattern such as "[council]/[code]/[number]/[year]" for each kind of
record. Every committee counts on its own. The functions here only calculate;
the store keeps the rules and the register of numbers given.
The browser demo has the same rules in frontend/src/lib/numbering.ts.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Any

Rule = dict[str, Any]

# Whether a committee's numbers restart, and how the parts look, is each council's own
# decision. These are examples to start from, not a rule from the law.
EXAMPLE_RULES: list[Rule] = [
    {"recordType": "Meeting", "series": "", "pattern": "[council]/[code]/[number]/[year]", "width": 2, "reset": "Yearly", "resetMonth": 1, "approvedBy": ""},
    {"recordType": "Minutes", "series": "", "pattern": "[council]/[code]/MIN/[number]/[year]", "width": 2, "reset": "Yearly", "resetMonth": 1, "approvedBy": ""},
    {"recordType": "Resolution", "series": "", "pattern": "[code]/[meeting]/[year]/[number]", "width": 2, "reset": "Meeting", "resetMonth": 1, "approvedBy": ""},
]

PARTS = {"council", "code", "number", "year", "yy", "years", "month", "meeting"}
_PART = re.compile(r"\[([^\[\]]*)\]")


def start_year(day: str, reset_month: int) -> int:
    """The year in which the numbering year of this day began."""
    d = date.fromisoformat(day)
    return d.year if d.month >= reset_month else d.year - 1


def period(rule: Rule, day: str, meeting_id: str | None) -> str:
    """Numbers count on within a period and start again in the next."""
    if rule["reset"] == "Never":
        return "all"
    if rule["reset"] == "Meeting":
        return f"meeting:{meeting_id}"
    return f"{start_year(day, rule['resetMonth'])}-{rule['resetMonth']:02d}"


def period_label(rule: Rule, day: str) -> str:
    if rule["reset"] != "Yearly":
        return "All years" if rule["reset"] == "Never" else "Each meeting"
    year = start_year(day, rule["resetMonth"])
    return str(year) if rule["resetMonth"] == 1 else f"{year}-{year + 1}"


def render(rule: Rule, *, council: str, code: str, number: int, day: str, meeting: str = "") -> str:
    year = start_year(day, rule["resetMonth"])
    values = {
        "council": council, "code": code, "number": str(number).zfill(rule["width"]), "meeting": meeting,
        "year": day[:4], "yy": day[2:4], "month": day[5:7], "years": f"{year}-{year + 1}",
    }
    return _PART.sub(lambda m: values[m[1]], rule["pattern"])


def problem(rule: Rule) -> str | None:
    """Why this rule could give two records the same number, or None if it is sound."""
    pattern = rule["pattern"]
    parts = _PART.findall(pattern)
    unknown = [p for p in parts if p not in PARTS]
    if unknown:
        return f"[{unknown[0]}] is not a part the app knows."
    if not re.fullmatch(r"[A-Za-z0-9 /._-]*", _PART.sub("", pattern)):
        return "Between the parts, use only letters, digits, spaces and / . _ -"
    if parts.count("number") != 1:
        return "The pattern needs [number] once."
    if not rule["series"] and "code" not in parts:
        return "The pattern for everyone needs [code], so that each committee has its own numbers."
    if "meeting" in parts and rule["recordType"] != "Resolution":
        return "[meeting] is for resolutions only."
    if rule["reset"] == "Meeting":
        if rule["recordType"] != "Resolution":
            return "Only resolutions can start again at each meeting."
        if "meeting" not in parts or not {"year", "yy", "years"} & set(parts):
            return "Numbers that start again at each meeting need [meeting] and [year] in the pattern."
    if rule["reset"] == "Yearly":
        if rule["resetMonth"] == 1 and not {"year", "yy", "years"} & set(parts):
            return "Numbers that start again every year need the year in the pattern."
        if rule["resetMonth"] != 1 and "years" not in parts and not ("month" in parts and {"year", "yy"} & set(parts)):
            return "When the numbering year does not start in January, use [years], or [month] with the year."
    return None
