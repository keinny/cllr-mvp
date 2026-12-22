// Demo mode: an in-browser copy of the backend's behaviour, persisted to
// localStorage and seeded from the same sample data as FastAPI (src/data/seed.json).
//
// IMPORTANT: role checks here only shape the demo. Anyone can edit their own
// browser's storage. Real enforcement lives in the FastAPI backend.

import seedJson from "../data/seed.json";
import { checkFile } from "../lib/files";
import { todayIso } from "../lib/format";
import { ApiError, MAX_UPLOAD_MB, type CouncilApi } from "./api";
import { clearFiles, getFile, putFile } from "./fileStore";
import type {
  AgendaItem,
  AgendaItemInput,
  AttendanceRecord,
  CouncilDocument,
  DemoUser,
  DocumentFilters,
  DocumentPatch,
  Meeting,
  MeetingFilters,
  MeetingInput,
  MeetingPatch,
  Resolution,
  ResolutionFilters,
  ResolutionInput,
  ResolutionPatch,
  Role,
  SearchHit,
  SeedData,
  UploadInput,
} from "../types";
import { COMMITTEES } from "../types";

// Bump the version when the sample data changes: browsers then start again from the new seed.
const STORE_KEY = "councilconnect.demo.store.v4";
const OLD_STORE_KEYS = ["councilconnect.demo.store.v1", "councilconnect.demo.store.v2", "councilconnect.demo.store.v3"];
const SESSION_KEY = "councilconnect.demo.session.v1";
const SAMPLE_DOCS = `${import.meta.env.BASE_URL}sample-docs/`;

const EDITORS: Role[] = ["secretary", "admin"];
const HIDDEN_MEETING = new Set(["Draft", "Awaiting approval"]);
const VISIBLE_DOC = new Set(["Published", "Superseded", "Archived"]);

interface StoredState extends SeedData {
  uploadedIds: string[]; // documents whose bytes live in IndexedDB, not /sample-docs
}

const seed = seedJson as SeedData;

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

const delay = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const notFound = () => new ApiError(404, "Not found.");
const forbidden = () => new ApiError(403, "Your role does not allow this action.");
const conflict = (message: string) => new ApiError(409, message);

export class MockApi implements CouncilApi {
  readonly mode = "mock" as const;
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

  private requireEditor(): DemoUser {
    const user = this.requireUser();
    if (!EDITORS.includes(user.role)) throw forbidden();
    return user;
  }

  // ------------------------------------------------------------ visibility (same rules as the server)

  private canEdit(role: Role) {
    return EDITORS.includes(role);
  }
  private meetingVisible(m: Meeting, role: Role) {
    return this.canEdit(role) || !HIDDEN_MEETING.has(m.status);
  }
  private docVisible(d: CouncilDocument, role: Role) {
    if (this.canEdit(role)) return true;
    if (!VISIBLE_DOC.has(d.status)) return false;
    if (!d.meetingId) return true;
    const m = this.state.meetings.find((x) => x.id === d.meetingId);
    return Boolean(m && this.meetingVisible(m, role));
  }
  private agendaVisible(a: AgendaItem, role: Role) {
    return this.canEdit(role) || a.status !== "Draft";
  }
  private resolutionVisible(r: Resolution, role: Role) {
    const m = this.state.meetings.find((x) => x.id === r.meetingId);
    return Boolean(m && this.meetingVisible(m, role));
  }

  private findMeeting(id: string, role: Role): Meeting {
    const m = this.state.meetings.find((x) => x.id === id);
    if (!m || !this.meetingVisible(m, role)) throw notFound();
    return m;
  }

  // ------------------------------------------------------------ auth

  async demoUsers() {
    await delay(60);
    return structuredClone(this.state.demoUsers);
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
    const { role } = this.requireUser();
    const q = (filters.q ?? "").trim().toLowerCase();
    return structuredClone(
      this.state.meetings
        .filter((m) => this.meetingVisible(m, role))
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
    const { role } = this.requireUser();
    const meeting = this.findMeeting(id, role);
    return structuredClone({
      meeting,
      agenda: this.agendaFor(id, role),
      documents: this.docs(role, { meetingId: id }, true),
      resolutions: this.resolutions(role, { meetingId: id }),
      attendance: this.attendanceFor(id),
    });
  }

  async createMeeting(input: MeetingInput) {
    await delay();
    this.requireEditor();
    const year = input.date.slice(0, 4);
    const prefix = {
      "Full Council Meeting": "FC",
      "Ordinary Council Meeting": "FC",
      "Special Council Meeting": "SP",
      "Committee Meeting": "CM",
      "Management Meeting": "MGT",
    }[input.type];
    if (input.committee && input.type !== "Committee Meeting") throw new ApiError(422, "Choose a committee only for a committee meeting.");
    const code = COMMITTEES.find((c) => c.name === input.committee)?.code ?? prefix;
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
    Object.assign(meeting, patch, { updatedAt: nowIso() });
    if (meeting.type !== "Committee Meeting") meeting.committee = null;
    this.save();
    return structuredClone(meeting);
  }

  // ------------------------------------------------------------ agenda

  private agendaFor(meetingId: string, role: Role): AgendaItem[] {
    return this.state.agenda
      .filter((a) => a.meetingId === meetingId && this.agendaVisible(a, role))
      .sort((a, b) => a.number - b.number);
  }

  async addAgendaItem(meetingId: string, input: AgendaItemInput) {
    await delay();
    this.requireEditor();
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
    this.requireEditor();
    const item = this.state.agenda.find((a) => a.id === itemId && a.meetingId === meetingId);
    if (!item) throw notFound();
    Object.assign(item, patch);
    this.save();
    return structuredClone(item);
  }

  async deleteAgendaItem(meetingId: string, itemId: string) {
    await delay();
    this.requireEditor();
    const item = this.state.agenda.find((a) => a.id === itemId && a.meetingId === meetingId);
    if (!item) throw notFound();
    this.state.agenda = this.state.agenda.filter((a) => a.id !== itemId);
    this.state.documents.forEach((d) => {
      if (d.agendaItemId === itemId) d.agendaItemId = null;
    });
    this.renumber(meetingId, this.agendaFor(meetingId, "secretary").map((a) => a.id));
    this.save();
  }

  async reorderAgenda(meetingId: string, itemIds: string[]) {
    await delay();
    this.requireEditor();
    const current = new Set(this.state.agenda.filter((a) => a.meetingId === meetingId).map((a) => a.id));
    if (itemIds.length !== current.size || !itemIds.every((id) => current.has(id))) {
      throw conflict("The new order must list every agenda item of the meeting exactly once.");
    }
    this.renumber(meetingId, itemIds);
    this.save();
    return structuredClone(this.agendaFor(meetingId, "secretary"));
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

  async setAttendance(meetingId: string, records: AttendanceRecord[]) {
    await delay();
    this.requireEditor();
    if (!this.state.meetings.some((m) => m.id === meetingId)) throw notFound();
    const merged = new Map(this.attendanceFor(meetingId).map((r) => [r.councillorId, r]));
    records.forEach((r) => merged.set(r.councillorId, r));
    this.state.attendance[meetingId] = [...merged.values()];
    this.save();
    return structuredClone(this.state.attendance[meetingId]!);
  }

  // ------------------------------------------------------------ documents

  private docs(role: Role, f: DocumentFilters = {}, includeSuperseded = false): CouncilDocument[] {
    const q = (f.q ?? "").trim().toLowerCase();
    return this.state.documents
      .filter((d) => this.docVisible(d, role))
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
    return structuredClone(this.docs(this.requireUser().role, filters));
  }

  async getDocument(id: string) {
    await delay(40);
    const { role } = this.requireUser();
    const doc = this.state.documents.find((d) => d.id === id);
    if (!doc || !this.docVisible(doc, role)) throw notFound();
    return structuredClone(doc);
  }

  async documentVersions(id: string) {
    const doc = await this.getDocument(id);
    const { role } = this.requireUser();
    return structuredClone(
      this.state.documents
        .filter((d) => d.versionGroupId === doc.versionGroupId && this.docVisible(d, role))
        .sort((a, b) => b.version - a.version),
    );
  }

  async uploadDocument(input: UploadInput, onProgress?: (percent: number) => void) {
    const user = this.requireEditor();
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

  async updateDocument(id: string, patch: DocumentPatch) {
    await delay();
    this.requireEditor();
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

  private resolutions(role: Role, f: ResolutionFilters = {}): Resolution[] {
    const q = (f.q ?? "").trim().toLowerCase();
    const yearOf = (r: Resolution) =>
      Number((r.dateAdopted ?? this.state.meetings.find((m) => m.id === r.meetingId)?.date ?? "0").slice(0, 4));
    return this.state.resolutions
      .filter((r) => this.resolutionVisible(r, role))
      .filter((r) => !f.meetingId || r.meetingId === f.meetingId)
      .filter((r) => !f.status || r.status === f.status)
      .filter((r) => !f.department || r.department === f.department)
      .filter((r) => !f.year || yearOf(r) === f.year)
      .filter((r) => !q || [r.subject, r.wording, r.reference].some((t) => t.toLowerCase().includes(q)))
      .sort((a, b) => (b.dateAdopted ?? "9999").localeCompare(a.dateAdopted ?? "9999"));
  }

  async listResolutions(filters: ResolutionFilters = {}) {
    await delay();
    return structuredClone(this.resolutions(this.requireUser().role, filters));
  }

  async getResolution(id: string) {
    await delay(40);
    const { role } = this.requireUser();
    const res = this.state.resolutions.find((r) => r.id === id);
    if (!res || !this.resolutionVisible(res, role)) throw notFound();
    return structuredClone(res);
  }

  async createResolution(input: ResolutionInput) {
    await delay();
    this.requireEditor();
    const meeting = this.state.meetings.find((m) => m.id === input.meetingId);
    if (!meeting) throw notFound();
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
      ...input,
    };
    this.state.resolutions.push(res);
    item?.relatedResolutionIds.push(res.id);
    this.save();
    return structuredClone(res);
  }

  async updateResolution(id: string, patch: ResolutionPatch) {
    await delay();
    const user = this.requireEditor();
    const res = this.state.resolutions.find((r) => r.id === id);
    if (!res) throw notFound();
    const { progressNote, ...changes } = patch;
    if (changes.wording !== undefined && changes.wording !== res.wording && res.recordStatus === "Recorded") {
      throw conflict("The wording of a recorded decision cannot be changed.");
    }
    if (changes.proposedBy !== undefined || changes.secondedBy !== undefined) {
      const next = { ...res, ...changes };
      this.checkMovers(this.state.meetings.find((m) => m.id === res.meetingId), next.proposedBy, next.secondedBy);
    }
    if (changes.recordStatus === "Recorded" && !res.dateAdopted) {
      res.dateAdopted = this.state.meetings.find((m) => m.id === res.meetingId)?.date ?? todayIso();
    }
    Object.assign(res, changes);
    if (progressNote) res.progressNotes.push({ date: todayIso(), note: progressNote, author: user.name });
    this.save();
    return structuredClone(res);
  }

  private checkMovers(meeting: Meeting | undefined, proposedBy: string | null, secondedBy: string | null) {
    const committee = meeting?.committee;
    for (const id of [proposedBy, secondedBy]) {
      if (!id) continue;
      const councillor = this.state.councillors.find((c) => c.id === id);
      if (!councillor) throw conflict("Unknown councillor.");
      if (committee && !councillor.committees.some((s) => s.name === committee)) {
        throw conflict(`${councillor.name} is not a member of the ${committee}.`);
      }
    }
    if (proposedBy && proposedBy === secondedBy) throw conflict("The proposer and the seconder must be different councillors.");
  }

  async councillorProfile(id: string) {
    await delay();
    const { role } = this.requireUser();
    const councillor = this.state.councillors.find((c) => c.id === id);
    if (!councillor) throw notFound();
    const visible = this.resolutions(role);
    const present = (meetingId: string) => this.attendanceFor(meetingId).some((r) => r.councillorId === id && r.status === "Present");
    return structuredClone({
      councillor,
      proposed: visible.filter((r) => r.proposedBy === id),
      seconded: visible.filter((r) => r.secondedBy === id),
      decisions: visible.filter((r) => r.recordStatus === "Recorded" && present(r.meetingId)),
    });
  }

  // ------------------------------------------------------------ search and reference

  async search(q: string) {
    await delay();
    const { role } = this.requireUser();
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const hits: SearchHit[] = [];
    for (const m of await this.listMeetings({ q: term })) {
      hits.push({ kind: "meeting", id: m.id, title: m.title, subtitle: `${m.type} · ${m.reference}`, meetingId: m.id, date: m.date });
    }
    for (const d of this.docs(role, { q: term })) {
      hits.push({ kind: "document", id: d.id, title: d.title, subtitle: `${d.category} · v${d.version}`, meetingId: d.meetingId, date: d.uploadedAt.slice(0, 10) });
    }
    for (const a of this.state.agenda) {
      if (!this.agendaVisible(a, role)) continue;
      if (![a.title, a.description, a.department].some((t) => t.toLowerCase().includes(term))) continue;
      const m = this.state.meetings.find((x) => x.id === a.meetingId);
      if (!m || !this.meetingVisible(m, role)) continue;
      hits.push({ kind: "agenda", id: a.id, title: `Item ${a.number}: ${a.title}`, subtitle: m.title, meetingId: m.id, date: m.date });
    }
    for (const r of this.resolutions(role, { q: term })) {
      hits.push({ kind: "resolution", id: r.id, title: r.subject, subtitle: `Resolution ${r.reference} · ${r.status}`, meetingId: r.meetingId, date: r.dateAdopted });
    }
    return hits.slice(0, 50);
  }

  async councillors() {
    this.requireUser();
    return structuredClone(this.state.councillors);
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
