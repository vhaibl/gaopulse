import { Router } from 'express';
import { syncController } from '../controllers/syncController';
import { syncJobsController } from '../controllers/syncJobsController';
import { rateLimitController } from '../controllers/rateLimitController';
import { authenticateToken } from '../../middleware/auth';
import { checkRepositoryRateLimit } from '../../middleware/rateLimitCheck.middleware';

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
  checkRepositoryRateLimit(10),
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

/**
 * @route   GET /api/repositories/:id/sync-jobs
 * @desc    Get sync job history for a repository
 * @access  Protected
 */
router.get(
  '/:id/sync-jobs',
  authenticateToken,
  syncJobsController.getRepositorySyncJobs.bind(syncJobsController)
);

/**
 * @route   GET /api/repositories/sync-jobs/active
 * @desc    Get active (pending/running) sync jobs for the current user across all repositories
 * @access  Protected
 */
router.get(
  '/sync-jobs/active',
  authenticateToken,
  syncJobsController.getActiveSyncJobs.bind(syncJobsController)
);

/**
 * @route   GET /api/repositories/sync-jobs/:id
 * @desc    Get sync job details by ID
 * @access  Protected
 */
router.get(
  '/sync-jobs/:id',
  authenticateToken,
  syncJobsController.getSyncJobDetails.bind(syncJobsController)
);

/**
 * @route   GET /api/repositories/:id/rate-limit
 * @desc    Get rate limit status for a repository
 * @access  Protected
 */
router.get(
  '/:id/rate-limit',
  authenticateToken,
  rateLimitController.getRepositoryRateLimit.bind(rateLimitController)
);

/**
 * @route   POST /api/sync-jobs/:id/retry
 * @desc    Retry a failed sync job
 * @access  Protected
 */
router.post(
  '/sync-jobs/:id/retry',
  authenticateToken,
  syncJobsController.retrySyncJob.bind(syncJobsController)
);

/**
 * @route   POST /api/sync-jobs/:id/cancel
 * @desc    Cancel a running or pending sync job
 * @access  Protected
 */
router.post(
  '/sync-jobs/:id/cancel',
  authenticateToken,
  syncJobsController.cancelSyncJob.bind(syncJobsController)
);

export default router;
