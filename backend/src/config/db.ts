import { createClient, SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from project root (only once)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl) {
  throw new Error('SUPABASE_URL is required in environment variables');
}

if (!supabaseAnonKey) {
  throw new Error('SUPABASE_ANON_KEY is required in environment variables');
}

/**
 * Database Client Factory
 *
 * Provides three types of Supabase clients for different use cases:
 *
 * 1. Service Client (Admin) - bypasses RLS
 * 2. Anon Client (General) - respects RLS without user context
 * 3. User Client (Per-Request) - respects RLS with user authentication
 */

/**
 * Get Service Client (Admin)
 *
 * Uses SERVICE_KEY to bypass Row Level Security policies.
 *
 * **When to use:**
 * - Database seed scripts
 * - Migrations
 * - Admin operations that need to bypass RLS
 * - Bulk data operations
 *
 * **Security:** Never expose this client to user requests!
 *
 * @returns SupabaseClient with admin privileges
 * @throws Error if SUPABASE_SERVICE_KEY is not set
 */
export function getServiceClient(): SupabaseClient {
  if (!supabaseServiceKey) {
    throw new Error(
      'SUPABASE_SERVICE_KEY is required for admin operations. ' +
      'Add it to your .env file.'
    );
  }

  return createClient(supabaseUrl!, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Get Anon Client (General)
 *
 * Uses ANON_KEY for general backend operations.
 * Respects RLS policies but has no user context.
 *
 * **When to use:**
 * - Legacy services that don't need user authentication
 * - Public data fetching
 * - Background jobs without user context
 *
 * **Prefer getUserClient() when you have a user token!**
 *
 * @returns SupabaseClient with anon key
 */
export function getAnonClient(): SupabaseClient {
  return createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Get User Client (Per-Request)
 *
 * Creates a client authenticated as a specific user via JWT token.
 * Respects RLS policies with user context.
 *
 * **When to use:**
 * - In Express middleware (attach to req.supabase)
 * - Any operation that should respect user permissions
 * - User-scoped database queries
 *
 * **Pattern:**
 * ```typescript
 * // In middleware:
 * req.supabase = getUserClient(userToken);
 *
 * // In controller:
 * const { data } = await req.supabase.from('projects').select('*');
 * ```
 *
 * @param token - User's JWT access token (from Authorization header)
 * @returns SupabaseClient authenticated as the user
 */
export function getUserClient(token: string): SupabaseClient {
  const client = createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  });

  return client;
}

