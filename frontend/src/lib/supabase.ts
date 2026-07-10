/**
 * Supabase client factory with SSR support
 *
 * WHY @supabase/ssr:
 * - Enables server-side cookies for Next.js App Router
 * - Ships auth cookies from server to client (no localStorage dependency)
 * - Prevents mismatch between server/client auth state
 * - Required for proxy authentication in middleware and Server Components
 *
 * COOKIE STRATEGY:
 * - Server Components: createServerClient with cookies() from next/headers
 * - Client Components: createBrowserClient (localStorage-backed)
 * - Middleware: createServerClient with request/response cookies
 * - Auth pages (login/register): Set cookies via server action after sign-in
 *
 * WHEN COOKIE SYNC WORKS:
 * - Middleware + Server Components: Full sync (best for protected routes)
 * - Client only: localStorage (works but can desync from server)
 *
 * TOKEN FLOW:
 * 1. User signs in via /login (client-side supabase.auth.signInWithPassword)
 * 2. Supabase JS stores session in localStorage (browserClient)
 * 3. Browser sends cookies on subsequent requests
 * 4. Middleware reads cookies via createServerClient, calls getUser()
 * 5. If session valid → request proceeds; else → redirect to /login
 * 6. Server Components can read same cookies via cookies() from next/headers
 */

import { createBrowserClient } from '@supabase/ssr';

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:54321';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

/**
 * Browser-only client (Client Components)
 * - Uses localStorage as fallback storage
 * - Works in useEffect, useState, event handlers
 * - Syncs with server via Next.js hydration
 *
 * NOTE: This client only works on the client (typeof window !== 'undefined')
 * will throw if imported in Server Component
 */
export const browserClient = createBrowserClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  },
});

/**
 * Legacy browser client (for backward compatibility)
 * - Kept for components that still rely on `import { supabase } from '@/lib/supabase'`
 * - Use browserClient instead in new code
 */
export const supabase = browserClient;
