"""Loads the council records from the database and saves what changed.

`Store` holds the council's rules and works on plain lists. This module turns
those lists into table rows and back. Saving compares the rows before and after
a change and writes only the differences.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from pydantic.alias_generators import to_camel
from sqlalchemy import Connection, Table, and_, delete, insert, select, update

from app.db import tables as t

LUSAKA = ZoneInfo("Africa/Lusaka")

State = dict[str, Any]
Row = dict[str, Any]
Rows = dict[str, dict[tuple[Any, ...], Row]]

# Parents before children: rows are added in this order and removed in reverse.
RECORD_TABLES: list[Table] = [
    t.committees, t.councillors, t.committee_terms, t.numbering_rules, t.numbering_starts, t.numbering_changes, t.issued_numbers,
    t.councillor_contacts, t.equipment, t.meetings, t.agenda_items,
    t.documents, t.resolutions, t.progress_notes, t.agenda_item_resolutions, t.attendance, t.minutes, t.announcements, t.calendar_events,
]


def _columns(table: Table) -> list[str]:
    return [c.name for c in table.columns if c.name != "seq"]


def _to_json(value: Any) -> Any:
    if isinstance(value, datetime):  # before date: a datetime is also a date
        return value.astimezone(LUSAKA).isoformat(timespec="seconds")
    return value.isoformat() if isinstance(value, date) else value


def _to_db(table: Table, column: str, value: Any) -> Any:
    if isinstance(value, str):
        python_type = table.columns[column].type.python_type
        if python_type is datetime:
            return datetime.fromisoformat(value)
        if python_type is date:
            return date.fromisoformat(value)
    return value


def _record(row: Row) -> dict[str, Any]:
    return {to_camel(name): value for name, value in row.items()}


# ---------------------------------------------------------------- load


def load(conn: Connection) -> State:
    def rows(table: Table) -> list[Row]:
        order = table.columns.seq if "seq" in table.columns else list(table.primary_key.columns)[-1]
        found = conn.execute(select(*(table.columns[c] for c in _columns(table))).order_by(order)).mappings()
        return [{k: _to_json(v) for k, v in row.items()} for row in found]

    councillors = [{**_record(r), "committees": []} for r in rows(t.councillors)]
    by_councillor = {c["id"]: c for c in councillors}
    committees = [_record(r) for r in rows(t.committees)]
    names = {c["code"]: c["name"] for c in committees}
    terms = [_record(r) for r in rows(t.committee_terms)]
    for term in terms:
        if term["endedOn"] is None:
            by_councillor[term["councillorId"]]["committees"].append({"name": names[term["committeeCode"]], "role": term["role"]})

    agenda = [{**_record(r), "relatedResolutionIds": []} for r in rows(t.agenda_items)]
    by_item = {a["id"]: a for a in agenda}
    for r in rows(t.agenda_item_resolutions):
        by_item[r["agenda_item_id"]]["relatedResolutionIds"].append(r["resolution_id"])

    resolutions = [{**_record(r), "progressNotes": []} for r in rows(t.resolutions)]
    by_resolution = {r["id"]: r for r in resolutions}
    for r in rows(t.progress_notes):
        by_resolution[r["resolution_id"]]["progressNotes"].append({k: r[k] for k in ("date", "note", "author")})

    documents = [_record(r) for r in rows(t.documents)]
    file_keys = {d["id"]: d.pop("storageKey") for d in documents}

    attendance: dict[str, list[dict[str, Any]]] = {}
    for r in rows(t.attendance):
        entry = {"councillorId": r["councillor_id"], "status": r["status"]}
        if r["signed_at"]:
            entry |= {"signedAt": r["signed_at"], "signature": r["signature"]}
        attendance.setdefault(r["meeting_id"], []).append(entry)

    council_name, council_code = conn.execute(select(t.app_state.c.council_name, t.app_state.c.council_code)).one()
    return {
        "councilName": council_name,
        "councilCode": council_code,
        "demoUsers": [],
        "committees": committees,
        "committeeTerms": terms,
        "numberingRules": [_record(r) for r in rows(t.numbering_rules)],
        "numberingStarts": [_record(r) for r in rows(t.numbering_starts)],
        "numberingChanges": [_record(r) for r in rows(t.numbering_changes)],
        "issuedNumbers": [_record(r) for r in rows(t.issued_numbers)],
        "councillors": councillors,
        "councillorContacts": {r["councillor_id"]: {"phone": r["phone"], "email": r["email"]} for r in rows(t.councillor_contacts)},
        "equipment": [_record(r) for r in rows(t.equipment)],
        "meetings": [_record(r) for r in rows(t.meetings)],
        "agenda": agenda,
        "documents": documents,
        "resolutions": resolutions,
        "attendance": attendance,
        "minutes": [_record(r) for r in rows(t.minutes)],
        "announcements": [_record(r) for r in rows(t.announcements)],
        "events": [_record(r) for r in rows(t.calendar_events)],
        "fileKeys": file_keys,
    }


# ---------------------------------------------------------------- save


def _flatten(state: State) -> Rows:
    out: Rows = {table.name: {} for table in RECORD_TABLES}

    def add(table: Table, record: dict[str, Any]) -> None:
        row = {name: record.get(to_camel(name)) for name in _columns(table)}
        out[table.name][tuple(row[c.name] for c in table.primary_key.columns)] = row

    for committee in state["committees"]:
        add(t.committees, committee)
    for c in state["councillors"]:
        add(t.councillors, c)
    for table, key in ((t.committee_terms, "committeeTerms"), (t.numbering_rules, "numberingRules"), (t.numbering_starts, "numberingStarts"),
                       (t.numbering_changes, "numberingChanges"), (t.issued_numbers, "issuedNumbers")):
        for record in state[key]:
            add(table, record)
    for councillor_id, contact in state["councillorContacts"].items():
        add(t.councillor_contacts, {"councillorId": councillor_id, **contact})
    for e in state["equipment"]:
        add(t.equipment, e)
    for m in state["meetings"]:
        add(t.meetings, m)
    for a in state["agenda"]:
        add(t.agenda_items, a)
        for resolution_id in a["relatedResolutionIds"]:
            add(t.agenda_item_resolutions, {"agendaItemId": a["id"], "resolutionId": resolution_id})
    for d in state["documents"]:
        add(t.documents, {**d, "storageKey": state["fileKeys"][d["id"]]})
    for r in state["resolutions"]:
        add(t.resolutions, r)
        for position, note in enumerate(r["progressNotes"]):
            add(t.progress_notes, {"resolutionId": r["id"], "position": position, **note})
    for meeting_id, records in state["attendance"].items():
        for record in records:
            add(t.attendance, {"meetingId": meeting_id, **record})
    for m in state["minutes"]:
        add(t.minutes, m)
    for n in state["announcements"]:
        add(t.announcements, n)
    for event in state["events"]:
        add(t.calendar_events, event)
    return out


def save(conn: Connection, before: State | None, after: State) -> None:
    old = _flatten(before) if before else {table.name: {} for table in RECORD_TABLES}
    new = _flatten(after)

    for table in RECORD_TABLES:
        def values(row: Row, table: Table = table) -> Row:
            return {name: _to_db(table, name, value) for name, value in row.items()}

        old_rows, new_rows = old[table.name], new[table.name]
        added = [values(row) for key, row in new_rows.items() if key not in old_rows]
        if added:
            conn.execute(insert(table), added)
        for key, row in new_rows.items():
            if key in old_rows and row != old_rows[key]:
                changed = {k: v for k, v in row.items() if v != old_rows[key][k]}
                conn.execute(update(table).where(_is(table, key)).values(values(changed)))

    for table in reversed(RECORD_TABLES):
        for key in old[table.name].keys() - new[table.name].keys():
            conn.execute(delete(table).where(_is(table, key)))


def _is(table: Table, key: tuple[Any, ...]) -> Any:
    return and_(*(column == value for column, value in zip(table.primary_key.columns, key, strict=True)))
