import { useMemo } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { AdminAuthProvider, useAdminAuth } from "./auth/AdminAuthProvider";
import LoginScreen from "./auth/LoginScreen";
import { useNewBookingAlerts } from "./components/useNewBookingAlerts";
import { DemoRepository } from "./data/demoRepo";
import { FirestoreRepository } from "./data/firestoreRepo";
import { isDemoMode } from "./data/mode";
import { RepositoryContext, useBookings, useRepository, type AdminRepository } from "./data/repository";
import { db } from "../utils/firebase";
import AccountingPage from "./pages/AccountingPage";
import BookingsPage from "./pages/BookingsPage";
import ClientsPage from "./pages/ClientsPage";
import "./AdminApp.scss";

const Shell = () => {
  const { state, signOutUser } = useAdminAuth();
  const repo = useRepository();
  const { rows: bookings, loading } = useBookings();
  const { pending, permission, requestPermission } = useNewBookingAlerts(bookings, loading);

  if (state.status !== "ok") return <LoginScreen />;

  return (
    <div className="admin">
      <header className="admin-header">
        <div className="admin-header__brand">
          <a href="/" className="admin-logo" title="Strona główna">
            Good Math
          </a>
          <span className="admin-header__sub">Panel</span>
          {state.demo && (
            <button
              className="demo-badge"
              title="Dane przykładowe. Kliknij, aby przywrócić stan początkowy."
              onClick={() => repo.kind === "demo" && (repo as DemoRepository).reset()}
            >
              DEMO
            </button>
          )}
        </div>

        <nav className="admin-tabs" aria-label="Sekcje panelu">
          <NavLink to="/admin/zgloszenia">
            Zgłoszenia {pending > 0 && <span className="badge">{pending}</span>}
          </NavLink>
          <NavLink to="/admin/klienci">Klienci</NavLink>
          <NavLink to="/admin/rozliczenia">Rozliczenia</NavLink>
        </nav>

        <div className="admin-header__user">
          {permission === "default" && (
            <button className="admin-btn admin-btn--small" onClick={requestPermission} title="Powiadomienie w przeglądarce o każdym nowym zgłoszeniu">
              🔔 Włącz powiadomienia
            </button>
          )}
          <span className="admin-header__name" title={state.email}>
            {state.photo && <img src={state.photo} alt="" />}
            {state.name || state.email}
          </span>
          {!state.demo && (
            <button className="admin-btn admin-btn--small" onClick={signOutUser}>
              Wyloguj
            </button>
          )}
        </div>
      </header>

      <main className="admin-main">
        <Routes>
          <Route index element={<Navigate to="zgloszenia" replace />} />
          <Route path="zgloszenia" element={<BookingsPage />} />
          <Route path="klienci" element={<ClientsPage />} />
          <Route path="rozliczenia" element={<AccountingPage />} />
          <Route path="*" element={<Navigate to="zgloszenia" replace />} />
        </Routes>
      </main>
    </div>
  );
};

const AdminApp = () => {
  const repo = useMemo<AdminRepository>(() => (isDemoMode() ? new DemoRepository() : new FirestoreRepository(db)), []);
  return (
    <RepositoryContext.Provider value={repo}>
      <AdminAuthProvider>
        <Shell />
      </AdminAuthProvider>
    </RepositoryContext.Provider>
  );
};

export default AdminApp;
