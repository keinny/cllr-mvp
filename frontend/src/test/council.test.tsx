import { beforeEach, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "../app/App";
import { AppProvider } from "../app/AppContext";
import { ToastProvider } from "../components/Toast";
import { MockApi } from "../services/mockApi";

beforeEach(() => localStorage.clear());

it("lets ICT choose the kind of council, and the titles follow everywhere", async () => {
  const user = userEvent.setup();
  const api = new MockApi(localStorage);
  await api.login("admin-kalaba");
  render(
    <MemoryRouter initialEntries={["/settings?tab=council"]}>
      <AppProvider api={api} initialUser={await api.me()} initialCouncil={await api.council()}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AppProvider>
    </MemoryRouter>,
  );
  expect(screen.getByRole("link", { name: "Town Clerk’s Desk" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: /Municipal council/ })).toBeChecked();
  await user.click(screen.getByRole("radio", { name: /Town council/ }));
  await user.click(screen.getByRole("button", { name: "Save" }));
  expect(await screen.findByRole("link", { name: "Council Secretary’s Desk" })).toBeInTheDocument();
  expect(screen.getAllByText("Mansa Town Council").length).toBeGreaterThan(0);
  expect(await new MockApi(localStorage).council()).toEqual({ name: "Mansa Town Council", type: "Town" });

  await user.click(screen.getByRole("tab", { name: "Accounts" }));
  await screen.findByText("Mrs. Blue");
  expect(screen.queryByText("Town Clerk")).not.toBeInTheDocument();
  expect(screen.getAllByText("Council Secretary")).toHaveLength(2); // her job title and her role
});

it("is for ICT only", async () => {
  const api = new MockApi(localStorage);
  await api.login("sec-mwale");
  await expect(api.setCouncilType("City")).rejects.toThrow("does not allow");
});
