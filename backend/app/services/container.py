"""Puts the services together, once per process, from the settings."""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import Request

from app.core.config import Settings
from app.db.engine import build_engine
from app.services.accounts import Accounts
from app.services.records import DatabaseRecords, MemoryRecords, Records
from app.services.storage import FileStorage, LocalStorage
from app.services.supabase import SupabaseAuth, SupabaseStorage


@dataclass
class Services:
    records: Records
    files: FileStorage
    accounts: Accounts | None = None  # None: demo sign-in only


def build_services(settings: Settings) -> Services:
    if not settings.database_url:
        return Services(MemoryRecords(), LocalStorage(settings.upload_dir))
    engine = build_engine(settings.database_url)
    return Services(
        records=DatabaseRecords(engine),
        files=SupabaseStorage(settings.supabase_url, settings.supabase_secret_key, settings.supabase_bucket),
        accounts=Accounts(engine, SupabaseAuth(settings.supabase_url, settings.supabase_secret_key)),
    )


def get_services(request: Request) -> Services:
    return request.app.state.services
