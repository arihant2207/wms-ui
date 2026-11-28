import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, ROLE_DEFAULT_ROUTE, useAuth } from "./auth/AuthContext";
import { AppShell } from "./components/AppShell";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { NotAllowedPage } from "./pages/NotAllowedPage";
import { OperationsPage } from "./pages/OperationsPage";
import { ShuttlePage } from "./pages/ShuttlePage";

function HomeRedirect() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="status-banner" role="status" aria-live="polite">
        Loading session...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={ROLE_DEFAULT_ROUTE[user.role]} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<HomeRedirect />} />

      <Route
        element={
          <ProtectedRoute>
            <AppShell />
          </ProtectedRoute>
        }
      >
        <Route
          path="/operations"
          element={
            <ProtectedRoute allowedRoles={["technician", "auditor", "admin"]}>
              <OperationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/shuttle"
          element={
            <ProtectedRoute allowedRoles={["technician", "auditor", "admin"]}>
              <ShuttlePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute allowedRoles={["auditor", "admin"]}>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route path="/unauthorized" element={<NotAllowedPage />} />
        <Route path="*" element={<HomeRedirect />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

