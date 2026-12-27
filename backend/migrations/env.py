from __future__ import annotations

from alembic import context
from sqlalchemy import text

from app.core.config import get_settings
from app.db.engine import build_engine
from app.db.tables import SCHEMA, metadata


def run() -> None:
    # Tests hand over an open connection; otherwise connect with DATABASE_URL.
    connection = context.config.attributes.get("connection")
    if connection is not None:
        migrate(connection)
        return
    url = get_settings().database_url
    if not url:
        raise SystemExit("Set DATABASE_URL first.")
    with build_engine(url).begin() as conn:
        migrate(conn)


def migrate(conn) -> None:  # type: ignore[no-untyped-def]
    conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA}"))
    context.configure(connection=conn, target_metadata=metadata, version_table_schema=SCHEMA, include_schemas=True,
                      include_name=lambda name, type_, _: type_ != "schema" or name == SCHEMA)
    with context.begin_transaction():
        context.run_migrations()


run()
