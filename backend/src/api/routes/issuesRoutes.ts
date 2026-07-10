import { Router } from 'express';
import { issuesController } from '../controllers/issuesController';
import { commentsController } from '../controllers/commentsController';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

/**
 * @route   GET /api/issues/:id/related-prs
 * @desc    Get related pull requests for an issue
 * @access  Protected
 */
router.get(
  '/:id/related-prs',
  authenticateToken,
  issuesController.getRelatedPRs.bind(issuesController)
);

/**
 * @route   GET /api/pull-requests/:id/related-issues
 * @desc    Get related issues for a pull request
 * @access  Protected
 */
router.get(
  '/pull-requests/:id/related-issues',
  authenticateToken,
  issuesController.getRelatedIssues.bind(issuesController)
);

/**
 * @route   POST /api/issues/:id/comments
 * @desc    Create a comment on an issue
 * @access  Protected
 */
router.post(
  '/:id/comments',
  authenticateToken,
  commentsController.createIssueComment.bind(commentsController)
);

/**
 * @route   GET /api/issues/:id/comments
 * @desc    Get all comments for an issue
 * @access  Protected
 */
router.get(
  '/:id/comments',
  authenticateToken,
  commentsController.getIssueComments.bind(commentsController)
);

/**
 * @route   PATCH /api/comments/:id
 * @desc    Update a comment
 * @access  Protected
 */
router.patch(
  '/comments/:id',
  authenticateToken,
  commentsController.updateComment.bind(commentsController)
);

/**
 * @route   DELETE /api/comments/:id
 * @desc    Delete a comment
 * @access  Protected
 */
router.delete(
  '/comments/:id',
  authenticateToken,
  commentsController.deleteComment.bind(commentsController)
);

export default router;
