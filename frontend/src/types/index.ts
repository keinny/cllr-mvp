// Shared domain types. They mirror the FastAPI Pydantic models (camelCase JSON).

export type Role = "councillor" | "secretary" | "management" | "admin";

export const MEETING_TYPES = [
  "Full Council Meeting",
  "Ordinary Council Meeting",
  "Special Council Meeting",
  "Committee Meeting",
  "Management Meeting",
] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

/** The council's committees. The backend keeps the same list (app/schemas/models.py). */
export const COMMITTEES = [
  { name: "Finance, Valuation and Commercial Undertaking Committee", code: "FIN", kind: "Standing" },
  { name: "Legal Services, Plans, Information Management System, Engineering and Infrastructure Development Committee", code: "LPE", kind: "Standing" },
  { name: "Audit Committee", code: "AUD", kind: "Standing" },
  { name: "Environmental and Natural Resources Committee", code: "ENR", kind: "Standing" },
  { name: "Community Development and Social Services Committee", code: "CDS", kind: "Standing" },
  { name: "Health Services Committee", code: "HLT", kind: "Standing" },
  { name: "Human Resource Management Committee", code: "HRM", kind: "Standing" },
  { name: "Education Services Committee", code: "EDU", kind: "Standing" },
  { name: "Constituency Development Fund Committee (CDFC)", code: "CDF", kind: "Special" },
  { name: "Disaster Management Committee", code: "DMC", kind: "Special" },
] as const;
export type CommitteeName = (typeof COMMITTEES)[number]["name"];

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
  committee: CommitteeName | null;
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
  proposedBy: string | null; // councillor ids
  secondedBy: string | null;
  progressNotes: ProgressNote[];
}

export interface CommitteeSeat {
  name: string;
  role: string;
}

export interface Councillor {
  id: string;
  name: string;
  ward: string;
  committees: CommitteeSeat[];
}

export interface CouncillorProfile {
  councillor: Councillor;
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
  ward: string;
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

export interface MeetingDetail {
  meeting: Meeting;
  agenda: AgendaItem[];
  documents: CouncilDocument[];
  resolutions: Resolution[];
  attendance: AttendanceRecord[];
  access: MeetingAccess;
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
  committee: CommitteeName | null;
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
  proposedBy: string | null;
  secondedBy: string | null;
}

export interface ResolutionPatch {
  /** Refused once the resolution is a recorded decision. */
  wording?: string;
  status?: ResolutionStatus;
  recordStatus?: RecordStatus;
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
  committee?: CommitteeName | "";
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
  demoUsers: DemoUser[];
  councillors: Councillor[];
  councillorContacts: Record<string, { phone: string; email: string }>;
  meetings: Meeting[];
  agenda: AgendaItem[];
  documents: CouncilDocument[];
  resolutions: Resolution[];
  attendance: Record<string, AttendanceRecord[]>;
  announcements: Announcement[];
}
