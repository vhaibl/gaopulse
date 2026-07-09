import { Request, Response } from 'express';
import { getAnonClient } from '../../config/db';
import { logger } from '../../utils/logger';

// Use anon client for auth operations
const supabase = getAnonClient();

export class AuthController {
  /**
   * Register a new user
   * POST /api/auth/register
   */
  async register(req: Request, res: Response): Promise<void> {
    try {
      const { email, password, name } = req.body;

      // Create user with Supabase Auth
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: name || null,
          },
        },
      });

      if (error) {
        logger.error('Registration error:', error);
        res.status(400).json({
          error: 'Registration failed',
          message: error.message,
        });
        return;
      }

      if (!data.user) {
        res.status(400).json({
          error: 'Registration failed',
          message: 'User creation failed',
        });
        return;
      }

      logger.info(`User registered: ${email}`);

      res.status(201).json({
        message: 'Registration successful',
        user: {
          id: data.user.id,
          email: data.user.email,
          name: data.user.user_metadata?.name,
        },
        session: data.session,
      });
    } catch (error) {
      logger.error('Registration error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred during registration',
      });
    }
  }

  /**
   * Login user
   * POST /api/auth/login
   */
  async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;

      // Sign in with Supabase Auth
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        logger.warn(`Login failed for ${email}: ${error.message}`);
        res.status(401).json({
          error: 'Authentication failed',
          message: 'Invalid email or password',
        });
        return;
      }

      if (!data.user || !data.session) {
        res.status(401).json({
          error: 'Authentication failed',
          message: 'Invalid credentials',
        });
        return;
      }

      logger.info(`User logged in: ${email}`);

      res.status(200).json({
        message: 'Login successful',
        user: {
          id: data.user.id,
          email: data.user.email,
          name: data.user.user_metadata?.name,
        },
        session: {
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
          expires_at: data.session.expires_at,
        },
      });
    } catch (error) {
      logger.error('Login error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred during login',
      });
    }
  }

  /**
   * Logout user
   * POST /api/auth/logout
   */
  async logout(req: Request, res: Response): Promise<void> {
    try {
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.split(' ')[1];

      if (token) {
        // Sign out from Supabase
        const { error } = await supabase.auth.signOut();

        if (error) {
          logger.error('Logout error:', error);
          res.status(400).json({
            error: 'Logout failed',
            message: error.message,
          });
          return;
        }
      }

      logger.info('User logged out');

      res.status(200).json({
        message: 'Logout successful',
      });
    } catch (error) {
      logger.error('Logout error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred during logout',
      });
    }
  }

  /**
   * Get current user profile
   * GET /api/auth/me
   */
  async me(req: Request, res: Response): Promise<void> {
    try {
      // User is already attached to req by authenticateToken middleware
      const user = req.user;

      if (!user) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User not authenticated',
        });
        return;
      }

      // Optionally fetch additional user data from Supabase
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Unable to retrieve user information',
        });
        return;
      }

      res.status(200).json({
        user: {
          id: data.user.id,
          email: data.user.email,
          name: data.user.user_metadata?.name,
          created_at: data.user.created_at,
          role: data.user.role,
        },
      });
    } catch (error) {
      logger.error('Get user error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred',
      });
    }
  }

  /**
   * Demo user login - creates demo user if doesn't exist, then logs in
   * POST /api/auth/demo-login
   *
   * Note: Uses mock credentials when Supabase is not available (placeholder config)
   */
  async demoLogin(req: Request, res: Response): Promise<void> {
    try {
      const DEMO_EMAIL = 'demo@gaopulse.com';
      const DEMO_USER_ID = 'demo-user-uuid-12345';

      // Check if Supabase is properly configured
      const isSupabaseConfigured = process.env.SUPABASE_URL &&
        !process.env.SUPABASE_URL.includes('placeholder');

      if (!isSupabaseConfigured) {
        // Fallback: Generate mock session for demo purposes
        logger.info('Using mock demo login (Supabase not configured)');

        const mockSession = {
          access_token: Buffer.from(JSON.stringify({
            sub: DEMO_USER_ID,
            email: DEMO_EMAIL,
            role: 'authenticated',
            is_demo_user: true,
          })).toString('base64'),
          refresh_token: 'mock-refresh-token',
          expires_at: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
        };

        res.status(200).json({
          message: 'Demo login successful',
          user: {
            id: DEMO_USER_ID,
            email: DEMO_EMAIL,
            name: 'Demo User',
            is_demo_user: true,
          },
          session: mockSession,
        });
        return;
      }

      // If Supabase is configured, use real authentication
      const DEMO_PASSWORD = 'demo123456';

      let loginResult = await supabase.auth.signInWithPassword({
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
      });

      if (loginResult.error && loginResult.error.message.includes('Invalid login credentials')) {
        logger.info('Demo user does not exist. Creating demo user...');

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: DEMO_EMAIL,
          password: DEMO_PASSWORD,
          options: {
            data: {
              username: 'demouser',
              is_demo_user: true,
            },
          },
        });

        if (signUpError || !signUpData.user || !signUpData.session) {
          logger.error('Failed to create demo user:', signUpError);
          res.status(500).json({
            error: 'Demo user creation failed',
            message: signUpError?.message || 'Could not create demo user',
          });
          return;
        }

        logger.info(`Demo user created successfully: ${DEMO_EMAIL}`);
        loginResult = {
          data: {
            user: signUpData.user,
            session: signUpData.session,
          },
          error: null,
        };
      }

      if (loginResult.error) {
        logger.error('Demo login failed:', loginResult.error);
        res.status(401).json({
          error: 'Demo login failed',
          message: loginResult.error.message,
        });
        return;
      }

      if (!loginResult.data.user || !loginResult.data.session) {
        res.status(401).json({
          error: 'Demo login failed',
          message: 'Could not establish session',
        });
        return;
      }

      logger.info('Demo user logged in successfully');

      res.status(200).json({
        message: 'Demo login successful',
        user: {
          id: loginResult.data.user.id,
          email: loginResult.data.user.email,
          name: loginResult.data.user.user_metadata?.name,
          is_demo_user: loginResult.data.user.user_metadata?.is_demo_user,
        },
        session: {
          access_token: loginResult.data.session.access_token,
          refresh_token: loginResult.data.session.refresh_token,
          expires_at: loginResult.data.session.expires_at,
        },
      });
    } catch (error) {
      logger.error('Demo login error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred during demo login',
      });
    }
  }
}

export const authController = new AuthController();
