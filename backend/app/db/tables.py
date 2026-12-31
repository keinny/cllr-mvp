"""The database tables (PostgreSQL, tested with Supabase).

They live in their own schema, not in `public`: Supabase publishes `public`
through its Data API, and only this server may reach council records. The
migration also switches on row level security with no policies, so the tables
stay closed even if the schema is exposed by mistake.

Change a table here and add a migration in migrations/versions; a test fails
when the two do not agree.
"""

from __future__ import annotations

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    MetaData,
    Table,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID

SCHEMA = "councilconnect"

metadata = MetaData(
    schema=SCHEMA,
    naming_convention={
        "pk": "pk_%(table_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s",
        "uq": "uq_%(table_name)s_%(column_0_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "ix": "ix_%(table_name)s_%(column_0_name)s",
    },
)


def _seq() -> Column[int]:
    """Keeps records in the order they were added."""
    return Column("seq", BigInteger, Identity(always=True), nullable=False)


def _fk(target: str, ondelete: str) -> ForeignKey:
    return ForeignKey(f"{SCHEMA}.{target}", ondelete=ondelete)


# One row. Every write locks it and adds one to `revision`, so writers queue up
# and each server process knows when its copy of the records is out of date.
app_state = Table(
    "app_state", metadata,
    Column("id", Integer, primary_key=True, autoincrement=False),
    Column("council_name", Text, nullable=False),
    Column("council_code", Text, nullable=False, server_default="MMC"),  # the [council] part of reference numbers
    Column("revision", BigInteger, nullable=False, server_default=text("0")),
    CheckConstraint("id = 1", name="one_row"),
)

committees = Table(
    "committees", metadata,
    Column("code", Text, primary_key=True),  # part of meeting reference numbers
    Column("name", Text, nullable=False, unique=True),
    Column("kind", Text, nullable=False),
    Column("description", Text, nullable=False, server_default=""),
    Column("clerk", Text, nullable=False, server_default=""),
    Column("quorum", Integer),
    Column("active", Boolean, nullable=False, server_default=text("true")),
    Column("others", JSONB, nullable=False, server_default=text("'[]'::jsonb")),  # who attends without a vote
    _seq(),
)

councillors = Table(
    "councillors", metadata,
    Column("id", Text, primary_key=True),
    Column("name", Text, nullable=False),
    Column("ward", Text),
    # Elected by proportional representation instead of for a ward.
    Column("pr_category", Text),
    _seq(),
    CheckConstraint("(ward IS NULL) <> (pr_category IS NULL)", name="ward_or_pr"),
    CheckConstraint("pr_category IN ('Women', 'Youth', 'Persons with disabilities')", name="known_pr_category"),
)

# Who sat on which committee, and from when to when. Open terms are the present members.
committee_terms = Table(
    "committee_terms", metadata,
    Column("id", Text, primary_key=True),
    Column("committee_code", Text, _fk("committees.code", "CASCADE"), nullable=False, index=True),
    Column("councillor_id", Text, _fk("councillors.id", "CASCADE"), nullable=False),
    Column("role", Text, nullable=False),
    Column("started_on", Date),  # empty: before these records began
    Column("ended_on", Date),  # the first day the councillor no longer had this place
    _seq(),
    CheckConstraint("ended_on > started_on", name="ended_after_start"),
)

# How reference numbers are made. An empty series is the rule for everyone; a code is a committee's own.
numbering_rules = Table(
    "numbering_rules", metadata,
    Column("record_type", Text, primary_key=True),
    Column("series", Text, primary_key=True),
    Column("pattern", Text, nullable=False),
    Column("width", Integer, nullable=False),
    Column("reset", Text, nullable=False),
    Column("reset_month", Integer, nullable=False),
    Column("approved_by", Text, nullable=False),
    _seq(),
    CheckConstraint("record_type IN ('Meeting', 'Minutes', 'Resolution')", name="known_type"),
    CheckConstraint("reset IN ('Never', 'Yearly', 'Meeting')", name="known_reset"),
)

# The number a period starts from, when a committee carries on from a paper register.
numbering_starts = Table(
    "numbering_starts", metadata,
    Column("record_type", Text, primary_key=True),
    Column("series", Text, primary_key=True),
    Column("period", Text, primary_key=True),
    Column("number", Integer, nullable=False),
    _seq(),
)

# What ICT changed about the numbering, and why. Only ever added to.
numbering_changes = Table(
    "numbering_changes", metadata,
    Column("id", Text, primary_key=True),
    Column("at", DateTime(timezone=True), nullable=False),
    Column("by", Text, nullable=False),
    Column("record_type", Text),
    Column("series", Text, nullable=False),
    Column("change", Text, nullable=False),
    Column("reason", Text, nullable=False),
    _seq(),
)

# Every reference number given. A number that is no longer used is voided, never removed or given again.
issued_numbers = Table(
    "issued_numbers", metadata,
    Column("id", Text, primary_key=True),
    Column("record_type", Text, nullable=False),
    Column("series", Text, nullable=False),
    Column("number", Integer, nullable=False),
    Column("reference", Text, nullable=False),
    Column("date", Date, nullable=False),  # of the meeting, when the number was given
    Column("meeting_id", Text, nullable=False),
    Column("record_id", Text, nullable=False),
    Column("issued_at", DateTime(timezone=True), nullable=False),
    Column("voided_at", DateTime(timezone=True)),
    Column("void_reason", Text),
    _seq(),
    UniqueConstraint("record_type", "reference"),
)

# Personal data, apart from the councillor list that everyone may read.
councillor_contacts = Table(
    "councillor_contacts", metadata,
    Column("councillor_id", Text, _fk("councillors.id", "CASCADE"), primary_key=True),
    Column("phone", Text),
    Column("email", Text),
)

# Council property each councillor holds or has held.
equipment = Table(
    "equipment", metadata,
    Column("id", Text, primary_key=True),
    Column("councillor_id", Text, _fk("councillors.id", "RESTRICT"), nullable=False, index=True),
    Column("kind", Text, nullable=False),
    Column("name", Text, nullable=False),
    Column("serial_number", Text, nullable=False),
    Column("asset_number", Text, nullable=False),
    Column("issued_on", Date, nullable=False),
    Column("returned_on", Date),
    Column("note", Text, nullable=False),
    _seq(),
    CheckConstraint("kind IN ('Tablet', 'Laptop', 'Phone', 'SIM card or modem', 'Other')", name="known_kind"),
    CheckConstraint("returned_on >= issued_on", name="returned_after_issue"),
)

accounts = Table(
    "accounts", metadata,
    Column("id", Text, primary_key=True),
    Column("auth_user_id", UUID(as_uuid=False), nullable=False, unique=True),  # the user in Supabase Auth
    Column("email", Text, nullable=False, unique=True),
    Column("name", Text, nullable=False),
    Column("role", Text, nullable=False),
    Column("title", Text, nullable=False, server_default=""),
    Column("councillor_id", Text, _fk("councillors.id", "RESTRICT"), unique=True),
    Column("active", Boolean, nullable=False, server_default=text("true")),
    Column("must_change_password", Boolean, nullable=False, server_default=text("true")),
    Column("session_version", Integer, nullable=False, server_default=text("1")),  # raised to end every session
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    CheckConstraint("role IN ('councillor', 'clerk', 'secretary', 'management', 'admin')", name="known_role"),
    CheckConstraint("(role = 'councillor') = (councillor_id IS NOT NULL)", name="councillor_link"),
    CheckConstraint("email = lower(email)", name="email_lowercase"),
)

meetings = Table(
    "meetings", metadata,
    Column("id", Text, primary_key=True),
    Column("reference", Text, nullable=False),
    Column("title", Text, nullable=False),
    Column("type", Text, nullable=False),
    Column("committee", Text),
    Column("date", Date, nullable=False),
    Column("start_time", Text, nullable=False),
    Column("venue", Text, nullable=False),
    Column("status", Text, nullable=False),
    Column("description", Text, nullable=False, server_default=""),
    Column("notice", Text, nullable=False, server_default=""),
    Column("chair", Text, nullable=False),
    Column("attendance_opened_at", DateTime(timezone=True)),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
    _seq(),
)

agenda_items = Table(
    "agenda_items", metadata,
    Column("id", Text, primary_key=True),
    Column("meeting_id", Text, _fk("meetings.id", "CASCADE"), nullable=False),
    Column("number", Integer, nullable=False),
    Column("title", Text, nullable=False),
    Column("description", Text, nullable=False, server_default=""),
    Column("department", Text, nullable=False),
    Column("presenter", Text),
    Column("status", Text, nullable=False),
    _seq(),
    # Checked at commit, so items can swap numbers within one change.
    UniqueConstraint("meeting_id", "number", deferrable=True, initially="DEFERRED"),
)

documents = Table(
    "documents", metadata,
    Column("id", Text, primary_key=True),
    Column("version_group_id", Text, nullable=False, index=True),
    Column("version", Integer, nullable=False),
    Column("meeting_id", Text, _fk("meetings.id", "RESTRICT"), index=True),
    Column("agenda_item_id", Text, _fk("agenda_items.id", "SET NULL")),
    Column("title", Text, nullable=False),
    Column("category", Text, nullable=False),
    Column("status", Text, nullable=False),
    Column("file_kind", Text, nullable=False),
    Column("file_name", Text, nullable=False),
    Column("size_bytes", BigInteger, nullable=False),
    Column("storage_key", Text, nullable=False),  # where the file is kept; never sent to the browser
    Column("department", Text),
    Column("description", Text),
    Column("uploaded_at", DateTime(timezone=True), nullable=False),
    Column("uploaded_by", Text, nullable=False),
    Column("budget_year", Integer),
    Column("budget_type", Text),
    Column("demo_figure_zmw", BigInteger),
    _seq(),
)

resolutions = Table(
    "resolutions", metadata,
    Column("id", Text, primary_key=True),
    Column("reference", Text, nullable=False),
    Column("meeting_id", Text, _fk("meetings.id", "RESTRICT"), nullable=False, index=True),
    Column("agenda_item_id", Text, _fk("agenda_items.id", "SET NULL")),
    Column("subject", Text, nullable=False),
    Column("wording", Text, nullable=False),
    Column("department", Text, nullable=False),
    Column("proposed_by", Text, _fk("councillors.id", "RESTRICT")),
    Column("seconded_by", Text, _fk("councillors.id", "RESTRICT")),
    Column("date_adopted", Date),
    Column("target_date", Date),
    Column("status", Text, nullable=False),
    Column("record_status", Text, nullable=False),
    Column("kind", Text, nullable=False, server_default="Resolution"),
    Column("council_decision", Text),
    Column("council_meeting_id", Text, _fk("meetings.id", "RESTRICT")),
    _seq(),
    CheckConstraint("proposed_by <> seconded_by", name="different_movers"),
)

progress_notes = Table(
    "progress_notes", metadata,
    Column("resolution_id", Text, _fk("resolutions.id", "CASCADE"), primary_key=True),
    Column("position", Integer, primary_key=True, autoincrement=False),
    Column("date", Date, nullable=False),
    Column("note", Text, nullable=False),
    Column("author", Text, nullable=False),
)

# Earlier decisions an agenda item refers to, as well as those made under it.
agenda_item_resolutions = Table(
    "agenda_item_resolutions", metadata,
    Column("agenda_item_id", Text, _fk("agenda_items.id", "CASCADE"), primary_key=True),
    Column("resolution_id", Text, _fk("resolutions.id", "CASCADE"), primary_key=True),
    _seq(),
)

attendance = Table(
    "attendance", metadata,
    Column("meeting_id", Text, _fk("meetings.id", "CASCADE"), primary_key=True),
    Column("councillor_id", Text, _fk("councillors.id", "RESTRICT"), primary_key=True),
    Column("status", Text, nullable=False),
    Column("signed_at", DateTime(timezone=True)),
    Column("signature", JSONB(none_as_null=True)),
    _seq(),
)

# What the committee clerk writes; one row a meeting.
minutes = Table(
    "minutes", metadata,
    Column("meeting_id", Text, _fk("meetings.id", "RESTRICT"), primary_key=True),
    Column("status", Text, nullable=False),
    Column("reference", Text),  # given when the minutes are first sent to members
    Column("opened_at", Text),
    Column("closed_at", Text),
    Column("in_attendance", Text, nullable=False),
    Column("opening", Text, nullable=False),
    Column("matters_arising", Text, nullable=False),
    Column("item_notes", JSONB, nullable=False),
    Column("other_business", Text, nullable=False),
    Column("closing", Text, nullable=False),
    Column("confirmed_on", Date),
    Column("signed_by", Text),
    Column("version", Integer, nullable=False),
    Column("updated_at", DateTime(timezone=True), nullable=False),
    Column("updated_by", Text, nullable=False),
    _seq(),
)

announcements = Table(
    "announcements", metadata,
    Column("id", Text, primary_key=True),
    Column("title", Text, nullable=False),
    Column("body", Text, nullable=False),
    Column("date", Date, nullable=False),
    _seq(),
)

# What the Council Calendar shows besides meetings.
calendar_events = Table(
    "calendar_events", metadata,
    Column("id", Text, primary_key=True),
    Column("title", Text, nullable=False),
    Column("kind", Text, nullable=False),
    Column("start_date", Date, nullable=False),
    Column("end_date", Date),  # the last day, when it lasts more than one
    Column("start_time", Text),  # empty: all day
    Column("end_time", Text),
    Column("venue", Text, nullable=False),
    Column("description", Text, nullable=False),
    _seq(),
    CheckConstraint("kind IN ('Council event', 'Training or workshop', 'Public holiday', 'Deadline', 'Other')", name="known_kind"),
    CheckConstraint("end_date > start_date", name="ends_after_start"),
)

# Who did what. Only ever added to; names are copied so history survives changes to accounts.
audit_log = Table(
    "audit_log", metadata,
    Column("id", BigInteger, Identity(always=True), primary_key=True),
    Column("at", DateTime(timezone=True), nullable=False, server_default=func.now()),
    Column("actor_id", Text),
    Column("actor_name", Text, nullable=False),
    Column("action", Text, nullable=False),
    Column("target", Text, nullable=False, server_default=""),
    Index("ix_audit_log_at", "at"),
)
