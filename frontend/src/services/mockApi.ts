// Demo mode: an in-browser copy of the backend's behaviour, persisted to
// localStorage and seeded from the same sample data as FastAPI (src/data/seed.json).
//
// IMPORTANT: role checks here only shape the demo. Anyone can edit their own
// browser's storage. Real enforcement lives in the FastAPI backend.

import seedJson from "../data/seed.json";
import { checkFile } from "../lib/files";
import { seatLabel, todayIso } from "../lib/format";
import { ApiError, MAX_UPLOAD_MB, type CouncilApi } from "./api";
import { clearFiles, getFile, putFile } from "./fileStore";
import { COUNCIL_MEETING_TYPES } from "../types";
import type {
  AgendaItem,
  AgendaItemInput,
  AttendanceEntry,
  AttendanceRecord,
  Committee,
  CommitteeInput,
  Council,
  CouncilDocument,
  CouncilType,
  Councillor,
  CouncillorInput,
  DemoUser,
  EquipmentInput,
  DocumentFilters,
  DocumentPatch,
  Meeting,
  MeetingAccess,
  MeetingFilters,
  MeetingInput,
  MeetingPatch,
  MinutesInput,
  MinutesStatusInput,
  MeetingType,
  RegisterEntry,
  Resolution,
  ResolutionFilters,
  ResolutionInput,
  ResolutionPatch,
  Role,
  SearchHit,
  SeedData,
  Signature,
  UploadInput,
} from "../types";

// Bump the version when the sample data changes: browsers then start again from the new seed.
const STORE_KEY = "councilconnect.demo.store.v10";
const OLD_STORE_KEYS = ["councilconnect.demo.store.v1", "councilconnect.demo.store.v2", "councilconnect.demo.store.v3", "councilconnect.demo.store.v4", "councilconnect.demo.store.v5", "councilconnect.demo.store.v6", "councilconnect.demo.store.v7", "councilconnect.demo.store.v8", "councilconnect.demo.store.v9"];
const SESSION_KEY = "councilconnect.demo.session.v1";
const SAMPLE_DOCS = `${import.meta.env.BASE_URL}sample-docs/`;

/** Reference codes of meetings that are not a committee's. */
const MEETING_CODES: Record<MeetingType, string> = {
  "Full Council Meeting": "FC",
  "Ordinary Council Meeting": "FC",
  "Special Council Meeting": "SP",
  "Committee Meeting": "CM",
  "Management Meeting": "MGT",
};

/** What a committee clerk may upload. */
const CLERK_CATEGORIES = ["Draft minutes", "Confirmed minutes", "Committee report"];

const EDITORS: Role[] = ["secretary", "admin"];
/** For the store's own lookups. */
const SYSTEM: DemoUser = { id: "system", name: "System", role: "secretary", title: "", councillorId: null };
const HIDDEN_MEETING = new Set(["Draft", "Awaiting approval"]);
const VISIBLE_DOC = new Set(["Published", "Superseded", "Archived"]);

interface StoredState extends SeedData {
  uploadedIds: string[]; // documents whose bytes live in IndexedDB, not /sample-docs
}

const seed = seedJson as unknown as SeedData;

function fresh(): StoredState {
  return { ...structuredClone(seed), uploadedIds: [] };
}

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
}

function nowIso(): string {
  // Lusaka local time with offset, matching the backend's format.
  const local = new Date(Date.now() + 2 * 3_600_000).toISOString().slice(0, 19);
  return `${local}+02:00`;
}

/** Only the fields that were given, as the server receives them: JSON leaves out undefined ones. */
const given = <T extends object>(patch: T): T => JSON.parse(JSON.stringify(patch)) as T;

const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const notFound = () => new ApiError(404, "Not found.");
const forbidden = () => new ApiError(403, "Your role does not allow this action.");
const conflict = (message: string) => new ApiError(409, message);

export class MockApi implements CouncilApi {
  readonly mode = "mock" as const;
  readonly accounts = null;
  private state: StoredState;

  constructor(private readonly storage: Storage = window.localStorage) {
    OLD_STORE_KEYS.forEach((key) => storage.removeItem(key));
    this.state = this.load();
  }

  // ------------------------------------------------------------ persistence

  private load(): StoredState {
    try {
      const raw = this.storage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw) as StoredState;
    } catch {
      /* corrupted: start again from the seed */
    }
    return fresh();
  }

  private save(): void {
    try {
      this.storage.setItem(STORE_KEY, JSON.stringify(this.state));
    } catch {
      /* storage full: keep working in memory */
    }
  }

  async resetDemo(): Promise<void> {
    this.state = fresh();
    this.save();
    await clearFiles();
  }

  private get user(): DemoUser | null {
    const id = this.storage.getItem(SESSION_KEY);
    return id ? (this.state.demoUsers.find((u) => u.id === id) ?? null) : null;
  }

  private requireUser(): DemoUser {
    const user = this.user;
    if (!user) throw new ApiError(401, "Please sign in.");
    return user;
  }

  private requireIct(): void {
    if (this.requireUser().role !== "admin") throw forbidden();
  }

  /** The Secretary, ICT, or for a committee meeting its clerk. */
  private requireMinuteTaker(meetingId: string | null): DemoUser {
    const user = this.requireUser();
    if (user.role !== "clerk") return this.requireEditor();
    const meeting = this.state.meetings.find((m) => m.id === meetingId);
    if (!this.canEdit(user, meeting)) throw forbidden();
    return user;
  }

  private requireEditor(): DemoUser {
    const user = this.requireUser();
    if (!EDITORS.includes(user.role)) throw forbidden();
    return user;
  }

  // ------------------------------------------------------------ visibility (same rules as the server)

  /** A committee clerk works on committee meetings only. */
  private canEdit(viewer: DemoUser, meeting: Meeting | undefined) {
    if (viewer.role === "clerk") return meeting?.type === "Committee Meeting";
    return EDITORS.includes(viewer.role);
  }
  private meetingVisible(m: Meeting, viewer: DemoUser) {
    return this.canEdit(viewer, m) || !HIDDEN_MEETING.has(m.status);
  }
  private docVisible(d: CouncilDocument, viewer: DemoUser) {
    const m = this.state.meetings.find((x) => x.id === d.meetingId);
    if (this.canEdit(viewer, m)) return true;
    if (!VISIBLE_DOC.has(d.status)) return false;
    if (!d.meetingId) return true;
    return Boolean(m && this.meetingVisible(m, viewer));
  }
  private agendaVisible(a: AgendaItem, viewer: DemoUser) {
    const m = this.state.meetings.find((x) => x.id === a.meetingId);
    if (this.canEdit(viewer, m)) return true;
    return a.status !== "Draft" && Boolean(m && this.meetingVisible(m, viewer));
  }
  private resolutionVisible(r: Resolution, viewer: DemoUser) {
    const m = this.state.meetings.find((x) => x.id === r.meetingId);
    return Boolean(m && this.meetingVisible(m, viewer) && !this.access(m, viewer).locked);
  }

  private hasStarted(m: Meeting) {
    return nowIso().slice(0, 16) >= `${m.date}T${m.startTime}`;
  }

  /** Closed until ICT unlocks "Attend meeting", then open (members can sign), then finished. */
  private attendanceStage(m: Meeting): MeetingAccess["stage"] {
    if (m.type !== "Committee Meeting" || m.status === "Completed" || m.status === "Archived" || m.date < todayIso()) return "finished";
    return m.attendanceOpenedAt && this.hasStarted(m) ? "open" : "closed";
  }

  private access(m: Meeting, viewer: DemoUser): MeetingAccess {
    const stage = this.attendanceStage(m);
    const signedAt = this.attendanceFor(m.id).find((r) => r.councillorId === viewer.councillorId)?.signedAt ?? null;
    const locked = viewer.role === "councillor" && stage !== "finished" && !signedAt;
    return {
      stage,
      locked,
      canSign: locked && stage === "open" && this.isMember(m, viewer.councillorId),
      canUnlock: viewer.role === "admin" && stage === "closed" && this.hasStarted(m),
      signedAt,
    };
  }

  private isMember(m: Meeting, councillorId: string | null) {
    const councillor = this.state.councillors.find((c) => c.id === councillorId);
    return Boolean(councillor && (!m.committee || councillor.committees.some((s) => s.name === m.committee)));
  }

  private findMeeting(id: string, viewer: DemoUser): Meeting {
    const m = this.state.meetings.find((x) => x.id === id);
    if (!m || !this.meetingVisible(m, viewer)) throw notFound();
    return m;
  }

  // ------------------------------------------------------------ auth

  async council(): Promise<Council> {
    const name = this.state.councilName;
    return { name, type: name.split(" ").at(-2) as CouncilType };
  }

  async setCouncilType(type: CouncilType) {
    await delay();
    this.requireIct();
    this.state.councilName = `${this.state.councilName.split(" ").slice(0, -2).join(" ")} ${type} Council`;
    this.save();
    return this.council();
  }

  async signInOptions() {
    await delay(60);
    return { method: "demo" as const, demoUsers: structuredClone(this.state.demoUsers) };
  }

  async login(userId: string) {
    await delay();
    const user = this.state.demoUsers.find((u) => u.id === userId);
    if (!user) throw new ApiError(401, "Sign-in failed.");
    this.storage.setItem(SESSION_KEY, user.id);
    return structuredClone(user);
  }

  async logout() {
    this.storage.removeItem(SESSION_KEY);
  }

  async me() {
    return this.user ? structuredClone(this.user) : null;
  }

  // ------------------------------------------------------------ meetings

  async listMeetings(filters: MeetingFilters = {}) {
    await delay();
    const viewer = this.requireUser();
    const q = (filters.q ?? "").trim().toLowerCase();
    return structuredClone(
      this.state.meetings
        .filter((m) => this.meetingVisible(m, viewer))
        .filter((m) => !q || [m.title, m.reference, m.venue].some((t) => t.toLowerCase().includes(q)))
        .filter((m) => !filters.type || m.type === filters.type)
        .filter((m) => !filters.year || m.date.startsWith(String(filters.year)))
        .filter((m) => !filters.status || m.status === filters.status)
        .filter((m) => !filters.committee || m.committee === filters.committee)
        .sort((a, b) => b.date.localeCompare(a.date)),
    );
  }

  async getMeeting(id: string) {
    await delay();
    const viewer = this.requireUser();
    const meeting = this.findMeeting(id, viewer);
    return structuredClone({
      meeting,
      agenda: this.agendaFor(id, viewer),
      documents: this.docs(viewer, { meetingId: id }, true),
      resolutions: this.resolutions(viewer, { meetingId: id }),
      attendance: this.attendanceSeenBy(id, viewer),
      access: this.access(meeting, viewer),
      minutes: this.minutesSeenBy(meeting, viewer),
    });
  }

  async createMeeting(input: MeetingInput) {
    await delay();
    this.requireEditor();
    const year = input.date.slice(0, 4);
    if (input.committee && input.type !== "Committee Meeting") throw new ApiError(422, "Choose a committee only for a committee meeting.");
    const code = this.committeeNamed(input.committee)?.code ?? MEETING_CODES[input.type];
    const count = this.state.meetings.filter((m) => m.reference.startsWith(`MMC/${code}/`) && m.reference.endsWith(year)).length + 1;
    const stamp = nowIso();
    const meeting: Meeting = {
      id: newId("m"),
      reference: `MMC/${code}/${String(count).padStart(2, "0")}/${year}`,
      createdAt: stamp,
      updatedAt: stamp,
      ...input,
      chair: input.chair || "To be confirmed",
    };
    this.state.meetings.push(meeting);
    this.state.attendance[meeting.id] = this.state.councillors.map((c) => ({ councillorId: c.id, status: "Not yet recorded" }));
    this.save();
    return structuredClone(meeting);
  }

  async updateMeeting(id: string, patch: MeetingPatch) {
    await delay();
    this.requireEditor();
    const meeting = this.state.meetings.find((m) => m.id === id);
    if (!meeting) throw notFound();
    if (patch.type && patch.type !== "Committee Meeting" && this.minutesOf(id)) {
      throw conflict("This meeting has committee minutes, so its type cannot be changed.");
    }
    this.committeeNamed(patch.committee);
    Object.assign(meeting, given(patch), { updatedAt: nowIso() });
    if (meeting.type !== "Committee Meeting") meeting.committee = null;
    this.save();
    return structuredClone(meeting);
  }

  // ------------------------------------------------------------ agenda

  private agendaFor(meetingId: string, viewer: DemoUser): AgendaItem[] {
    return this.state.agenda
      .filter((a) => a.meetingId === meetingId && this.agendaVisible(a, viewer))
      .sort((a, b) => a.number - b.number);
  }

  async addAgendaItem(meetingId: string, input: AgendaItemInput) {
    await delay();
    this.requireMinuteTaker(meetingId);
    this.checkNotConfirmed(meetingId);
    if (!this.state.meetings.some((m) => m.id === meetingId)) throw notFound();
    const numbers = this.state.agenda.filter((a) => a.meetingId === meetingId).map((a) => a.number);
    const item: AgendaItem = {
      id: newId("a"),
      meetingId,
      number: Math.max(0, ...numbers) + 1,
      relatedResolutionIds: [],
      ...input,
    };
    this.state.agenda.push(item);
    this.save();
    return structuredClone(item);
  }

  async updateAgendaItem(meetingId: string, itemId: string, patch: Partial<AgendaItemInput>) {
    await delay();
    this.requireMinuteTaker(meetingId);
    this.checkNotConfirmed(meetingId);
    const item = this.state.agenda.find((a) => a.id === itemId && a.meetingId === meetingId);
    if (!item) throw notFound();
    Object.assign(item, patch);
    this.save();
    return structuredClone(item);
  }

  async deleteAgendaItem(meetingId: string, itemId: string) {
    await delay();
    this.requireMinuteTaker(meetingId);
    this.checkNotConfirmed(meetingId);
    const item = this.state.agenda.find((a) => a.id === itemId && a.meetingId === meetingId);
    if (!item) throw notFound();
    this.state.agenda = this.state.agenda.filter((a) => a.id !== itemId);
    this.state.documents.forEach((d) => {
      if (d.agendaItemId === itemId) d.agendaItemId = null;
    });
    this.state.resolutions.forEach((r) => {
      if (r.agendaItemId === itemId) r.agendaItemId = null;
    });
    const minutes = this.minutesOf(meetingId);
    if (minutes && itemId in minutes.itemNotes) {
      delete minutes.itemNotes[itemId];
      minutes.version += 1;
    }
    this.renumber(meetingId, this.agendaFor(meetingId, SYSTEM).map((a) => a.id));
    this.save();
  }

  async reorderAgenda(meetingId: string, itemIds: string[]) {
    await delay();
    this.requireMinuteTaker(meetingId);
    this.checkNotConfirmed(meetingId);
    const current = new Set(this.state.agenda.filter((a) => a.meetingId === meetingId).map((a) => a.id));
    if (itemIds.length !== current.size || !itemIds.every((id) => current.has(id))) {
      throw conflict("The new order must list every agenda item of the meeting exactly once.");
    }
    this.renumber(meetingId, itemIds);
    this.save();
    return structuredClone(this.agendaFor(meetingId, SYSTEM));
  }

  private renumber(meetingId: string, ids: string[]) {
    ids.forEach((id, index) => {
      const item = this.state.agenda.find((a) => a.id === id && a.meetingId === meetingId);
      if (item) item.number = index + 1;
    });
  }

  private attendanceFor(meetingId: string): AttendanceRecord[] {
    return (
      this.state.attendance[meetingId] ??
      this.state.councillors.map((c) => ({ councillorId: c.id, status: "Not yet recorded" as const }))
    );
  }

  /** Everyone sees who signed and when; the signature itself only its owner and the Secretariat. */
  private attendanceSeenBy(meetingId: string, viewer: DemoUser): AttendanceRecord[] {
    return this.attendanceFor(meetingId).map(({ signature, ...record }) =>
      signature && (this.canEdit(viewer, this.state.meetings.find((m) => m.id === meetingId)) || record.councillorId === viewer.councillorId) ? { ...record, signature } : record,
    );
  }

  async attendanceRegister(meetingId: string): Promise<RegisterEntry[]> {
    await delay();
    this.findMeeting(meetingId, this.requireMinuteTaker(meetingId));
    const records = new Map(this.attendanceFor(meetingId).map((r) => [r.councillorId, r]));
    return this.state.councillors
      .filter((c) => records.get(c.id)?.status === "Present")
      .map((c) => {
        const { signedAt = null, signature = null } = records.get(c.id)!;
        const contact = seed.councillorContacts[c.id];
        return structuredClone({ councillorId: c.id, name: c.name, ward: c.ward, phone: contact?.phone ?? null, email: contact?.email ?? null, signedAt, signature });
      });
  }

  async setAttendanceOpen(meetingId: string, open: boolean) {
    await delay();
    const viewer = this.requireUser();
    if (viewer.role !== "admin") throw forbidden();
    const meeting = this.findMeeting(meetingId, viewer);
    const stage = this.attendanceStage(meeting);
    if (stage === "finished") throw conflict("Only a committee meeting that is not over can be unlocked.");
    if (open && !this.hasStarted(meeting)) throw conflict(`This meeting can be unlocked from ${meeting.startTime} on ${meeting.date}.`);
    if (open !== (stage === "open")) meeting.attendanceOpenedAt = open ? nowIso() : null;
    this.save();
    return this.getMeeting(meetingId);
  }

  async signIn(meetingId: string, signature: Signature) {
    await delay();
    const viewer = this.requireUser();
    const meeting = this.findMeeting(meetingId, viewer);
    if (meeting.type !== "Committee Meeting") throw conflict("Only committee meetings are signed in to.");
    if (!viewer.councillorId || !this.isMember(meeting, viewer.councillorId)) {
      throw conflict("Only members of this committee can sign in to the meeting.");
    }
    const access = this.access(meeting, viewer);
    if (access.signedAt) throw conflict("You have already signed in to this meeting.");
    if (!access.canSign) throw conflict("ICT has not unlocked this meeting yet.");
    const merged = new Map(this.attendanceFor(meetingId).map((r) => [r.councillorId, r]));
    merged.set(viewer.councillorId, { councillorId: viewer.councillorId, status: "Present", signedAt: nowIso(), signature: structuredClone(signature) });
    this.state.attendance[meetingId] = [...merged.values()];
    this.save();
    return this.getMeeting(meetingId);
  }

  async setAttendance(meetingId: string, records: AttendanceEntry[]) {
    await delay();
    this.requireMinuteTaker(meetingId);
    this.checkNotConfirmed(meetingId);
    if (!this.state.meetings.some((m) => m.id === meetingId)) throw notFound();
    const merged = new Map(this.attendanceFor(meetingId).map((r) => [r.councillorId, r]));
    records.forEach(({ councillorId, status }) => {
      const previous = merged.get(councillorId);
      // A signature stands only while its owner is marked present.
      merged.set(councillorId, status === "Present" && previous?.signedAt ? { ...previous, status } : { councillorId, status });
    });
    this.state.attendance[meetingId] = [...merged.values()];
    this.save();
    return structuredClone(this.state.attendance[meetingId]!);
  }

  // ------------------------------------------------------------ documents

  private docs(viewer: DemoUser, f: DocumentFilters = {}, includeSuperseded = false): CouncilDocument[] {
    const q = (f.q ?? "").trim().toLowerCase();
    return this.state.documents
      .filter((d) => this.docVisible(d, viewer))
      .filter((d) => includeSuperseded || f.status === "Superseded" || d.status !== "Superseded")
      .filter((d) => !f.meetingId || d.meetingId === f.meetingId)
      .filter((d) => !f.category || d.category === f.category)
      .filter((d) => !f.status || d.status === f.status)
      .filter((d) => !f.department || d.department === f.department)
      .filter((d) => !f.year || d.budgetYear === f.year || d.uploadedAt.startsWith(String(f.year)))
      .filter(
        (d) =>
          !q ||
          [d.title, d.category, d.description, d.department ?? ""].some((t) => t.toLowerCase().includes(q)),
      )
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  async listDocuments(filters: DocumentFilters = {}) {
    await delay();
    return structuredClone(this.docs(this.requireUser(), filters));
  }

  async getDocument(id: string) {
    await delay(40);
    const viewer = this.requireUser();
    const doc = this.state.documents.find((d) => d.id === id);
    if (!doc || !this.docVisible(doc, viewer)) throw notFound();
    return structuredClone(doc);
  }

  async documentVersions(id: string) {
    const doc = await this.getDocument(id);
    const viewer = this.requireUser();
    return structuredClone(
      this.state.documents
        .filter((d) => d.versionGroupId === doc.versionGroupId && this.docVisible(d, viewer))
        .sort((a, b) => b.version - a.version),
    );
  }

  async uploadDocument(input: UploadInput, onProgress?: (percent: number) => void) {
    const user = this.requireUser();
    this.checkClerkPaper(user, input.replacesId, input.meetingId, input.category);
    const check = await checkFile(input.file, MAX_UPLOAD_MB);
    if (!check.ok || !check.kind) throw new ApiError(415, check.message ?? "This file type is not accepted.");
    if (input.meetingId && !this.state.meetings.some((m) => m.id === input.meetingId)) throw notFound();
    if (input.agendaItemId) {
      const item = this.state.agenda.find((a) => a.id === input.agendaItemId);
      if (!item || item.meetingId !== input.meetingId) throw conflict("The agenda item does not belong to the selected meeting.");
    }
    for (const p of [25, 60, 90]) {
      onProgress?.(p);
      await delay(90);
    }
    const id = newId("d");
    let group = id;
    let version = 1;
    if (input.replacesId) {
      const previous = this.state.documents.find((d) => d.id === input.replacesId);
      if (!previous) throw notFound();
      if (previous.status === "Superseded") throw conflict("That version has already been replaced. Replace the latest version instead.");
      group = previous.versionGroupId;
      version = previous.version + 1;
      if (input.status === "Published") previous.status = "Superseded";
    }
    await putFile(id, input.file);
    const doc: CouncilDocument = {
      id,
      versionGroupId: group,
      version,
      meetingId: input.meetingId,
      agendaItemId: input.agendaItemId,
      title: input.title.trim(),
      category: input.category,
      status: input.status,
      fileKind: check.kind,
      fileName: input.file.name.replace(/[^A-Za-z0-9._-]+/g, "-"),
      sizeBytes: input.file.size,
      department: null,
      description: input.description.trim(),
      uploadedAt: nowIso(),
      uploadedBy: user.name,
      budgetYear: null,
      budgetType: null,
      demoFigureZmw: null,
    };
    this.state.documents.push(doc);
    this.state.uploadedIds.push(id);
    this.save();
    onProgress?.(100);
    return structuredClone(doc);
  }

  /** A clerk uploads and changes only the minutes and reports of committee meetings. */
  private checkClerkPaper(user: DemoUser, docId: string | null, meetingId: string | null, category: string | null) {
    if (user.role !== "clerk") return void this.requireEditor();
    const doc = docId ? this.state.documents.find((d) => d.id === docId) : undefined;
    if (doc && (!CLERK_CATEGORIES.includes(doc.category) || (meetingId && doc.meetingId !== meetingId))) throw forbidden();
    if (category && !CLERK_CATEGORIES.includes(category)) throw forbidden();
    this.requireMinuteTaker(doc?.meetingId ?? meetingId);
  }

  async updateDocument(id: string, patch: DocumentPatch) {
    await delay();
    this.checkClerkPaper(this.requireUser(), id, null, null);
    const doc = this.state.documents.find((d) => d.id === id);
    if (!doc) throw notFound();
    if (doc.status === "Superseded" && patch.status) {
      throw conflict("A superseded version cannot be republished. Upload a new version instead.");
    }
    if (patch.agendaItemId) {
      const item = this.state.agenda.find((a) => a.id === patch.agendaItemId);
      if (!item || item.meetingId !== doc.meetingId) throw conflict("The agenda item does not belong to this document's meeting.");
    }
    if (patch.status === "Published") {
      this.state.documents.forEach((other) => {
        if (other.versionGroupId === doc.versionGroupId && other.id !== id && other.status === "Published" && other.version < doc.version) {
          other.status = "Superseded";
        }
      });
    }
    Object.assign(doc, patch);
    this.save();
    return structuredClone(doc);
  }

  async fileUrl(doc: CouncilDocument) {
    if (!this.state.uploadedIds.includes(doc.id)) return `${SAMPLE_DOCS}${encodeURIComponent(doc.fileName)}`;
    const blob = await getFile(doc.id);
    return blob ? URL.createObjectURL(blob) : null;
  }

  // ------------------------------------------------------------ resolutions

  private resolutions(viewer: DemoUser, f: ResolutionFilters = {}): Resolution[] {
    const q = (f.q ?? "").trim().toLowerCase();
    const yearOf = (r: Resolution) =>
      Number((r.dateAdopted ?? this.state.meetings.find((m) => m.id === r.meetingId)?.date ?? "0").slice(0, 4));
    return this.state.resolutions
      .filter((r) => this.resolutionVisible(r, viewer))
      .filter((r) => !f.meetingId || r.meetingId === f.meetingId)
      .filter((r) => !f.status || r.status === f.status)
      .filter((r) => !f.department || r.department === f.department)
      .filter((r) => !f.year || yearOf(r) === f.year)
      .filter((r) => !q || [r.subject, r.wording, r.reference].some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => (b.dateAdopted ?? "9999").localeCompare(a.dateAdopted ?? "9999"));
  }

  async listResolutions(filters: ResolutionFilters = {}) {
    await delay();
    return structuredClone(this.resolutions(this.requireUser(), filters));
  }

  async getResolution(id: string) {
    await delay(40);
    const viewer = this.requireUser();
    const res = this.state.resolutions.find((r) => r.id === id);
    if (!res || !this.resolutionVisible(res, viewer)) throw notFound();
    return structuredClone(res);
  }

  async createResolution(input: ResolutionInput) {
    await delay();
    this.requireMinuteTaker(input.meetingId);
    const meeting = this.state.meetings.find((m) => m.id === input.meetingId);
    if (!meeting) throw notFound();
    this.checkNotConfirmed(meeting.id);
    const item = input.agendaItemId ? this.state.agenda.find((a) => a.id === input.agendaItemId) : undefined;
    if (input.agendaItemId && (!item || item.meetingId !== meeting.id)) {
      throw conflict("The agenda item does not belong to the selected meeting.");
    }
    this.checkMovers(meeting, input.proposedBy, input.secondedBy);
    const count = this.state.resolutions.filter((r) => r.meetingId === meeting.id).length + 1;
    const res: Resolution = {
      id: newId("r"),
      reference: `${meeting.reference.split("/").slice(1).join("/")}/${String(count).padStart(2, "0")}`,
      status: "Pending",
      dateAdopted: input.recordStatus === "Recorded" ? meeting.date : null,
      progressNotes: [],
      kind: "Resolution",
      councilDecision: null,
      councilMeetingId: null,
      ...input,
    };
    this.checkRecommendation(res, meeting);
    this.state.resolutions.push(res);
    item?.relatedResolutionIds.push(res.id);
    this.save();
    return structuredClone(res);
  }

  async updateResolution(id: string, patch: ResolutionPatch) {
    await delay();
    const res = this.state.resolutions.find((r) => r.id === id);
    if (!res) throw notFound();
    const user = this.requireMinuteTaker(res.meetingId);
    const { progressNote, ...changes } = patch;
    if (changes.wording !== undefined && changes.wording !== res.wording && res.recordStatus === "Recorded") {
      throw conflict("The wording of a recorded decision cannot be changed.");
    }
    if (changes.proposedBy !== undefined || changes.secondedBy !== undefined) {
      const next = { ...res, ...changes };
      this.checkMovers(this.state.meetings.find((m) => m.id === res.meetingId), next.proposedBy, next.secondedBy, [res.proposedBy, res.secondedBy]);
    }
    const moved = (key: "proposedBy" | "secondedBy") => changes[key] !== undefined && changes[key] !== res[key];
    if (moved("proposedBy") || moved("secondedBy")) this.checkNotConfirmed(res.meetingId);
    if (changes.kind && changes.kind !== res.kind && res.recordStatus === "Recorded") throw conflict("A recorded decision cannot be changed.");
    const home = this.state.meetings.find((m) => m.id === res.meetingId);
    if (home && ("kind" in changes || "councilDecision" in changes || "councilMeetingId" in changes)) this.checkRecommendation({ ...res, ...changes }, home);
    if (changes.recordStatus === "Recorded" && !res.dateAdopted) {
      res.dateAdopted = this.state.meetings.find((m) => m.id === res.meetingId)?.date ?? todayIso();
    }
    Object.assign(res, changes);
    if (progressNote) res.progressNotes.push({ date: todayIso(), note: progressNote, author: user.name });
    this.save();
    return structuredClone(res);
  }

  private checkMovers(meeting: Meeting | undefined, proposedBy: string | null, secondedBy: string | null, keep: (string | null)[] = []) {
    // Names already on the record (keep) are not checked again.
    for (const id of [proposedBy, secondedBy]) {
      if (!id || keep.includes(id)) continue;
      const councillor = this.state.councillors.find((c) => c.id === id);
      if (!councillor) throw conflict("Unknown councillor.");
      if (meeting?.type !== "Committee Meeting") continue;
      if (!this.isMember(meeting, id)) throw conflict(`${councillor.name} is not a member of the ${meeting.committee}.`);
      if (this.attendanceFor(meeting.id).find((r) => r.councillorId === id)?.status !== "Present") {
        throw conflict(`${councillor.name} is not marked present at this meeting.`);
      }
    }
    if (proposedBy && proposedBy === secondedBy) throw conflict("The proposer and the seconder must be different councillors.");
  }

  // ------------------------------------------------------------ minutes of committee meetings

  private minutesOf(meetingId: string) {
    return this.state.minutes.find((m) => m.meetingId === meetingId);
  }

  private minutesSeenBy(meeting: Meeting, viewer: DemoUser) {
    const minutes = this.minutesOf(meeting.id);
    if (!minutes) return null;
    if (this.canEdit(viewer, meeting)) return minutes;
    return minutes.status === "Draft" || this.access(meeting, viewer).locked ? null : minutes;
  }

  private checkNotConfirmed(meetingId: string) {
    if (this.minutesOf(meetingId)?.status === "Confirmed") {
      throw conflict("The minutes of this meeting are confirmed and signed, so its record cannot be changed.");
    }
  }

  private checkRecommendation(res: Resolution, meeting: Meeting) {
    if (res.kind === "Recommendation") {
      if (meeting.type !== "Committee Meeting") throw conflict("Only a committee makes recommendations to Council.");
    } else if (res.councilDecision || res.councilMeetingId) throw conflict("Council's decision is recorded on recommendations only.");
    if (res.councilDecision && !res.councilMeetingId) throw conflict("Choose the Council meeting that decided on it.");
    if (res.councilMeetingId) {
      const council = this.state.meetings.find((m) => m.id === res.councilMeetingId);
      if (!council || !COUNCIL_MEETING_TYPES.includes(council.type) || council.date < meeting.date) {
        throw conflict("Choose a Council meeting held on or after the committee's meeting.");
      }
    }
  }

  async listMinutes() {
    await delay();
    const user = this.requireUser();
    if (user.role !== "clerk") this.requireEditor();
    return structuredClone(this.state.minutes);
  }

  async saveMinutes(meetingId: string, { version, ...text }: MinutesInput) {
    await delay();
    const user = this.requireMinuteTaker(meetingId);
    if (this.findMeeting(meetingId, user).type !== "Committee Meeting") throw conflict("Minutes are written here for committee meetings only.");
    this.checkNotConfirmed(meetingId);
    const before = this.minutesOf(meetingId);
    if (Object.keys(text.itemNotes).some((id) => !this.state.agenda.some((a) => a.id === id && a.meetingId === meetingId))) {
      throw conflict("An item of this meeting was removed. Open the minutes again.");
    }
    if (version !== (before?.version ?? 0)) {
      throw conflict("Someone else has saved these minutes since you opened them. Copy your text, then open the minutes again.");
    }
    const saved = {
      ...(before ?? { meetingId, status: "Draft" as const, confirmedOn: null, signedBy: null }),
      ...text,
      version: version + 1,
      updatedAt: nowIso(),
      updatedBy: user.name,
    };
    this.state.minutes = [...this.state.minutes.filter((m) => m !== before), saved];
    this.save();
    return structuredClone(saved);
  }

  async setMinutesStatus(meetingId: string, input: MinutesStatusInput) {
    await delay();
    const user = this.requireMinuteTaker(meetingId);
    const meeting = this.findMeeting(meetingId, user);
    const minutes = this.minutesOf(meetingId);
    if (!minutes) throw conflict("Write the minutes first.");
    this.checkNotConfirmed(meetingId);
    if (input.status === "Confirmed") {
      if (minutes.status !== "Circulated") throw conflict("Send the minutes to members before they are confirmed.");
      if (input.confirmedOn < meeting.date || input.confirmedOn > todayIso()) throw conflict("The date of confirmation must be between the meeting and today.");
      for (const r of this.state.resolutions) {
        if (r.meetingId === meetingId && r.recordStatus === "Draft") Object.assign(r, { recordStatus: "Recorded", dateAdopted: r.dateAdopted ?? meeting.date });
      }
    }
    Object.assign(minutes, input, { version: minutes.version + 1, updatedAt: nowIso(), updatedBy: user.name });
    this.save();
    return this.getMeeting(meetingId);
  }

  // ------------------------------------------------------------ committees and councillors (Settings, ICT only)

  private committeeNamed(name: string | null | undefined) {
    const found = this.state.committees.find((c) => c.name === name);
    if (name && !found) throw conflict("There is no such committee. It may have been renamed.");
    return found;
  }

  private findCommittee(code: string): Committee {
    const found = this.state.committees.find((c) => c.code === code);
    if (!found) throw notFound();
    return found;
  }

  private checkName(items: { name: string }[], name: string, what: string, own?: { name: string }) {
    if (items.some((i) => i !== own && i.name.toLowerCase() === name.toLowerCase())) throw conflict(`There is already a ${what} with this name.`);
  }

  private seatMembers(committee: string, members: CommitteeInput["members"]) {
    const roles = new Map(members.map((m) => [m.councillorId, m.role]));
    for (const c of this.state.councillors) {
      const role = roles.get(c.id);
      const seat = c.committees.find((s) => s.name === committee);
      if (seat && role) seat.role = role;
      else if (seat) c.committees = c.committees.filter((s) => s !== seat);
      else if (role) c.committees.push({ name: committee, role });
    }
  }

  async committees() {
    this.requireUser();
    return structuredClone(this.state.committees);
  }

  async addCommittee({ code, name, kind, members }: CommitteeInput & { code: string }) {
    await delay();
    this.requireIct();
    if (Object.values(MEETING_CODES).includes(code) || this.state.committees.some((c) => c.code === code)) {
      throw conflict(`The code ${code} is already used. Choose another.`);
    }
    this.checkName(this.state.committees, name, "committee");
    const committee: Committee = { code, name, kind };
    this.state.committees.push(committee);
    this.seatMembers(name, members);
    this.save();
    return structuredClone(committee);
  }

  /** A new name also goes on the committee's meetings, past ones too. */
  async updateCommittee(code: string, { name, kind, members }: CommitteeInput) {
    await delay();
    this.requireIct();
    const committee = this.findCommittee(code);
    this.checkName(this.state.committees, name, "committee", committee);
    const old = committee.name;
    this.seatMembers(old, members);
    for (const m of this.state.meetings) if (m.committee === old) m.committee = name;
    for (const c of this.state.councillors) for (const seat of c.committees) if (seat.name === old) seat.name = name;
    Object.assign(committee, { name, kind });
    this.save();
    return structuredClone(committee);
  }

  async removeCommittee(code: string) {
    await delay();
    this.requireIct();
    const committee = this.findCommittee(code);
    if (this.state.meetings.some((m) => m.committee === committee.name)) {
      throw conflict("This committee has meetings on record, so it cannot be removed.");
    }
    this.seatMembers(committee.name, []);
    this.state.committees = this.state.committees.filter((c) => c !== committee);
    this.save();
  }

  async addCouncillor(input: CouncillorInput) {
    await delay();
    this.requireIct();
    this.checkName(this.state.councillors, input.name, "councillor");
    const councillor = { id: newId("c"), ...input, committees: [] };
    this.state.councillors.push(councillor);
    this.save();
    return structuredClone(councillor);
  }

  async updateCouncillor(id: string, input: CouncillorInput) {
    await delay();
    this.requireIct();
    const councillor = this.state.councillors.find((c) => c.id === id);
    if (!councillor) throw notFound();
    this.checkName(this.state.councillors, input.name, "councillor", councillor);
    Object.assign(councillor, input);
    const user = this.state.demoUsers.find((u) => u.councillorId === id);
    if (user) Object.assign(user, { name: input.name, title: `Councillor, ${seatLabel(input)}` });
    this.save();
    return structuredClone(councillor);
  }

  /** Everyone sees who was elected by proportional representation, but not in which category. */
  private councillorView(c: Councillor, viewer: DemoUser): Councillor {
    return this.seesPrivate(c.id, viewer) ? c : { ...c, prCategory: null };
  }

  /** A councillor's category and equipment are for the councillor, the principal officer and ICT. */
  private seesPrivate(councillorId: string, viewer: DemoUser) {
    return EDITORS.includes(viewer.role) || viewer.councillorId === councillorId;
  }

  async councillorProfile(id: string) {
    await delay();
    const viewer = this.requireUser();
    const councillor = this.state.councillors.find((c) => c.id === id);
    if (!councillor) throw notFound();
    const visible = this.resolutions(viewer);
    const present = (meetingId: string) => this.attendanceFor(meetingId).some((r) => r.councillorId === id && r.status === "Present");
    return structuredClone({
      councillor: this.councillorView(councillor, viewer),
      equipment: this.seesPrivate(id, viewer) ? this.state.equipment.filter((e) => e.councillorId === id) : null,
      proposed: visible.filter((r) => r.proposedBy === id),
      seconded: visible.filter((r) => r.secondedBy === id),
      decisions: visible.filter((r) => r.recordStatus === "Recorded" && present(r.meetingId)),
    });
  }

  // ------------------------------------------------------------ council equipment (Settings, ICT only)

  async equipment() {
    await delay();
    this.requireIct();
    return structuredClone(this.state.equipment);
  }

  private checkEquipment(input: EquipmentInput, ownId?: string) {
    if (input.returnedOn && input.returnedOn < input.issuedOn) throw new ApiError(422, "The return date cannot be before the date it was given.");
    if (!this.state.councillors.some((c) => c.id === input.councillorId)) throw conflict("Unknown councillor.");
    const serial = input.serialNumber.toLowerCase();
    if (!serial || input.returnedOn) return;
    const other = this.state.equipment.find((e) => e.id !== ownId && !e.returnedOn && e.serialNumber.toLowerCase() === serial);
    if (!other) return;
    const holder = this.state.councillors.find((c) => c.id === other.councillorId)!;
    throw conflict(`${holder.name} still has the item with this serial number. Record its return first.`);
  }

  async addEquipment(input: EquipmentInput) {
    await delay();
    this.requireIct();
    this.checkEquipment(input);
    const item = { id: newId("e"), ...input };
    this.state.equipment.push(item);
    this.save();
    return structuredClone(item);
  }

  async updateEquipment(id: string, input: EquipmentInput) {
    await delay();
    this.requireIct();
    const item = this.state.equipment.find((e) => e.id === id);
    if (!item) throw notFound();
    this.checkEquipment(input, id);
    Object.assign(item, input);
    this.save();
    return structuredClone(item);
  }

  async removeEquipment(id: string) {
    await delay();
    this.requireIct();
    if (!this.state.equipment.some((e) => e.id === id)) throw notFound();
    this.state.equipment = this.state.equipment.filter((e) => e.id !== id);
    this.save();
  }

  // ------------------------------------------------------------ search and reference

  async search(q: string) {
    await delay();
    const viewer = this.requireUser();
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const hits: SearchHit[] = [];
    for (const m of await this.listMeetings({ q: term })) {
      hits.push({ kind: "meeting", id: m.id, title: m.title, subtitle: `${m.type} · ${m.reference}`, meetingId: m.id, date: m.date });
    }
    for (const d of this.docs(viewer, { q: term })) {
      hits.push({ kind: "document", id: d.id, title: d.title, subtitle: `${d.category} · v${d.version}`, meetingId: d.meetingId, date: d.uploadedAt.slice(0, 10) });
    }
    for (const a of this.state.agenda) {
      if (!this.agendaVisible(a, viewer)) continue;
      if (![a.title, a.description, a.department].some((t) => t.toLowerCase().includes(term))) continue;
      const m = this.state.meetings.find((x) => x.id === a.meetingId);
      if (!m) continue;
      hits.push({ kind: "agenda", id: a.id, title: `Item ${a.number}: ${a.title}`, subtitle: m.title, meetingId: m.id, date: m.date });
    }
    for (const r of this.resolutions(viewer, { q: term })) {
      hits.push({ kind: "resolution", id: r.id, title: r.subject, subtitle: `Resolution ${r.reference} · ${r.status}`, meetingId: r.meetingId, date: r.dateAdopted });
    }
    return hits.slice(0, 50);
  }

  async councillors() {
    const viewer = this.requireUser();
    return structuredClone(this.state.councillors.map((c) => this.councillorView(c, viewer)));
  }

  async announcements() {
    this.requireUser();
    return structuredClone(this.state.announcements);
  }

  async adminOverview() {
    await delay();
    const user = this.requireUser();
    if (user.role !== "admin") throw forbidden();
    return {
      environment: "demo (browser only)",
      demoLoginEnabled: true,
      accountsEnabled: false,
      maxUploadMb: MAX_UPLOAD_MB,
      counts: {
        meetings: this.state.meetings.length,
        agendaItems: this.state.agenda.length,
        documents: this.state.documents.length,
        resolutions: this.state.resolutions.length,
        councillors: this.state.councillors.length,
      },
      users: structuredClone(this.state.demoUsers),
      storageNote:
        "Demo mode: records are kept in this browser's local storage and uploaded files in its IndexedDB. Nothing is sent to a server. Use \"Reset demo data\" to start again.",
    };
  }
}
