import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canEditProject, getProjectRole } from '../../utils/projectAccess';

export class ProjectController {
  /**
   * Create a new project
   * POST /api/projects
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

      const { name, description } = req.body;

      // Create the project
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .insert({
          name,
          description: description || null,
          owner_id: userId,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select('id, name, description, owner_id, created_at, updated_at')
        .single();

      if (projectError || !project) {
        logger.error('Failed to create project:', projectError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create project',
        });
        return;
      }

      // Create project_members entry for owner
      const { error: memberError } = await supabase
        .from('project_members')
        .insert({
          project_id: project.id,
          user_id: userId,
          role: 'owner',
          joined_at: new Date().toISOString(),
        });

      if (memberError) {
        logger.error('Failed to create project member entry:', memberError);
        // Don't fail the whole operation, owner can still access via owner_id
      }

      logger.info(`Project created: ${project.id} by user ${userId}`);

      res.status(201).json({
        message: 'Project created successfully',
        data: project,
      });
    } catch (error) {
      logger.error('Create project error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the project',
      });
    }
  }

  /**
   * Get all projects where user is owner or member
   * GET /api/projects
   */
  async list(req: Request, res: Response): Promise<void> {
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

      // Get projects where user is owner
      const { data: ownedProjects, error: ownedError } = await supabase
        .from('projects')
        .select('id, name, description, owner_id, created_at, updated_at')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false });

      if (ownedError) {
        logger.error('Failed to fetch owned projects:', ownedError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch projects',
        });
        return;
      }

      // Get projects where user is a member
      const { data: memberships, error: memberError } = await supabase
        .from('project_members')
        .select('project_id, role, joined_at, projects(id, name, description, owner_id, created_at, updated_at)')
        .eq('user_id', userId);

      if (memberError) {
        logger.error('Failed to fetch member projects:', memberError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch projects',
        });
        return;
      }

      // Extract projects from memberships
      const memberProjects = (memberships || [])
        .filter(m => m.projects && !ownedProjects?.find(p => p.id === m.project_id))
        .map(m => ({
          ...(m.projects as any),
          role: m.role,
          joined_at: m.joined_at,
        }));

      // Combine owned and member projects
      const allProjects = [
        ...(ownedProjects || []).map(p => ({ ...p, role: 'owner' })),
        ...memberProjects,
      ];

      res.status(200).json({
        data: allProjects,
        count: allProjects.length,
      });
    } catch (error) {
      logger.error('List projects error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching projects',
      });
    }
  }

  /**
   * Get a single project by ID
   * GET /api/projects/:id
   */
  async getById(req: Request, res: Response): Promise<void> {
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
          message: 'Project ID is required',
        });
        return;
      }

      // Fetch project
      const { data: project, error: projectError } = await supabase
        .from('projects')
        .select('id, name, description, owner_id, created_at, updated_at')
        .eq('id', id)
        .single();

      if (projectError || !project) {
        res.status(404).json({
          error: 'Not found',
          message: 'Project not found',
        });
        return;
      }

      // Check if user has access
      const projectId = Array.isArray(id) ? id[0] : id;
      const role = await getProjectRole(supabase, userId, projectId);
      if (!role) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view this project',
        });
        return;
      }

      res.status(200).json({
        data: {
          ...project,
          role,
        },
      });
    } catch (error) {
      logger.error('Get project error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching the project',
      });
    }
  }

  /**
   * Update a project
   * PUT /api/projects/:id
   */
  async update(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id } = req.params;
      const { name, description } = req.body;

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
          message: 'Project ID is required',
        });
        return;
      }

      // Fetch project to check if it exists
      const { data: project, error: fetchError } = await supabase
        .from('projects')
        .select('id, owner_id')
        .eq('id', id)
        .single();

      if (fetchError || !project) {
        res.status(404).json({
          error: 'Not found',
          message: 'Project not found',
        });
        return;
      }

      // Only owner can update project
      if (project.owner_id !== userId) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'Only the project owner can update this project',
        });
        return;
      }

      // Update the project
      const { data: updatedProject, error: updateError } = await supabase
        .from('projects')
        .update({
          name,
          description: description || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('id, name, description, owner_id, created_at, updated_at')
        .single();

      if (updateError || !updatedProject) {
        logger.error('Failed to update project:', updateError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to update project',
        });
        return;
      }

      logger.info(`Project updated: ${id} by user ${userId}`);

      res.status(200).json({
        message: 'Project updated successfully',
        data: updatedProject,
      });
    } catch (error) {
      logger.error('Update project error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while updating the project',
      });
    }
  }

  /**
   * Delete a project
   * DELETE /api/projects/:id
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
          message: 'Project ID is required',
        });
        return;
      }

      // Fetch project to check if it exists
      const { data: project, error: fetchError } = await supabase
        .from('projects')
        .select('id, owner_id')
        .eq('id', id)
        .single();

      if (fetchError || !project) {
        res.status(404).json({
          error: 'Not found',
          message: 'Project not found',
        });
        return;
      }

      // Only owner can delete project
      if (project.owner_id !== userId) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'Only the project owner can delete this project',
        });
        return;
      }

      // Delete the project (cascade will handle related records)
      const { error: deleteError } = await supabase
        .from('projects')
        .delete()
        .eq('id', id);

      if (deleteError) {
        logger.error('Failed to delete project:', deleteError);
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to delete project',
        });
        return;
      }

      logger.info(`Project deleted: ${id} by user ${userId}`);

      res.status(200).json({
        message: 'Project deleted successfully',
        project_id: id,
      });
    } catch (error) {
      logger.error('Delete project error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while deleting the project',
      });
    }
  }
}

export const projectController = new ProjectController();
