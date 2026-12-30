import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "./styles/index.css";
import { App } from "./app/App";
import { AppProvider } from "./app/AppContext";
import { ToastProvider } from "./components/Toast";
import { createApi } from "./services";

const root = createRoot(document.getElementById("root")!);

root.render(
  <div className="flex min-h-dvh items-center justify-center text-muted" role="status">
    Loading CouncilConnect…
  </div>,
);

async function start() {
  const api = await createApi();
  const [user, council] = await Promise.all([api.me().catch(() => null), api.council().catch(() => undefined)]);
  root.render(
    <StrictMode>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "") || "/"}>
        <AppProvider api={api} initialUser={user} initialCouncil={council}>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AppProvider>
      </BrowserRouter>
    </StrictMode>,
  );
}

void start();
