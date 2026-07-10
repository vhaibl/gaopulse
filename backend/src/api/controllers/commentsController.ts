import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { canAccessProject } from '../../utils/projectAccess';

export class CommentsController {
  /**
   * Create a comment on an issue
   * POST /api/issues/:id/comments
   */
  async createIssueComment(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const { content } = req.body;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id || !content) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Issue ID and content are required',
        });
        return;
      }

      // Get issue with repository info to check access
      const { data: issue, error: issueError } = await supabase
        .from('issues')
        .select(`
          id,
          repository:repositories!inner(id, project_id)
        `)
        .eq('id', id)
        .single();

      if (issueError || !issue) {
        res.status(404).json({
          error: 'Not found',
          message: 'Issue not found',
        });
        return;
      }

      // Verify user has access to the project
      // TypeScript: repository is a single object when using !inner with single()
      const repository = issue.repository as unknown as { id: string; project_id: string };
      const canAccess = await canAccessProject(supabase, userId, repository.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to comment on this issue',
        });
        return;
      }

      // Create comment
      const { data: comment, error: commentError } = await supabase
        .from('issue_comments')
        .insert({
          issue_id: id,
          user_id: userId,
          content,
        })
        .select(`
          id,
          content,
          created_at,
          updated_at,
          user:users!inner(id, username, email)
        `)
        .single();

      if (commentError || !comment) {
        logger.error('Failed to create comment', { error: commentError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create comment',
        });
        return;
      }

      res.status(201).json({
        data: comment,
      });
    } catch (error) {
      logger.error('Create issue comment error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the comment',
      });
    }
  }

  /**
   * Get comments for an issue
   * GET /api/issues/:id/comments
   */
  async getIssueComments(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;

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
          message: 'Issue ID is required',
        });
        return;
      }

      // Get issue with repository info to check access
      const { data: issue, error: issueError } = await supabase
        .from('issues')
        .select(`
          id,
          repository:repositories!inner(id, project_id)
        `)
        .eq('id', id)
        .single();

      if (issueError || !issue) {
        res.status(404).json({
          error: 'Not found',
          message: 'Issue not found',
        });
        return;
      }

      // Verify user has access to the project
      const repository = issue.repository as unknown as { id: string; project_id: string };
      const canAccess = await canAccessProject(supabase, userId, repository.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view comments on this issue',
        });
        return;
      }

      // Get comments
      const { data: comments, error: commentsError } = await supabase
        .from('issue_comments')
        .select(`
          id,
          content,
          created_at,
          updated_at,
          user:users!inner(id, username, email)
        `)
        .eq('issue_id', id)
        .order('created_at', { ascending: true });

      if (commentsError) {
        logger.error('Failed to fetch comments', { error: commentsError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch comments',
        });
        return;
      }

      res.status(200).json({
        data: comments || [],
        count: (comments || []).length,
      });
    } catch (error) {
      logger.error('Get issue comments error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching comments',
      });
    }
  }

  /**
   * Create a comment on a pull request
   * POST /api/pull-requests/:id/comments
   */
  async createPrComment(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const { content } = req.body;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id || !content) {
        res.status(400).json({
          error: 'Bad request',
          message: 'PR ID and content are required',
        });
        return;
      }

      // Get PR with repository info to check access
      const { data: pr, error: prError } = await supabase
        .from('pull_requests')
        .select(`
          id,
          repository:repositories!inner(id, project_id)
        `)
        .eq('id', id)
        .single();

      if (prError || !pr) {
        res.status(404).json({
          error: 'Not found',
          message: 'Pull request not found',
        });
        return;
      }

      const repository = pr.repository as unknown as { id: string; project_id: string };
      const canAccess = await canAccessProject(supabase, userId, repository.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to comment on this pull request',
        });
        return;
      }

      const { data: comment, error: commentError } = await supabase
        .from('pr_comments')
        .insert({
          pr_id: id,
          user_id: userId,
          content,
        })
        .select(`
          id,
          content,
          created_at,
          updated_at,
          user:users!inner(id, username, email)
        `)
        .single();

      if (commentError || !comment) {
        logger.error('Failed to create PR comment', { error: commentError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to create comment',
        });
        return;
      }

      res.status(201).json({
        data: comment,
      });
    } catch (error) {
      logger.error('Create PR comment error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the comment',
      });
    }
  }

  /**
   * Get comments for a pull request
   * GET /api/pull-requests/:id/comments
   */
  async getPrComments(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;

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
          message: 'PR ID is required',
        });
        return;
      }

      const { data: pr, error: prError } = await supabase
        .from('pull_requests')
        .select(`
          id,
          repository:repositories!inner(id, project_id)
        `)
        .eq('id', id)
        .single();

      if (prError || !pr) {
        res.status(404).json({
          error: 'Not found',
          message: 'Pull request not found',
        });
        return;
      }

      const repository = pr.repository as unknown as { id: string; project_id: string };
      const canAccess = await canAccessProject(supabase, userId, repository.project_id);
      if (!canAccess) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have permission to view comments on this pull request',
        });
        return;
      }

      const { data: comments, error: commentsError } = await supabase
        .from('pr_comments')
        .select(`
          id,
          content,
          created_at,
          updated_at,
          user:users!inner(id, username, email)
        `)
        .eq('pr_id', id)
        .order('created_at', { ascending: true });

      if (commentsError) {
        logger.error('Failed to fetch PR comments', { error: commentsError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to fetch comments',
        });
        return;
      }

      res.status(200).json({
        data: comments || [],
        count: (comments || []).length,
      });
    } catch (error) {
      logger.error('Get PR comments error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching comments',
      });
    }
  }

  /**
   * Update a comment
   * PATCH /api/comments/:id
   */
  async updateComment(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const { content } = req.body;

      if (!userId || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      if (!id || !content) {
        res.status(400).json({
          error: 'Bad request',
          message: 'Comment ID and content are required',
        });
        return;
      }

      // Check if user owns the comment (search both issue and pr comments)
      let commentTable = 'issue_comments';
      let { data: comment, error: commentError } = await supabase
        .from('issue_comments')
        .select('id, user_id')
        .eq('id', id)
        .single();

      if (commentError || !comment) {
        // Try pr_comments
        const prResult = await supabase
          .from('pr_comments')
          .select('id, user_id')
          .eq('id', id)
          .single();
        comment = prResult.data;
        commentError = prResult.error;
        commentTable = 'pr_comments';
      }

      if (commentError || !comment) {
        res.status(404).json({
          error: 'Not found',
          message: 'Comment not found',
        });
        return;
      }

      if (comment.user_id !== userId) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You can only edit your own comments',
        });
        return;
      }

      // Update comment
      const { data: updated, error: updateError } = await supabase
        .from(commentTable)
        .update({ content })
        .eq('id', id)
        .select(`
          id,
          content,
          created_at,
          updated_at,
          user:users!inner(id, username, email)
        `)
        .single();

      if (updateError || !updated) {
        logger.error('Failed to update comment', { error: updateError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to update comment',
        });
        return;
      }

      res.status(200).json({
        data: updated,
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
   * Delete a comment
   * DELETE /api/comments/:id
   */
  async deleteComment(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const { id: rawId } = req.params;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;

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

      // Check if user owns the comment (search both tables)
      let commentTable = 'issue_comments';
      let { data: comment, error: commentError } = await supabase
        .from('issue_comments')
        .select('id, user_id')
        .eq('id', id)
        .single();

      if (commentError || !comment) {
        const prResult = await supabase
          .from('pr_comments')
          .select('id, user_id')
          .eq('id', id)
          .single();
        comment = prResult.data;
        commentError = prResult.error;
        commentTable = 'pr_comments';
      }

      if (commentError || !comment) {
        res.status(404).json({
          error: 'Not found',
          message: 'Comment not found',
        });
        return;
      }

      if (comment.user_id !== userId) {
        res.status(403).json({
          error: 'Forbidden',
          message: 'You can only delete your own comments',
        });
        return;
      }

      // Delete comment
      const { error: deleteError } = await supabase
        .from(commentTable)
        .delete()
        .eq('id', id);

      if (deleteError) {
        logger.error('Failed to delete comment', { error: deleteError });
        res.status(500).json({
          error: 'Internal server error',
          message: 'Failed to delete comment',
        });
        return;
      }

      res.status(200).json({
        message: 'Comment deleted successfully',
      });
    } catch (error) {
      logger.error('Delete comment error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while deleting the comment',
      });
    }
  }
}

export const commentsController = new CommentsController();
