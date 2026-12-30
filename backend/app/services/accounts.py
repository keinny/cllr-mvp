"""People's accounts: who they are, their role, and whether they may sign in.

Passwords are kept by the identity service (Supabase Auth). ICT makes each
account and hands over a temporary password, which must be changed at the first
sign-in. Raising `session_version` ends every session the account has open.
"""

from __future__ import annotations

import logging
import secrets
import uuid
from typing import Any

from sqlalchemy import Engine, RowMapping, insert, select, update
from sqlalchemy.exc import IntegrityError

from app.db.tables import accounts, councillors
from app.services.store import Conflict, NotFound, seat_label
from app.services.supabase import EmailTaken, Identity, PasswordRefused

log = logging.getLogger("councilconnect")

# No letters or digits that look alike (0 O, 1 l I), because these are read out or copied by hand.
_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def temporary_password() -> str:
    return "-".join("".join(secrets.choice(_ALPHABET) for _ in range(4)) for _ in range(4))


def _account(row: RowMapping) -> dict[str, Any]:
    return {
        "id": row["id"], "email": row["email"], "name": row["name"], "role": row["role"], "title": row["title"],
        "councillorId": row["councillor_id"], "active": row["active"], "mustChangePassword": row["must_change_password"],
        "sessionVersion": row["session_version"],
    }


class Accounts:
    def __init__(self, engine: Engine, identity: Identity) -> None:
        self._engine = engine
        self._identity = identity

    def _one(self, condition: Any) -> RowMapping | None:
        with self._engine.connect() as conn:
            return conn.execute(select(accounts).where(condition)).mappings().first()

    def _get(self, account_id: str) -> RowMapping:
        row = self._one(accounts.c.id == account_id)
        if row is None:
            raise NotFound
        return row

    def find(self, account_id: str) -> dict[str, Any] | None:
        row = self._one(accounts.c.id == account_id)
        return _account(row) if row else None

    def list(self) -> list[dict[str, Any]]:
        with self._engine.connect() as conn:
            return [_account(r) for r in conn.execute(select(accounts).order_by(accounts.c.created_at, accounts.c.id)).mappings()]

    def sign_in(self, email: str, password: str) -> dict[str, Any] | None:
        """The account, or None. The caller must not say which part was wrong."""
        auth_user_id = self._identity.check_password(email, password)
        row = self._one(accounts.c.auth_user_id == auth_user_id) if auth_user_id else None
        return _account(row) if row and row["active"] else None

    def create(self, *, email: str, name: str, role: str, title: str = "", councillor_id: str | None = None,
               password: str | None = None) -> tuple[dict[str, Any], str]:
        password = password or temporary_password()
        with self._engine.connect() as conn:
            if councillor_id and not conn.execute(select(councillors.c.id).where(councillors.c.id == councillor_id)).first():
                raise Conflict("Unknown councillor.")
        try:
            auth_user_id = self._identity.create_user(email, password)
        except EmailTaken:
            raise Conflict("There is already an account with this email address.") from None
        try:
            with self._engine.begin() as conn:
                row = conn.execute(insert(accounts).values(
                    id=f"u-{uuid.uuid4().hex[:10]}", auth_user_id=auth_user_id, email=email, name=name, role=role,
                    title=title, councillor_id=councillor_id).returning(accounts)).mappings().one()
        except IntegrityError:
            self._identity.delete_user(auth_user_id)  # leave no sign-in without an account
            raise Conflict("This councillor or email address already has an account.") from None
        except BaseException:
            self._identity.delete_user(auth_user_id)
            raise
        return _account(row), password

    def update(self, account_id: str, changes: dict[str, Any], by: dict[str, Any]) -> dict[str, Any]:
        row = self._get(account_id)
        changes = {k: v for k, v in changes.items() if v is not None}
        if changes.get("active") is False:
            if account_id == by["id"]:
                raise Conflict("You cannot switch off your own account.")  # so one administrator always remains
            changes["session_version"] = row["session_version"] + 1
        return self._save(account_id, changes) if changes else _account(row)

    def follow_councillor(self, councillor: dict[str, Any]) -> None:
        """Keep the account's name the same as the councillor's."""
        with self._engine.begin() as conn:
            conn.execute(update(accounts).where(accounts.c.councillor_id == councillor["id"])
                         .values(name=councillor["name"], title=f"Councillor, {seat_label(councillor)}"))

    def reset_password(self, account_id: str, by: dict[str, Any]) -> tuple[dict[str, Any], str]:
        if account_id == by["id"]:
            raise Conflict("Use Change password for your own account.")
        row = self._get(account_id)
        password = temporary_password()
        # Close the sessions first: if the next step fails, the person is signed out, not left exposed.
        account = self._save(account_id, {"must_change_password": True, "session_version": row["session_version"] + 1})
        self._identity.set_password(row["auth_user_id"], password)
        return account, password

    def change_password(self, account_id: str, current: str, new: str) -> dict[str, Any]:
        row = self._get(account_id)
        if self._identity.check_password(row["email"], current) != row["auth_user_id"]:
            raise Conflict("Your current password is not correct.")
        if new == current:
            raise Conflict("Choose a password that is different from the current one.")
        try:
            self._identity.set_password(row["auth_user_id"], new)
        except PasswordRefused:
            raise Conflict("This password is too easy to guess. Choose a different one.") from None
        return self._save(account_id, {"must_change_password": False, "session_version": row["session_version"] + 1})

    def _save(self, account_id: str, values: dict[str, Any]) -> dict[str, Any]:
        with self._engine.begin() as conn:
            row = conn.execute(update(accounts).where(accounts.c.id == account_id).values(**values).returning(accounts))
            return _account(row.mappings().one())
