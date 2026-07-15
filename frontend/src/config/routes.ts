/**
 * Route configuration for auth middleware
 *
 * PUBLIC_ROUTES: Routes accessible without authentication
 * PROTECTED_ROUTES: Routes requiring valid session (redirect to /login if missing)
 *
 * Matching strategy:
 * - Exact match for public routes (e.g., '/login')
 * - Prefix match for protected routes (e.g., '/projects' matches '/projects/123')
 */

export const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/register',
  '/auth/callback',
] as const;

export const PROTECTED_ROUTES = [
  '/projects',
  '/orchestration',
] as const;

/**
 * Check if a pathname is protected (requires auth)
 * Uses prefix matching: '/projects' matches '/projects', '/projects/123', etc.
 */
export function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

/**
 * Check if a pathname is public (no auth required)
 * Uses exact matching for public routes
 */
export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) => pathname === route);
}
