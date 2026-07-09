import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { encryptToken, decryptToken } from '../../utils/encryption';
import { CreateRepositoryInput } from '../../middleware/repositoryValidation';
import { canAccessProject, canEditProject } from '../../utils/projectAccess';
import TokenValidationService from '../../services/tokenValidation.service';

export class RepositoryController {
  /**
   * Create a new repository
   * POST /api/repositories
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      const data: CreateRepositoryInput = req.body;

      // Verify that the project exists
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('id')
        .eq('id', data.project_id)
        .single();

      if (projectError || !project) {
        logger.warn(`Project not found: ${data.project_id} for user ${userId}`);
        res.status(404).json({
          error: 'Not found',
          message: 'Project not found',
        });
        return;
      }

      // Verify that the user can edit the project
      const canEdit = await canEditProject(supabase, userId, data.project_id);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to add repository to project ${data.project_id} they don't own`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to add repositories to this project',
        });
        return;
      }

      // Check if repository with same URL already exists in this project
      const { data: existingRepo } = await supabase
        .from('repositories')
        .select('id')
        .eq('project_id', data.project_id)
        .eq('url', data.url)
        .single();

      if (existingRepo) {
        res.status(409).json({
          error: 'Conflict',
          message: 'A repository with this URL already exists in the project',
        });
        return;
      }

      // Validate token before creating repository
      let validationResult;

      try {
        validationResult = await TokenValidationService.validateToken({
          token: data.token,
          platform: data.provider as 'github' | 'gitcode',
          owner: data.owner_name,
          repo: data.repo_name
        });
      } catch (validationError: any) {
        logger.error('Token validation failed:', validationError);
        res.status(400).json({
          error: 'Validation failed',
          message: validationError.message || 'Failed to validate token',
        });
        return;
      }

      if (!validationResult.valid) {
        res.status(400).json({
          error: 'Invalid token',
          message: 'The provided token is invalid or does not have access to this repository',
        });
        return;
      }

      // Encrypt the token
      let encryptedToken: string;
      try {
        encryptedToken = encryptToken(data.token);
      } catch (encryptError) {
        logger.error('Token encryption failed:', encryptError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to encrypt access token',
        });
        return;
      }

      // Create the repository
      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .insert({
          project_id: data.project_id,
          provider: data.provider,
          url: data.url,
          display_name: data.display_name,
          token_encrypted: encryptedToken,
          owner_name: data.owner_name,
          repo_name: data.repo_name,
          description: data.description || null,
          is_validated: true,  // Now validated before creation
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select('id, project_id, provider, url, display_name, owner_name, repo_name, description, is_validated, created_at, updated_at')
        .single();

      if (repoError || !repository) {
        logger.error('Failed to create repository:', repoError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create repository',
        });
        return;
      }

      logger.info(`Repository created: ${repository.id} by user ${userId}`);

      res.status(201).json({
        message: 'Repository created successfully',
        repository,
      });
    } catch (error) {
      logger.error('Create repository error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the repository',
      });
    }
  }

  /**
   * Get all repositories for a project
   * GET /api/projects/:projectId/repositories
   */
  async listByProject(req: Request, res: Response): Promise<void> {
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

      // Verify user has access to the project
      const projectIdStr = Array.isArray(projectId) ? projectId[0] : projectId;
      const canAccess = await canAccessProject(supabase, userId, projectIdStr);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this project',
        });
        return;
      }

      // Fetch repositories (without encrypted tokens)
      const { data: repositories, error: reposError } = await supabase
        .from('repositories')
        .select('id, project_id, provider, url, display_name, owner_name, repo_name, description, is_validated, last_sync_at, created_at, updated_at')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (reposError) {
        logger.error('Failed to fetch repositories:', reposError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch repositories',
        });
        return;
      }

      res.status(200).json({
        repositories: repositories || [],
        count: repositories?.length || 0,
      });
    } catch (error) {
      logger.error('List repositories error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching repositories',
      });
    }
  }

  /**
   * Delete a repository
   * DELETE /api/repositories/:id
   */
  async delete(req: Request, res: Response): Promise<void> {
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
          message: 'Repository ID is required',
        });
        return;
      }

      // Fetch repository
      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .select('id, project_id')
        .eq('id', id)
        .single();

      if (repoError || !repository) {
        res.status(404).json({
          error: 'Not found',
          message: 'Repository not found',
        });
        return;
      }

      // Check if user can edit the project
      const canEdit = await canEditProject(supabase, userId, repository.project_id);
      if (!canEdit) {
        logger.warn(`User ${userId} attempted to delete repository ${id} they don't own`);
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to delete this repository',
        });
        return;
      }

      // Delete the repository (cascade will handle related records)
      const { error: deleteError } = await supabase
        .from('repositories')
        .delete()
        .eq('id', id);

      if (deleteError) {
        logger.error('Failed to delete repository:', deleteError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to delete repository',
        });
        return;
      }

      logger.info(`Repository deleted: ${id} by user ${userId}`);

      res.status(200).json({
        message: 'Repository deleted successfully',
        repository_id: id,
      });
    } catch (error) {
      logger.error('Delete repository error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while deleting the repository',
      });
    }
  }

  /**
   * Validate a repository token and mark it as validated
   * PATCH /api/repositories/:id/validate
   */
  async validate(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;

      if (!userId || !supabase) {
        res.status(401).json({ error: 'Unauthorized', message: 'User authentication required' });
        return;
      }

      if (!id) {
        res.status(400).json({ error: 'Bad request', message: 'Repository ID is required' });
        return;
      }

      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .select('id, project_id, provider, url, token_encrypted, owner_name, repo_name')
        .eq('id', id)
        .single();

      if (repoError || !repository) {
        res.status(404).json({ error: 'Not found', message: 'Repository not found' });
        return;
      }

      const canEdit = await canEditProject(supabase, userId, repository.project_id);
      if (!canEdit) {
        res.status(403).json({ error: 'Forbidden', message: 'You do not have permission to validate this repository' });
        return;
      }

      // Decrypt token
      const decryptedToken = decryptToken(repository.token_encrypted);

      const validationResult = await TokenValidationService.validateToken({
        token: decryptedToken,
        platform: repository.provider,
        owner: repository.owner_name,
        repo: repository.repo_name,
      });

      if (!validationResult.valid) {
        res.status(200).json({
          valid: false,
          message: validationResult.error || 'Token validation failed',
          repository_id: id,
        });
        return;
      }

      const { data: updated, error: updateError } = await supabase
        .from('repositories')
        .update({ is_validated: true, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id, project_id, provider, url, display_name, owner_name, repo_name, description, is_validated, last_sync_at, created_at, updated_at')
        .single();

      if (updateError || !updated) {
        logger.error('Failed to update repository validation status:', updateError);
        res.status(500).json({ error: 'Internal server error', message: 'Failed to update validation status' });
        return;
      }

      res.status(200).json({
        valid: true,
        repository: updated,
      });
    } catch (error) {
      logger.error('Repository validate error:', error);
      res.status(500).json({ error: 'Internal server error', message: 'An unexpected error occurred' });
    }
  }
}

export const repositoryController = new RepositoryController();
