import { Request, Response } from 'express';
import { supabase } from '../../config/supabase';
import { logger } from '../../utils/logger';
import { encryptToken } from '../../utils/encryption';
import { CreateRepositoryInput } from '../../middleware/repositoryValidation';

export class RepositoryController {
  /**
   * Create a new repository
   * POST /api/repositories
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      const data: CreateRepositoryInput = req.body;

      // Verify that the project exists and belongs to the user
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('id, owner_id')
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

      if (project.owner_id !== userId) {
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
          is_validated: false, // Will be validated separately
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
      const { projectId } = req.params;

      if (!userId) {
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

      // Verify project exists and user has access
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('id, owner_id')
        .eq('id', projectId)
        .single();

      if (projectError || !project) {
        res.status(404).json({
          error: 'Not found',
          message: 'Project not found',
        });
        return;
      }

      if (project.owner_id !== userId) {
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
      const { id } = req.params;

      if (!userId) {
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

      // Fetch repository with project info
      const { data: repository, error: repoError } = await supabase
        .from('repositories')
        .select('id, project_id, display_name, projects(owner_id)')
        .eq('id', id)
        .single();

      if (repoError || !repository) {
        res.status(404).json({
          error: 'Not found',
          message: 'Repository not found',
        });
        return;
      }

      // Check if user owns the project
      const projectOwner = (repository.projects as any)?.owner_id;
      if (projectOwner !== userId) {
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
}

export const repositoryController = new RepositoryController();
