"""Accounts and sign-in, on PostgreSQL with a stand-in for Supabase Auth."""

from __future__ import annotations

import uuid
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.core.config import Settings, get_settings
from app.core.security import failed_logins, login_limiter
from app.main import create_app
from app.services.accounts import Accounts
from app.services.container import Services
from app.services.records import DatabaseRecords
from app.services.storage import LocalStorage
from app.services.supabase import EmailTaken, PasswordRefused
from tests.conftest import HEADERS

ICT = {"email": "ict@example.com", "password": "first-admin-password"}
OWN = "my own long password"


class FakeIdentity:
    def __init__(self) -> None:
        self.users: dict[str, tuple[str, str]] = {}

    def check_password(self, email: str, password: str) -> str | None:
        return next((k for k, v in self.users.items() if v == (email, password)), None)

    def create_user(self, email: str, password: str) -> str:
        if any(e == email for e, _ in self.users.values()):
            raise EmailTaken
        user_id = str(uuid.uuid4())
        self.users[user_id] = (email, password)
        return user_id

    def set_password(self, user_id: str, password: str) -> None:
        if password == "1234567890":
            raise PasswordRefused
        self.users[user_id] = (self.users[user_id][0], password)

    def delete_user(self, user_id: str) -> None:
        del self.users[user_id]


@pytest.fixture
def identity() -> FakeIdentity:
    return FakeIdentity()


@pytest.fixture
def app(settings: Settings, database: Engine, identity: FakeIdentity):
    login_limiter.reset()
    failed_logins.reset()
    settings.demo_login_enabled = False
    settings.login_rate_limit_per_minute = 100
    accounts = Accounts(database, identity)
    account, _ = accounts.create(name="Mr. White", role="admin", **ICT)
    accounts.change_password(account["id"], ICT["password"], OWN)
    app = create_app(settings, Services(DatabaseRecords(database), LocalStorage(settings.upload_dir), accounts))
    app.dependency_overrides[get_settings] = lambda: settings
    return app


@pytest.fixture
def ict(app) -> Iterator[TestClient]:
    with TestClient(app, headers=HEADERS) as client:
        assert sign_in(client, ICT["email"], OWN).status_code == 200
        yield client


@pytest.fixture
def other(app) -> Iterator[TestClient]:
    """Another person's browser."""
    with TestClient(app, headers=HEADERS) as client:
        yield client


def sign_in(client: TestClient, email: str, password: str):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def make(ict: TestClient, **changes: object):
    body = {"email": "yellow@example.com", "name": "Cllr. Yellow", "role": "councillor", "councillorId": "c04", **changes}
    return ict.post("/api/v1/accounts", json=body)


def change(client: TestClient, current: str, new: str):
    return client.post("/api/v1/auth/password", json={"currentPassword": current, "newPassword": new})


def test_first_sign_in_needs_a_new_password(ict: TestClient, other: TestClient) -> None:
    made = make(ict)
    assert made.status_code == 201, made.text
    temporary = made.json()["temporaryPassword"]
    me = sign_in(other, "Yellow@Example.com ", temporary)
    assert me.status_code == 200 and me.json()["mustChangePassword"] is True and me.json()["councillorId"] == "c04"
    assert "sessionVersion" not in me.text
    refused = other.get("/api/v1/meetings")
    assert refused.status_code == 403 and "own password" in refused.text

    assert change(other, "wrong", OWN).status_code == 409
    assert change(other, temporary, temporary).status_code == 409
    assert change(other, temporary, "short").status_code == 422
    assert change(other, temporary, "1234567890").status_code == 409
    assert change(other, temporary, OWN).json()["mustChangePassword"] is False
    assert other.get("/api/v1/meetings").status_code == 200
    assert sign_in(other, "yellow@example.com", temporary).status_code == 401


def test_wrong_details_all_get_the_same_answer(ict: TestClient, other: TestClient) -> None:
    account = make(ict).json()
    ict.patch(f"/api/v1/accounts/{account['account']['id']}", json={"active": False})
    answers = [
        sign_in(other, "nobody@example.com", "x"),
        sign_in(other, ICT["email"], "wrong"),
        sign_in(other, "yellow@example.com", account["temporaryPassword"]),  # right password, switched off
    ]
    assert {a.status_code for a in answers} == {401}
    assert len({a.text for a in answers}) == 1


def test_repeated_wrong_passwords_are_stopped(ict: TestClient, other: TestClient) -> None:
    make(ict)
    codes = [sign_in(other, "yellow@example.com", "wrong").status_code for _ in range(9)]
    assert codes == [401] * 8 + [429]
    assert sign_in(other, ICT["email"], OWN).status_code == 200  # other people are not affected


def test_only_ict_manages_accounts(ict: TestClient, other: TestClient) -> None:
    assert other.get("/api/v1/accounts").status_code == 401
    temporary = make(ict, email="blue@example.com", name="Mrs. Blue", role="secretary", councillorId=None).json()["temporaryPassword"]
    sign_in(other, "blue@example.com", temporary)
    change(other, temporary, OWN)
    assert other.get("/api/v1/documents").status_code == 200
    assert other.get("/api/v1/accounts").status_code == 403
    assert make(other).status_code == 403
    assert other.get("/api/v1/admin/activity").status_code == 403


def test_switching_off_or_resetting_ends_open_sessions(ict: TestClient, other: TestClient) -> None:
    made = make(ict).json()
    url = f"/api/v1/accounts/{made['account']['id']}"
    sign_in(other, "yellow@example.com", made["temporaryPassword"])
    change(other, made["temporaryPassword"], OWN)
    reset = ict.post(f"{url}/reset-password").json()
    assert reset["account"]["mustChangePassword"] is True
    assert other.get("/api/v1/auth/me").status_code == 401
    assert sign_in(other, "yellow@example.com", OWN).status_code == 401
    assert sign_in(other, "yellow@example.com", reset["temporaryPassword"]).status_code == 200
    assert ict.patch(url, json={"active": False}).json()["active"] is False
    assert other.get("/api/v1/auth/me").status_code == 401
    ict.patch(url, json={"active": True})
    assert sign_in(other, "yellow@example.com", reset["temporaryPassword"]).status_code == 200


def test_accounts_are_checked(ict: TestClient, identity: FakeIdentity) -> None:
    assert make(ict, councillorId=None).status_code == 422
    assert make(ict, role="secretary").status_code == 422
    assert make(ict, email="not an address").status_code == 422
    assert make(ict, councillorId="nobody").status_code == 409
    assert make(ict).status_code == 201
    assert make(ict).status_code == 409
    before = len(identity.users)
    assert make(ict, email="second@example.com").status_code == 409  # that councillor has an account
    assert len(identity.users) == before  # and no half-made sign-in is left behind
    me = ict.get("/api/v1/auth/me").json()["id"]
    assert ict.patch(f"/api/v1/accounts/{me}", json={"active": False}).status_code == 409
    assert ict.post(f"/api/v1/accounts/{me}/reset-password").status_code == 409
    assert ict.patch("/api/v1/accounts/nobody", json={"name": "X"}).status_code == 404


def test_activity_log_says_who_did_what(ict: TestClient, other: TestClient) -> None:
    make(ict)
    sign_in(other, "yellow@example.com", "a wrong password")
    ict.patch("/api/v1/meetings/m-2027-01-cdf", json={"venue": "Room 9"})
    body = ict.get("/api/v1/admin/activity")
    entries = [(e["actorName"], e["action"], e["target"]) for e in body.json()]
    assert entries[0][:2] == ("Mr. White", "Changed meeting") and "MMC/CDF/" in entries[0][2]
    assert entries[1] == ("yellow@example.com", "Failed sign-in", "")
    assert entries[2] == ("Mr. White", "Made account", "Cllr. Yellow")
    assert "a wrong password" not in body.text and OWN not in body.text


def test_demo_sign_in_is_off(other: TestClient) -> None:
    assert other.get("/api/v1/auth/options").json() == {"method": "password", "demoUsers": []}
    assert other.post("/api/v1/auth/demo-login", json={"userId": "admin-kalaba"}).status_code == 404


def test_database_settings_are_complete_and_switch_demo_off() -> None:
    with pytest.raises(ValueError, match="SUPABASE_URL"):
        Settings(database_url="postgresql://x/y", supabase_url="", supabase_secret_key="")
    assert Settings(database_url="postgresql://x/y", supabase_url="https://x.supabase.co", supabase_secret_key="k",
                    demo_login_enabled=True).demo_login_enabled is False


def test_correcting_a_councillor_corrects_their_account(ict: TestClient) -> None:
    make(ict)
    ict.put("/api/v1/councillors/c04", json={"name": "Cllr. Amber", "ward": "Fig Ward"})
    account = next(a for a in ict.get("/api/v1/accounts").json() if a["councillorId"] == "c04")
    assert (account["name"], account["title"]) == ("Cllr. Amber", "Councillor, Fig Ward")
    ict.put("/api/v1/councillors/c04", json={"name": "Cllr. Amber", "prCategory": "Persons with disabilities"})
    account = next(a for a in ict.get("/api/v1/accounts").json() if a["councillorId"] == "c04")
    assert account["title"] == "Councillor, Proportional representation"  # never the category
