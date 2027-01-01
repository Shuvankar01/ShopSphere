import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "./AuthContext";
import { roleHomePath } from "./roleHome";
import type { Role } from "@/lib/types";

interface Props {
  children: ReactNode;
  roles?: Role[];
}

/**
 * Client-side route guard.
 *
 * The redirect is performed once from an effect using a snapshot of the
 * original URL. Rendering `<Navigate>` with the live `location.href` caused a
 * redirect loop because the guarded route stayed mounted for a render after
 * the URL changed, so every render appended another `redirect` parameter.
 *
 * Unauthenticated visitors are sent to /login. Authenticated users who reach a
 * screen outside their role are sent to that role's home instead of being
 * shown the protected UI. Nothing is rendered until authentication resolves,
 * which prevents an admin (for example) from briefly seeing a customer screen.
 *
 * This guard is a UX convenience only: every protected API call is also
 * authorized independently on the backend.
 */
export function RequireAuth({ children, roles }: Props) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const redirectTarget = useRef(location.href);

  const hasRole = !roles || (!!user && roles.includes(user.role));
  const roleHome = user ? roleHomePath(user.role) : null;

  useEffect(() => {
    if (loading) return;

    if (!user) {
      // Already on an auth screen: nothing to do. This also prevents a second
      // redirect while the guarded route is unmounting.
      if (location.pathname === "/login" || location.pathname === "/register") return;
      navigate({
        to: "/login",
        search: { redirect: redirectTarget.current },
        replace: true,
      });
      return;
    }

    if (roles && !roles.includes(user.role) && roleHome) {
      // Avoid a loop if the role home itself is unexpectedly guarded.
      if (location.pathname !== roleHome) {
        navigate({ to: roleHome, replace: true });
      }
    }
  }, [loading, user, roles, roleHome, location.pathname, navigate]);

  // Keep the guarded screen (including customer/admin chrome) unmounted while
  // authentication is resolving or while a role redirect is in flight.
  if (loading || !user || !hasRole) {
    if (!loading && user && roles && !hasRole && roleHome === location.pathname) {
      return (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 px-4 text-center">
          <h2 className="text-2xl font-semibold">Access denied</h2>
          <p className="text-muted-foreground">You don't have permission to view this page.</p>
        </div>
      );
    }
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-foreground" />
      </div>
    );
  }

  return <>{children}</>;
}
