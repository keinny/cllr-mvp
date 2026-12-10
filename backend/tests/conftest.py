from __future__ import annotations

from collections.abc import Callable, Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.security import login_limiter
from app.main import create_app
from app.services import store as store_module

HEADERS = {"X-Requested-With": "CouncilConnect"}


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(environment="test", secret_key="t" * 40, upload_dir=tmp_path / "uploads", max_upload_mb=1,
                    login_rate_limit_per_minute=5)


@pytest.fixture
def client(settings: Settings) -> Iterator[TestClient]:
    store_module.reset_store()
    login_limiter.reset()
    app = create_app(settings)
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
