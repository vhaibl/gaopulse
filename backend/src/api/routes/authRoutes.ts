import { Router } from 'express';
import { authController } from '../controllers/authController';
import { validate, registerSchema, loginSchema } from '../../middleware/validation';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

/**
 * @route   POST /api/auth/register
 * @desc    Register a new user
 * @access  Public
 */
router.post(
  '/register',
  validate(registerSchema),
  authController.register.bind(authController)
);

/**
 * @route   POST /api/auth/login
 * @desc    Login user and get token
 * @access  Public
 */
router.post(
  '/login',
  validate(loginSchema),
  authController.login.bind(authController)
);

/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Public
 */
router.post(
  '/logout',
  authController.logout.bind(authController)
);

/**
 * @route   GET /api/auth/me
 * @desc    Get current user profile
 * @access  Protected
 */
router.get(
  '/me',
  authenticateToken,
  authController.me.bind(authController)
);

/**
 * @route   POST /api/auth/demo-login
 * @desc    Login as demo user (creates demo user if doesn't exist)
 * @access  Public
 */
router.post(
  '/demo-login',
  authController.demoLogin.bind(authController)
);

export default router;
