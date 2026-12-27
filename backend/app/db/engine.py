from __future__ import annotations

from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import make_url


def build_engine(database_url: str) -> Engine:
    """Accepts the connection string as Supabase shows it. Encryption is required for any other machine."""
    url = make_url(database_url).set(drivername="postgresql+psycopg")
    if url.host not in {None, "localhost", "127.0.0.1"} and "sslmode" not in url.query:
        url = url.update_query_dict({"sslmode": "require"})
    return create_engine(
        url,
        pool_size=5,
        max_overflow=5,
        pool_pre_ping=True,  # replace connections the pooler has closed
        pool_recycle=300,
        # No server-side prepared statements: Supabase's transaction pooler does not keep them.
        connect_args={"prepare_threshold": None, "connect_timeout": 10},
    )
