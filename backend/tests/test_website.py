from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from tests.conftest import HEADERS


@pytest.fixture
def site(settings: Settings, tmp_path: Path) -> TestClient:
    folder = tmp_path / "dist"
    (folder / "assets").mkdir(parents=True)
    (folder / "index.html").write_text("<title>CouncilConnect</title>")
    (folder / "assets" / "app-1.js").write_text("1")
    (tmp_path / "secret.txt").write_text("secret")
    settings.website_dir = folder
    return TestClient(create_app(settings), headers=HEADERS)


def test_pages_and_api_share_one_address(site: TestClient) -> None:
    for path in ("/", "/meetings/m-1", "/settings"):
        page = site.get(path)
        assert page.status_code == 200 and "CouncilConnect" in page.text
        assert "script-src 'self'" in page.headers["Content-Security-Policy"] and page.headers["Cache-Control"] == "no-cache"
    assert "immutable" in site.get("/assets/app-1.js").headers["Cache-Control"]
    assert site.get("/api/v1/health").json()["status"] == "ok"
    assert site.get("/api/v1/meetings").status_code == 401


def test_unknown_files_and_files_outside_are_not_served(site: TestClient) -> None:
    assert site.get("/api/v1/nothing").status_code == 404
    assert site.get("/assets/old.js").status_code == 404
    for path in ("/%2e%2e/secret.txt", "/..%2fsecret.txt", "/assets/%2e%2e/%2e%2e/secret.txt"):
        assert site.get(path).text != "secret"


def test_the_address_render_gives_is_allowed() -> None:
    assert "council.onrender.com" in Settings(secret_key="t" * 40, render_external_hostname="council.onrender.com").allowed_hosts
