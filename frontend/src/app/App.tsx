import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { useApp } from "./AppContext";
import { AppShell } from "../layouts/AppShell";
import { AccountsPage } from "../pages/AccountsPage";
import { AdminPage } from "../pages/AdminPage";
import { BudgetsPage } from "../pages/BudgetsPage";
import { DeskHomePage } from "../pages/desk/DeskHomePage";
import { DeskMeetingPage } from "../pages/desk/DeskMeetingPage";
import { UploadPage } from "../pages/desk/UploadPage";
import { HomePage } from "../pages/HomePage";
import { ChangePasswordPage } from "../pages/ChangePasswordPage";
import { LoginPage } from "../pages/LoginPage";
import { MeetingDetailPage } from "../pages/MeetingDetailPage";
import { MeetingPackPage } from "../pages/MeetingPackPage";
import { MeetingsPage } from "../pages/MeetingsPage";
import { AgendaItemPage, DocumentPage, NotFoundPage, SearchPage } from "../pages/RecordPages";
import { ProfilePage } from "../pages/ProfilePage";
import { ResolutionDetailPage, ResolutionsPage } from "../pages/ResolutionsPages";
import { EmptyState, ButtonLink } from "../components/ui";
import type { Role } from "../types";

/** Sends signed-out users to the sign-in page, then back to where they were going. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useApp();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  // The server refuses everything else until a temporary password has been replaced.
  if (user.mustChangePassword) return <ChangePasswordPage />;
  return <>{children}</>;
}

/** UI-level role gate. The API enforces the same rule; this only avoids showing dead ends. */
function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { can } = useApp();
  if (!can(...roles)) {
    return (
      <EmptyState title="This area is not available for your role" action={<ButtonLink to="/" variant="primary">Back to Home</ButtonLink>}>
        It is used by the Council Secretary and System Administrator.
      </EmptyState>
    );
  }
  return <>{children}</>;
}

const EDITORS: Role[] = ["secretary", "admin"];

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/meetings/:meetingId/pack"
        element={
          <RequireAuth>
            <MeetingPackPage />
          </RequireAuth>
        }
      />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<HomePage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="meetings/:meetingId" element={<MeetingDetailPage />} />
        <Route path="meetings/:meetingId/agenda/:itemId" element={<AgendaItemPage />} />
        <Route path="documents/:documentId" element={<DocumentPage />} />
        <Route path="resolutions" element={<ResolutionsPage />} />
        <Route path="resolutions/:resolutionId" element={<ResolutionDetailPage />} />
        <Route path="password" element={<ChangePasswordPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="councillors/:councillorId" element={<ProfilePage />} />
        <Route path="budgets" element={<BudgetsPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route
          path="desk"
          element={
            <RequireRole roles={EDITORS}>
              <DeskHomePage />
            </RequireRole>
          }
        />
        <Route
          path="desk/meetings/:meetingId"
          element={
            <RequireRole roles={EDITORS}>
              <DeskMeetingPage />
            </RequireRole>
          }
        />
        <Route
          path="desk/upload"
          element={
            <RequireRole roles={EDITORS}>
              <UploadPage />
            </RequireRole>
          }
        />
        <Route
          path="admin"
          element={
            <RequireRole roles={["admin"]}>
              <AdminPage />
            </RequireRole>
          }
        />
        <Route
          path="admin/accounts"
          element={
            <RequireRole roles={["admin"]}>
              <AccountsPage />
            </RequireRole>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
