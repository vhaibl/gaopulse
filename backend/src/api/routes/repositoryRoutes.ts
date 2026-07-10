import { Router } from 'express';
import { repositoryController } from '../controllers/repositoryController';
import { validationController } from '../controllers/validationController';
import { validate } from '../../middleware/validation';
import { createRepositorySchema } from '../../middleware/repositoryValidation';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

/**
 * @route   POST /api/repositories
 * @desc    Create a new repository
 * @access  Protected
 */
router.post(
  '/',
  authenticateToken,
  validate(createRepositorySchema),
  repositoryController.create.bind(repositoryController)
);

/**
 * @route   GET /api/projects/:projectId/repositories
 * @desc    Get all repositories for a project
 * @access  Protected
 */
router.get(
  '/projects/:projectId/repositories',
  authenticateToken,
  repositoryController.listByProject.bind(repositoryController)
);

/**
 * @route   DELETE /api/repositories/:id
 * @desc    Delete a repository
 * @access  Protected
 */
router.delete(
  '/:id',
  authenticateToken,
  repositoryController.delete.bind(repositoryController)
);

/**
 * @route   POST /api/projects/:projectId/validate-token
 * @desc    Validate a repository token
 * @access  Protected
 */
router.post(
  '/projects/:projectId/validate-token',
  authenticateToken,
  validationController.validateToken.bind(validationController)
);

/**
 * @route   PATCH /api/repositories/:id/validate
 * @desc    Validate a repository token and mark as validated
 * @access  Protected
 */
router.patch(
  '/:id/validate',
  authenticateToken,
  repositoryController.validate.bind(repositoryController)
);

export default router;
