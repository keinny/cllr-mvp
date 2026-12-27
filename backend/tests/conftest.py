from __future__ import annotations

import os
from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, text

from app.core.config import Settings, get_settings
from app.core.security import failed_logins, login_limiter
from app.db.engine import build_engine
from app.db.tables import metadata
from app.main import create_app
from app.services.container import Services
from app.services.records import DatabaseRecords, MemoryRecords
from app.services.storage import LocalStorage
from app.services.store import Store, sample_records

HEADERS = {"X-Requested-With": "CouncilConnect"}


TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")
BACKENDS = ["memory", *(["database"] if TEST_DATABASE_URL else [])]


class FreshDatabaseRecords(DatabaseRecords):
    """Reads everything back from the database each time, so a change that was not saved fails its test."""

    def read(self) -> Store:
        self._cached = None
        return super().read()


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    """An empty database with the current tables. The test database's records are thrown away."""
    if not TEST_DATABASE_URL:
        pytest.skip("Set TEST_DATABASE_URL to test against PostgreSQL")
    engine = build_engine(TEST_DATABASE_URL)
    config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS councilconnect CASCADE"))
        config.attributes["connection"] = conn
        command.upgrade(config, "head")
    yield engine
    engine.dispose()


@pytest.fixture
def database(engine: Engine) -> Engine:
    """The sample records, freshly loaded."""
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE " + ", ".join(str(t) for t in metadata.sorted_tables) + " RESTART IDENTITY"))
    DatabaseRecords(engine).fill(sample_records())
    return engine


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(environment="test", secret_key="t" * 40, upload_dir=tmp_path / "uploads", max_upload_mb=1,
                    login_rate_limit_per_minute=5, database_url="")


@pytest.fixture(params=BACKENDS)
def services(request: pytest.FixtureRequest, settings: Settings) -> Services:
    """Every API test runs on the records in memory and, when there is one, on the database."""
    records = MemoryRecords()
    if request.param == "database":
        records = FreshDatabaseRecords(request.getfixturevalue("database"))
        demo_users = sample_records()["demoUsers"]
        load = records.read

        def read() -> Store:  # demo sign-in, only so both kinds share one set of tests
            store = load()
            store.demo_users = demo_users
            return store

        records.read = read
    return Services(records, LocalStorage(settings.upload_dir))


@pytest.fixture
def client(settings: Settings, services: Services) -> Iterator[TestClient]:
    login_limiter.reset()
    failed_logins.reset()
    app = create_app(settings, services)
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app, headers=HEADERS) as c:
        yield c


@pytest.fixture
def login(client: TestClient) -> Callable[[str], TestClient]:
    def _login(user_id: str) -> TestClient:
        response = client.post("/api/v1/auth/demo-login", json={"userId": user_id})
        assert response.status_code == 200, response.text
        return client

    return _login


COUNCILLOR = "cllr-mulenga"
SECRETARY = "sec-mwale"
MANAGEMENT = "mgmt-siame"
ADMIN = "admin-kalaba"
