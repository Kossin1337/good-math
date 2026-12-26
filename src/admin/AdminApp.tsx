import { useEffect, useMemo, useRef } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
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
import DashboardPage from "./pages/DashboardPage";
import StatsPage from "./pages/StatsPage";
import "./AdminApp.scss";

const Shell = () => {
  const { state, signOutUser } = useAdminAuth();
  const repo = useRepository();
  const { rows: bookings, loading } = useBookings();
  const { pending, permission, requestPermission } = useNewBookingAlerts(bookings, loading);

  // on phones the tabs scroll sideways: keep the current one in view
  const tabs = useRef<HTMLElement>(null);
  const { pathname } = useLocation();
  useEffect(() => {
    const nav = tabs.current;
    const active = nav?.querySelector<HTMLElement>(".active");
    if (!nav || !active) return;
    const offset = active.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollLeft += offset - (nav.clientWidth - active.offsetWidth) / 2;
  }, [pathname, state.status, pending]); // the pending badge changes the width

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
              onClick={() => repo instanceof DemoRepository && repo.reset()}
            >
              DEMO
            </button>
          )}
        </div>

        <nav ref={tabs} className="admin-tabs" aria-label="Sekcje panelu">
          <NavLink to="/admin/pulpit">Pulpit</NavLink>
          <NavLink to="/admin/zgloszenia">
            Zgłoszenia {pending > 0 && <span className="badge">{pending}</span>}
          </NavLink>
          <NavLink to="/admin/klienci">Klienci</NavLink>
          <NavLink to="/admin/rozliczenia">Rozliczenia</NavLink>
          <NavLink to="/admin/statystyki">Statystyki</NavLink>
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
          <Route index element={<Navigate to="pulpit" replace />} />
          <Route path="pulpit" element={<DashboardPage />} />
          <Route path="zgloszenia" element={<BookingsPage />} />
          <Route path="klienci" element={<ClientsPage />} />
          <Route path="rozliczenia" element={<AccountingPage />} />
          <Route path="statystyki/:view?" element={<StatsPage />} />
          <Route path="*" element={<Navigate to="/admin/pulpit" replace />} />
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
