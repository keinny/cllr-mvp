"""Where the records live, and how a request reads or changes them.

`Records` has two versions: the database for real use, and memory for
development and tests. Routes use neither directly. They get a `RecordsSession`,
which looks like a `Store` but runs each `@writes` method as one transaction and
enters it in the activity log.
"""

from __future__ import annotations

import copy
import threading
from collections.abc import Callable
from datetime import datetime
from typing import TYPE_CHECKING, Any, Protocol

from sqlalchemy import Engine, insert, select, text, update

from app.db import repository
from app.db import tables as t
from app.services.store import Store, now_iso

Change = Callable[[Store], Any]
AuditEntry = dict[str, Any]


class Records(Protocol):
    def read(self) -> Store: ...

    def write(self, change: Change, audit: Callable[[Store, Any], AuditEntry]) -> Any: ...

    def log(self, entry: AuditEntry) -> None: ...

    def activity(self, limit: int) -> list[dict[str, Any]]: ...


class MemoryRecords:
    def __init__(self, store: Store | None = None) -> None:
        self._store = store or Store()
        self._log: list[dict[str, Any]] = []

    def read(self) -> Store:
        return self._store

    def write(self, change: Change, audit: Callable[[Store, Any], AuditEntry]) -> Any:
        result = change(self._store)
        self.log(audit(self._store, result))
        return result

    def log(self, entry: AuditEntry) -> None:
        self._log.append({"id": len(self._log) + 1, "at": now_iso(), **entry})

    def activity(self, limit: int) -> list[dict[str, Any]]:
        return self._log[:-limit - 1:-1]


class DatabaseRecords:
    """Keeps a read-only copy of the records in memory, checked against the
    database's revision number on every request. A council's records are small,
    so this makes reading one tiny query instead of a dozen.

    A write locks the revision row, applies the change to its own copy, saves
    the differences and raises the revision, all in one transaction. Two servers
    can therefore never overwrite each other or show stale records.
    """

    def __init__(self, engine: Engine) -> None:
        self._engine = engine
        self._refresh = threading.Lock()
        self._cached: tuple[int, Store] | None = None

    def read(self) -> Store:
        with self._engine.connect() as conn:
            revision = conn.execute(select(t.app_state.c.revision)).scalar_one()
        cached = self._cached
        if cached and cached[0] >= revision:
            return cached[1]
        with self._refresh:  # one thread reloads, the others wait for its result
            if self._cached and self._cached[0] >= revision:
                return self._cached[1]
            with self._engine.connect().execution_options(isolation_level="REPEATABLE READ") as conn:
                revision = conn.execute(select(t.app_state.c.revision)).scalar_one()
                store = Store(repository.load(conn))
            self._keep(revision, store)
            return store

    def write(self, change: Change, audit: Callable[[Store, Any], AuditEntry]) -> Any:
        with self._engine.begin() as conn:
            revision = conn.execute(select(t.app_state.c.revision).with_for_update()).scalar_one()
            cached = self._cached
            before = cached[1].records() if cached and cached[0] == revision else repository.load(conn)
            store = Store(copy.deepcopy(before))
            result = change(store)
            repository.save(conn, before, store.records())
            conn.execute(insert(t.audit_log).values(**audit(store, result)))
            conn.execute(update(t.app_state).values(revision=revision + 1, council_name=store.council_name, council_code=store.council_code))
        self._keep(revision + 1, store)
        return result

    def _keep(self, revision: int, store: Store) -> None:
        cached = self._cached
        if cached is None or cached[0] < revision:
            self._cached = (revision, store)

    def log(self, entry: AuditEntry) -> None:
        with self._engine.begin() as conn:
            conn.execute(insert(t.audit_log).values(**entry))

    def activity(self, limit: int) -> list[dict[str, Any]]:
        with self._engine.connect() as conn:
            rows = conn.execute(select(t.audit_log).order_by(t.audit_log.c.id.desc()).limit(limit)).mappings()
            return [dict(row) for row in rows]

    def fill(self, data: dict[str, Any]) -> bool:
        """Put the first records in an empty database. Does nothing if there are any."""
        with self._engine.begin() as conn:
            conn.execute(text("SELECT pg_advisory_xact_lock(7246001)"))
            if conn.execute(select(t.app_state.c.id)).first():
                return False
            conn.execute(insert(t.app_state).values(id=1, council_name=data["councilName"], council_code=data["councilCode"], revision=1))
            repository.save(conn, None, data)
        return True


class RecordsSession:
    """One request's view of the records, for the signed-in user."""

    def __init__(self, records: Records, actor: Callable[[], dict[str, Any]]) -> None:
        self._records = records
        self._actor = actor

    def __getattr__(self, name: str) -> Any:
        action = getattr(getattr(Store, name, None), "writes", None)
        if action is None:
            return getattr(self._records.read(), name)

        def run(*args: Any, **kwargs: Any) -> Any:
            def audit(store: Store, result: Any) -> AuditEntry:
                target = result["id"] if isinstance(result, dict) and "id" in result else str(args[0])
                actor = self._actor()
                return {"actor_id": actor["id"], "actor_name": actor["name"], "target": store.label(target),
                        "action": action(*args, **kwargs) if callable(action) else action}

            return self._records.write(lambda store: getattr(store, name)(*args, **kwargs), audit)

        return run
