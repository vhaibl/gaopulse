import { Router } from 'express';
import { projectController } from '../controllers/projectController';
import { validate, createProjectSchema, updateProjectSchema } from '../../middleware/validation';
import { authenticateToken } from '../../middleware/auth';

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

export default router;
