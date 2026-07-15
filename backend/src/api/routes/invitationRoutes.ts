import { Router } from 'express';
import { InvitationsController } from '../controllers/invitationsController';
import { authenticateToken } from '../../middleware/auth';

const router = Router();
const invitationsController = new InvitationsController();

/**
 * @route   POST /api/projects/:projectId/invitations
 * @desc    Create a new project invitation
 * @access  Protected (owner/editor only)
 */
router.post(
  '/projects/:projectId/invitations',
  authenticateToken,
  invitationsController.create.bind(invitationsController)
);

/**
 * @route   GET /api/invitations
 * @desc    List all pending invitations for current user
 * @access  Protected
 */
router.get(
  '/invitations',
  authenticateToken,
  invitationsController.list.bind(invitationsController)
);

/**
 * @route   POST /api/invitations/:id/accept
 * @desc    Accept an invitation
 * @access  Protected
 */
router.post(
  '/invitations/:id/accept',
  authenticateToken,
  invitationsController.accept.bind(invitationsController)
);

/**
 * @route   POST /api/invitations/:id/decline
 * @desc    Decline an invitation
 * @access  Protected
 */
router.post(
  '/invitations/:id/decline',
  authenticateToken,
  invitationsController.decline.bind(invitationsController)
);

/**
 * @route   DELETE /api/invitations/:id
 * @desc    Cancel an invitation (inviter only)
 * @access  Protected
 */
router.delete(
  '/invitations/:id',
  authenticateToken,
  invitationsController.cancel.bind(invitationsController)
);

export default router;
