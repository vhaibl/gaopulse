import { Router } from 'express';
import { documentController } from '../controllers/documentController';
import { validate } from '../../middleware/validation';
import {
  createDocumentSchema,
  updateDocumentSchema,
  createVersionSchema,
  createCommentSchema,
  updateCommentSchema,
} from '../../middleware/documentValidation';
import { authenticateToken } from '../../middleware/auth';

const router = Router();

/**
 * @route   GET /api/projects/:projectId/documents
 * @desc    List all documents in a project (with latest version number)
 * @access  Protected
 */
router.get(
  '/projects/:projectId/documents',
  authenticateToken,
  documentController.list.bind(documentController)
);

/**
 * @route   POST /api/projects/:projectId/documents
 * @desc    Create a new document with its first version
 * @access  Protected (owner/editor)
 */
router.post(
  '/projects/:projectId/documents',
  authenticateToken,
  validate(createDocumentSchema),
  documentController.create.bind(documentController)
);

/**
 * @route   GET /api/documents/:id
 * @desc    Get a document with its latest version content
 * @access  Protected
 */
router.get(
  '/documents/:id',
  authenticateToken,
  documentController.get.bind(documentController)
);

/**
 * @route   PUT /api/documents/:id
 * @desc    Update document metadata (title / slug)
 * @access  Protected (owner/editor)
 */
router.put(
  '/documents/:id',
  authenticateToken,
  validate(updateDocumentSchema),
  documentController.update.bind(documentController)
);

/**
 * @route   DELETE /api/documents/:id
 * @desc    Delete a document (versions and comments cascade)
 * @access  Protected (owner/editor)
 */
router.delete(
  '/documents/:id',
  authenticateToken,
  documentController.remove.bind(documentController)
);

/**
 * @route   POST /api/documents/:id/versions
 * @desc    Create a new version (optimistic concurrency via base_version)
 * @access  Protected (owner/editor)
 */
router.post(
  '/documents/:id/versions',
  authenticateToken,
  validate(createVersionSchema),
  documentController.createVersion.bind(documentController)
);

/**
 * @route   GET /api/documents/:id/versions
 * @desc    List all versions of a document (metadata only)
 * @access  Protected
 */
router.get(
  '/documents/:id/versions',
  authenticateToken,
  documentController.listVersions.bind(documentController)
);

/**
 * @route   GET /api/documents/:id/versions/:versionNumber
 * @desc    Get a specific version with content
 * @access  Protected
 */
router.get(
  '/documents/:id/versions/:versionNumber',
  authenticateToken,
  documentController.getVersion.bind(documentController)
);

/**
 * @route   POST /api/documents/:id/restore/:versionNumber
 * @desc    Restore an old version as a new version
 * @access  Protected (owner/editor)
 */
router.post(
  '/documents/:id/restore/:versionNumber',
  authenticateToken,
  documentController.restoreVersion.bind(documentController)
);

/**
 * @route   GET /api/documents/:id/comments
 * @desc    List comments on a document (with author info)
 * @access  Protected
 */
router.get(
  '/documents/:id/comments',
  authenticateToken,
  documentController.listComments.bind(documentController)
);

/**
 * @route   POST /api/documents/:id/comments
 * @desc    Create a comment on a document version
 * @access  Protected (any project member)
 */
router.post(
  '/documents/:id/comments',
  authenticateToken,
  validate(createCommentSchema),
  documentController.createComment.bind(documentController)
);

/**
 * @route   PUT /api/comments/:id
 * @desc    Update a comment (author only)
 * @access  Protected
 */
router.put(
  '/comments/:id',
  authenticateToken,
  validate(updateCommentSchema),
  documentController.updateComment.bind(documentController)
);

/**
 * @route   DELETE /api/comments/:id
 * @desc    Delete a comment (author only)
 * @access  Protected
 */
router.delete(
  '/comments/:id',
  authenticateToken,
  documentController.deleteComment.bind(documentController)
);

/**
 * @route   PATCH /api/documents/:id/draft
 * @desc    Save draft without creating a version (auto-save)
 * @access  Protected (owner/editor)
 */
router.patch(
  '/documents/:id/draft',
  authenticateToken,
  documentController.saveDraft.bind(documentController)
);

/**
 * @route   GET /api/documents/:id/draft
 * @desc    Get current draft content
 * @access  Protected
 */
router.get(
  '/documents/:id/draft',
  authenticateToken,
  documentController.getDraft.bind(documentController)
);

export default router;
