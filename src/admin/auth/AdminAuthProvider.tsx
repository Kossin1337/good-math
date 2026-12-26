import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { OWNER_DEVICE_KEY } from "../../analytics/tracker";
import { getFirebaseAuth } from "../../utils/firebase";
import { adminEmails, isDemoMode } from "../data/mode";

export type AuthState =
  | { status: "loading" }
  | { status: "signed-out"; error?: string }
  | { status: "forbidden"; email: string }
  | { status: "ok"; email: string; name: string; photo: string | null; demo: boolean };

interface AuthApi {
  state: AuthState;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const Ctx = createContext<AuthApi | null>(null);

const allowed = (user: User): boolean => {
  const list = adminEmails();
  const email = (user.email ?? "").toLowerCase();
  // No allow-list configured → nobody gets in. Safer than everybody.
  return list.length > 0 && list.includes(email);
};

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const demo = isDemoMode();
  const [state, setState] = useState<AuthState>(
    demo ? { status: "ok", email: "demo@goodmath.local", name: "Wojtek (demo)", photo: null, demo: true } : { status: "loading" }
  );

  useEffect(() => {
    if (demo) return;
    return onAuthStateChanged(getFirebaseAuth(), (user) => {
      if (!user) return setState({ status: "signed-out" });
      if (!allowed(user)) return setState({ status: "forbidden", email: user.email ?? "" });
      try {
        localStorage.setItem(OWNER_DEVICE_KEY, "1"); // the visit counter skips this device
      } catch {
        /* storage blocked */
      }
      setState({ status: "ok", email: user.email ?? "", name: user.displayName ?? "", photo: user.photoURL, demo: false });
    });
  }, [demo]);

  const signIn = useCallback(async () => {
    try {
      await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
    } catch (e) {
      setState({ status: "signed-out", error: e instanceof Error ? e.message : "Logowanie nie powiodło się" });
    }
  }, []);

  const signOutUser = useCallback(async () => {
    if (demo) return;
    await signOut(getFirebaseAuth());
  }, [demo]);

  const value = useMemo(() => ({ state, signIn, signOutUser }), [state, signIn, signOutUser]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useAdminAuth = (): AuthApi => {
  const v = useContext(Ctx);
  if (!v) throw new Error("AdminAuthProvider missing");
  return v;
};
