// Shared domain types. They mirror the FastAPI Pydantic models (camelCase JSON).

export type Role = "councillor" | "clerk" | "secretary" | "management" | "admin";

export const MEETING_TYPES = [
  "Full Council Meeting",
  "Ordinary Council Meeting",
  "Special Council Meeting",
  "Committee Meeting",
  "Management Meeting",
] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

export const COMMITTEE_KINDS = ["Standing", "Special"] as const;
export const COMMITTEE_ROLES = ["Chairperson", "Vice Chairperson", "Member"] as const;
export type CommitteeRole = (typeof COMMITTEE_ROLES)[number];

export interface Committee {
  code: string; // in reference numbers; fixed once the committee is made
  name: string;
  kind: (typeof COMMITTEE_KINDS)[number];
  description: string;
  clerk: string;
  quorum: number | null;
  /** An inactive committee keeps its records but gets no new meetings. */
  active: boolean;
  /** People who attend without a vote. */
  others: { name: string; position: string }[];
}

export interface CommitteeMember {
  councillorId: string;
  role: CommitteeRole;
}

/** One councillor's time in one place on a committee. */
export interface CommitteeTerm extends CommitteeMember {
  id: string;
  committeeCode: string;
  startedOn: string | null; // null: before these records began
  endedOn: string | null; // null: still on the committee
}

export const NUMBERED_RECORDS = ["Meeting", "Minutes", "Resolution"] as const;
export type NumberedRecord = (typeof NUMBERED_RECORDS)[number];

export interface NumberingRule {
  recordType: NumberedRecord;
  series: string; // a committee's code, or "" for everyone
  pattern: string;
  width: number;
  reset: "Never" | "Yearly" | "Meeting";
  resetMonth: number;
  approvedBy: string;
}

export interface NumberingSequence {
  recordType: NumberedRecord;
  series: string;
  name: string;
  ownRule: boolean;
  /** This numbering year and the next; empty when numbers start again at each meeting. */
  periods: { date: string; label: string; last: number; next: number; reference: string }[];
}

export interface NumberingChange {
  id: string;
  at: string;
  by: string;
  recordType: NumberedRecord | null;
  series: string;
  change: string;
  reason: string;
}

/** A number once given is never removed or used again; it can only be voided. */
export interface IssuedNumber {
  id: string;
  recordType: NumberedRecord;
  series: string;
  number: number;
  reference: string;
  date: string;
  meetingId: string;
  recordId: string;
  issuedAt: string;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface Numbering {
  councilCode: string;
  rules: NumberingRule[];
  sequences: NumberingSequence[];
  changes: NumberingChange[];
  issued: IssuedNumber[];
}

export type NumberingRuleInput = NumberingRule & { reason: string };
export interface NextNumberInput {
  recordType: NumberedRecord;
  series: string;
  date: string; // any day in the period meant
  number: number;
  reason: string;
}

/** The whole committee as it should be, members included. */
export interface CommitteeInput extends Omit<Committee, "code"> {
  members: CommitteeMember[];
  /** When the change of members took effect; today if not given. */
  effectiveOn?: string | null;
}

export const MEETING_STATUSES = [
  "Draft",
  "Awaiting approval",
  "Published",
  "In progress",
  "Adjourned",
  "Completed",
  "Archived",
] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const AGENDA_STATUSES = ["Draft", "Published", "Discussed", "Deferred"] as const;
export type AgendaStatus = (typeof AGENDA_STATUSES)[number];

export const DOCUMENT_CATEGORIES = [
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
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_STATUSES = ["Draft", "Awaiting review", "Published", "Superseded", "Archived"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export type FileKind = "pdf" | "docx" | "xlsx" | "pptx" | "image";

export const RESOLUTION_STATUSES = ["Pending", "In progress", "Completed", "Deferred", "Not implemented"] as const;
export type ResolutionStatus = (typeof RESOLUTION_STATUSES)[number];
export type RecordStatus = "Draft" | "Recorded";

export const ATTENDANCE_STATUSES = ["Present", "Absent", "Apology received", "Not yet recorded"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const DEPARTMENTS = [
  "Office of the Town Clerk",
  "Finance",
  "Engineering Services",
  "Planning and Development",
  "Public Health",
  "Housing and Social Services",
  "Legal Services",
  "Human Resources and Administration",
] as const;
export type Department = (typeof DEPARTMENTS)[number];

export const BUDGET_TYPES = [
  "Approved annual budget",
  "Supplementary budget",
  "Departmental allocation",
  "Revenue estimates",
  "Expenditure report",
  "Capital projects",
  "Financial performance report",
] as const;
export type BudgetType = (typeof BUDGET_TYPES)[number];

export interface DemoUser {
  id: string;
  name: string;
  role: Role;
  title: string;
  councillorId: string | null; // set when the user is a councillor
}

/** The signed-in person. */
export interface SessionUser extends DemoUser {
  email?: string | null;
  /** Signed in with a temporary password: nothing else works until they choose their own. */
  mustChangePassword?: boolean;
}

/** Demo: pick a sample person. Password: real accounts. */
export interface SignInOptions {
  method: "demo" | "password";
  demoUsers: DemoUser[];
}

export interface Account extends DemoUser {
  email: string;
  active: boolean;
  mustChangePassword: boolean;
}

export interface AccountInput {
  email: string;
  name: string;
  role: Role;
  title: string;
  councillorId: string | null;
}

export interface AccountWithPassword {
  account: Account;
  temporaryPassword: string;
}

export interface ActivityEntry {
  id: number;
  at: string;
  actorId: string | null;
  actorName: string;
  action: string;
  target: string;
}

export interface Meeting {
  id: string;
  reference: string;
  title: string;
  type: MeetingType;
  committee: string | null;
  date: string; // ISO date, Africa/Lusaka
  startTime: string; // HH:MM
  venue: string;
  status: MeetingStatus;
  description: string;
  notice: string;
  chair: string;
  /** When ICT unlocked "Attend meeting". */
  attendanceOpenedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AgendaItem {
  id: string;
  meetingId: string;
  number: number;
  title: string;
  description: string;
  department: Department;
  presenter: string;
  status: AgendaStatus;
  relatedResolutionIds: string[];
}

export interface CouncilDocument {
  id: string;
  versionGroupId: string;
  version: number;
  meetingId: string | null;
  agendaItemId: string | null;
  title: string;
  category: DocumentCategory;
  status: DocumentStatus;
  fileKind: FileKind;
  fileName: string;
  sizeBytes: number;
  department: Department | null;
  description: string;
  uploadedAt: string;
  uploadedBy: string;
  budgetYear?: number | null;
  budgetType?: BudgetType | null;
  demoFigureZmw?: number | null;
}

export interface ProgressNote {
  date: string;
  note: string;
  author: string;
}

/** A committee decides what Council has delegated to it, and recommends the rest to Council. */
export type ResolutionKind = "Resolution" | "Recommendation";
export const COUNCIL_DECISIONS = ["Adopted", "Adopted with changes", "Not adopted", "Referred back"] as const;
export type CouncilDecision = (typeof COUNCIL_DECISIONS)[number];
export const COUNCIL_MEETING_TYPES: MeetingType[] = ["Full Council Meeting", "Ordinary Council Meeting", "Special Council Meeting"];

/** What the committee clerk writes. Attendance, items and resolutions come from their own records. */
export interface MinutesText {
  openedAt: string | null;
  closedAt: string | null;
  inAttendance: string;
  opening: string;
  mattersArising: string;
  itemNotes: Record<string, string>; // by agenda item id
  otherBusiness: string;
  closing: string;
}
export type MinutesStatus = "Draft" | "Circulated" | "Confirmed";

export interface Minutes extends MinutesText {
  meetingId: string;
  status: MinutesStatus;
  /** Given when the minutes are first sent to members. */
  reference: string | null;
  confirmedOn: string | null;
  signedBy: string | null;
  version: number;
  updatedAt: string;
  updatedBy: string;
}

/** `version` is the one the clerk started from (0 for new minutes), so two people cannot overwrite each other. */
export type MinutesInput = MinutesText & { version: number };
export type MinutesStatusInput = { status: "Draft" | "Circulated" } | { status: "Confirmed"; confirmedOn: string; signedBy: string };

export const COUNCIL_TYPES = ["Town", "Municipal", "City"] as const;
export type CouncilType = (typeof COUNCIL_TYPES)[number];
export interface Council {
  name: string; // includes the type, as in "Mansa Municipal Council"
  type: CouncilType;
}

export interface Resolution {
  id: string;
  reference: string;
  meetingId: string;
  agendaItemId: string | null;
  subject: string;
  wording: string;
  department: Department;
  dateAdopted: string | null;
  targetDate: string | null;
  status: ResolutionStatus;
  recordStatus: RecordStatus;
  kind: ResolutionKind;
  councilDecision: CouncilDecision | null; // for a recommendation: what Council made of it, and at which meeting
  councilMeetingId: string | null;
  proposedBy: string | null; // councillor ids
  secondedBy: string | null;
  progressNotes: ProgressNote[];
}

export interface CommitteeSeat {
  name: string;
  role: CommitteeRole;
}

export interface Councillor {
  id: string;
  name: string;
  /** null for a councillor elected by proportional representation. */
  ward: string | null;
  /** Only the councillor, the principal officer and ICT are told; null for everyone else. */
  prCategory: PrCategory | null;
  committees: CommitteeSeat[];
}

/** The groups that share a council's proportional representation seats: Electoral Process Act, s. 36E(2). */
export const PR_CATEGORIES = ["Women", "Youth", "Persons with disabilities"] as const;
export type PrCategory = (typeof PR_CATEGORIES)[number];

/** Either a ward or a category, never both. */
export type CouncillorInput = Pick<Councillor, "name" | "ward" | "prCategory">;

export const EQUIPMENT_KINDS = ["Tablet", "Laptop", "Phone", "SIM card or modem", "Other"] as const;

/** Council property given to a councillor. */
export interface Equipment {
  id: string;
  councillorId: string;
  kind: (typeof EQUIPMENT_KINDS)[number];
  name: string;
  serialNumber: string;
  assetNumber: string;
  issuedOn: string;
  /** null while the councillor still has it. */
  returnedOn: string | null;
  note: string;
}

export type EquipmentInput = Omit<Equipment, "id">;

export interface CouncillorProfile {
  councillor: Councillor;
  /** null when the viewer may not see it: it is for the councillor, the principal officer and ICT. */
  equipment: Equipment[] | null;
  proposed: Resolution[];
  seconded: Resolution[];
  /** Recorded decisions of meetings where the councillor was marked present. */
  decisions: Resolution[];
}

/** Drawn (lines of x, y, x, y... on a 600 by 200 pad) or typed as a name. */
export interface Signature {
  strokes: number[][];
  typedName: string | null;
}

export interface AttendanceEntry {
  councillorId: string;
  status: AttendanceStatus;
}

export interface AttendanceRecord extends AttendanceEntry {
  signedAt?: string | null;
  /** Sent only to its owner and the Secretariat. */
  signature?: Signature | null;
}

/** One councillor who attended, with contact details. For the Secretary and Administrator only. */
export interface RegisterEntry {
  councillorId: string;
  name: string;
  ward: string | null;
  phone: string | null;
  email: string | null;
  signedAt: string | null;
  signature: Signature | null;
}

export interface MeetingAccess {
  /** closed until ICT unlocks "Attend meeting", then open for signing, then finished. */
  stage: "closed" | "open" | "finished";
  /** The resolutions are withheld until the viewer signs in as present. */
  locked: boolean;
  canSign: boolean;
  canUnlock: boolean;
  signedAt: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  date: string;
}

export const EVENT_KINDS = ["Council event", "Training or workshop", "Public holiday", "Deadline", "Other"] as const;

/** Something in the Council Calendar that is not a meeting. */
export interface CalendarEvent {
  id: string;
  title: string;
  kind: (typeof EVENT_KINDS)[number];
  startDate: string;
  /** The last day, when it lasts more than one. */
  endDate: string | null;
  /** null: all day. */
  startTime: string | null;
  endTime: string | null;
  venue: string;
  description: string;
}

export type CalendarEventInput = Omit<CalendarEvent, "id">;

export interface MeetingDetail {
  meeting: Meeting;
  agenda: AgendaItem[];
  documents: CouncilDocument[];
  resolutions: Resolution[];
  attendance: AttendanceRecord[];
  access: MeetingAccess;
  /** Null until there are minutes this person may read. */
  minutes: Minutes | null;
  /** The committee as it was on the day of the meeting. Null when every councillor belongs to it. */
  members: CommitteeMember[] | null;
  /** The number the minutes will get when they are sent; for those who write them. */
  proposedMinutesReference: string | null;
}

export interface SearchHit {
  kind: "meeting" | "document" | "agenda" | "resolution";
  id: string;
  title: string;
  subtitle: string;
  meetingId: string | null;
  date: string | null;
}

export interface AdminOverview {
  environment: string;
  demoLoginEnabled: boolean;
  maxUploadMb: number;
  counts: Record<string, number>;
  accountsEnabled: boolean;
  users: DemoUser[];
  storageNote: string;
}

// ---- inputs

export interface MeetingInput {
  title: string;
  type: MeetingType;
  date: string;
  startTime: string;
  venue: string;
  status: "Draft" | "Awaiting approval" | "Published";
  description: string;
  notice: string;
  chair: string;
  committee: string | null;
}
export type MeetingPatch = Partial<Omit<MeetingInput, "status">> & { status?: MeetingStatus };

export interface AgendaItemInput {
  title: string;
  description: string;
  department: Department;
  presenter: string;
  status: AgendaStatus;
}

export interface UploadInput {
  file: File;
  title: string;
  category: DocumentCategory;
  status: "Draft" | "Awaiting review" | "Published";
  meetingId: string | null;
  agendaItemId: string | null;
  description: string;
  replacesId: string | null;
}

export interface DocumentPatch {
  title?: string;
  status?: "Draft" | "Awaiting review" | "Published" | "Archived";
  agendaItemId?: string | null;
  description?: string;
}

export interface ResolutionInput {
  meetingId: string;
  agendaItemId: string | null;
  subject: string;
  wording: string;
  department: Department;
  targetDate: string | null;
  recordStatus: RecordStatus;
  kind?: ResolutionKind;
  proposedBy: string | null;
  secondedBy: string | null;
}

export interface ResolutionPatch {
  /** Refused once the resolution is a recorded decision. */
  wording?: string;
  status?: ResolutionStatus;
  recordStatus?: RecordStatus;
  kind?: ResolutionKind;
  councilDecision?: CouncilDecision | null;
  councilMeetingId?: string | null;
  targetDate?: string | null;
  proposedBy?: string | null;
  secondedBy?: string | null;
  progressNote?: string;
}

export interface MeetingFilters {
  q?: string;
  type?: MeetingType | "";
  year?: number | "";
  status?: MeetingStatus | "";
  committee?: string;
}

export interface DocumentFilters {
  meetingId?: string;
  category?: DocumentCategory | "";
  status?: DocumentStatus | "";
  q?: string;
  year?: number | "";
  department?: Department | "";
}

export interface ResolutionFilters {
  status?: ResolutionStatus | "";
  department?: Department | "";
  meetingId?: string;
  year?: number | "";
  q?: string;
}

export interface SeedData {
  councilName: string;
  councilCode: string;
  committeeTerms: CommitteeTerm[];
  numberingRules: NumberingRule[];
  numberingStarts: { recordType: NumberedRecord; series: string; period: string; number: number }[];
  numberingChanges: NumberingChange[];
  issuedNumbers: IssuedNumber[];
  demoUsers: DemoUser[];
  committees: Committee[];
  councillors: Councillor[];
  councillorContacts: Record<string, { phone: string; email: string }>;
  equipment: Equipment[];
  meetings: Meeting[];
  agenda: AgendaItem[];
  documents: CouncilDocument[];
  resolutions: Resolution[];
  attendance: Record<string, AttendanceRecord[]>;
  minutes: Minutes[];
  announcements: Announcement[];
  events: CalendarEvent[];
}
