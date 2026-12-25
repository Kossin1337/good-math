import { useAdminAuth } from "./AdminAuthProvider";

const LoginScreen = () => {
  const { state, signIn, signOutUser } = useAdminAuth();

  return (
    <div className="admin-login">
      <div className="admin-login__card">
        <h1 className="admin-logo">Good Math</h1>
        <p className="admin-login__sub">Panel właściciela</p>

        {state.status === "loading" && <p className="admin-muted">Sprawdzam logowanie…</p>}

        {state.status === "signed-out" && (
          <>
            <button className="admin-btn admin-btn--primary" onClick={signIn}>
              Zaloguj przez Google
            </button>
            {state.error && <p className="admin-error">{state.error}</p>}
          </>
        )}

        {state.status === "forbidden" && (
          <>
            <p className="admin-error">
              Konto <b>{state.email}</b> nie ma dostępu do panelu.
            </p>
            <button className="admin-btn" onClick={signOutUser}>
              Wyloguj
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default LoginScreen;
