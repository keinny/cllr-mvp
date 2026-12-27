"""Pydantic request/response models.

JSON uses camelCase (to match the TypeScript types in the frontend); Python
uses snake_case. Input models are separate from output models and every free
text field has a length limit.
"""

from __future__ import annotations

from datetime import date as Date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pydantic.alias_generators import to_camel

Role = Literal["councillor", "secretary", "management", "admin"]
MeetingType = Literal[
    "Ordinary Council Meeting",
    "Special Council Meeting",
    "Full Council Meeting",
    "Committee Meeting",
    "Management Meeting",
]
# The council's committees: (name, reference code, kind). The frontend keeps the same list.
COMMITTEES: list[tuple[str, str, str]] = [
    ("Finance, Valuation and Commercial Undertaking Committee", "FIN", "Standing"),
    ("Legal Services, Plans, Information Management System, Engineering and Infrastructure Development Committee", "LPE", "Standing"),
    ("Audit Committee", "AUD", "Standing"),
    ("Environmental and Natural Resources Committee", "ENR", "Standing"),
    ("Community Development and Social Services Committee", "CDS", "Standing"),
    ("Health Services Committee", "HLT", "Standing"),
    ("Human Resource Management Committee", "HRM", "Standing"),
    ("Education Services Committee", "EDU", "Standing"),
    ("Constituency Development Fund Committee (CDFC)", "CDF", "Special"),
    ("Disaster Management Committee", "DMC", "Special"),
]
CommitteeName = Literal[
    "Finance, Valuation and Commercial Undertaking Committee",
    "Legal Services, Plans, Information Management System, Engineering and Infrastructure Development Committee",
    "Audit Committee",
    "Environmental and Natural Resources Committee",
    "Community Development and Social Services Committee",
    "Health Services Committee",
    "Human Resource Management Committee",
    "Education Services Committee",
    "Constituency Development Fund Committee (CDFC)",
    "Disaster Management Committee",
]
MeetingStatus = Literal[
    "Draft", "Awaiting approval", "Published", "In progress", "Adjourned", "Completed", "Archived"
]
AgendaStatus = Literal["Draft", "Published", "Discussed", "Deferred"]
DocumentCategory = Literal[
    "Meeting notice",
    "Agenda",
    "Previous minutes",
    "Draft minutes",
    "Confirmed minutes",
    "Departmental report",
    "Financial report",
    "Budget",
    "Project report",
    "Committee report",
    "Supporting document",
    "Other",
]
DocumentStatus = Literal["Draft", "Awaiting review", "Published", "Superseded", "Archived"]
FileKind = Literal["pdf", "docx", "xlsx", "pptx", "image"]
ResolutionStatus = Literal["Pending", "In progress", "Completed", "Deferred", "Not implemented"]
RecordStatus = Literal["Draft", "Recorded"]
AttendanceStatus = Literal["Present", "Absent", "Apology received", "Not yet recorded"]
BudgetType = Literal[
    "Approved annual budget",
    "Supplementary budget",
    "Departmental allocation",
    "Revenue estimates",
    "Expenditure report",
    "Capital projects",
    "Financial performance report",
]

Department = Literal[
    "Office of the Town Clerk",
    "Finance",
    "Engineering Services",
    "Planning and Development",
    "Public Health",
    "Housing and Social Services",
    "Legal Services",
    "Human Resources and Administration",
]

ShortText = Field(min_length=1, max_length=200)


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


# ---------------------------------------------------------------- users


class DemoUser(CamelModel):
    id: str
    name: str
    role: Role
    title: str
    councillor_id: str | None = None  # set when the user is a councillor


class DemoLoginIn(CamelModel):
    user_id: str = Field(min_length=1, max_length=40, pattern=r"^[a-z0-9-]+$")


class SessionUser(DemoUser):
    """The signed-in person."""

    email: str | None = None
    must_change_password: bool = False


class SignInOptions(CamelModel):
    method: Literal["demo", "password"]
    demo_users: list[DemoUser] = []


# Deliberately simple: Supabase Auth has the final say on what an address may look like.
Email = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, min_length=5, max_length=200,
                                         pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]


def _password_bytes(value: str) -> str:
    if len(value.encode()) > 72:  # longer ones would be cut off silently when hashed
        raise ValueError("Use a shorter password.")
    return value


NewPassword = Annotated[str, Field(min_length=10, max_length=72), AfterValidator(_password_bytes)]


class PasswordLoginIn(CamelModel):
    email: Email
    password: str = Field(min_length=1, max_length=200)


class PasswordChangeIn(CamelModel):
    current_password: str = Field(min_length=1, max_length=200)
    new_password: NewPassword


class Account(CamelModel):
    id: str
    email: str
    name: str
    role: Role
    title: str
    councillor_id: str | None
    active: bool
    must_change_password: bool


def _check_councillor_link(role: str | None, councillor_id: str | None) -> None:
    if role == "councillor" and not councillor_id:
        raise ValueError("Choose which councillor this account belongs to.")
    if role != "councillor" and councillor_id:
        raise ValueError("Only a councillor's account can be linked to a councillor.")


class AccountCreate(CamelModel):
    email: Email
    name: str = ShortText
    role: Role
    title: str = Field(default="", max_length=200)
    councillor_id: str | None = Field(default=None, max_length=40)

    @model_validator(mode="after")
    def councillor_link(self) -> "AccountCreate":
        _check_councillor_link(self.role, self.councillor_id)
        return self


class AccountUpdate(CamelModel):
    """The role is fixed: someone who changes jobs gets a new account, so the activity log stays true."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    title: str | None = Field(default=None, max_length=200)
    active: bool | None = None


class AccountWithPassword(CamelModel):
    """Shown once, when an account is made or its password is reset."""

    account: Account
    temporary_password: str


class ActivityEntry(CamelModel):
    id: int
    at: datetime
    actor_id: str | None
    actor_name: str
    action: str
    target: str


# ---------------------------------------------------------------- meetings


class Meeting(CamelModel):
    id: str
    reference: str
    title: str
    type: MeetingType
    committee: CommitteeName | None = None
    date: Date
    start_time: str
    venue: str
    status: MeetingStatus
    description: str
    notice: str
    chair: str
    attendance_opened_at: datetime | None = None  # when ICT unlocked "Attend meeting"
    created_at: datetime
    updated_at: datetime


class MeetingCreate(CamelModel):
    title: str = ShortText
    type: MeetingType
    date: Date
    start_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    venue: str = ShortText
    status: Literal["Draft", "Awaiting approval", "Published"] = "Draft"
    description: str = Field(default="", max_length=2000)
    notice: str = Field(default="", max_length=4000)
    chair: str = Field(default="", max_length=120)
    committee: CommitteeName | None = None

    @model_validator(mode="after")
    def committee_needs_committee_type(self) -> "MeetingCreate":
        if self.committee and self.type != "Committee Meeting":
            raise ValueError("Choose a committee only for a committee meeting.")
        return self


class MeetingUpdate(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    type: MeetingType | None = None
    date: Date | None = None
    start_time: str | None = Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    venue: str | None = Field(default=None, min_length=1, max_length=200)
    status: MeetingStatus | None = None
    description: str | None = Field(default=None, max_length=2000)
    notice: str | None = Field(default=None, max_length=4000)
    chair: str | None = Field(default=None, max_length=120)
    committee: CommitteeName | None = None


class AgendaItem(CamelModel):
    id: str
    meeting_id: str
    number: int
    title: str
    description: str
    department: Department
    presenter: str
    status: AgendaStatus
    related_resolution_ids: list[str] = []


class AgendaItemCreate(CamelModel):
    title: str = ShortText
    description: str = Field(default="", max_length=2000)
    department: Department
    presenter: str = Field(default="", max_length=120)
    status: AgendaStatus = "Draft"


class AgendaItemUpdate(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    department: Department | None = None
    presenter: str | None = Field(default=None, max_length=120)
    status: AgendaStatus | None = None


class AgendaReorder(CamelModel):
    item_ids: list[str] = Field(min_length=1, max_length=200)


# ---------------------------------------------------------------- documents


class Document(CamelModel):
    id: str
    version_group_id: str
    version: int
    meeting_id: str | None
    agenda_item_id: str | None
    title: str
    category: DocumentCategory
    status: DocumentStatus
    file_kind: FileKind
    file_name: str
    size_bytes: int
    department: Department | None
    description: str
    uploaded_at: datetime
    uploaded_by: str
    budget_year: int | None = None
    budget_type: BudgetType | None = None
    demo_figure_zmw: int | None = None


class DocumentUpdate(CamelModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    status: Literal["Draft", "Awaiting review", "Published", "Archived"] | None = None
    agenda_item_id: str | None = Field(default=None, max_length=40)
    description: str | None = Field(default=None, max_length=1000)


# ---------------------------------------------------------------- resolutions


class ProgressNote(CamelModel):
    date: Date
    note: str
    author: str


class Resolution(CamelModel):
    id: str
    reference: str
    meeting_id: str
    agenda_item_id: str | None
    subject: str
    wording: str
    department: Department
    date_adopted: Date | None
    target_date: Date | None
    status: ResolutionStatus
    record_status: RecordStatus
    proposed_by: str | None = None  # councillor ids
    seconded_by: str | None = None
    progress_notes: list[ProgressNote] = []


class ResolutionCreate(CamelModel):
    meeting_id: str = Field(min_length=1, max_length=40)
    agenda_item_id: str | None = Field(default=None, max_length=40)
    subject: str = ShortText
    wording: str = Field(min_length=1, max_length=4000)
    department: Department
    target_date: Date | None = None
    record_status: RecordStatus = "Draft"
    proposed_by: str | None = Field(default=None, max_length=40)
    seconded_by: str | None = Field(default=None, max_length=40)


class ResolutionUpdate(CamelModel):
    wording: str | None = Field(default=None, min_length=1, max_length=4000)
    status: ResolutionStatus | None = None
    record_status: RecordStatus | None = None
    target_date: Date | None = None
    proposed_by: str | None = Field(default=None, max_length=40)
    seconded_by: str | None = Field(default=None, max_length=40)
    progress_note: str | None = Field(default=None, min_length=1, max_length=1000)


# ---------------------------------------------------------------- other


class CommitteeSeat(CamelModel):
    name: str
    role: str


class Councillor(CamelModel):
    id: str
    name: str
    ward: str
    committees: list[CommitteeSeat] = []


class CouncillorProfile(CamelModel):
    councillor: Councillor
    proposed: list[Resolution]
    seconded: list[Resolution]
    # Recorded decisions of meetings where the councillor was marked present.
    decisions: list[Resolution]


class Signature(CamelModel):
    """Drawn with a finger (lines of x, y, x, y... on a 600 by 200 pad) or typed as a name."""

    strokes: list[Annotated[list[Annotated[int, Field(ge=0, le=600)]], Field(min_length=2, max_length=4000)]] = Field(default=[], max_length=60)
    typed_name: str | None = Field(default=None, min_length=2, max_length=120)

    @model_validator(mode="after")
    def must_be_signed(self) -> "Signature":
        points = sum(len(line) for line in self.strokes) // 2
        if any(len(line) % 2 for line in self.strokes) or points > 4000:
            raise ValueError("The signature could not be read. Clear it and sign again.")
        if points < 5 and not (self.typed_name or "").strip():
            raise ValueError("Sign in the box or type your full name.")
        return self


class SignInRequest(CamelModel):
    present: Literal[True]
    signature: Signature


class AttendanceLock(CamelModel):
    open: bool


class AttendanceRecord(CamelModel):
    councillor_id: str
    status: AttendanceStatus
    signed_at: datetime | None = None
    signature: Signature | None = None


class RegisterEntry(CamelModel):
    """One councillor who attended. Holds contact details, so only editors may read it."""

    councillor_id: str
    name: str
    ward: str
    phone: str | None
    email: str | None
    signed_at: datetime | None
    signature: Signature | None


class AttendanceEntry(CamelModel):
    """What the Secretary may set. Signatures come only from the councillor's own sign-in."""

    councillor_id: str
    status: AttendanceStatus


class MeetingAccess(CamelModel):
    stage: Literal["closed", "open", "finished"]
    locked: bool  # the resolutions are withheld until the viewer signs in as present
    can_sign: bool
    can_unlock: bool
    signed_at: datetime | None


class AttendanceUpdate(CamelModel):
    records: list[AttendanceEntry] = Field(max_length=200)


class Announcement(CamelModel):
    id: str
    title: str
    body: str
    date: Date


class MeetingDetail(CamelModel):
    meeting: Meeting
    agenda: list[AgendaItem]
    documents: list[Document]
    resolutions: list[Resolution]
    attendance: list[AttendanceRecord]
    access: MeetingAccess


class SearchHit(CamelModel):
    kind: Literal["meeting", "document", "agenda", "resolution"]
    id: str
    title: str
    subtitle: str
    meeting_id: str | None
    date: Date | None


class AdminOverview(CamelModel):
    environment: str
    demo_login_enabled: bool
    max_upload_mb: int
    counts: dict[str, int]
    accounts_enabled: bool
    users: list[DemoUser]
    storage_note: str


class Health(CamelModel):
    status: Literal["ok"]
    service: str
    environment: str
