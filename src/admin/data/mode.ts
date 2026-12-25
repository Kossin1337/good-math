/**
 * The panel runs against Firestore when Firebase is configured.
 * Without a Firebase key (or with VITE_ADMIN_DEMO=true) it runs on local sample data,
 * so the UI can be reviewed without any backend.
 */
export const isDemoMode = (): boolean => {
  const env = import.meta.env;
  if (env.VITE_ADMIN_DEMO === "true") return true;
  if (!env.VITE_FIREBASE_API_KEY) return true;
  return env.DEV && new URLSearchParams(window.location.search).has("demo");
};

export const adminEmails = (): string[] =>
  String(import.meta.env.VITE_ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
