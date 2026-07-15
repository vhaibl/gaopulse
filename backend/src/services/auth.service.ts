import { Response } from 'express';
import { getAnonClient } from '../config/db';
import { logger } from '../utils/logger';

// Use anon client for auth operations (Supabase Auth API doesn't require user context)
const supabase = getAnonClient();

// Types
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthUser {
  id: string;
  email: string;
  role?: string;
  metadata?: Record<string, any>;
}

export interface SignUpData {
  email: string;
  password: string;
  metadata?: Record<string, any>;
}

export interface SignInData {
  email: string;
  password: string;
}

// Configuration
const COOKIE_DOMAIN = process.env.COOKIE_DOMAIN;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Cookie configuration
export const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: IS_PRODUCTION, // Only send over HTTPS in production
  sameSite: IS_PRODUCTION ? 'strict' as const : 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  path: '/',
  domain: COOKIE_DOMAIN,
};

/**
 * Auth Service
 * Handles authentication operations with Supabase Auth
 */
export class AuthService {
  /**
   * Sign up a new user
   */
  static async signUp(data: SignUpData): Promise<{ user: AuthUser | null; error: string | null }> {
    try {
      const { email, password, metadata } = data;

      const { data: authData, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata || {},
        },
      });

      if (error) {
        logger.error('Sign up error', { error: error.message });
        return { user: null, error: error.message };
      }

      if (!authData.user) {
        return { user: null, error: 'Failed to create user' };
      }

      const user: AuthUser = {
        id: authData.user.id,
        email: authData.user.email!,
        role: authData.user.role,
        metadata: authData.user.user_metadata,
      };

      logger.info('User signed up successfully', { userId: user.id, email: user.email });
      return { user, error: null };
    } catch (err) {
      logger.error('Unexpected error during sign up', { error: err });
      return { user: null, error: 'An unexpected error occurred' };
    }
  }

  /**
   * Sign in an existing user
   */
  static async signIn(data: SignInData): Promise<{ user: AuthUser | null; tokens: AuthTokens | null; error: string | null }> {
    try {
      const { email, password } = data;

      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        logger.error('Sign in error', { error: error.message });
        return { user: null, tokens: null, error: error.message };
      }

      if (!authData.user || !authData.session) {
        return { user: null, tokens: null, error: 'Invalid credentials' };
      }

      const user: AuthUser = {
        id: authData.user.id,
        email: authData.user.email!,
        role: authData.user.role,
        metadata: authData.user.user_metadata,
      };

      const tokens: AuthTokens = {
        accessToken: authData.session.access_token,
        refreshToken: authData.session.refresh_token,
        expiresIn: authData.session.expires_in || 3600,
      };

      logger.info('User signed in successfully', { userId: user.id, email: user.email });
      return { user, tokens, error: null };
    } catch (err) {
      logger.error('Unexpected error during sign in', { error: err });
      return { user: null, tokens: null, error: 'An unexpected error occurred' };
    }
  }

  /**
   * Sign out a user
   * @param accessToken - Access token (currently unused as Supabase uses session context)
   */
  static async signOut(accessToken: string): Promise<{ error: string | null }> { // eslint-disable-line @typescript-eslint/no-unused-vars
    try {
      const { error } = await supabase.auth.signOut();

      if (error) {
        logger.error('Sign out error', { error: error.message });
        return { error: error.message };
      }

      logger.info('User signed out successfully');
      return { error: null };
    } catch (err) {
      logger.error('Unexpected error during sign out', { error: err });
      return { error: 'An unexpected error occurred' };
    }
  }

  /**
   * Refresh access token using refresh token
   */
  static async refreshToken(refreshToken: string): Promise<{ tokens: AuthTokens | null; error: string | null }> {
    try {
      const { data, error } = await supabase.auth.refreshSession({ refresh_token: refreshToken });

      if (error) {
        logger.error('Token refresh error', { error: error.message });
        return { tokens: null, error: error.message };
      }

      if (!data.session) {
        return { tokens: null, error: 'Failed to refresh token' };
      }

      const tokens: AuthTokens = {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresIn: data.session.expires_in || 3600,
      };

      logger.info('Token refreshed successfully');
      return { tokens, error: null };
    } catch (err) {
      logger.error('Unexpected error during token refresh', { error: err });
      return { tokens: null, error: 'An unexpected error occurred' };
    }
  }

  /**
   * Get user from access token
   */
  static async getUserFromToken(accessToken: string): Promise<{ user: AuthUser | null; error: string | null }> {
    try {
      const { data, error } = await supabase.auth.getUser(accessToken);

      if (error) {
        logger.error('Get user error', { error: error.message });
        return { user: null, error: error.message };
      }

      if (!data.user) {
        return { user: null, error: 'User not found' };
      }

      const user: AuthUser = {
        id: data.user.id,
        email: data.user.email!,
        role: data.user.role,
        metadata: data.user.user_metadata,
      };

      return { user, error: null };
    } catch (err) {
      logger.error('Unexpected error getting user from token', { error: err });
      return { user: null, error: 'An unexpected error occurred' };
    }
  }

  /**
   * Get current session
   */
  static async getSession(): Promise<{ session: any | null; error: string | null }> {
    try {
      const { data, error } = await supabase.auth.getSession();

      if (error) {
        logger.error('Get session error', { error: error.message });
        return { session: null, error: error.message };
      }

      return { session: data.session, error: null };
    } catch (err) {
      logger.error('Unexpected error getting session', { error: err });
      return { session: null, error: 'An unexpected error occurred' };
    }
  }
}

export default AuthService;
