import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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

describe("app", () => {
  it("sends signed-out users to the demo sign-in", async () => {
    renderApp("/resolutions");
    expect(await screen.findByText("Demonstration sign-in")).toBeInTheDocument();
  });

  it("signs in as a councillor and shows the next meeting, without the Secretary Desk", async () => {
    const user = userEvent.setup();
    renderApp("/");
    await user.click(await screen.findByRole("button", { name: /Cllr\. Grace Mulenga/ }));
    expect(await screen.findByRole("heading", { name: "Fourth Quarter Full Council Meeting" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Read the papers/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /new papers to read/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Secretary Desk|^Desk$/ })).not.toBeInTheDocument();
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
    expect(await screen.findByRole("heading", { name: "Cllr. Grace Mulenga" })).toBeInTheDocument();
    expect(screen.getByText("Finance and General Purposes Committee")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Motions I proposed" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Rehabilitation of Chisokone Market stalls/ }).length).toBeGreaterThan(0);
  });

  it("shows the Secretary Desk to the Council Secretary", async () => {
    const user = userEvent.setup();
    renderApp("/");
    await user.click(await screen.findByRole("button", { name: /Mrs\. Chileshe Mwale/ }));
    expect(await screen.findByRole("link", { name: "Secretary Desk" })).toBeInTheDocument();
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
    await screen.findByText("Solar street lights on main township roads");
    await user.selectOptions(screen.getByLabelText("Status"), "Deferred");
    await waitFor(() => expect(screen.queryByText("Solar street lights on main township roads")).not.toBeInTheDocument());
    expect(screen.getByText("Filling of vacant engineering positions")).toBeInTheDocument();
  });
});
