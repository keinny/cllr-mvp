import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../app/App";
import { AppProvider } from "../app/AppContext";
import { ToastProvider } from "../components/Toast";
import { MockApi } from "../services/mockApi";

function renderApp(path: string, api = new MockApi(localStorage)) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider api={api} initialUser={null}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

// The sample meetings have fixed dates, so fix "today" too: before the 17 December meeting.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T09:00:00+02:00") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("app", () => {
  it("shows the council name on the sign-in page and says the data is made up", async () => {
    renderApp("/login");
    expect(screen.getByRole("heading", { level: 1, name: "Mansa Municipal Council" })).toBeInTheDocument();
    expect(screen.getByText(/made-up samples, not records of Mansa Municipal Council/)).toBeInTheDocument();
  });

  it("sends signed-out users to the demo sign-in", async () => {
    renderApp("/resolutions");
    expect(await screen.findByText(/Demonstration sign-in/)).toBeInTheDocument();
  });

  it("signs in as a councillor and shows the next meeting, without the Town Clerk’s Desk", async () => {
    const user = userEvent.setup();
    renderApp("/");
    await user.click(await screen.findByRole("button", { name: /Cllr\. Yellow/ }));
    expect(await screen.findByRole("heading", { name: "Fourth Quarter Full Council Meeting" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Read the papers/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /new papers to read/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Clerk’s Desk|^Desk$/ })).not.toBeInTheDocument();
  });

  it("shows a councillor their committees and motions", async () => {
    const api = new MockApi(localStorage);
    await api.login("cllr-mulenga");
    render(
      <MemoryRouter initialEntries={["/profile"]}>
        <AppProvider api={api} initialUser={await api.me()}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AppProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole("heading", { name: "Cllr. Yellow" })).toBeInTheDocument();
    expect(screen.getByText("Human Resource Management Committee")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Motions I proposed" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Rehabilitation of Chisokone Market stalls/ }).length).toBeGreaterThan(0);
  });

  it("shows the desk to the Town Clerk", async () => {
    const user = userEvent.setup();
    renderApp("/");
    await user.click(await screen.findByRole("button", { name: /Mrs\. Blue/ }));
    expect(await screen.findByRole("link", { name: "Town Clerk’s Desk" })).toBeInTheDocument();
  });

  it("blocks the desk for councillors even by direct link", async () => {
    const api = new MockApi(localStorage);
    await api.login("cllr-mulenga");
    render(
      <MemoryRouter initialEntries={["/desk"]}>
        <AppProvider api={api} initialUser={await api.me()}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AppProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText("This area is not available for your role")).toBeInTheDocument();
  });

  async function renderAs(userId: string, path: string) {
    const api = new MockApi(localStorage);
    await api.login(userId);
    const view = render(
      <MemoryRouter initialEntries={[path]}>
        <AppProvider api={api} initialUser={await api.me()}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AppProvider>
      </MemoryRouter>,
    );
    return { api, unmount: view.unmount };
  }

  it("shows committee items with the resolution, proposer and seconder", async () => {
    await renderAs("cllr-mulenga", "/meetings/m-2026-11-hrm?tab=resolutions");
    expect(await screen.findByRole("tab", { name: /Items & Resolutions/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "1. Staff establishment" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cllr. Pink" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cllr. Yellow" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add item|Write resolution|Edit/ })).not.toBeInTheDocument();
  });

  it("lets the Secretary write an item with its resolution, proposer and seconder", async () => {
    const user = userEvent.setup();
    const desk = new MockApi(localStorage);
    await desk.login("sec-mwale");
    const present = ["c05", "c07"].map((councillorId) => ({ councillorId, status: "Present" as const }));
    await desk.setAttendance("m-2026-12-eng", present);
    const { api } = await renderAs("sec-mwale", "/meetings/m-2026-12-eng?tab=resolutions");
    await user.click(await screen.findByRole("button", { name: "Add item" }));
    const proposer = screen.getByLabelText("Proposed by");
    expect(within(proposer).queryByRole("option", { name: "Cllr. Yellow" })).not.toBeInTheDocument();
    expect(within(proposer).getAllByRole("option")).toHaveLength(3);
    await user.selectOptions(proposer, "Cllr. Black");
    await user.selectOptions(screen.getByLabelText("Seconded by"), "Cllr. Grey");
    await user.type(screen.getByLabelText("Item"), "Bridge repairs");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Write the wording.")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Wording"), "That the bridge be repaired.");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("heading", { name: "4. Bridge repairs" })).toBeInTheDocument();
    expect(await screen.findByText("That the bridge be repaired.")).toBeInTheDocument();
    const [saved] = await api.listResolutions({ meetingId: "m-2026-12-eng" });
    expect(saved).toMatchObject({ subject: "Bridge repairs", proposedBy: "c05", secondedBy: "c07", recordStatus: "Draft" });
    await expect(api.updateResolution(saved!.id, { proposedBy: "c04" })).rejects.toThrow("not a member");
  });

  it("lets a member read through first, and attend once ICT unlocks the meeting", async () => {
    vi.setSystemTime(new Date("2027-01-10T09:00:00+02:00"));
    const user = userEvent.setup();
    const { unmount } = await renderAs("cllr-mulenga", "/meetings/m-2027-01-cdf?tab=resolutions");
    expect(await screen.findByRole("link", { name: "Read through" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Attend meeting" })).toBeDisabled();
    expect(screen.getByText("Items and resolutions are locked")).toBeInTheDocument();
    unmount();

    vi.setSystemTime(new Date("2027-01-14T18:00:00+02:00"));
    const ict = await renderAs("admin-kalaba", "/meetings/m-2027-01-cdf");
    await user.click(await screen.findByRole("button", { name: "Unlock Attend meeting" }));
    expect(await screen.findByText("Attend meeting is unlocked")).toBeInTheDocument();
    ict.unmount();

    await renderAs("cllr-mulenga", "/meetings/m-2027-01-cdf");
    await user.click(await screen.findByRole("button", { name: "Attend meeting" }));
    await user.click(screen.getByRole("button", { name: "Sign and open the meeting" }));
    expect(screen.getByText("Tick the box to say you are present.")).toBeInTheDocument();
    expect(screen.getByText("Sign in the box.")).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: /am present at this meeting/ }));
    await user.click(screen.getByRole("button", { name: "Type my name instead" }));
    await user.type(screen.getByLabelText("Type your full name to sign"), "Cllr. Yellow");
    await user.click(screen.getByRole("button", { name: "Sign and open the meeting" }));
    expect(await screen.findByText(/You signed in as present on/)).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "1. 2027 CDF community project proposals" })).toBeInTheDocument();
  });

  it("does not let the Secretary unlock the meeting", async () => {
    await renderAs("sec-mwale", "/desk/meetings/m-2027-01-cdf");
    expect(await screen.findByText("Attend meeting is locked")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unlock Attend meeting" })).not.toBeInTheDocument();
  });

  it("lets ICT give equipment to a councillor, who sees it on their profile", async () => {
    const user = userEvent.setup();
    const { api } = await renderAs("admin-kalaba", "/settings?tab=equipment");
    await screen.findByText("With councillors (5)");
    await user.click(screen.getByRole("button", { name: "Add equipment" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.selectOptions(dialog.getByLabelText("Councillor"), "Cllr. Yellow");
    await user.selectOptions(dialog.getByLabelText("Type"), "Laptop");
    await user.type(dialog.getByLabelText("Make and model"), "Office laptop");
    await user.click(dialog.getByRole("button", { name: "Add equipment" }));
    expect(await screen.findByRole("button", { name: "Edit Office laptop, Cllr. Yellow" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Councillors" }));
    expect(await screen.findByText("Council equipment: Tablet, SIM card or modem, Laptop")).toBeInTheDocument();
    await api.login("cllr-mulenga");
    expect((await api.councillorProfile("c04")).equipment!.map((e) => e.name)).toContain("Office laptop");
  });

  it("shows the Secretary who attended, with ward, phone number and email", async () => {
    const { api } = await renderAs("sec-mwale", "/desk/meetings/m-2026-11-hrm?tab=register");
    const row = (await screen.findByText("Cllr. Yellow")).closest("tr")!;
    expect(within(row).getByText("Banana Ward")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "0900 000 004" })).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "yellow@example.com" })).toBeInTheDocument();
    expect(screen.queryByText("Cllr. Purple")).not.toBeInTheDocument(); // absent
    await api.login("cllr-mulenga");
    await expect(api.attendanceRegister("m-2026-11-hrm")).rejects.toThrow("role");
    expect(JSON.stringify(await api.councillors())).not.toContain("example.com");
  });

  it("filters the resolutions register", async () => {
    const api = new MockApi(localStorage);
    await api.login("cllr-mulenga");
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/resolutions"]}>
        <AppProvider api={api} initialUser={await api.me()}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AppProvider>
      </MemoryRouter>,
    );
    const table = within(await screen.findByRole("table"));
    expect(table.getByText("Solar street lights on main township roads")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Year")).getByRole("option", { name: "2027" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Status"), "Deferred");
    await waitFor(() => expect(screen.queryByText("Solar street lights on main township roads")).not.toBeInTheDocument());
    expect(screen.getAllByText("Filling of vacant engineering positions").length).toBeGreaterThan(0);
  });

  it("keeps papers for a coming meeting new until they are opened", async () => {
    vi.setSystemTime(new Date("2026-12-30T09:00:00+02:00")); // 20 days after they were uploaded
    await renderAs("cllr-mulenga", "/");
    expect(await screen.findByRole("heading", { name: /new papers? to read/ })).toBeInTheDocument();
    expect(screen.queryByText("No new papers to read.")).not.toBeInTheDocument();
  });
});
