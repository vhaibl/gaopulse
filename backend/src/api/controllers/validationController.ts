import { Request, Response } from 'express';
import { canEditProject } from '../../utils/projectAccess';
import { extractRepoInfo } from '../../utils/repoExtractor';
import TokenValidationService from '../../services/tokenValidation.service';
import { logger } from '../../utils/logger';

export class ValidationController {
  async validateToken(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const supabase = req.supabase;
      const projectId = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;

      if (!userId || !supabase) {
        res.status(401).json({ error: 'Unauthorized', message: 'User authentication required' });
        return;
      }

      const canEdit = await canEditProject(supabase, userId, projectId);
      if (!canEdit) {
        res.status(403).json({ error: 'Forbidden', message: 'You do not have permission to validate tokens for this project' });
        return;
      }

      const { url, token, provider } = req.body;
      const repoInfo = extractRepoInfo(url);

      if (!repoInfo || repoInfo.provider !== provider) {
        res.status(400).json({ error: 'Bad request', message: 'Invalid repository URL or provider mismatch' });
        return;
      }

      const result = await TokenValidationService.validateToken({
        token,
        platform: provider,
        owner: repoInfo.owner,
        repo: repoInfo.repo,
      });

      res.status(200).json(result);
    } catch (error) {
      logger.error('Validate token error:', error);
      res.status(500).json({ error: 'Internal server error', message: 'Token validation failed' });
    }
  }
}

export const validationController = new ValidationController();
