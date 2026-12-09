import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { AUTH_STATE_EVENT, api, clearAuth, getErrorMessage, getStoredUser, getToken, restoreSession } from "@/lib/api";
import { dashboardPathForRole } from "@/lib/portalRoles";
import { FirstLoginPasswordChange } from "@/components/auth/FirstLoginPasswordChange";
import { MfaSetupGate } from "@/components/auth/MfaSetupGate";

interface AuthenticatedUser {
  role?: string | null;
  must_change_password?: boolean;
  mfa_setup_required?: boolean;
}

export function PortalRoute({ role, children }: { role: string; children: ReactElement }) {
  const location = useLocation();
  const [status, setStatus] = useState<"checking" | "allowed" | "password-change" | "mfa-setup" | "redirect" | "unauthenticated" | "error">("checking");
  const [destination, setDestination] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [errorMessage, setErrorMessage] = useState("We couldn’t verify your portal access. Check your connection and try again.");

  useEffect(() => {
    let active = true;
    restoreSession().then(() => {
      if (!active) return null;
      if (!getToken()) {
        setStatus("unauthenticated");
        return null;
      }
      return api.get<AuthenticatedUser>("/auth/me/");
    }).then((user) => {
      if (!user) return;
      if (!active) return;
      const userDashboard = dashboardPathForRole(user.role);
      const requestedDashboard = dashboardPathForRole(role);
      if (!userDashboard) {
        clearAuth();
        setStatus("unauthenticated");
      } else if (userDashboard === requestedDashboard) {
        setStatus(user.must_change_password ? "password-change" : user.mfa_setup_required ? "mfa-setup" : "allowed");
      } else {
        setDestination(userDashboard);
        setStatus("redirect");
      }
    }).catch((error: unknown) => {
      if (!active) return;
      const detail = typeof error === "object" && error !== null && "detail" in error
        ? String((error as { detail?: unknown }).detail ?? "") : getErrorMessage(error);
      if (/token|credential|authentication|session|unauthori[sz]ed/i.test(detail)) {
        clearAuth();
        setStatus("unauthenticated");
      } else if (/not found|404/i.test(detail)) {
        // Older deployed API instances may not yet expose /auth/me/. Login
        // itself is still authenticated server-side, so use its cached role
        // only for this compatibility case until the backend is restarted.
        const cachedDashboard = dashboardPathForRole(getStoredUser()?.role);
        const requestedDashboard = dashboardPathForRole(role);
        if (!cachedDashboard) {
          clearAuth();
          setStatus("unauthenticated");
        } else if (cachedDashboard === requestedDashboard) {
          setStatus("allowed");
        } else {
          setDestination(cachedDashboard);
          setStatus("redirect");
        }
      } else {
        setErrorMessage(getErrorMessage(error));
        setStatus("error");
      }
    });
    return () => { active = false; };
  }, [role, retry]);

  // The check above runs once. If the session ends later (Sign Out, an expired refresh token, another tab signing out),
  // leave at once instead of staying on a portal that can only get 401 errors.
  useEffect(() => {
    const leaveIfSignedOut = () => { if (!getToken()) setStatus("unauthenticated"); };
    window.addEventListener(AUTH_STATE_EVENT, leaveIfSignedOut);
    window.addEventListener("storage", leaveIfSignedOut);
    return () => {
      window.removeEventListener(AUTH_STATE_EVENT, leaveIfSignedOut);
      window.removeEventListener("storage", leaveIfSignedOut);
    };
  }, []);

  if (status === "checking") {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground" aria-live="polite">Verifying your portal access…</div>;
  }
  if (status === "unauthenticated") {
    return <Navigate to="/auth" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  if (status === "redirect" && destination) return <Navigate to={destination} replace />;
  if (status === "password-change") return <FirstLoginPasswordChange onComplete={() => { setStatus("checking"); setRetry((value) => value + 1); }} />;
  if (status === "mfa-setup") return <MfaSetupGate onComplete={() => setStatus("allowed")} />;
  if (status === "error") {
    return <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-foreground">{errorMessage}</p>
      <button className="text-primary underline" onClick={() => { setStatus("checking"); setRetry((value) => value + 1); }}>Try again</button>
    </div>;
  }
  return children;
}
