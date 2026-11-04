import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";
import { useAuth } from "./AuthContext";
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
 * This guard is a UX convenience only: every protected API call is also
 * authorized independently on the backend.
 */
export function RequireAuth({ children, roles }: Props) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const redirectTarget = useRef(location.href);

  useEffect(() => {
    if (loading || user) return;
    // Already on an auth screen: nothing to do. This also prevents a second
    // redirect while the guarded route is unmounting.
    if (location.pathname === "/login" || location.pathname === "/register") return;
    navigate({
      to: "/login",
      search: { redirect: redirectTarget.current },
      replace: true,
    });
  }, [loading, user, location.pathname, navigate]);

  if (loading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-foreground" />
      </div>
    );
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 px-4 text-center">
        <h2 className="text-2xl font-semibold">Access denied</h2>
        <p className="text-muted-foreground">You don't have permission to view this page.</p>
      </div>
    );
  }
  return <>{children}</>;
}
