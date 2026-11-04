/**
 * Private developer/owner control panel route.
 *
 * This is intentionally a non-obvious path and is never linked from public
 * navigation. The matching TanStack file routes live in
 * `src/routes/control-center.*.tsx`; keep both in sync if this value changes.
 *
 * Discovery resistance is NOT the security boundary — every admin screen and
 * API independently enforces authentication plus `role === "admin"`.
 */
export const ADMIN_PANEL_PATH = "/control-center";
