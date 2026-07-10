import { Request, Response, NextFunction } from 'express';
import { SupabaseClient } from '@supabase/supabase-js';
import { getUserClient } from '../config/db';

// Extend Express Request type to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role?: string;
      };
      supabase?: SupabaseClient;
    }
  }
}

// Authentication middleware to protect routes
export const authenticateToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      res.status(401).json({
        error: 'Authentication required',
        message: 'No token provided',
      });
      return;
    }

    // Create a per-request Supabase client authenticated as the user
    const userSupabase = getUserClient(token);

    // Verify token with Supabase
    const { data: userData, error: userError } = await userSupabase.auth.getUser(token);

    if (userError || !userData.user) {
      res.status(401).json({
        error: 'Authentication failed',
        message: 'Invalid or expired token',
      });
      return;
    }

    // Attach user and authenticated client to request
    req.user = {
      id: userData.user.id,
      email: userData.user.email!,
      role: userData.user.role,
    };
    req.supabase = userSupabase;

    next();
  } catch (error) {
    res.status(401).json({
      error: 'Authentication failed',
      message: 'Token verification failed',
    });
  }
};
