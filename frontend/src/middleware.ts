/**
 * Next.js Middleware for Server-Side Authentication
 *
 * PURPOSE: Protect routes and refresh auth cookies on each request
 *
 * WHY MIDDLEWARE:
 * - Runs before page rendering (edge runtime)
 * - Can redirect unauthorized users to /login BEFORE server render
 * - Refreshes auth cookies (token refresh happens automatically)
 * - Works with Supabase SSR for server-side auth state
 *
 * AUTH FLOW:
 * 1. Request arrives (e.g., GET /projects)
 * 2. Middleware extracts cookies from request
 * 3. Creates Supabase server client with cookie methods
 * 4. Calls getUser() to validate session
 * 5. If session valid → proceed to page
 * 6. If session invalid + protected route → redirect to /login
 * 7. Sets refreshed cookies on response (token refresh)
 *
 * COOKIE HANDLING:
 * - getAll(): Read all cookies from request
 * - setAll(): Write cookies to response (token refresh)
 * - Cookies set here sync with browser on response
 *
 * TIMING: Middleware runs on EVERY request, so keep it fast
 * - getUser() validates token against Supabase Auth server (network call)
 * - This is necessary for security (cannot trust cookie alone)
 *
 * @see https://supabase.com/docs/guides/auth/server-side/nextjs
 */

import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isProtectedRoute } from '@/config/routes';

export async function middleware(request: NextRequest) {
  const res = NextResponse.next();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('Missing Supabase env vars, skipping auth middleware');
    return res;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        // Read cookies from request
        const cookieList = request.cookies.getAll();
        return cookieList.map(({ name, value }) => ({ name, value }));
      },
      setAll(cookiesToSet) {
        // Set cookies on both request and response
        // Request cookies: for downstream handlers
        // Response cookies: sent to browser (Set-Cookie headers)
        cookiesToSet.forEach(({ name, value, options }) => {
          request.cookies.set(name, value);
          res.cookies.set(name, value, options);
        });
      },
    },
  });

  // IMPORTANT: Call getUser() to validate session
  // This refreshes the session if needed and sets updated cookies
  let user: import('@supabase/supabase-js').User | null = null;
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
  } catch (err) {
    // If Supabase Auth is unreachable, treat as unauthenticated rather than
    // silently allowing access. The client-side guard in the layout will also
    // catch this case.
    console.warn('Auth check failed in middleware:', err);
  }

  const pathname = request.nextUrl.pathname;

  // Check if route is protected
  const isProtected = isProtectedRoute(pathname);

  // No session and trying to access protected route → redirect to login
  if (!user && isProtected) {
    const loginUrl = new URL('/login', request.url);
    // Add redirect parameter for post-login navigation
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Has session and trying to access login/register → redirect to projects
  if (user && (pathname === '/login' || pathname === '/register')) {
    return NextResponse.redirect(new URL('/projects', request.url));
  }

  // Return response with potentially updated cookies
  return res;
}

/**
 * Middleware config: Define which routes to run on
 *
 * MATCHER: https://nextjs.org/docs/app/building-your-application/routing/middleware#matcher
 * - '/': Home page
 * - '/login': Login page
 * - '/register': Register page
 * - '/projects/:path*': All project routes (projects, projects/123, projects/123/issues, etc.)
 * - '/orchestration/:path*': All orchestration routes
 * - '/api/auth/:path*': Auth API routes (sync-cookies)
 */
export const config = {
  matcher: [
    '/',
    '/login',
    '/register',
    '/projects/:path*',
    '/orchestration/:path*',
    '/api/auth/:path*',
  ],
};