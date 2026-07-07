import { Router } from 'express';
import { syncController } from '../controllers/syncController';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

/**
 * @route   GET /api/repositories/:id/issues
 * @desc    Get cached issues for a repository
 * @access  Protected
 */
router.get(
  '/:id/issues',
  authenticateToken,
  syncController.getRepositoryIssues.bind(syncController)
);

/**
 * @route   GET /api/repositories/:id/pulls
 * @desc    Get cached pull requests for a repository
 * @access  Protected
 */
router.get(
  '/:id/pulls',
  authenticateToken,
  syncController.getRepositoryPRs.bind(syncController)
);

/**
 * @route   POST /api/repositories/:id/sync
 * @desc    Trigger on-demand synchronization for a repository
 * @access  Protected
 */
router.post(
  '/:id/sync',
  authenticateToken,
  syncController.syncRepository.bind(syncController)
);

/**
 * @route   GET /api/repositories/:id/sync/status
 * @desc    Get synchronization status for a repository
 * @access  Protected
 */
router.get(
  '/:id/sync/status',
  authenticateToken,
  syncController.getSyncStatus.bind(syncController)
);

export default router;
