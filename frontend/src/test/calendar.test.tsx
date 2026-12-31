import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../app/App";
import { AppProvider } from "../app/AppContext";
import { ToastProvider } from "../components/Toast";
import { addMonths, calendarEntries, entriesBetween, monthGrid, shortNotice } from "../lib/calendar";
import { MockApi } from "../services/mockApi";
import type { CalendarEventInput, MeetingInput } from "../types";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-31T08:00:00+02:00"));
});
afterEach(() => vi.useRealTimers());

const CDFC = "m-2027-01-cdf";
const EVENT: CalendarEventInput = { title: "Ward visit", kind: "Council event", startDate: "2027-02-03", endDate: null, startTime: null, endTime: null, venue: "", description: "" };
const MEETING: MeetingInput = {
  title: "First Quarter Council Meeting", type: "Full Council Meeting", committee: null, date: "2027-03-18", startTime: "09:00",
  venue: "Council Chamber", status: "Draft", description: "", notice: "", chair: "",
};

async function signedIn(userId: string) {
  const api = new MockApi(localStorage);
  await api.login(userId);
  return api;
}

async function open(userId: string, path: string) {
  const api = await signedIn(userId);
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

describe("the days of a month", () => {
  it("shows whole weeks from Monday", () => {
    const january = monthGrid("2027-01"); // starts on a Friday
    expect([january[0], january.at(-1), january.length]).toEqual(["2026-12-28", "2027-01-31", 35]);
    expect(monthGrid("2027-02")).toHaveLength(28); // starts on a Monday
    expect([addMonths("2026-12", 1), addMonths("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });

  it("puts an event on each of its days", () => {
    const entries = calendarEntries([], [{ ...EVENT, id: "e", endDate: "2027-02-05" }]);
    const on = (day: string) => entriesBetween(entries, day, day).length;
    expect(["2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05", "2027-02-06"].map(on)).toEqual([0, 1, 1, 1, 0]);
  });
});

describe("14 days' notice of a Council meeting", () => {
  it.each([
    ["Full Council Meeting", "2027-01-13", 13],
    ["Special Council Meeting", "2026-12-31", 0],
    ["Full Council Meeting", "2027-01-14", null], // exactly 14 days
    ["Full Council Meeting", "2026-12-30", null], // already held
    ["Committee Meeting", "2027-01-05", null], // the Act sets no period
  ] as const)("%s on %s", (type, date, days) => expect(shortNotice(type, date)).toBe(days));

  it("warns in the form, goes away for a later date or a committee, and does not stop saving", async () => {
    const user = userEvent.setup();
    await open("clerk-olive", "/calendar?month=2027-01&day=2027-01-05");
    await user.click(await screen.findByRole("button", { name: "Set up meeting" }));
    const dialog = within(await screen.findByRole("dialog"));
    const warning = () => dialog.queryByText("Less than 14 days’ notice");
    expect(warning()).toBeInTheDocument();
    await user.selectOptions(dialog.getByLabelText("Type of meeting"), "Committee Meeting");
    expect(warning()).toBeNull();
    await user.selectOptions(dialog.getByLabelText("Type of meeting"), "Special Council Meeting");
    expect(dialog.getByText(/This meeting is 5 days away/)).toBeInTheDocument();
    await user.type(dialog.getByLabelText("Meeting title"), "Urgent matter");
    await user.click(dialog.getByRole("button", { name: "Set up meeting" }));
    expect(await screen.findByRole("link", { name: /Urgent matter/ })).toBeInTheDocument();
  });
});

describe("the demo follows the server's rules for the calendar", () => {
  it("lets a clerk set up and publish any meeting, and nothing more about its status", async () => {
    const api = await signedIn("clerk-olive");
    const made = await api.createMeeting(MEETING);
    expect((await api.updateMeeting(made.id, { date: "2027-03-25", status: "Published" })).status).toBe("Published");
    await expect(api.updateMeeting(made.id, { status: "Draft" })).rejects.toThrow(/does not allow/);
    await expect(api.updateMeeting("m-2026-11-hrm", { date: "2026-11-01" })).rejects.toThrow(/confirmed/);
  });

  it.each(["cllr-mulenga", "sec-mwale", "mgmt-siame"])("keeps %s from setting up meetings and events", async (user) => {
    const api = await signedIn(user);
    const [first] = await api.events();
    await expect(api.createMeeting(MEETING)).rejects.toMatchObject({ status: 403 });
    await expect(api.updateMeeting(CDFC, { date: "2027-01-20" })).rejects.toMatchObject({ status: 403 });
    await expect(api.addEvent(EVENT)).rejects.toMatchObject({ status: 403 });
    await expect(api.updateEvent(first!.id, EVENT)).rejects.toMatchObject({ status: 403 });
    await expect(api.removeEvent(first!.id)).rejects.toMatchObject({ status: 403 });
  });

  it("refuses an event that makes no sense", async () => {
    const api = await signedIn("clerk-olive");
    for (const change of [{ title: " " }, { endDate: "2027-02-01" }, { endTime: "10:00" }, { startTime: "10:00", endTime: "09:00" }]) {
      await expect(api.addEvent({ ...EVENT, ...change })).rejects.toMatchObject({ status: 422 });
    }
  });
});

describe("the calendar page", () => {
  it("lets a clerk set up a meeting on the chosen day and warns about others that day", async () => {
    const user = userEvent.setup();
    await open("clerk-olive", "/calendar?month=2027-01");
    await user.click(await screen.findByRole("button", { name: /^Thursday, 14 January 2027/ }));
    await user.click(screen.getByRole("button", { name: "Set up meeting" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByLabelText("Date")).toHaveValue("2027-01-14");
    expect(dialog.getByText("Also on this day")).toBeInTheDocument();
    await user.type(dialog.getByLabelText("Meeting title"), "Budget meeting");
    await user.click(dialog.getByRole("button", { name: "Set up meeting" }));
    expect(await screen.findByRole("link", { name: /Budget meeting/ })).toBeInTheDocument();
  });

  it("lets ICT add, change and remove an event", async () => {
    const user = userEvent.setup();
    const api = await open("admin-kalaba", "/calendar?month=2027-02&day=2027-02-03");
    await user.click(await screen.findByRole("button", { name: "Add event" }));
    let dialog = within(await screen.findByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Add event" }));
    expect(dialog.getByText("Enter what the event is.")).toBeInTheDocument();
    await user.type(dialog.getByLabelText("Event"), "Ward visit");
    await user.click(dialog.getByRole("button", { name: "Add event" }));
    await user.click(await screen.findByRole("button", { name: "Edit Ward visit" }));
    dialog = within(await screen.findByRole("dialog"));
    await user.type(dialog.getByLabelText("Venue"), "Banana Ward");
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Banana Ward")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove Ward visit" }));
    await user.click(await screen.findByRole("button", { name: "Remove event" }));
    expect(await screen.findByText("Nothing on this day")).toBeInTheDocument();
    expect((await api.events()).some((e) => e.title === "Ward visit")).toBe(false);
  });

  it("only shows the dates to a councillor", async () => {
    await open("cllr-mulenga", "/calendar?month=2027-01");
    expect(await screen.findByText("Tablet training for councillors")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Set up meeting" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^(Add|Edit|Remove) / })).toBeNull();
  });

  it("leaves the notice, but not the date, to the Town Clerk", async () => {
    const user = userEvent.setup();
    const api = await open("sec-mwale", `/desk/meetings/${CDFC}`);
    await user.click(await screen.findByRole("button", { name: "Edit details" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.queryByLabelText("Date")).toBeNull();
    await user.type(dialog.getByLabelText("Notice wording"), " Bring your tablet.");
    await user.click(dialog.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Meeting details saved.")).toBeInTheDocument();
    expect((await api.getMeeting(CDFC)).meeting).toMatchObject({ status: "Published", notice: expect.stringContaining("Bring your tablet.") });
  });
});
