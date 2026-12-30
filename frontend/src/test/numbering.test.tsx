import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../app/App";
import { AppProvider } from "../app/AppContext";
import { ToastProvider } from "../components/Toast";
import { numberingProblem } from "../lib/numbering";
import { MockApi } from "../services/mockApi";
import type { MeetingInput, NumberingRule } from "../types";

const AUDIT = "m-2026-11-aud";
const RULE: NumberingRule = { recordType: "Meeting", series: "", pattern: "[council]/[code]/[number]/[year]", width: 2, reset: "Yearly", resetMonth: 1, approvedBy: "" };
const meeting = (committee = "Audit Committee", date = "2027-02-11", status: MeetingInput["status"] = "Draft"): MeetingInput => ({
  title: "M", type: "Committee Meeting", committee, date, startTime: "09:30", venue: "Room", status, description: "", notice: "", chair: "",
});

async function signedIn(person = "admin-kalaba") {
  const api = new MockApi(localStorage);
  await api.login(person);
  return api;
}

async function open(path: string, person?: string) {
  const api = await signedIn(person);
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider api={api} initialUser={await api.me()}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AppProvider>
    </MemoryRouter>,
  );
  return api;
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-29T09:00:00+02:00") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the demo numbers records as the server does", () => {
  it("counts for each committee, and never gives a voided number again", async () => {
    const api = await signedIn();
    const first = await api.createMeeting(meeting());
    expect(first).toMatchObject({ reference: "MMC/AUD/01/2027", chair: "Cllr. Silver" });
    expect((await api.updateMeeting(first.id, { committee: "Health Services Committee" })).reference).toBe("MMC/HLT/01/2027");
    expect((await api.createMeeting(meeting())).reference).toBe("MMC/AUD/02/2027");
    expect((await api.numbering()).issued.filter((n) => n.voidedAt).map((n) => n.reference)).toEqual(["MMC/AUD/01/2027"]);
    const published = await api.createMeeting(meeting("Audit Committee", "2027-03-01", "Published"));
    await expect(api.updateMeeting(published.id, { committee: "Health Services Committee" })).rejects.toThrow("already on record");
    expect((await api.updateMeeting(published.id, { date: "2028-01-10" })).reference).toBe("MMC/AUD/03/2027");
  });

  it("follows a pattern with a year from September, and carries on from a paper register", async () => {
    const api = await signedIn();
    await expect(api.setNumberingRule({ ...RULE, resetMonth: 9, reason: "Test" })).rejects.toThrow("[years]");
    await api.setNumberingRule({ ...RULE, pattern: "[code]/[number]/[years]", resetMonth: 9, reason: "Civic year" });
    await api.setNextNumber({ recordType: "Meeting", series: "AUD", date: "2027-09-01", number: 5, reason: "On paper" });
    const made = [];
    for (const day of ["2027-08-31", "2027-09-01", "2028-08-01"]) made.push((await api.createMeeting(meeting("Audit Committee", day))).reference);
    expect(made).toEqual(["AUD/04/2026-2027", "AUD/05/2027-2028", "AUD/06/2027-2028"]);
    await expect(api.setNextNumber({ recordType: "Meeting", series: "AUD", date: "2027-09-01", number: 6, reason: "Test" })).rejects.toThrow("already been given");
  });

  it("numbers resolutions with their meeting, or in one run across meetings", async () => {
    const api = await signedIn();
    const res = { meetingId: AUDIT, agendaItemId: null, subject: "S", wording: "W", department: "Finance" as const, targetDate: null, recordStatus: "Draft" as const, proposedBy: null, secondedBy: null };
    expect((await api.createResolution(res)).reference).toBe("AUD/03/2026/02");
    await api.setNumberingRule({ ...RULE, recordType: "Resolution", pattern: "[code]/[number]/[month]/[yy]", resetMonth: 9, reason: "Test" });
    expect((await api.createResolution(res)).reference).toBe("AUD/03/11/26");
  });

  it("refuses patterns that could repeat", () => {
    const wrong = [{ pattern: "[code]/[year]" }, { pattern: "[number]/[year]" }, { pattern: "[code]/[number]" }, { pattern: "[code]/[number]/[year]/[x]" }, { pattern: "[code]/[number]/[year]<" }, { reset: "Meeting" as const }];
    for (const change of wrong) expect(numberingProblem({ ...RULE, ...change }), JSON.stringify(change)).toBeTruthy();
    expect(numberingProblem(RULE)).toBeNull();
  });

  it("is for ICT only", async () => {
    const api = await signedIn("sec-mwale");
    await expect(api.numbering()).rejects.toThrow("does not allow");
    await expect(api.setCouncilCode("ABC", "Test")).rejects.toThrow("does not allow");
  });
});

describe("numbering in Settings", () => {
  it("lets ICT give one committee its own pattern, with an example and a reason", async () => {
    const user = userEvent.setup();
    const api = await open("/settings?tab=numbering");
    expect(await screen.findByText("This is an example")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Pattern: Audit Committee" }));
    const dialog = within(await screen.findByRole("dialog"));
    const pattern = dialog.getByLabelText("Pattern");
    await user.clear(pattern);
    await user.type(pattern, "AUDIT-");
    expect(dialog.getByText("The pattern needs [number] once.")).toBeInTheDocument();
    await user.click(dialog.getByRole("button", { name: "+ Number" }));
    await user.selectOptions(dialog.getByLabelText("Numbers start again"), "Never");
    await user.selectOptions(dialog.getByLabelText("Digits in the number"), "001");
    expect(dialog.getByText("AUDIT-001")).toBeInTheDocument();
    await user.type(dialog.getByLabelText("Reason for the change"), "The committee's own register");
    await user.click(dialog.getByRole("button", { name: "Save pattern" }));
    expect(await screen.findByText("AUDIT-004")).toBeInTheDocument(); // after the three meetings already held
    expect(screen.getByText(/Mr. White. Reason: The committee's own register/)).toBeInTheDocument();
    expect((await api.createMeeting(meeting())).reference).toBe("AUDIT-004");
  });

  it("shows the clerk the number before the minutes are sent", async () => {
    const user = userEvent.setup();
    const api = await open(`/clerk/meetings/${AUDIT}`, "clerk-olive");
    expect(await screen.findByText("Will be numbered MMC/AUD/MIN/03/2026 when sent to members")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Closing"), "Closed.");
    await user.click(screen.getByRole("button", { name: "Send to members" }));
    expect(await screen.findByText("MMC/AUD/MIN/03/2026")).toBeInTheDocument();
    expect((await api.getMeeting(AUDIT)).minutes?.reference).toBe("MMC/AUD/MIN/03/2026");
  });
});

describe("committee setup", () => {
  it("adds people without a vote and keeps who sat on the committee before", async () => {
    const user = userEvent.setup();
    const api = await open("/settings?tab=committees");
    await user.click(await screen.findByRole("button", { name: "Edit Audit Committee" }));
    const dialog = within(await screen.findByRole("dialog"));
    await user.selectOptions(dialog.getByLabelText(/Cllr. Yellow/), "Chairperson");
    await user.type(dialog.getByLabelText("Quorum"), "3");
    await user.click(dialog.getByRole("button", { name: "Add person" }));
    await user.type(dialog.getByLabelText("Name of person 1"), "Mr. Amber");
    await user.type(dialog.getByLabelText("Position of person 1"), "Community representative");
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText(/Chairperson: Cllr. Yellow · 1 without a vote/)).toBeInTheDocument();

    const chair = (members: { councillorId: string; role: string }[] | null) => members!.find((m) => m.role === "Chairperson")!.councillorId;
    expect(chair((await api.getMeeting(AUDIT)).members)).toBe("c09");
    const next = await api.createMeeting(meeting());
    expect(chair((await api.getMeeting(next.id)).members)).toBe("c04");

    await user.click(screen.getByRole("button", { name: "Members over time: Audit Committee" }));
    expect(await screen.findByText("From 01 September 2026 until 29 December 2026")).toBeInTheDocument();
  });

  it("gives an inactive committee no new meetings", async () => {
    const api = await signedIn();
    const audit = (await api.committees()).find((c) => c.code === "AUD")!;
    const { code, ...fields } = audit;
    await api.updateCommittee(code, { ...fields, active: false, members: (await api.getMeeting(AUDIT)).members! });
    await expect(api.createMeeting(meeting())).rejects.toThrow("no longer active");
  });
});
