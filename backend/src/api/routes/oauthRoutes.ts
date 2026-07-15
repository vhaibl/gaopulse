import { Router, Request, Response } from 'express';
import * as crypto from 'crypto';
import { gitcodeOAuthService } from '../../services/gitcodeOAuth.service';
import { logger } from '../../utils/logger';

const router = Router();

const STATE_COOKIE_NAME = 'oauth_state_gitcode';
const STATE_MAX_AGE = 600;

/**
 * @route   GET /api/auth/oauth/gitcode/start
 * @desc    Start GitCode OAuth flow - redirect to GitCode authorize URL
 * @access  Public
 */
router.get('/oauth/gitcode/start', (req: Request, res: Response) => {
  try {
    const state = crypto.randomBytes(32).toString('hex');
    const authUrl = gitcodeOAuthService.getAuthorizationUrl(state);

    res.cookie(STATE_COOKIE_NAME, state, {
      httpOnly: true,
      secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
      sameSite: 'lax',
      maxAge: STATE_MAX_AGE * 1000,
      path: '/',
    });

    logger.info('Starting GitCode OAuth flow');
    res.redirect(302, authUrl);
  } catch (error: any) {
    logger.error('OAuth start error:', error);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3003';
    res.redirect(
      302,
      `${frontendUrl}/login?error=oauth_start_failed&message=${encodeURIComponent(error.message)}`
    );
  }
});

/**
 * @route   POST /api/auth/oauth/gitcode
 * @desc    Handle GitCode OAuth callback - exchange code for session
 * @access  Public
 */
router.post('/oauth/gitcode', async (req: Request, res: Response) => {
  try {
    const { code, state } = req.body;

    if (!code || !state) {
      res.status(400).json({
        error: 'Missing required parameters',
        message: 'code and state are required',
      });
      return;
    }

    const cookieState = req.cookies?.[STATE_COOKIE_NAME];
    if (!cookieState || cookieState !== state) {
      res.status(400).json({
        error: 'Invalid OAuth state',
        message: 'State validation failed - possible CSRF attack',
      });
      return;
    }

    res.clearCookie(STATE_COOKIE_NAME, { path: '/' });

    const result = await gitcodeOAuthService.handleOAuthCallback(code);

    logger.info(`GitCode OAuth callback successful for user ${result.user.id}`);

    res.status(200).json({
      message: 'GitCode authentication successful',
      user: result.user,
      session: result.session,
    });
  } catch (error: any) {
    logger.error('OAuth callback error:', error);
    res.status(400).json({
      error: 'OAuth authentication failed',
      message: error.message || 'An unexpected error occurred',
    });
  }
});

export default router;
