// The one interface every page talks to. Two implementations exist:
//   HttpApi  - the FastAPI backend (server enforces roles and visibility)
//   MockApi  - an in-browser store persisted to localStorage, for the
//              stand-alone demo. Its role checks are demo-only.
// Pages never import sample data directly.

import type {
  Account,
  AccountInput,
  AccountWithPassword,
  ActivityEntry,
  AdminOverview,
  AgendaItem,
  AgendaItemInput,
  Announcement,
  CalendarEvent,
  CalendarEventInput,
  AttendanceEntry,
  AttendanceRecord,
  Committee,
  CommitteeInput,
  CommitteeTerm,
  Council,
  CouncilType,
  Councillor,
  CouncillorInput,
  CouncillorProfile,
  Equipment,
  EquipmentInput,
  CouncilDocument,
  DocumentFilters,
  DocumentPatch,
  Meeting,
  MeetingDetail,
  MeetingFilters,
  MeetingInput,
  MeetingPatch,
  Minutes,
  MinutesInput,
  MinutesStatusInput,
  NextNumberInput,
  Numbering,
  NumberedRecord,
  NumberingRuleInput,
  RegisterEntry,
  Resolution,
  ResolutionFilters,
  ResolutionInput,
  ResolutionPatch,
  SearchHit,
  SessionUser,
  Signature,
  SignInOptions,
  UploadInput,
} from "../types";

export type ApiMode = "api" | "mock";

export interface AccountsApi {
  signIn(email: string, password: string): Promise<SessionUser>;
  changePassword(currentPassword: string, newPassword: string): Promise<SessionUser>;
  // The rest is for the System Administrator only.
  list(): Promise<Account[]>;
  create(input: AccountInput): Promise<AccountWithPassword>;
  setActive(id: string, active: boolean): Promise<Account>;
  resetPassword(id: string): Promise<AccountWithPassword>;
  activity(): Promise<ActivityEntry[]>;
}

export interface CouncilApi {
  readonly mode: ApiMode;

  /** Known before signing in: the sign-in page shows the name. */
  council(): Promise<Council>;
  setCouncilType(type: CouncilType): Promise<Council>;
  signInOptions(): Promise<SignInOptions>;
  /** Demo sign-in as a sample person. */
  login(userId: string): Promise<SessionUser>;
  logout(): Promise<void>;
  me(): Promise<SessionUser | null>;
  /** People's own accounts. Null in the browser demo, which has none. */
  readonly accounts: AccountsApi | null;

  listMeetings(filters?: MeetingFilters): Promise<Meeting[]>;
  getMeeting(id: string): Promise<MeetingDetail>;
  createMeeting(input: MeetingInput): Promise<Meeting>;
  updateMeeting(id: string, patch: MeetingPatch): Promise<Meeting>;

  addAgendaItem(meetingId: string, input: AgendaItemInput): Promise<AgendaItem>;
  updateAgendaItem(meetingId: string, itemId: string, patch: Partial<AgendaItemInput>): Promise<AgendaItem>;
  deleteAgendaItem(meetingId: string, itemId: string): Promise<void>;
  reorderAgenda(meetingId: string, itemIds: string[]): Promise<AgendaItem[]>;
  setAttendance(meetingId: string, records: AttendanceEntry[]): Promise<AttendanceRecord[]>;
  /** Who attended, with contact details. Secretary and Administrator only. */
  attendanceRegister(meetingId: string): Promise<RegisterEntry[]>;
  /** ICT only: unlock "Attend meeting" once the meeting has started, or lock it again. */
  setAttendanceOpen(meetingId: string, open: boolean): Promise<MeetingDetail>;
  /** Mark the signed-in councillor present, with their signature. Returns the meeting with its resolutions. */
  signIn(meetingId: string, signature: Signature): Promise<MeetingDetail>;

  /** The minutes a clerk is working on. */
  listMinutes(): Promise<Minutes[]>;
  saveMinutes(meetingId: string, input: MinutesInput): Promise<Minutes>;
  /** Send to members, take back, or record as confirmed and signed (which closes the meeting's record). */
  setMinutesStatus(meetingId: string, input: MinutesStatusInput): Promise<MeetingDetail>;

  listDocuments(filters?: DocumentFilters): Promise<CouncilDocument[]>;
  getDocument(id: string): Promise<CouncilDocument>;
  documentVersions(id: string): Promise<CouncilDocument[]>;
  uploadDocument(input: UploadInput, onProgress?: (percent: number) => void): Promise<CouncilDocument>;
  updateDocument(id: string, patch: DocumentPatch): Promise<CouncilDocument>;
  /** A URL the browser can open or embed, or null if the file is no longer available. */
  fileUrl(doc: CouncilDocument, inline: boolean): Promise<string | null>;

  listResolutions(filters?: ResolutionFilters): Promise<Resolution[]>;
  getResolution(id: string): Promise<Resolution>;
  createResolution(input: ResolutionInput): Promise<Resolution>;
  updateResolution(id: string, patch: ResolutionPatch): Promise<Resolution>;

  search(q: string): Promise<SearchHit[]>;
  councillors(): Promise<Councillor[]>;
  // Changing committees and councillors is for ICT only.
  committees(): Promise<Committee[]>;
  addCommittee(input: CommitteeInput & { code: string }): Promise<Committee>;
  updateCommittee(code: string, input: CommitteeInput): Promise<Committee>;
  removeCommittee(code: string): Promise<void>;
  /** Everyone who sat on the committee, and from when to when. */
  committeeHistory(code: string): Promise<CommitteeTerm[]>;
  // How reference numbers are made, for ICT only. Each change needs a reason and returns the new state.
  numbering(): Promise<Numbering>;
  setNumberingRule(input: NumberingRuleInput): Promise<Numbering>;
  /** A committee goes back to the pattern for everyone. */
  removeNumberingRule(recordType: NumberedRecord, series: string, reason: string): Promise<Numbering>;
  setNextNumber(input: NextNumberInput): Promise<Numbering>;
  setCouncilCode(code: string, reason: string): Promise<Numbering>;
  addCouncillor(input: CouncillorInput): Promise<Councillor>;
  updateCouncillor(id: string, input: CouncillorInput): Promise<Councillor>;
  councillorProfile(id: string): Promise<CouncillorProfile>;
  // The list of all council equipment is for ICT only.
  equipment(): Promise<Equipment[]>;
  addEquipment(input: EquipmentInput): Promise<Equipment>;
  updateEquipment(id: string, input: EquipmentInput): Promise<Equipment>;
  removeEquipment(id: string): Promise<void>;
  announcements(): Promise<Announcement[]>;
  /** What the Council Calendar shows besides meetings, by date. Only committee clerks and ICT change it. */
  events(): Promise<CalendarEvent[]>;
  addEvent(input: CalendarEventInput): Promise<CalendarEvent>;
  updateEvent(id: string, input: CalendarEventInput): Promise<CalendarEvent>;
  removeEvent(id: string): Promise<void>;
  adminOverview(): Promise<AdminOverview>;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const MAX_UPLOAD_MB = 15;

export function query(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
