import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatDate, formatZmw, greeting, isOverdue, todayIso, whenFromToday, yearOptions } from "../lib/format";
import { freshness, markRead } from "../lib/personal";
import { checkFile, sniffKind } from "../lib/files";
import { MockApi } from "../services/mockApi";
import { packOrder } from "../pages/MeetingPackPage";
import type { CouncilDocument } from "../types";

const PDF_BYTES = new TextEncoder().encode("%PDF-1.4\n% sample\n");

function file(bytes: Uint8Array, name: string, type = "application/pdf") {
  return new File([bytes as Uint8Array<ArrayBuffer>], name, { type });
}

describe("formatting", () => {
  it("formats dates as 06 December 2026 in Lusaka time", () => {
    expect(formatDate("2026-12-06")).toBe("06 December 2026");
    expect(formatDate("2026-12-17T23:30:00+02:00")).toBe("17 December 2026");
  });

  it("formats Kwacha", () => {
    expect(formatZmw(148_500_000)).toBe("K 148,500,000");
  });

  it("flags overdue only for unfinished resolutions", () => {
    expect(isOverdue("2026-01-01", "In progress", "2026-12-10")).toBe(true);
    expect(isOverdue("2026-01-01", "Completed", "2026-12-10")).toBe(false);
    expect(isOverdue(null, "Pending", "2026-12-10")).toBe(false);
  });
});

describe("file checks", () => {
  it("detects real file types from content", () => {
    expect(sniffKind(PDF_BYTES)).toBe("pdf");
    expect(sniffKind(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image");
    expect(sniffKind(new TextEncoder().encode("MZ executable"))).toBeNull();
  });

  it("rejects disallowed, disguised, empty and oversized files", async () => {
    expect((await checkFile(file(PDF_BYTES, "setup.exe"), 15)).ok).toBe(false);
    expect((await checkFile(file(new TextEncoder().encode("MZ"), "report.pdf"), 15)).ok).toBe(false);
    expect((await checkFile(file(new Uint8Array(), "empty.pdf"), 15)).ok).toBe(false);
    const big = new Uint8Array(2 * 1024 * 1024);
    big.set(PDF_BYTES);
    expect((await checkFile(file(big, "big.pdf"), 1)).message).toMatch(/1 MB/);
    expect(await checkFile(file(PDF_BYTES, "minutes.pdf"), 15)).toEqual({ ok: true, kind: "pdf" });
  });
});

describe("demo-mode store", () => {
  let api: MockApi;
  beforeEach(() => {
    localStorage.clear();
    api = new MockApi(localStorage);
  });

  it("requires sign-in", async () => {
    await expect(api.listMeetings()).rejects.toMatchObject({ status: 401 });
  });

  it("switches roles", async () => {
    await api.login("cllr-mulenga");
    expect((await api.me())?.role).toBe("councillor");
    await api.logout();
    await api.login("sec-mwale");
    expect((await api.me())?.role).toBe("secretary");
  });

  it("hides drafts from councillors, as the server does", async () => {
    await api.login("cllr-mulenga");
    const ids = (await api.listMeetings()).map((m) => m.id);
    expect(ids).not.toContain("m-2026-12-mgmt");
    await expect(api.getMeeting("m-2026-12-mgmt")).rejects.toMatchObject({ status: 404 });
    const docs = (await api.listDocuments()).map((d) => d.id);
    expect(docs).not.toContain("d-fc-draft-aob");
  });

  it("blocks councillors from editing", async () => {
    await api.login("cllr-mulenga");
    await expect(
      api.createMeeting({ title: "X", type: "Committee Meeting", date: "2027-01-10", startTime: "09:00", venue: "Room", status: "Draft", description: "", notice: "", chair: "", committee: null }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("filters meetings by type and year", async () => {
    await api.login("cllr-mulenga");
    const full = await api.listMeetings({ type: "Full Council Meeting" });
    expect(full.length).toBeGreaterThan(0);
    expect(full.every((m) => m.type === "Full Council Meeting")).toBe(true);
    const y2025 = await api.listMeetings({ year: 2025 });
    expect(y2025.every((m) => m.date.startsWith("2025"))).toBe(true);
  });

  it("lets the secretary build a meeting and persists it", async () => {
    await api.login("sec-mwale");
    const meeting = await api.createMeeting({
      title: "Housing Committee",
      type: "Committee Meeting",
      date: "2027-01-20",
      startTime: "10:00",
      venue: "Room 2",
      status: "Draft",
      description: "",
      notice: "",
      chair: "",
      committee: null,
    });
    const a = await api.addAgendaItem(meeting.id, { title: "Opening", description: "", department: "Office of the Town Clerk", presenter: "", status: "Published" });
    const b = await api.addAgendaItem(meeting.id, { title: "Housing report", description: "", department: "Housing and Social Services", presenter: "", status: "Published" });
    const reordered = await api.reorderAgenda(meeting.id, [b.id, a.id]);
    expect(reordered.map((i) => i.title)).toEqual(["Housing report", "Opening"]);

    const reloaded = new MockApi(localStorage); // survives a page refresh
    expect((await reloaded.getMeeting(meeting.id)).agenda).toHaveLength(2);
  });

  it("uploads, validates and versions documents", async () => {
    await api.login("sec-mwale");
    await expect(
      api.uploadDocument({ file: file(new TextEncoder().encode("MZ"), "x.pdf"), title: "Bad", category: "Other", status: "Draft", meetingId: "m-2026-12-fc", agendaItemId: null, description: "", replacesId: null }),
    ).rejects.toMatchObject({ status: 415 });

    const v3 = await api.uploadDocument({
      file: file(PDF_BYTES, "report.pdf"),
      title: "Report of the Finance Committee",
      category: "Committee report",
      status: "Published",
      meetingId: "m-2026-12-fc",
      agendaItemId: "m-2026-12-fc-a04",
      description: "",
      replacesId: "d-fc-fgp-report-v2",
    });
    expect(v3.version).toBe(3);
    const versions = await api.documentVersions(v3.id);
    expect(versions.map((v) => [v.version, v.status])).toEqual([
      [3, "Published"],
      [2, "Superseded"],
      [1, "Superseded"],
    ]);
  });

  it("searches metadata across record types", async () => {
    await api.login("cllr-mulenga");
    const kinds = new Set((await api.search("budget")).map((h) => h.kind));
    expect(kinds).toEqual(new Set(["meeting", "document", "agenda", "resolution"]));
  });
});

describe("meeting pack order", () => {
  it("puts notice and agenda first, then papers by agenda item, and skips superseded versions", async () => {
    localStorage.clear();
    const api = new MockApi(localStorage);
    await api.login("cllr-mulenga");
    const { agenda, documents } = await api.getMeeting("m-2026-12-fc");
    const ordered = packOrder(agenda, documents);
    expect(ordered[0]?.category).toBe("Meeting notice");
    expect(ordered[1]?.category).toBe("Agenda");
    expect(ordered.some((d) => d.status === "Superseded")).toBe(false);
    const itemNumbers = ordered.filter((d) => d.agendaItemId).map((d) => agenda.find((a) => a.id === d.agendaItemId)!.number);
    expect(itemNumbers).toEqual([...itemNumbers].sort((x, y) => x - y));
  });
});

describe("new papers", () => {
  const paper = { id: "d-1", status: "Published", version: 1, uploadedAt: "2026-01-05T09:00:00+02:00" } as CouncilDocument;
  const daysFromNow = (n: number) => todayIso(new Date(Date.now() + n * 86_400_000));

  it("stay new until opened when their meeting is still to come", () => {
    expect(freshness("u-1", paper, daysFromNow(3))).toBe("new");
    expect(freshness("u-1", paper, daysFromNow(-3))).toBeNull();
    expect(freshness("u-1", paper)).toBeNull();
    markRead("u-1", paper.id);
    expect(freshness("u-1", paper, daysFromNow(3))).toBeNull();
  });

  it("offers next year in the year filters", () => {
    expect(yearOptions("2026-12-30")).toEqual([2027, 2026, 2025]);
  });
});

describe("everyday wording", () => {
  it("says how far away a meeting is", () => {
    expect(whenFromToday("2026-12-17", "2026-12-10")).toBe("In 7 days");
    expect(whenFromToday("2026-12-11", "2026-12-10")).toBe("Tomorrow");
    expect(whenFromToday("2026-12-10", "2026-12-10")).toBe("Today");
  });

  it("greets by the time of day in Lusaka", () => {
    expect(greeting(new Date("2026-12-10T06:30:00Z"))).toBe("Good morning"); // 08:30 in Lusaka
    expect(greeting(new Date("2026-12-10T12:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-10T17:00:00Z"))).toBe("Good evening");
  });
});

describe("demo data saved by an earlier release", () => {
  it("is replaced by the current sample data", async () => {
    localStorage.clear();
    localStorage.setItem("councilconnect.demo.store.v1", JSON.stringify({ old: true }));
    const api = new MockApi(localStorage);
    expect(localStorage.getItem("councilconnect.demo.store.v1")).toBeNull();
    const me = await api.login("cllr-mulenga");
    expect(me.name).toBe("Cllr. Yellow");
    const profile = await api.councillorProfile(me.councillorId!);
    expect(profile.councillor.ward).toBe("Banana Ward");
  });
});

describe("committees", () => {
  it("each have a meeting in the sample data", async () => {
    localStorage.clear();
    const api = new MockApi(localStorage);
    await api.login("sec-mwale");
    for (const c of await api.committees()) {
      expect((await api.listMeetings({ committee: c.name })).length).toBeGreaterThan(0);
    }
  });

  it("number committee meetings with the committee's code", async () => {
    localStorage.clear();
    const api = new MockApi(localStorage);
    await api.login("sec-mwale");
    const m = await api.createMeeting({
      title: "Audit Committee", type: "Committee Meeting", committee: "Audit Committee", date: "2027-02-11",
      startTime: "09:30", venue: "Room", status: "Draft", description: "", notice: "", chair: "",
    });
    expect(m.reference).toBe("MMC/AUD/01/2027");
  });
});

describe("editing a meeting's details", () => {
  it("keeps the status when the form leaves it out", async () => {
    localStorage.clear();
    const api = new MockApi(localStorage);
    await api.login("admin-kalaba");
    const saved = await api.updateMeeting("m-2027-01-cdf", { date: "2027-01-15", status: undefined });
    expect(saved).toMatchObject({ date: "2027-01-15", status: "Published" });
  });
});

const PLAIN = { description: "", clerk: "", quorum: null, active: true, others: [] };

describe("changing committees and councillors", () => {
  const roads = { ...PLAIN, code: "RDS", name: "Roads Committee", kind: "Special" as const, members: [{ councillorId: "c04", role: "Chairperson" as const }] };
  const seats = async (api: MockApi, name: string) => (await api.councillors()).filter((c) => c.committees.some((s) => s.name === name)).map((c) => c.id);

  it("follows the server's rules", async () => {
    localStorage.clear();
    const api = new MockApi(localStorage);
    await api.login("admin-kalaba");
    await api.addCommittee(roads);
    expect(await seats(api, "Roads Committee")).toEqual(["c04"]);
    await expect(api.addCommittee({ ...roads, name: "Other" })).rejects.toThrow("already used");
    await expect(api.addCommittee({ ...roads, code: "RDX", name: "roads committee" })).rejects.toThrow("already a committee");
    await api.updateCommittee("RDS", { ...roads, members: [{ councillorId: "c06", role: "Member" }] });
    expect(await seats(api, "Roads Committee")).toEqual(["c06"]);
    await api.removeCommittee("RDS");
    expect(await seats(api, "Roads Committee")).toEqual([]);

    await expect(api.removeCommittee("AUD")).rejects.toThrow("meetings on record");
    const members = (await api.councillors()).flatMap((c) => c.committees.filter((s) => s.name === "Audit Committee").map((s) => ({ councillorId: c.id, role: s.role })));
    await api.updateCommittee("AUD", { ...PLAIN, name: "Audit and Risk Committee", kind: "Standing", members });
    expect((await api.listMeetings({ committee: "Audit and Risk Committee" })).length).toBeGreaterThan(0);
    expect(await seats(api, "Audit and Risk Committee")).toEqual(members.map((m) => m.councillorId));
  });

  it("adds a councillor by proportional representation and tells only some people the category", async () => {
    localStorage.clear();
    const api = new MockApi(localStorage);
    await api.login("admin-kalaba");
    const made = await api.addCouncillor({ name: "Cllr. Cream", ward: null, prCategory: "Youth" });
    const category = async () => (await api.councillors()).find((c) => c.id === made.id)!.prCategory;
    expect(await category()).toBe("Youth");
    await api.login("sec-mwale");
    expect(await category()).toBe("Youth");
    for (const other of ["cllr-mulenga", "clerk-olive", "mgmt-siame"]) {
      await api.login(other);
      expect(await category()).toBeNull();
      expect((await api.councillorProfile(made.id)).councillor).toMatchObject({ ward: null, prCategory: null });
    }
  });

  it("tracks council equipment, one holder at a time", async () => {
    localStorage.clear();
    const api = new MockApi(localStorage);
    await api.login("admin-kalaba");
    const { id, ...input } = (await api.equipment())[0]!;
    const next = { ...input, councillorId: "c05", serialNumber: input.serialNumber.toLowerCase() };
    await expect(api.addEquipment(next)).rejects.toThrow("Cllr. Yellow still has");
    await expect(api.updateEquipment(id, { ...input, returnedOn: "2026-01-01" })).rejects.toThrow("before the date");
    await api.updateEquipment(id, { ...input, returnedOn: "2026-12-01" });
    const made = await api.addEquipment(next);
    expect((await api.councillorProfile("c05")).equipment).toEqual([made]);
    await api.removeEquipment(made.id);

    await api.login("sec-mwale");
    expect((await api.councillorProfile("c05")).equipment).toEqual([]);
    await expect(api.equipment()).rejects.toThrow("role");
    await api.login("cllr-mulenga");
    expect((await api.councillorProfile("c04")).equipment).toHaveLength(2);
    expect((await api.councillorProfile("c01")).equipment).toBeNull();
  });

  it("is for ICT only", async () => {
    const api = new MockApi(localStorage);
    await api.login("sec-mwale");
    await expect(api.addCommittee(roads)).rejects.toThrow("role");
    await expect(api.removeCommittee("AUD")).rejects.toThrow("role");
    await expect(api.addCouncillor({ name: "Cllr. White", ward: "Fig Ward", prCategory: null })).rejects.toThrow("role");
  });
});

describe("attending a committee meeting", () => {
  const signature = { strokes: [[10, 10, 20, 30, 40, 50, 60, 40, 80, 20]], typedName: null };
  const CDFC = "m-2027-01-cdf";
  let api: MockApi;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T09:00:00+02:00") });
    localStorage.clear();
    api = new MockApi(localStorage);
    await api.login("cllr-mulenga");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is readable before, and opens for signing only when ICT unlocks it at the start", async () => {
    const before = await api.getMeeting(CDFC);
    expect(before.agenda).toHaveLength(3);
    expect(before).toMatchObject({ resolutions: [], access: { stage: "closed", locked: true, canSign: false } });
    expect((await api.getDocument("d-cdf-projects")).id).toBe("d-cdf-projects");
    await expect(api.setAttendanceOpen(CDFC, true)).rejects.toThrow("role");
    await api.login("admin-kalaba");
    await expect(api.setAttendanceOpen(CDFC, true)).rejects.toThrow("can be unlocked from");
    vi.setSystemTime(new Date("2027-01-14T18:00:00+02:00"));
    expect((await api.setAttendanceOpen(CDFC, true)).access.stage).toBe("open");
    await api.login("cllr-mulenga");
    expect((await api.signIn(CDFC, signature)).access.locked).toBe(false);
    await expect(api.signIn(CDFC, signature)).rejects.toThrow("already signed in");
  });

  it("refuses non-members and keeps signatures private", async () => {
    vi.setSystemTime(new Date("2026-12-16T18:00:00+02:00"));
    await api.login("admin-kalaba");
    await api.setAttendanceOpen("m-2026-12-eng", true);
    vi.setSystemTime(new Date("2027-01-14T18:00:00+02:00"));
    await api.setAttendanceOpen(CDFC, true);
    await api.login("cllr-mulenga");
    await api.signIn(CDFC, signature);
    await expect(api.signIn("m-2026-12-eng", signature)).rejects.toThrow("Only members");
    const signed = async () => (await api.getMeeting(CDFC)).attendance.find((a) => a.councillorId === "c04");
    await api.login("mgmt-siame");
    expect((await signed())?.signedAt).toBeTruthy();
    expect((await signed())?.signature).toBeUndefined();
    await api.login("sec-mwale");
    expect((await signed())?.signature).toEqual(signature);
    await api.setAttendance(CDFC, [{ councillorId: "c04", status: "Absent" }]);
    expect((await signed())?.signedAt).toBeUndefined();
  });
});
