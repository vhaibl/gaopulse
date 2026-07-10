import { Router } from 'express';
import { projectController } from '../controllers/projectController';
import { rateLimitController } from '../controllers/rateLimitController';
import { issuesController } from '../controllers/issuesController';
import { syncController } from '../controllers/syncController';
import { validate, createProjectSchema, updateProjectSchema } from '../../middleware/validation';
import { authenticateToken } from '../../middleware/auth';
import { checkProjectRateLimits } from '../../middleware/rateLimitCheck.middleware';

const router = Router();

/**
 * @route   POST /api/projects
 * @desc    Create a new project
 * @access  Protected
 */
router.post(
  '/',
  authenticateToken,
  validate(createProjectSchema),
  projectController.create.bind(projectController)
);

/**
 * @route   GET /api/projects
 * @desc    Get all projects where user is owner or member
 * @access  Protected
 */
router.get(
  '/',
  authenticateToken,
  projectController.list.bind(projectController)
);

/**
 * @route   GET /api/projects/:id
 * @desc    Get a single project by ID
 * @access  Protected
 */
router.get(
  '/:id',
  authenticateToken,
  projectController.getById.bind(projectController)
);

/**
 * @route   PUT /api/projects/:id
 * @desc    Update a project (owner only)
 * @access  Protected
 */
router.put(
  '/:id',
  authenticateToken,
  validate(updateProjectSchema),
  projectController.update.bind(projectController)
);

/**
 * @route   DELETE /api/projects/:id
 * @desc    Delete a project (owner only)
 * @access  Protected
 */
router.delete(
  '/:id',
  authenticateToken,
  projectController.delete.bind(projectController)
);

/**
 * @route   GET /api/projects/:id/rate-limits
 * @desc    Get rate limit status for all repositories in project
 * @access  Protected
 */
router.get(
  '/:id/rate-limits',
  authenticateToken,
  rateLimitController.getProjectRateLimits.bind(rateLimitController)
);

/**
 * @route   GET /api/projects/:id/issues/search?q=query
 * @desc    Search issues in a project
 * @access  Protected
 */
router.get(
  '/:id/issues/search',
  authenticateToken,
  issuesController.searchIssues.bind(issuesController)
);

/**
 * @route   POST /api/projects/:id/sync
 * @desc    Trigger parallel synchronization for all repositories in a project
 * @access  Protected
 */
router.post(
  '/:id/sync',
  authenticateToken,
  checkProjectRateLimits(10),
  syncController.syncProject.bind(syncController)
);

/**
 * @route   GET /api/projects/:id/sync/status/:jobId
 * @desc    Get orchestration job status
 * @access  Protected
 */
router.get(
  '/:id/sync/status/:jobId',
  authenticateToken,
  syncController.getProjectSyncStatus.bind(syncController)
);

export default router;
