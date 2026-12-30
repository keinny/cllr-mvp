"""Council equipment held by councillors: ICT keeps it, few may see it."""

from __future__ import annotations

import pytest

from tests.conftest import ADMIN, COUNCILLOR, MANAGEMENT, SECRETARY

URL = "/api/v1/equipment"
TABLET = {"councillorId": "c05", "kind": "Tablet", "name": " Test tablet ", "serialNumber": "ABC-1", "issuedOn": "2026-12-01"}


def held(client, councillor: str) -> list[str] | None:
    items = client.get(f"/api/v1/councillors/{councillor}/profile").json()["equipment"]
    return None if items is None else [i["name"] for i in items]


def test_ict_gives_takes_back_and_removes(login, services) -> None:
    client = login(ADMIN)
    made = client.post(URL, json=TABLET).json()
    assert (made["name"], made["returnedOn"], made["note"]) == ("Test tablet", None, "")
    assert held(client, "c05") == ["Test tablet"]

    again = {**TABLET, "councillorId": "c07", "serialNumber": "abc-1"}
    refused = client.post(URL, json=again)
    assert refused.status_code == 409 and "Cllr. Black still has" in refused.text
    back = client.put(f"{URL}/{made['id']}", json={**TABLET, "returnedOn": "2026-12-20"}).json()
    assert back["returnedOn"] == "2026-12-20"
    assert client.post(URL, json=again).status_code == 201
    assert client.put(f"{URL}/{made['id']}", json=TABLET).status_code == 409  # someone else has it now

    assert client.delete(f"{URL}/{made['id']}").status_code == 204 and held(client, "c05") == []
    assert client.delete(f"{URL}/{made['id']}").status_code == client.put(f"{URL}/{made['id']}", json=TABLET).status_code == 404
    log = [(e["action"], e["target"]) for e in services.records.activity(4)]
    assert log == [("Removed equipment", "Test tablet"), ("Gave equipment", "Test tablet"),
                   ("Changed equipment", "Test tablet"), ("Gave equipment", "Test tablet")]


def test_items_without_a_serial_number_do_not_clash(login) -> None:
    client = login(ADMIN)
    for councillor in ("c05", "c07"):
        assert client.post(URL, json={**TABLET, "councillorId": councillor, "serialNumber": ""}).status_code == 201


@pytest.mark.parametrize(("change", "status"), [
    ({"councillorId": "nobody"}, 409), ({"kind": "Car"}, 422), ({"name": " "}, 422), ({"issuedOn": "soon"}, 422), ({"returnedOn": "2026-11-30"}, 422),
])
def test_an_entry_that_makes_no_sense_is_refused(login, change, status) -> None:
    client = login(ADMIN)
    before = len(client.get(URL).json())
    assert client.post(URL, json={**TABLET, **change}).status_code == status
    assert len(client.get(URL).json()) == before


@pytest.mark.parametrize("user", [COUNCILLOR, SECRETARY, MANAGEMENT, "clerk-olive"])
def test_only_ict_keeps_the_list(login, user) -> None:
    client = login(user)
    assert client.get(URL).status_code == client.post(URL, json=TABLET).status_code == 403
    assert client.put(f"{URL}/e01", json=TABLET).status_code == client.delete(f"{URL}/e01").status_code == 403


@pytest.mark.parametrize(("user", "own", "others"), [
    (COUNCILLOR, True, False), (SECRETARY, True, True), (ADMIN, True, True), (MANAGEMENT, False, False), ("clerk-olive", False, False)])
def test_who_sees_a_councillors_equipment(login, user, own, others) -> None:
    client = login(user)
    assert held(client, "c04") == (["10-inch tablet", "Data SIM card"] if own else None)  # Cllr. Yellow, the signed-in councillor
    assert held(client, "c01") == (["14-inch laptop"] if others else None)
