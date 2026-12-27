from __future__ import annotations

import threading

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import Engine, inspect, text

from app.db import repository
from app.db.tables import SCHEMA, metadata
from app.services.records import DatabaseRecords, RecordsSession
from app.services.store import Conflict, Store, sample_records

SECRETARY = {"id": "s", "name": "Mrs. Blue", "role": "secretary", "councillorId": None}
MEETING = {"title": "Roads", "type": "Committee Meeting", "committee": "Audit Committee", "date": "2027-03-01", "startTime": "09:00",
           "venue": "Room 1", "status": "Draft", "description": "", "notice": "", "chair": ""}


def session(engine: Engine) -> RecordsSession:
    return RecordsSession(DatabaseRecords(engine), actor=lambda: SECRETARY)


def test_migrations_match_the_tables(engine: Engine) -> None:
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={
            "include_schemas": True, "version_table_schema": SCHEMA,
            "include_name": lambda name, type_, _: type_ != "schema" or name == SCHEMA})
        assert compare_metadata(context, metadata) == []


def test_every_table_is_closed_to_the_supabase_api(engine: Engine) -> None:
    with engine.connect() as conn:
        rows = conn.execute(text("SELECT relname, relrowsecurity FROM pg_class JOIN pg_namespace n ON n.oid = relnamespace "
                                 "WHERE nspname = :s AND relkind = 'r' AND relname <> 'alembic_version'"), {"s": SCHEMA}).all()
    assert len(rows) == len(metadata.tables) and all(secured for _, secured in rows)
    assert not set(inspect(engine).get_table_names("public"))


def test_sample_records_survive_the_round_trip(database: Engine) -> None:
    with database.connect() as conn:
        loaded = repository.load(conn)
    expected = {**sample_records(), "demoUsers": []}
    del expected["committees"]  # the committee list is part of the code (schemas/models.py)
    # Meetings without a time of unlocking say so explicitly once they have been in the database.
    expected["meetings"] = [{"attendanceOpenedAt": None, **m} for m in expected["meetings"]]
    assert loaded == expected


def test_a_second_server_sees_a_change_at_once(database: Engine) -> None:
    one, two = session(database), session(database)
    before = len(two.list_meetings(SECRETARY))
    made = one.create_meeting(dict(MEETING))
    assert len(two.list_meetings(SECRETARY)) == before + 1
    two.update_meeting(made["id"], {"venue": "Room 2"})
    assert one.get_meeting(made["id"], SECRETARY)["venue"] == "Room 2"


def test_simultaneous_changes_are_all_kept(database: Engine) -> None:
    servers = [session(database), session(database)]
    made: list[str] = []

    def work(n: int) -> None:
        made.append(servers[n % 2].create_meeting({**MEETING, "title": f"Meeting {n}"})["reference"])

    threads = [threading.Thread(target=work, args=(n,)) for n in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(made) == len(set(made)) == 8  # no lost meeting, no repeated reference number


def test_a_refused_change_leaves_nothing_behind(database: Engine) -> None:
    records = DatabaseRecords(database)

    def half_done(store: Store) -> None:
        store.create_meeting(dict(MEETING))
        raise Conflict("stop")

    before = len(records.read().meetings)
    with pytest.raises(Conflict):
        records.write(half_done, lambda *_: {})
    assert len(records.read().meetings) == before
    assert len(DatabaseRecords(database).read().meetings) == before


def test_removing_an_agenda_item_keeps_its_resolution(database: Engine) -> None:
    store = session(database)
    item = next(a for a in store.agenda if any(r["agendaItemId"] == a["id"] for r in store.resolutions))
    linked = [r["id"] for r in store.resolutions if r["agendaItemId"] == item["id"]]
    store.delete_agenda_item(item["meetingId"], item["id"])
    after = session(database)
    assert all(after.get_resolution(r, SECRETARY)["agendaItemId"] is None for r in linked)


def test_the_first_records_are_loaded_only_once(database: Engine) -> None:
    assert DatabaseRecords(database).fill(sample_records()) is False
