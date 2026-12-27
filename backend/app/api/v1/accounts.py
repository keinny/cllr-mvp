"""Accounts, for the System Administrator (ICT) only."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import store_errors
from app.core.security import admins, csrf_guard
from app.schemas.models import Account, AccountCreate, AccountUpdate, AccountWithPassword
from app.services.accounts import Accounts
from app.services.container import Services, get_services

router = APIRouter(prefix="/accounts", tags=["accounts"], dependencies=[Depends(csrf_guard), Depends(admins)])

User = dict[str, Any]


def get_accounts(services: Services = Depends(get_services)) -> Accounts:
    if services.accounts is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found.")
    return services.accounts


def _public(account: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in account.items() if k != "sessionVersion"}


def _log(services: Services, by: User, action: str, account: dict[str, Any]) -> None:
    services.records.log({"actor_id": by["id"], "actor_name": by["name"], "action": action, "target": account["name"]})


@router.get("", response_model=list[Account])
def list_accounts(accounts: Accounts = Depends(get_accounts)) -> list[dict[str, Any]]:
    return [_public(a) for a in accounts.list()]


@router.post("", response_model=AccountWithPassword, status_code=status.HTTP_201_CREATED)
def create_account(body: AccountCreate, by: User = Depends(admins), accounts: Accounts = Depends(get_accounts),
                   services: Services = Depends(get_services)) -> dict[str, Any]:
    with store_errors():
        account, password = accounts.create(**body.model_dump())
    _log(services, by, "Made account", account)
    return {"account": _public(account), "temporaryPassword": password}


@router.patch("/{account_id}", response_model=Account)
def update_account(account_id: str, body: AccountUpdate, by: User = Depends(admins), accounts: Accounts = Depends(get_accounts),
                   services: Services = Depends(get_services)) -> dict[str, Any]:
    with store_errors():
        account = accounts.update(account_id, body.model_dump(exclude_unset=True), by)
    action = {True: "Switched on account", False: "Switched off account", None: "Changed account"}[body.active]
    _log(services, by, action, account)
    return _public(account)


@router.post("/{account_id}/reset-password", response_model=AccountWithPassword)
def reset_password(account_id: str, by: User = Depends(admins), accounts: Accounts = Depends(get_accounts),
                   services: Services = Depends(get_services)) -> dict[str, Any]:
    with store_errors():
        account, password = accounts.reset_password(account_id, by)
    _log(services, by, "Reset password", account)
    return {"account": _public(account), "temporaryPassword": password}
