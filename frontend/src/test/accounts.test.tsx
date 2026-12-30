import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../app/App";
import { AppProvider } from "../app/AppContext";
import { ToastProvider } from "../components/Toast";
import { ApiError, type AccountsApi, type CouncilApi } from "../services";
import { MockApi } from "../services/mockApi";
import type { Account, SessionUser } from "../types";

const ICT: Account = { id: "u-1", name: "Mr. White", role: "admin", title: "ICT Officer", councillorId: null, email: "ict@example.com", active: true, mustChangePassword: false };
const YELLOW: Account = { ...ICT, id: "u-2", name: "Cllr. Yellow", role: "councillor", title: "", councillorId: "c04", email: "yellow@example.com" };

/** The demo's records with real accounts on top, as the live version has. */
async function live(accounts: Partial<AccountsApi>): Promise<CouncilApi> {
  const api = new MockApi(localStorage);
  await api.login("admin-kalaba");
  return Object.assign(Object.create(api) as MockApi, {
    mode: "api",
    accounts: { list: async () => [ICT, YELLOW], ...accounts },
    signInOptions: async () => ({ method: "password", demoUsers: [] }),
  }) as unknown as CouncilApi;
}

function open(path: string, api: CouncilApi, user: SessionUser | null) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppProvider api={api} initialUser={user}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

describe("accounts", () => {
  it("signs in with email and password, then asks for a new password before anything else", async () => {
    const user = userEvent.setup();
    const signIn = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(401, "The email address or password is not correct."))
      .mockResolvedValue({ ...ICT, mustChangePassword: true });
    const changePassword = vi.fn().mockResolvedValue(ICT);
    open("/settings", await live({ signIn, changePassword }), null);

    await user.type(await screen.findByLabelText("Email address"), "ict@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("not correct");
    expect(screen.queryByText(/Demonstration sign-in/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Password"), "temporary");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Choose your own password" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Temporary password"), "temporary");
    await user.type(screen.getByLabelText("New password"), "a good long one");
    await user.type(screen.getByLabelText("New password again"), "a different one");
    await user.click(screen.getByRole("button", { name: "Save new password" }));
    expect(screen.getByRole("alert")).toHaveTextContent("not the same");
    await user.clear(screen.getByLabelText("New password again"));
    await user.type(screen.getByLabelText("New password again"), "a good long one");
    await user.click(screen.getByRole("button", { name: "Save new password" }));
    expect(await screen.findByRole("tab", { name: "Accounts", selected: true })).toBeInTheDocument();
    expect(changePassword).toHaveBeenCalledWith("temporary", "a good long one");
  });

  it("adds a councillor's account and shows the temporary password once", async () => {
    const user = userEvent.setup();
    const create = vi.fn().mockResolvedValue({ account: { ...YELLOW, name: "Cllr. Black" }, temporaryPassword: "abcd-efgh-jkmn-pqrs" });
    open("/settings", await live({ create }), ICT);
    await user.click(await screen.findByRole("button", { name: "Add account" }));
    const councillor = screen.getByLabelText("Councillor");
    await within(councillor).findByRole("option", { name: /Cllr\. Black/ });
    expect(within(councillor).queryByRole("option", { name: /Cllr\. Yellow/ })).not.toBeInTheDocument(); // has one already
    await user.selectOptions(councillor, "c05");
    await user.type(screen.getByLabelText("Email address"), "black@example.com");
    await user.click(screen.getAllByRole("button", { name: "Add account" }).at(-1)!);
    expect(await screen.findByText("abcd-efgh-jkmn-pqrs")).toBeInTheDocument();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ role: "councillor", councillorId: "c05", name: "Cllr. Black", email: "black@example.com" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText("abcd-efgh-jkmn-pqrs")).not.toBeInTheDocument();
  });

  it("switches an account off only after asking, and never your own", async () => {
    const user = userEvent.setup();
    const setActive = vi.fn().mockResolvedValue({ ...YELLOW, active: false });
    open("/settings", await live({ setActive }), ICT);
    await user.click(await screen.findByRole("button", { name: "Switch off Cllr. Yellow" }));
    expect(setActive).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Switch off" }));
    expect(setActive).toHaveBeenCalledWith("u-2", false);
    expect(screen.queryByRole("button", { name: "Switch off Mr. White" })).not.toBeInTheDocument();
  });

  it("is closed to everyone but the System Administrator", async () => {
    open("/settings", await live({}), { ...ICT, role: "secretary" });
    expect(await screen.findByText("This area is not available for your role")).toBeInTheDocument();
  });

  it("gives only ICT the Settings button, with the activity log and system details", async () => {
    const user = userEvent.setup();
    const activity = vi.fn().mockResolvedValue([{ id: 1, at: "2026-12-29T10:00:00Z", actorId: "u-2", actorName: "Cllr. Yellow", action: "Signed in", target: "" }]);
    open("/meetings", await live({ activity }), ICT);
    await user.click(screen.getAllByRole("link", { name: "Settings" })[0]!);
    await user.click(await screen.findByRole("tab", { name: "Activity" }));
    expect(await screen.findByText(/Signed in/)).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "System" }));
    expect(await screen.findByText("Upload limit")).toBeInTheDocument();
  });

  it.each(["secretary", "management", "councillor"] as const)("hides Settings from a %s", async (role) => {
    open("/meetings", await live({}), { ...ICT, role });
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
  });

  it("shows the sample people in the demo, which has no accounts", async () => {
    const demo = new MockApi(localStorage);
    await demo.login("admin-kalaba");
    open("/admin", demo, await demo.me()); // the old address still works
    expect(await screen.findByText("Mrs. Blue")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Activity" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add account" })).not.toBeInTheDocument();
  });

  it("lets ICT add a councillor and put them in the chair of a new committee", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    open("/settings", await live({}), ICT);
    await user.click(await screen.findByRole("tab", { name: "Councillors" }));
    await user.click(screen.getByRole("button", { name: "Add councillor" }));
    await user.type(screen.getByLabelText("Name"), "Cllr. White");
    await user.type(screen.getByLabelText("Ward"), "Fig Ward");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add councillor" }));
    expect(await screen.findByText(/Fig Ward/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add councillor" }));
    await user.type(screen.getByLabelText("Name"), "Cllr. Cream");
    await user.selectOptions(screen.getByLabelText("Elected"), "By proportional representation");
    await user.selectOptions(screen.getByLabelText("Category"), "Youth");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add councillor" }));
    const cream = (await screen.findByText("Cllr. Cream")).closest("li")!;
    expect(within(cream).getByText(/Proportional representation \(Youth\)/)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Committees" }));
    await screen.findByText("Audit Committee");
    await user.click(screen.getByRole("button", { name: "Add committee" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("Name"), "Roads Committee");
    await user.type(dialog.getByLabelText("Code"), "fin");
    await user.click(dialog.getByRole("button", { name: "Add committee" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent("already used");
    await user.clear(dialog.getByLabelText("Code"));
    await user.type(dialog.getByLabelText("Code"), "rds");
    await user.selectOptions(dialog.getByLabelText(/Cllr. Yellow/), "Chairperson");
    await user.selectOptions(dialog.getByLabelText(/Cllr. White/), "Chairperson"); // Cllr. Yellow steps down to member
    await user.click(dialog.getByRole("button", { name: "Add committee" }));
    expect(await screen.findByText("2 members · Chairperson: Cllr. White")).toBeInTheDocument();
  });

  it("opens the meetings of the committee in the address", async () => {
    open("/meetings?committee=Audit+Committee", await live({}), ICT);
    await waitFor(() => expect(screen.getByLabelText("Committee")).toHaveValue("Audit Committee"));
  });
});
