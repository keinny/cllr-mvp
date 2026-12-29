import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../app/App";
import { AppProvider } from "../app/AppContext";
import { ToastProvider } from "../components/Toast";
import { MockApi } from "../services/mockApi";
import type { MinutesText } from "../types";

const AUDIT = "m-2026-11-aud";
const TEXT: MinutesText = {
  openedAt: "09:00",
  closedAt: "10:00",
  inAttendance: "",
  opening: "Opened.",
  mattersArising: "",
  itemNotes: {},
  otherBusiness: "",
  closing: "",
};

async function open(path: string, person = "clerk-olive") {
  const api = new MockApi(localStorage);
  await api.login(person);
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

describe("committee clerk pages", () => {
  it("writes minutes with a recommendation, sends them and confirms them", async () => {
    const user = userEvent.setup();
    const api = await open("/clerk");
    await user.click(await screen.findByRole("link", { name: /Write minutes: .*Audit/ }));
    await user.type(await screen.findByLabelText("Opening and declarations of interest"), "The Chairperson opened the meeting.");
    await user.click(screen.getByRole("button", { name: /Write recommendation or resolution for item 1/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("radio", { name: /Recommendation to Council/ })).toBeChecked();
    await user.type(within(dialog).getByLabelText("Wording"), "That Council adopts the audit plan.");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("That Council adopts the audit plan.")).toBeInTheDocument();
    // What was typed before is still there, and is saved together with the next step.
    expect(screen.getByLabelText("Opening and declarations of interest")).toHaveValue("The Chairperson opened the meeting.");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Minutes saved.");
    await user.click(screen.getByRole("button", { name: "Send to members" }));
    await user.click(await screen.findByRole("button", { name: "Confirm minutes" }));
    await user.click(await screen.findByRole("button", { name: "Confirm and lock" }));
    expect(await screen.findByText(/Confirmed as a true record on 29 December 2026/)).toBeInTheDocument();
    const { resolutions, minutes } = await api.getMeeting(AUDIT);
    expect(minutes?.opening).toBe("The Chairperson opened the meeting.");
    expect(resolutions.find((r) => r.wording.includes("audit plan"))).toMatchObject({ kind: "Recommendation", recordStatus: "Recorded" });
  });

  it("saves what was typed when the clerk leaves the page", async () => {
    const user = userEvent.setup();
    const api = await open(`/clerk/meetings/${AUDIT}`);
    await user.type(await screen.findByLabelText("Closing"), "Closed.");
    await user.click(screen.getAllByRole("link", { name: "Resolutions" })[0]!);
    await waitFor(async () => expect((await api.getMeeting(AUDIT)).minutes?.closing).toBe("Closed."));
  });

  it("records what Council decided on a recommendation", async () => {
    const user = userEvent.setup();
    const api = await open("/clerk");
    const [button] = await screen.findAllByRole("button", { name: /Record Council's decision/ });
    await user.click(button!);
    const dialog = await screen.findByRole("dialog");
    await user.selectOptions(within(dialog).getByLabelText("Decision"), "Adopted");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await screen.findByText("Council’s decision is recorded.");
    expect((await api.listResolutions()).some((r) => r.councilDecision === "Adopted" && r.councilMeetingId === "m-2026-12-fc")).toBe(true);
  });

  it("keeps the page to those who write minutes, and shows sent minutes to councillors", async () => {
    await open("/clerk", "cllr-mulenga");
    expect(await screen.findByText(/used by the Committee Clerk/)).toBeInTheDocument();
  });

  it("lets a councillor read the minutes that were sent", async () => {
    await open("/meetings/m-2026-12-fgp/minutes", "cllr-mulenga");
    expect(await screen.findByText(/DRAFT: not yet confirmed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Print or save as PDF/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Committee Clerk page/ })).not.toBeInTheDocument();
  });

  it("offers the clerk only committee meetings and minutes when uploading", async () => {
    await open(`/clerk/upload`);
    const options = within(await screen.findByLabelText("Meeting")).getAllByRole("option");
    expect(options.some((o) => /Audit/.test(o.textContent ?? ""))).toBe(true);
    expect(options.some((o) => /Full Council/.test(o.textContent ?? ""))).toBe(false);
  });
});

describe("the demo follows the server's rules for a clerk", () => {
  it("refuses work outside committee meetings", async () => {
    const api = new MockApi(localStorage);
    await api.login("clerk-olive");
    await expect(api.updateMeeting(AUDIT, { title: "X" })).rejects.toThrow(/does not allow/);
    await expect(api.setAttendance("m-2026-12-fc", [])).rejects.toThrow();
    await expect(api.updateDocument("d-hrm-agenda", { status: "Draft" })).rejects.toThrow();
    await expect(api.updateResolution("r-2026-10-01", { status: "Completed" })).rejects.toThrow();
    await expect(api.getMeeting("m-2026-12-mgmt")).rejects.toThrow("Not found.");
  });

  it("keeps drafts from councillors, stops overwriting, and closes confirmed minutes", async () => {
    const api = new MockApi(localStorage);
    await api.login("clerk-olive");
    await api.saveMinutes(AUDIT, { ...TEXT, version: 0 });
    await expect(api.saveMinutes(AUDIT, { ...TEXT, version: 0 })).rejects.toThrow(/Someone else/);
    await expect(api.saveMinutes("m-2026-11-hrm", { ...TEXT, version: 1 })).rejects.toThrow(/confirmed and signed/);
    await expect(api.updateResolution("r-2026-11-cds-01", { councilDecision: "Adopted" })).rejects.toThrow(/Choose the Council meeting/);
    await api.login("cllr-mulenga");
    expect((await api.getMeeting(AUDIT)).minutes).toBeNull();
    await expect(api.listMinutes()).rejects.toThrow();
  });
});
