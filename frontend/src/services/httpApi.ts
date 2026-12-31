import { ApiError, query, type AccountsApi, type CouncilApi } from "./api";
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

// Sent on every request; the API refuses state changes without it (CSRF defence).
const CSRF_HEADER = { "X-Requested-With": "CouncilConnect" };

async function toError(response: Response): Promise<ApiError> {
  let message = `Request failed (${response.status}).`;
  let fieldErrors: { field: string; message: string }[] = [];
  try {
    const body = await response.json();
    if (typeof body.detail === "string") message = body.detail;
    if (Array.isArray(body.errors)) fieldErrors = body.errors;
    if (body.ref) message += ` (reference ${body.ref})`;
  } catch {
    /* non-JSON error body */
  }
  return new ApiError(response.status, message, fieldErrors);
}

export class HttpApi implements CouncilApi {
  readonly mode = "api" as const;

  constructor(private readonly base: string) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { ...CSRF_HEADER };
    if (init.body && !(init.body instanceof FormData)) headers["Content-Type"] = "application/json";
    let response: Response;
    try {
      response = await fetch(`${this.base}${path}`, {
        ...init,
        credentials: "same-origin", // the cookie only ever goes to our own origin
        headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      });
    } catch {
      throw new ApiError(0, "Cannot reach the CouncilConnect server. Check your connection and try again.");
    }
    if (!response.ok) {
      if (response.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event("cc:session-expired"));
      throw await toError(response);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  private json(method: string, body: unknown): RequestInit {
    return { method, body: JSON.stringify(body) };
  }

  readonly accounts: AccountsApi = {
    signIn: (email: string, password: string) => this.request<SessionUser>("/auth/login", this.json("POST", { email, password })),
    changePassword: (currentPassword: string, newPassword: string) =>
      this.request<SessionUser>("/auth/password", this.json("POST", { currentPassword, newPassword })),
    list: () => this.request<Account[]>("/accounts"),
    create: (input: AccountInput) => this.request<AccountWithPassword>("/accounts", this.json("POST", input)),
    setActive: (id: string, active: boolean) => this.request<Account>(`/accounts/${encodeURIComponent(id)}`, this.json("PATCH", { active })),
    resetPassword: (id: string) => this.request<AccountWithPassword>(`/accounts/${encodeURIComponent(id)}/reset-password`, { method: "POST" }),
    activity: () => this.request<ActivityEntry[]>("/admin/activity"),
  };

  council() {
    return this.request<Council>("/council");
  }
  setCouncilType(type: CouncilType) {
    return this.request<Council>("/council", this.json("PUT", { type }));
  }

  signInOptions() {
    return this.request<SignInOptions>("/auth/options");
  }
  login(userId: string) {
    return this.request<SessionUser>("/auth/demo-login", this.json("POST", { userId }));
  }
  async logout() {
    await this.request<void>("/auth/logout", { method: "POST" });
  }
  async me() {
    try {
      return await this.request<SessionUser>("/auth/me");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  }

  listMeetings(filters: MeetingFilters = {}) {
    return this.request<Meeting[]>(`/meetings${query(filters)}`);
  }
  getMeeting(id: string) {
    return this.request<MeetingDetail>(`/meetings/${encodeURIComponent(id)}`);
  }
  createMeeting(input: MeetingInput) {
    return this.request<Meeting>("/meetings", this.json("POST", input));
  }
  updateMeeting(id: string, patch: MeetingPatch) {
    return this.request<Meeting>(`/meetings/${encodeURIComponent(id)}`, this.json("PATCH", patch));
  }

  addAgendaItem(meetingId: string, input: AgendaItemInput) {
    return this.request<AgendaItem>(`/meetings/${encodeURIComponent(meetingId)}/agenda`, this.json("POST", input));
  }
  updateAgendaItem(meetingId: string, itemId: string, patch: Partial<AgendaItemInput>) {
    return this.request<AgendaItem>(
      `/meetings/${encodeURIComponent(meetingId)}/agenda/${encodeURIComponent(itemId)}`,
      this.json("PATCH", patch),
    );
  }
  async deleteAgendaItem(meetingId: string, itemId: string) {
    await this.request<void>(`/meetings/${encodeURIComponent(meetingId)}/agenda/${encodeURIComponent(itemId)}`, {
      method: "DELETE",
    });
  }
  reorderAgenda(meetingId: string, itemIds: string[]) {
    return this.request<AgendaItem[]>(`/meetings/${encodeURIComponent(meetingId)}/agenda`, this.json("PUT", { itemIds }));
  }
  attendanceRegister(meetingId: string) {
    return this.request<RegisterEntry[]>(`/meetings/${encodeURIComponent(meetingId)}/register`);
  }
  setAttendanceOpen(meetingId: string, open: boolean) {
    return this.request<MeetingDetail>(`/meetings/${encodeURIComponent(meetingId)}/attendance/lock`, this.json("PUT", { open }));
  }
  signIn(meetingId: string, signature: Signature) {
    return this.request<MeetingDetail>(`/meetings/${encodeURIComponent(meetingId)}/sign-in`, this.json("POST", { present: true, signature }));
  }
  setAttendance(meetingId: string, records: AttendanceEntry[]) {
    return this.request<AttendanceRecord[]>(
      `/meetings/${encodeURIComponent(meetingId)}/attendance`,
      this.json("PUT", { records }),
    );
  }

  listMinutes() {
    return this.request<Minutes[]>("/minutes");
  }
  saveMinutes(meetingId: string, input: MinutesInput) {
    return this.request<Minutes>(`/meetings/${encodeURIComponent(meetingId)}/minutes`, this.json("PUT", input));
  }
  setMinutesStatus(meetingId: string, input: MinutesStatusInput) {
    return this.request<MeetingDetail>(`/meetings/${encodeURIComponent(meetingId)}/minutes/status`, this.json("PUT", input));
  }

  listDocuments(filters: DocumentFilters = {}) {
    return this.request<CouncilDocument[]>(`/documents${query(filters)}`);
  }
  getDocument(id: string) {
    return this.request<CouncilDocument>(`/documents/${encodeURIComponent(id)}`);
  }
  documentVersions(id: string) {
    return this.request<CouncilDocument[]>(`/documents/${encodeURIComponent(id)}/versions`);
  }
  uploadDocument(input: UploadInput, onProgress?: (percent: number) => void) {
    const form = new FormData();
    form.append("file", input.file);
    form.append("title", input.title);
    form.append("category", input.category);
    form.append("status", input.status);
    form.append("description", input.description);
    if (input.meetingId) form.append("meetingId", input.meetingId);
    if (input.agendaItemId) form.append("agendaItemId", input.agendaItemId);
    if (input.replacesId) form.append("replacesId", input.replacesId);

    // XMLHttpRequest (rather than fetch) so the secretary sees upload progress.
    return new Promise<CouncilDocument>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${this.base}/documents/upload`);
      xhr.setRequestHeader("X-Requested-With", "CouncilConnect");
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onerror = () => reject(new ApiError(0, "The upload could not reach the server. Please try again."));
      xhr.onload = () => {
        let body: { detail?: string; errors?: { field: string; message: string }[] } & Partial<CouncilDocument> = {};
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          /* ignore */
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(body as CouncilDocument);
        else reject(new ApiError(xhr.status, body.detail ?? `Upload failed (${xhr.status}).`, body.errors ?? []));
      };
      xhr.send(form);
    });
  }
  updateDocument(id: string, patch: DocumentPatch) {
    return this.request<CouncilDocument>(`/documents/${encodeURIComponent(id)}`, this.json("PATCH", patch));
  }
  async fileUrl(doc: CouncilDocument, inline: boolean) {
    return `${this.base}/documents/${encodeURIComponent(doc.id)}/download${inline ? "?inline=true" : ""}`;
  }

  listResolutions(filters: ResolutionFilters = {}) {
    return this.request<Resolution[]>(`/resolutions${query(filters)}`);
  }
  getResolution(id: string) {
    return this.request<Resolution>(`/resolutions/${encodeURIComponent(id)}`);
  }
  createResolution(input: ResolutionInput) {
    return this.request<Resolution>("/resolutions", this.json("POST", input));
  }
  updateResolution(id: string, patch: ResolutionPatch) {
    return this.request<Resolution>(`/resolutions/${encodeURIComponent(id)}`, this.json("PATCH", patch));
  }

  search(q: string) {
    return this.request<SearchHit[]>(`/archive${query({ q })}`);
  }
  councillors() {
    return this.request<Councillor[]>("/councillors");
  }
  committees() {
    return this.request<Committee[]>("/committees");
  }
  addCommittee(input: CommitteeInput & { code: string }) {
    return this.request<Committee>("/committees", this.json("POST", input));
  }
  updateCommittee(code: string, input: CommitteeInput) {
    return this.request<Committee>(`/committees/${encodeURIComponent(code)}`, this.json("PUT", input));
  }
  removeCommittee(code: string) {
    return this.request<void>(`/committees/${encodeURIComponent(code)}`, { method: "DELETE" });
  }
  committeeHistory(code: string) {
    return this.request<CommitteeTerm[]>(`/committees/${encodeURIComponent(code)}/history`);
  }
  numbering() {
    return this.request<Numbering>("/numbering");
  }
  setNumberingRule(input: NumberingRuleInput) {
    return this.request<Numbering>("/numbering/rules", this.json("PUT", input));
  }
  removeNumberingRule(recordType: NumberedRecord, series: string, reason: string) {
    return this.request<Numbering>("/numbering/rules/remove", this.json("POST", { recordType, series, reason }));
  }
  setNextNumber(input: NextNumberInput) {
    return this.request<Numbering>("/numbering/next", this.json("PUT", input));
  }
  setCouncilCode(code: string, reason: string) {
    return this.request<Numbering>("/numbering/council-code", this.json("PUT", { code, reason }));
  }
  addCouncillor(input: CouncillorInput) {
    return this.request<Councillor>("/councillors", this.json("POST", input));
  }
  updateCouncillor(id: string, input: CouncillorInput) {
    return this.request<Councillor>(`/councillors/${encodeURIComponent(id)}`, this.json("PUT", input));
  }
  equipment() {
    return this.request<Equipment[]>("/equipment");
  }
  addEquipment(input: EquipmentInput) {
    return this.request<Equipment>("/equipment", this.json("POST", input));
  }
  updateEquipment(id: string, input: EquipmentInput) {
    return this.request<Equipment>(`/equipment/${encodeURIComponent(id)}`, this.json("PUT", input));
  }
  removeEquipment(id: string) {
    return this.request<void>(`/equipment/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  councillorProfile(id: string) {
    return this.request<CouncillorProfile>(`/councillors/${encodeURIComponent(id)}/profile`);
  }
  announcements() {
    return this.request<Announcement[]>("/announcements");
  }
  events() {
    return this.request<CalendarEvent[]>("/events");
  }
  addEvent(input: CalendarEventInput) {
    return this.request<CalendarEvent>("/events", this.json("POST", input));
  }
  updateEvent(id: string, input: CalendarEventInput) {
    return this.request<CalendarEvent>(`/events/${encodeURIComponent(id)}`, this.json("PUT", input));
  }
  removeEvent(id: string) {
    return this.request<void>(`/events/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
  adminOverview() {
    return this.request<AdminOverview>("/admin/overview");
  }
}

/** True if a real CouncilConnect API answers at this base URL. */
export async function probeApi(base: string, timeoutMs = 2500): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${base}/health`, { signal: controller.signal, credentials: "same-origin" });
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return false;
    const body = await response.json();
    return body?.status === "ok" && body?.service === "councilconnect-api";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
