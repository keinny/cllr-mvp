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

Role = Literal["councillor", "clerk", "secretary", "management", "admin"]
MeetingType = Literal[
    "Ordinary Council Meeting",
    "Special Council Meeting",
    "Full Council Meeting",
    "Committee Meeting",
    "Management Meeting",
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
# A committee decides what Council has delegated to it, and recommends the rest to Council.
ResolutionKind = Literal["Resolution", "Recommendation"]
CouncilDecision = Literal["Adopted", "Adopted with changes", "Not adopted", "Referred back"]
MinutesStatus = Literal["Draft", "Circulated", "Confirmed"]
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

CommitteeKind = Literal["Standing", "Special"]
# The groups that share a council's proportional representation seats: Electoral Process Act, s. 36E(2).
PrCategory = Literal["Women", "Youth", "Persons with disabilities"]
EquipmentKind = Literal["Tablet", "Laptop", "Phone", "SIM card or modem", "Other"]

ShortText = Field(min_length=1, max_length=200)
TrimmedText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]

OptionalText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]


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


CouncilType = Literal["Town", "Municipal", "City"]


class CouncilInput(CamelModel):
    type: CouncilType


class Council(CouncilInput):
    name: str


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
    committee: str | None = None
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
    committee: str | None = Field(default=None, max_length=200)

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
    committee: str | None = Field(default=None, max_length=200)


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
    kind: ResolutionKind = "Resolution"
    council_decision: CouncilDecision | None = None  # for a recommendation: what Council made of it, and at which meeting
    council_meeting_id: str | None = None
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
    kind: ResolutionKind = "Resolution"
    proposed_by: str | None = Field(default=None, max_length=40)
    seconded_by: str | None = Field(default=None, max_length=40)


class ResolutionUpdate(CamelModel):
    wording: str | None = Field(default=None, min_length=1, max_length=4000)
    status: ResolutionStatus | None = None
    record_status: RecordStatus | None = None
    kind: ResolutionKind | None = None
    council_decision: CouncilDecision | None = None
    council_meeting_id: str | None = Field(default=None, max_length=40)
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
    ward: str | None  # none for a councillor elected by proportional representation
    pr_category: PrCategory | None = None  # only for the councillor, the principal officer and ICT
    committees: list[CommitteeSeat] = []


class CouncillorInput(CamelModel):
    """Elected either for a ward or by proportional representation."""

    name: TrimmedText
    ward: TrimmedText | None = None
    pr_category: PrCategory | None = None

    @model_validator(mode="after")
    def ward_or_category(self) -> "CouncillorInput":
        if (self.ward is None) == (self.pr_category is None):
            raise ValueError("Give either the ward or the proportional representation category.")
        return self


class CommitteeOther(CamelModel):
    """Someone who attends the committee without a vote."""

    name: TrimmedText
    position: OptionalText = ""


class Committee(CamelModel):
    code: str  # used in reference numbers, and fixed once the committee is made
    name: str
    kind: CommitteeKind
    description: str = ""
    clerk: str = ""
    quorum: int | None = None
    active: bool = True
    others: list[CommitteeOther] = []


class CommitteeMember(CamelModel):
    councillor_id: str = Field(min_length=1, max_length=40)
    role: Literal["Chairperson", "Vice Chairperson", "Member"]


class CommitteeUpdate(CamelModel):
    """The whole committee as it should be, members included."""

    name: TrimmedText
    kind: CommitteeKind
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    clerk: OptionalText = ""
    quorum: int | None = Field(default=None, ge=1, le=200)
    active: bool = True
    others: list[CommitteeOther] = Field(default=[], max_length=50)
    members: list[CommitteeMember] = Field(max_length=200)
    effective_on: Date | None = None  # when the change of members took effect; today if not given

    @model_validator(mode="after")
    def one_seat_each(self) -> "CommitteeUpdate":
        if len({m.councillor_id for m in self.members}) != len(self.members):
            raise ValueError("A councillor can have only one place on a committee.")
        for role in ("Chairperson", "Vice Chairperson"):
            if sum(m.role == role for m in self.members) > 1:
                raise ValueError(f"A committee has only one {role}.")
        return self


class CommitteeCreate(CommitteeUpdate):
    code: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{2,5}$")]


class CommitteeTerm(CamelModel):
    id: str
    committee_code: str
    councillor_id: str
    role: str
    started_on: Date | None  # None: before these records began
    ended_on: Date | None  # None: still on the committee


NumberedRecord = Literal["Meeting", "Minutes", "Resolution"]
Series = Annotated[str, StringConstraints(pattern=r"^[A-Z]{0,5}$")]  # a committee's code; empty for everyone
Reason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=500)]


class NumberingRule(CamelModel):
    record_type: NumberedRecord
    series: Series = ""
    pattern: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    width: int = Field(ge=1, le=6)
    reset: Literal["Never", "Yearly", "Meeting"]
    reset_month: int = Field(default=1, ge=1, le=12)
    approved_by: OptionalText = ""


class NumberingRuleInput(NumberingRule):
    reason: Reason


class NumberingRuleRemoval(CamelModel):
    record_type: NumberedRecord
    series: Series
    reason: Reason


class NextNumberInput(CamelModel):
    record_type: NumberedRecord
    series: Series
    date: Date  # any day in the period meant
    number: int = Field(ge=1, le=999_999)
    reason: Reason


class CouncilCodeInput(CamelModel):
    code: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, pattern=r"^[A-Za-z]{2,8}$")]
    reason: Reason


class NumberingPeriod(CamelModel):
    date: Date
    label: str
    last: int
    next: int
    reference: str


class NumberingSequence(CamelModel):
    record_type: NumberedRecord
    series: str
    name: str
    own_rule: bool
    periods: list[NumberingPeriod]


class NumberingChange(CamelModel):
    id: str
    at: datetime
    by: str
    record_type: NumberedRecord | None
    series: str
    change: str
    reason: str


class IssuedNumber(CamelModel):
    id: str
    record_type: NumberedRecord
    series: str
    number: int
    reference: str
    date: Date
    meeting_id: str
    record_id: str
    issued_at: datetime
    voided_at: datetime | None
    void_reason: str | None


class Numbering(CamelModel):
    council_code: str
    rules: list[NumberingRule]
    sequences: list[NumberingSequence]
    changes: list[NumberingChange]
    issued: list[IssuedNumber]


class EquipmentInput(CamelModel):
    """Council property given to a councillor, and when it came back."""

    councillor_id: str = Field(min_length=1, max_length=40)
    kind: EquipmentKind
    name: TrimmedText
    serial_number: OptionalText = ""
    asset_number: OptionalText = ""
    issued_on: Date
    returned_on: Date | None = None
    note: OptionalText = ""

    @model_validator(mode="after")
    def returned_after_issue(self) -> "EquipmentInput":
        if self.returned_on and self.returned_on < self.issued_on:
            raise ValueError("The return date cannot be before the date it was given.")
        return self


class Equipment(EquipmentInput):
    id: str


EventKind = Literal["Council event", "Training or workshop", "Public holiday", "Deadline", "Other"]
ClockTime = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


class CalendarEventInput(CamelModel):
    """Something in the Council Calendar that is not a meeting."""

    title: TrimmedText
    kind: EventKind
    start_date: Date
    end_date: Date | None = None  # the last day, when it lasts more than one
    start_time: ClockTime | None = None  # None: all day
    end_time: ClockTime | None = None
    venue: OptionalText = ""
    description: str = Field(default="", max_length=2000)

    @model_validator(mode="after")
    def ends_after_it_starts(self) -> "CalendarEventInput":
        if self.end_date == self.start_date:
            self.end_date = None
        if self.end_date and self.end_date < self.start_date:
            raise ValueError("The last day cannot be before the first day.")
        if self.end_time and not self.start_time:
            raise ValueError("Enter a start time too, or leave both times empty.")
        if self.end_time and self.start_time and not self.end_date and self.end_time <= self.start_time:
            raise ValueError("The end time must be after the start time.")
        return self


class CalendarEvent(CalendarEventInput):
    id: str


class CouncillorProfile(CamelModel):
    councillor: Councillor
    equipment: list[Equipment] | None  # None when the viewer may not see it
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
    ward: str | None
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


MinuteText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20000)]


class MinutesText(CamelModel):
    """What the clerk writes. Attendance, items and resolutions are taken from their own records."""

    opened_at: ClockTime | None = None
    closed_at: ClockTime | None = None
    in_attendance: MinuteText = ""  # officers and guests
    opening: MinuteText = ""
    matters_arising: MinuteText = ""
    item_notes: dict[str, MinuteText] = Field(default={}, max_length=200)  # by agenda item id
    other_business: MinuteText = ""
    closing: MinuteText = ""


class MinutesUpdate(MinutesText):
    version: int = Field(ge=0)  # the version the clerk started from; 0 for new minutes


class Minutes(MinutesText):
    meeting_id: str
    status: MinutesStatus
    reference: str | None = None  # given when the minutes are first sent to members
    confirmed_on: Date | None = None
    signed_by: str | None = None
    version: int
    updated_at: datetime
    updated_by: str


class MinutesStatusUpdate(CamelModel):
    status: MinutesStatus
    confirmed_on: Date | None = None
    signed_by: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def confirmation_is_complete(self) -> "MinutesStatusUpdate":
        if self.status == "Confirmed" and not (self.confirmed_on and (self.signed_by or "").strip()):
            raise ValueError("Give the date of confirmation and who signed.")
        return self


class MeetingDetail(CamelModel):
    meeting: Meeting
    agenda: list[AgendaItem]
    documents: list[Document]
    resolutions: list[Resolution]
    attendance: list[AttendanceRecord]
    access: MeetingAccess
    minutes: Minutes | None = None
    members: list[CommitteeMember] | None = None  # as on the day of the meeting; None when every councillor belongs
    proposed_minutes_reference: str | None = None  # for those who write the minutes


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
