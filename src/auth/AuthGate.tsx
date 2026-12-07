import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { ConvexReactClient, ConvexProviderWithAuth, useAction, useMutation } from "convex/react";
import { makeFunctionReference } from "convex/server";

const workosClientId = import.meta.env.VITE_WORKOS_CLIENT_ID as string | undefined;
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
// Auth is off (the app opens as before) unless both values are set at build time.
export const isAuthConfigured = Boolean(workosClientId && convexUrl);

const storeRef = makeFunctionReference<"mutation", Record<string, never>, unknown>("users:store");
const deleteAccountRef = makeFunctionReference<"action", Record<string, never>, { workosDeleted: boolean }>("users:deleteAccount");

function useAuthFromAuthKit() {
  const { isLoading, user, getAccessToken } = useAuth();
  const fetchAccessToken = useCallback(async () => {
    try { return (await getAccessToken()) ?? null; } catch { return null; }
  }, [getAccessToken]);
  return useMemo(() => ({ isLoading, isAuthenticated: Boolean(user), fetchAccessToken }), [isLoading, user, fetchAccessToken]);
}

const T = {
  en: {
    welcome: "Welcome to MOTIF",
    signInText: "Sign in or create an account to continue.",
    signIn: "Sign in",
    signUp: "Create account",
    signOut: "Sign out",
    loading: "Loading…",
  },
  ar: {
    welcome: "مرحباً بك في MOTIF",
    signInText: "سجّل الدخول أو أنشئ حساباً للمتابعة.",
    signIn: "تسجيل الدخول",
    signUp: "إنشاء حساب",
    signOut: "تسجيل الخروج",
    loading: "جارٍ التحميل…",
  },
} as const;

function Shell({ lang, children }: { lang: "en" | "ar"; children: ReactNode }) {
  return (
    <div className="onboarding-backdrop" dir={lang === "ar" ? "rtl" : "ltr"}>
      <section className="onboarding-card glass" style={{ maxWidth: 760 }}>{children}</section>
    </div>
  );
}

function SignedIn({ lang, children }: { lang: "en" | "ar"; children: ReactNode }) {
  const store = useMutation(storeRef);
  useEffect(() => { store({}).catch(() => {}); }, [store]);
  void lang;
  // MOTIF is free: signing in goes straight to the app. No plan screen, no checkout.
  return <>{children}</>;
}

function Gate({ lang, children }: { lang: "en" | "ar"; children: ReactNode }) {
  const t = T[lang];
  const { isLoading, user, signIn, signUp } = useAuth();
  if (isLoading) return <Shell lang={lang}><p>{t.loading}</p></Shell>;
  if (!user) {
    return (
      <Shell lang={lang}>
        <h2>{t.welcome}</h2>
        <p>{t.signInText}</p>
        <button className="btn btn--primary onboarding-submit" onClick={() => signIn()}>{t.signIn}</button>
        <button className="onboarding-skip" onClick={() => signUp()}>{t.signUp}</button>
      </Shell>
    );
  }
  return <SignedIn lang={lang}>{children}</SignedIn>;
}

let convexClient: ConvexReactClient | null = null;

export function AuthGate({ children }: { children: ReactNode }) {
  if (!isAuthConfigured) return <>{children}</>;
  convexClient ||= new ConvexReactClient(convexUrl as string);
  let lang: "en" | "ar" = "en";
  try { lang = localStorage.getItem("motif.lang") === "ar" ? "ar" : "en"; } catch { /* default */ }
  return (
    <AuthKitProvider clientId={workosClientId as string} redirectUri={`${window.location.origin}/`}>
      <ConvexProviderWithAuth client={convexClient} useAuth={useAuthFromAuthKit}>
        <Gate lang={lang}>{children}</Gate>
      </ConvexProviderWithAuth>
    </AuthKitProvider>
  );
}

const A = {
  en: {
    title: "Account",
    signedAs: "Signed in as",
    signOut: "Sign out",
    danger: "Delete account",
    dangerText: "This permanently deletes your MOTIF account and sign-in. Local files on this computer are not touched. Type DELETE to confirm.",
    confirmWord: "DELETE",
    deleteBtn: "Delete my account",
    deleted: "Account deleted",
    off: "Sign-in is not enabled in this build.",
  },
  ar: {
    title: "الحساب",
    signedAs: "مسجّل الدخول باسم",
    signOut: "تسجيل الخروج",
    danger: "حذف الحساب",
    dangerText: "يحذف حسابك في MOTIF وتسجيل دخولك نهائياً. ملفاتك على هذا الجهاز لا تتأثر. اكتب DELETE للتأكيد.",
    confirmWord: "DELETE",
    deleteBtn: "احذف حسابي",
    deleted: "تم حذف الحساب",
    off: "تسجيل الدخول غير مفعّل في هذا الإصدار.",
  },
} as const;

function AccountPaneInner({ lang, onToast }: { lang: "en" | "ar"; onToast: (m: string) => void }) {
  const a = A[lang];
  const { user, signOut } = useAuth();
  const deleteAccount = useAction(deleteAccountRef);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteAccount({});
      onToast(a.deleted);
      await signOut();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error");
      setBusy(false);
    }
  };

  return (
    <section>
      <div className="settings-intro"><h3>{a.title}</h3><p>{a.signedAs} {user?.email || ""}{user?.firstName ? ` (${user.firstName}${user.lastName ? ` ${user.lastName}` : ""})` : ""}</p></div>
      <button className="btn" onClick={() => signOut()}>{a.signOut}</button>
      <div className="settings-version-card" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
        <strong>{a.danger}</strong>
        <small>{a.dangerText}</small>
        <input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={a.confirmWord} aria-label={a.danger} />
        <button className="btn" disabled={busy || confirm !== a.confirmWord} onClick={remove}>{a.deleteBtn}</button>
        {error && <small role="alert">{error}</small>}
      </div>
    </section>
  );
}

// Rendered inside Settings. Only meaningful (and only mounted inside the providers) when auth is configured.
export function AccountPane({ lang, onToast }: { lang: "en" | "ar"; onToast: (m: string) => void }) {
  if (!isAuthConfigured) return <section><div className="settings-intro"><h3>{A[lang].title}</h3><p>{A[lang].off}</p></div></section>;
  return <AccountPaneInner lang={lang} onToast={onToast} />;
}
