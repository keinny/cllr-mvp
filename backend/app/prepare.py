"""Gets the database ready before the server starts: python -m app.prepare

Safe to run on every deploy. It applies new migrations, makes the private folder
for papers, and, the first time only, loads the first records and makes the first
administrator's account.
"""

from __future__ import annotations

import logging
from pathlib import Path

from alembic import command
from alembic.config import Config

from app.core.config import Settings, get_settings
from app.services.container import build_services
from app.services.records import DatabaseRecords
from app.services.store import sample_records
from app.services.supabase import SupabaseStorage

log = logging.getLogger("councilconnect")


def first_records(settings: Settings) -> dict:
    data = sample_records()
    if settings.load_sample_records:
        return data
    empty = {k: type(v)() for k, v in data.items()}
    return {**empty, "councilName": data["councilName"], "councilCode": data["councilCode"],
            "committees": [{**c, "clerk": "", "others": []} for c in data["committees"]], "numberingRules": data["numberingRules"]}


def prepare(settings: Settings) -> None:
    if not settings.database_url:
        log.info("No DATABASE_URL: running on sample records in memory, nothing to prepare")
        return
    command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")

    services = build_services(settings)
    assert isinstance(services.files, SupabaseStorage) and isinstance(services.records, DatabaseRecords) and services.accounts
    services.files.ensure_bucket()
    if services.records.fill(first_records(settings)):
        log.info("First records loaded")
    if not services.accounts.list():
        if not (settings.first_admin_email and settings.first_admin_password):
            raise SystemExit("Set FIRST_ADMIN_EMAIL and FIRST_ADMIN_PASSWORD: there are no accounts yet.")
        services.accounts.create(email=settings.first_admin_email.strip().lower(), name=settings.first_admin_name, role="admin",
                                 title="ICT Officer (System Administrator)", password=settings.first_admin_password)
        log.info("First administrator account made")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    prepare(get_settings())
