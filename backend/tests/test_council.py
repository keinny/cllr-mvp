"""The kind of council, which decides the principal officer's title."""

from __future__ import annotations

import pytest

from tests.conftest import ADMIN, COUNCILLOR, SECRETARY

URL = "/api/v1/council"


def test_ict_chooses_the_kind_of_council(login, client, services) -> None:
    assert client.get(URL).json() == {"name": "Mansa Municipal Council", "type": "Municipal"}  # before signing in
    ict = login(ADMIN)
    for kind in ("Town", "City", "Municipal"):
        assert ict.put(URL, json={"type": kind}).json() == {"name": f"Mansa {kind} Council", "type": kind}
        assert ict.get(URL).json()["type"] == kind
    entry = services.records.activity(1)[0]
    assert entry["action"] == "Changed council type" and entry["target"] == "Mansa Municipal Council"
    assert ict.put(URL, json={"type": "District"}).status_code == 422


@pytest.mark.parametrize("user", [COUNCILLOR, SECRETARY])
def test_nobody_else_can(login, user) -> None:
    assert login(user).put(URL, json={"type": "Town"}).status_code == 403
