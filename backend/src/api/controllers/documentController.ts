import { Request, Response } from 'express';
import { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '../../utils/logger';
import { canAccessProject, canEditProject } from '../../utils/projectAccess';
import {
  CreateDocumentInput,
  UpdateDocumentInput,
  CreateVersionInput,
  CreateCommentInput,
  UpdateCommentInput,
} from '../../middleware/documentValidation';

const UNIQUE_VIOLATION = '23505';

/**
 * Convert a title to a kebab-case slug
 */
function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    // Strip combining diacritical marks left over from NFKD normalization
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'document';
}

/**
 * Generate a slug unique within a project by appending -2, -3, ... if needed
 * Returns a candidate slug (not guaranteed unique until database insert due to TOCTOU).
 * Caller must handle UNIQUE_VIOLATION and retry with incremented suffix.
 */
async function generateUniqueSlug(
  supabase: SupabaseClient,
  projectId: string,
  base: string,
  attemptNumber = 0
): Promise<string> {
  // Start with base or base-N depending on attempt
  const candidate = attemptNumber === 0 ? base : `${base}-${attemptNumber + 1}`;

  const { data: existing } = await supabase
    .from('documents')
    .select('slug')
    .eq('project_id', projectId)
    .like('slug', `${base}%`);

  const taken = new Set((existing || []).map((row: { slug: string }) => row.slug));

  // Find first available suffix
  if (!taken.has(candidate)) {
    return candidate;
  }

  let suffix = attemptNumber + 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }

  return `${base}-${suffix}`;
}

/**
 * Fetch the latest version row (id, version_number) for a document
 */
async function getLatestVersion(
  supabase: SupabaseClient,
  documentId: string
): Promise<{ id: string; version_number: number; content?: string } | null> {
  const { data } = await supabase
    .from('document_versions')
    .select('id, version_number, content, created_by, created_at')
    .eq('document_id', documentId)
    .order('version_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data;
}

export class DocumentController {
  /**
   * List all documents in a project (with latest version number)
   * GET /api/projects/:projectId/documents
   */
  async list(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { projectId } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!projectId) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Project ID is required',
        });
        return;
      }

      // Verify project exists
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)
        .single();

      if (projectError || !project) {
        res.status(404).json({
          error: 'Not found',
          message: 'Project not found',
        });
        return;
      }

      const projectIdStr = Array.isArray(projectId) ? projectId[0] : projectId;
      const canAccess = await canAccessProject(supabase, userId, projectIdStr);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this project',
        });
        return;
      }

      const { data: documents, error: docsError } = await supabase
        .from('documents')
        .select('id, project_id, title, slug, created_by, created_at, updated_at, document_versions(version_number)')
        .eq('project_id', projectId)
        .order('updated_at', { ascending: false });

      if (docsError) {
        logger.error('Failed to fetch documents:', docsError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch documents',
        });
        return;
      }

      const result = (documents || []).map((doc: any) => {
        const versions: Array<{ version_number: number }> = doc.document_versions || [];
        const latestVersion = versions.reduce(
          (max, v) => (v.version_number > max ? v.version_number : max),
          0
        );
        const { document_versions: _versions, ...rest } = doc;
        return { ...rest, latest_version: latestVersion };
      });

      res.status(200).json({
        documents: result,
        count: result.length,
      });
    } catch (error) {
      logger.error('List documents error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching documents',
      });
    }
  }

  /**
   * Create a new document with its first version
   * POST /api/projects/:projectId/documents
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { projectId } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!projectId) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Project ID is required',
        });
        return;
      }

      const data: CreateDocumentInput = req.body;

      // Verify project exists
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('id')
        .eq('id', projectId)
        .single();

      if (projectError || !project) {
        logger.warn(`Project not found: ${projectId} for user ${userId}`);
        res.status(404).json({
          error: 'Not found',
          message: 'Project not found',
        });
        return;
      }

      const projectIdStr = Array.isArray(projectId) ? projectId[0] : projectId;
      const canEdit = await canEditProject(supabase, userId, projectIdStr);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to create document in project ${projectId} without edit rights`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to create documents in this project',
        });
        return;
      }

      // Resolve slug: use provided one or auto-generate from title
      let slug: string;
      if (data.slug) {
        slug = data.slug;
        const { data: existingDoc } = await supabase
          .from('documents')
          .select('id')
          .eq('project_id', projectId)
          .eq('slug', slug)
          .maybeSingle();

        if (existingDoc) {
          res.status(409).json({
            error: 'Conflict',
            message: 'A document with this slug already exists in the project',
          });
          return;
        }
      } else {
        // Auto-generate slug with retry logic to handle TOCTOU race
        const baseSlug = slugify(data.title);
        const maxRetries = 5;
        let attemptNumber = 0;
        let document: any = null;
        let docError: any = null;

        while (attemptNumber < maxRetries && !document) {
          slug = await generateUniqueSlug(supabase, projectIdStr, baseSlug, attemptNumber);

          // Attempt to create the document
          const result = await supabase
            .from('documents')
            .insert({
              project_id: projectId,
              title: data.title,
              slug,
              created_by: userId,
            })
            .select('id, project_id, title, slug, created_by, created_at, updated_at')
            .single();

          if (result.error?.code === UNIQUE_VIOLATION) {
            // Concurrent insert detected, retry with next suffix
            logger.warn(`Slug collision detected for "${slug}" in project ${projectId}, retrying...`);
            attemptNumber += 1;
            continue;
          }

          document = result.data;
          docError = result.error;
          break;
        }

        if (!document) {
          if (docError?.code === UNIQUE_VIOLATION) {
            res.status(409).json({
              error: 'Conflict',
              message: 'Unable to generate unique slug after multiple attempts',
            });
            return;
          }
          logger.error('Failed to create document:', docError);
          res.status(500).json({
            error: 'Internal server error',
            message: 'Failed to create document',
          });
          return;
        }

        // Create the first version
        const { data: version, error: versionError } = await supabase
          .from('document_versions')
          .insert({
            document_id: document.id,
            version_number: 1,
            content: data.content || '',
            created_by: userId,
          })
          .select('id, document_id, version_number, created_by, created_at')
          .single();

        if (versionError || !version) {
          logger.error('Failed to create initial document version:', versionError);
          // Roll back the document so we don't leave one without any versions
          await supabase.from('documents').delete().eq('id', document.id);
          res.status(500).json({
            error: 'Internal server error',
            message: 'Failed to create initial document version',
          });
          return;
        }

        res.status(201).json({
          data: {
            document,
            version,
          },
        });
        return;
      }

      // Create the document (explicit slug path)
      const { data: document, error: docError } = await supabase
        .from('documents')
        .insert({
          project_id: projectId,
          title: data.title,
          slug,
          created_by: userId,
        })
        .select('id, project_id, title, slug, created_by, created_at, updated_at')
        .single();

      if (docError || !document) {
        if (docError?.code === UNIQUE_VIOLATION) {
          res.status(409).json({
            error: 'Conflict',
            message: 'A document with this slug already exists in the project',
          });
          return;
        }
        logger.error('Failed to create document:', docError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create document',
        });
        return;
      }

      // Create the first version
      const { data: version, error: versionError } = await supabase
        .from('document_versions')
        .insert({
          document_id: document.id,
          version_number: 1,
          content: data.content || '',
          created_by: userId,
        })
        .select('id, document_id, version_number, created_by, created_at')
        .single();

      if (versionError || !version) {
        logger.error('Failed to create initial document version:', versionError);
        // Roll back the document so we don't leave one without any versions
        await supabase.from('documents').delete().eq('id', document.id);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create initial document version',
        });
        return;
      }

      logger.info(`Document created: ${document.id} (v1) by user ${userId}`);

      res.status(201).json({
        message: 'Document created successfully',
        document: { ...document, latest_version: 1 },
        version,
      });
    } catch (error) {
      logger.error('Create document error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the document',
      });
    }
  }

  /**
   * Get a document with its latest version content
   * GET /api/documents/:id
   */
  async get(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id, title, slug, created_by, created_at, updated_at')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canAccess = await canAccessProject(supabase, userId, document.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this document',
        });
        return;
      }

      const latestVersion = await getLatestVersion(supabase, document.id);

      res.status(200).json({
        document: {
          ...document,
          latest_version: latestVersion?.version_number || 0,
        },
        version: latestVersion,
      });
    } catch (error) {
      logger.error('Get document error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching the document',
      });
    }
  }

  /**
   * Update document metadata (title / slug)
   * PUT /api/documents/:id
   */
  async update(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const data: UpdateDocumentInput = req.body;

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id, slug')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canEdit = await canEditProject(supabase, userId, document.project_id);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to update document ${id} without edit rights`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to update this document',
        });
        return;
      }

      // If slug is changing, check for duplicates within the project
      if (data.slug && data.slug !== document.slug) {
        const { data: existingDoc } = await supabase
          .from('documents')
          .select('id')
          .eq('project_id', document.project_id)
          .eq('slug', data.slug)
          .neq('id', id)
          .maybeSingle();

        if (existingDoc) {
          res.status(409).json({
            error: 'Conflict',
            message: 'A document with this slug already exists in the project',
          });
          return;
        }
      }

      const updates: Record<string, string> = {
        updated_at: new Date().toISOString(),
      };
      if (data.title !== undefined) updates.title = data.title;
      if (data.slug !== undefined) updates.slug = data.slug;

      const { data: updated, error: updateError } = await supabase
        .from('documents')
        .update(updates)
        .eq('id', id)
        .select('id, project_id, title, slug, created_by, created_at, updated_at')
        .single();

      if (updateError || !updated) {
        if (updateError?.code === UNIQUE_VIOLATION) {
          res.status(409).json({
            error: 'Conflict',
            message: 'A document with this slug already exists in the project',
          });
          return;
        }
        logger.error('Failed to update document:', updateError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to update document',
        });
        return;
      }

      logger.info(`Document updated: ${id} by user ${userId}`);

      res.status(200).json({
        message: 'Document updated successfully',
        document: updated,
      });
    } catch (error) {
      logger.error('Update document error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while updating the document',
      });
    }
  }

  /**
   * Delete a document (versions and comments cascade)
   * DELETE /api/documents/:id
   */
  async remove(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canEdit = await canEditProject(supabase, userId, document.project_id);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to delete document ${id} without edit rights`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to delete this document',
        });
        return;
      }

      const { error: deleteError } = await supabase
        .from('documents')
        .delete()
        .eq('id', id);

      if (deleteError) {
        logger.error('Failed to delete document:', deleteError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to delete document',
        });
        return;
      }

      logger.info(`Document deleted: ${id} by user ${userId}`);

      res.status(200).json({
        message: 'Document deleted successfully',
        document_id: id,
      });
    } catch (error) {
      logger.error('Delete document error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while deleting the document',
      });
    }
  }

  /**
   * Create a new version with optimistic concurrency check
   * POST /api/documents/:id/versions
   */
  async createVersion(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const data: CreateVersionInput = req.body;

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canEdit = await canEditProject(supabase, userId, document.project_id);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to create version for document ${id} without edit rights`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to edit this document',
        });
        return;
      }

      const latest = await getLatestVersion(supabase, document.id);
      const latestNumber = latest?.version_number || 0;

      // Conflict detection: someone saved a newer version since the client loaded base_version
      if (latestNumber > data.base_version) {
        res.status(409).json({
          error: 'Conflict',
          message: 'A newer version of this document exists. Please review the changes and try again.',
          conflict: true,
          latest_version: latestNumber,
        });
        return;
      }

      const { data: version, error: versionError } = await supabase
        .from('document_versions')
        .insert({
          document_id: document.id,
          version_number: latestNumber + 1,
          content: data.content,
          created_by: userId,
        })
        .select('id, document_id, version_number, created_by, created_at')
        .single();

      if (versionError || !version) {
        // Unique violation means a concurrent writer won the race — report as conflict
        if (versionError?.code === UNIQUE_VIOLATION) {
          const current = await getLatestVersion(supabase, document.id);
          res.status(409).json({
            error: 'Conflict',
            message: 'A newer version of this document exists. Please review the changes and try again.',
            conflict: true,
            latest_version: current?.version_number || latestNumber + 1,
          });
          return;
        }
        logger.error('Failed to create document version:', versionError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create document version',
        });
        return;
      }

      // Touch the document's updated_at timestamp
      await supabase
        .from('documents')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', document.id);

      logger.info(`Document version created: ${document.id} v${version.version_number} by user ${userId}`);

      res.status(201).json({
        message: 'Version created successfully',
        version,
      });
    } catch (error) {
      logger.error('Create version error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the version',
      });
    }
  }

  /**
   * List all versions of a document (metadata only, no content)
   * GET /api/documents/:id/versions
   */
  async listVersions(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canAccess = await canAccessProject(supabase, userId, document.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this document',
        });
        return;
      }

      const { data: versions, error: versionsError } = await supabase
        .from('document_versions')
        .select(`
          id,
          document_id,
          version_number,
          created_by,
          created_at,
          users!created_by(id, email, username)
        `)
        .eq('document_id', id)
        .order('version_number', { ascending: false });

      if (versionsError) {
        logger.error('Failed to fetch document versions:', versionsError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch document versions',
        });
        return;
      }

      res.status(200).json({
        versions: versions || [],
        count: versions?.length || 0,
      });
    } catch (error) {
      logger.error('List versions error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching versions',
      });
    }
  }

  /**
   * Get a specific version with content
   * GET /api/documents/:id/versions/:versionNumber
   */
  async getVersion(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id, versionNumber } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      const versionNum = parseInt(versionNumber as string, 10);
      if (!id || !Number.isInteger(versionNum) || versionNum < 1) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Valid document ID and version number are required',
        });
        return;
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canAccess = await canAccessProject(supabase, userId, document.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this document',
        });
        return;
      }

      const { data: version, error: versionError } = await supabase
        .from('document_versions')
        .select('id, document_id, version_number, content, created_by, created_at')
        .eq('document_id', id)
        .eq('version_number', versionNum)
        .single();

      if (versionError || !version) {
        res.status(404).json({
          error: 'Not found',
          message: 'Version not found',
        });
        return;
      }

      res.status(200).json({ version });
    } catch (error) {
      logger.error('Get version error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching the version',
      });
    }
  }

  /**
   * Restore an old version by creating a new version with its content
   * POST /api/documents/:id/restore/:versionNumber
   */
  async restoreVersion(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id, versionNumber } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      const versionNum = parseInt(versionNumber as string, 10);
      if (!id || !Number.isInteger(versionNum) || versionNum < 1) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Valid document ID and version number are required',
        });
        return;
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canEdit = await canEditProject(supabase, userId, document.project_id);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to restore version for document ${id} without edit rights`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to edit this document',
        });
        return;
      }

      // Fetch the version being restored
      const { data: sourceVersion, error: sourceError } = await supabase
        .from('document_versions')
        .select('id, version_number, content')
        .eq('document_id', id)
        .eq('version_number', versionNum)
        .single();

      if (sourceError || !sourceVersion) {
        res.status(404).json({
          error: 'Not found',
          message: 'Version not found',
        });
        return;
      }

      const latest = await getLatestVersion(supabase, document.id);
      const latestNumber = latest?.version_number || 0;

      const { data: newVersion, error: insertError } = await supabase
        .from('document_versions')
        .insert({
          document_id: document.id,
          version_number: latestNumber + 1,
          content: sourceVersion.content,
          created_by: userId,
        })
        .select('id, document_id, version_number, created_by, created_at')
        .single();

      if (insertError || !newVersion) {
        if (insertError?.code === UNIQUE_VIOLATION) {
          const current = await getLatestVersion(supabase, document.id);
          res.status(409).json({
            error: 'Conflict',
            message: 'A newer version was created concurrently. Please try again.',
            conflict: true,
            latest_version: current?.version_number || latestNumber + 1,
          });
          return;
        }
        logger.error('Failed to restore document version:', insertError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to restore document version',
        });
        return;
      }

      // Touch the document's updated_at timestamp
      await supabase
        .from('documents')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', document.id);

      logger.info(`Document ${document.id} restored to v${versionNum} as v${newVersion.version_number} by user ${userId}`);

      res.status(201).json({
        message: `Version ${versionNum} restored as version ${newVersion.version_number}`,
        version: newVersion,
        restored_from: versionNum,
      });
    } catch (error) {
      logger.error('Restore version error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while restoring the version',
      });
    }
  }

  /**
   * List comments on a document (with author info)
   * GET /api/documents/:id/comments
   */
  async listComments(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canAccess = await canAccessProject(supabase, userId, document.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this document',
        });
        return;
      }

      const { data: comments, error: commentsError } = await supabase
        .from('document_comments')
        .select(`
          id,
          document_id,
          version_id,
          user_id,
          text_selection,
          content,
          created_at,
          updated_at,
          users!user_id(id, email, username)
        `)
        .eq('document_id', id)
        .order('created_at', { ascending: true });

      if (commentsError) {
        logger.error('Failed to fetch document comments:', commentsError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch comments',
        });
        return;
      }

      res.status(200).json({
        comments: comments || [],
        count: comments?.length || 0,
      });
    } catch (error) {
      logger.error('List comments error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching comments',
      });
    }
  }

  /**
   * Create a comment on a document version
   * POST /api/documents/:id/comments
   */
  async createComment(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const data: CreateCommentInput = req.body;

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      // Any project member (including viewers) can comment
      const canAccess = await canAccessProject(supabase, userId, document.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to comment on this document',
        });
        return;
      }

      // Verify the version belongs to this document
      const { data: version, error: versionError } = await supabase
        .from('document_versions')
        .select('id')
        .eq('id', data.version_id)
        .eq('document_id', id)
        .single();

      if (versionError || !version) {
        res.status(404).json({
          error: 'Not found',
          message: 'Version not found for this document',
        });
        return;
      }

      const { data: comment, error: commentError } = await supabase
        .from('document_comments')
        .insert({
          document_id: id,
          version_id: data.version_id,
          user_id: userId,
          text_selection: data.text_selection || null,
          content: data.content,
        })
        .select('id, document_id, version_id, user_id, text_selection, content, created_at, updated_at')
        .single();

      if (commentError || !comment) {
        logger.error('Failed to create comment:', commentError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create comment',
        });
        return;
      }

      logger.info(`Comment created: ${comment.id} on document ${id} by user ${userId}`);

      res.status(201).json({
        message: 'Comment created successfully',
        comment,
      });
    } catch (error) {
      logger.error('Create comment error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the comment',
      });
    }
  }

  /**
   * Update a comment (author only)
   * PUT /api/comments/:id
   */
  async updateComment(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Comment ID is required',
        });
        return;
      }

      const data: UpdateCommentInput = req.body;

      const { data: comment, error: commentError } = await supabase
        .from('document_comments')
        .select('id, user_id')
        .eq('id', id)
        .single();

      if (commentError || !comment) {
        res.status(404).json({
          error: 'Not found',
          message: 'Comment not found',
        });
        return;
      }

      if (comment.user_id !== userId) {
        logger.warn(`User ${userId} attempted to update comment ${id} they do not own`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You can only edit your own comments',
        });
        return;
      }

      const { data: updated, error: updateError } = await supabase
        .from('document_comments')
        .update({
          content: data.content,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('id, document_id, version_id, user_id, text_selection, content, created_at, updated_at')
        .single();

      if (updateError || !updated) {
        logger.error('Failed to update comment:', updateError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to update comment',
        });
        return;
      }

      logger.info(`Comment updated: ${id} by user ${userId}`);

      res.status(200).json({
        message: 'Comment updated successfully',
        comment: updated,
      });
    } catch (error) {
      logger.error('Update comment error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while updating the comment',
      });
    }
  }

  /**
   * Delete a comment (author only)
   * DELETE /api/comments/:id
   */
  async deleteComment(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Comment ID is required',
        });
        return;
      }

      const { data: comment, error: commentError } = await supabase
        .from('document_comments')
        .select('id, user_id')
        .eq('id', id)
        .single();

      if (commentError || !comment) {
        res.status(404).json({
          error: 'Not found',
          message: 'Comment not found',
        });
        return;
      }

      if (comment.user_id !== userId) {
        logger.warn(`User ${userId} attempted to delete comment ${id} they do not own`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You can only delete your own comments',
        });
        return;
      }

      const { error: deleteError } = await supabase
        .from('document_comments')
        .delete()
        .eq('id', id);

      if (deleteError) {
        logger.error('Failed to delete comment:', deleteError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to delete comment',
        });
        return;
      }

      logger.info(`Comment deleted: ${id} by user ${userId}`);

      res.status(200).json({
        message: 'Comment deleted successfully',
        comment_id: id,
      });
    } catch (error) {
      logger.error('Delete comment error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while deleting the comment',
      });
    }
  }

  /**
   * Save draft (auto-save without creating version)
   * PATCH /api/documents/:id/draft
   */
  async saveDraft(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;
      const { content, draft_updated_at } = req.body;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      if (!content && content !== '') {
        res.status(400).json({
          error: 'Bad request',
          message: 'Content is required',
        });
        return;
      }

      // Get document and check permissions
      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id, draft_updated_at')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canEdit = await canEditProject(supabase, userId, document.project_id);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to save draft for document ${id} without edit rights`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to edit this document',
        });
        return;
      }

      // Optimistic locking: check if draft_updated_at matches
      if (draft_updated_at && document.draft_updated_at) {
        const clientTime = new Date(draft_updated_at).getTime();
        const serverTime = new Date(document.draft_updated_at).getTime();

        if (clientTime !== serverTime) {
          res.status(409).json({
            error: 'Draft conflict',
            message: 'Draft has been updated by another user',
            current_draft_updated_at: document.draft_updated_at,
          });
          return;
        }
      }

      // Update draft
      const { data: updated, error: updateError } = await supabase
        .from('documents')
        .update({
          current_draft: content,
          draft_updated_at: new Date().toISOString(),
          draft_updated_by: userId,
        })
        .eq('id', id)
        .select('draft_updated_at')
        .single();

      if (updateError || !updated) {
        logger.error('Failed to save draft:', updateError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to save draft',
        });
        return;
      }

      logger.info(`Draft saved: document ${id} by user ${userId}`);

      res.status(200).json({
        success: true,
        draft_updated_at: updated.draft_updated_at,
      });
    } catch (error) {
      logger.error('Save draft error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while saving draft',
      });
    }
  }

  /**
   * Get current draft
   * GET /api/documents/:id/draft
   */
  async getDraft(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Document ID is required',
        });
        return;
      }

      const { data: document, error: docError } = await supabase
        .from('documents')
        .select('id, project_id, current_draft, draft_updated_at, draft_updated_by')
        .eq('id', id)
        .single();

      if (docError || !document) {
        res.status(404).json({
          error: 'Not found',
          message: 'Document not found',
        });
        return;
      }

      const canAccess = await canAccessProject(supabase, userId, document.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this document',
        });
        return;
      }

      // If no draft exists, return content from latest version
      let content = document.current_draft;
      if (!content) {
        const latestVersion = await getLatestVersion(supabase, document.id);
        content = latestVersion?.content || '';
      }

      res.status(200).json({
        content,
        draft_updated_at: document.draft_updated_at,
        draft_updated_by: document.draft_updated_by,
      });
    } catch (error) {
      logger.error('Get draft error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching draft',
      });
    }
  }
}

export const documentController = new DocumentController();
