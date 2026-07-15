import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { InvitationService } from '../../services/invitation.service';

export class InvitationsController {
  /**
   * Create a new project invitation
   * POST /api/projects/:projectId/invitations
   */
  async create(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const userEmail = req.user?.email;
      const supabase = req.supabase;

      if (!userId || !supabase || !userEmail) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      const projectId = req.params.projectId as string;
      const { inviteeEmail, role } = req.body;

      // Validate input
      if (!inviteeEmail || !role) {
        res.status(400).json({
          error: 'Validation error',
          message: 'inviteeEmail and role are required',
        });
        return;
      }

      // Validate role
      if (role !== 'editor' && role !== 'viewer') {
        res.status(400).json({
          error: 'Validation error',
          message: 'role must be either "editor" or "viewer"',
        });
        return;
      }

      // Prevent inviting yourself
      if (inviteeEmail.toLowerCase().trim() === userEmail.toLowerCase()) {
        res.status(400).json({
          error: 'Validation error',
          message: 'You cannot invite yourself',
        });
        return;
      }

      // Create invitation
      const invitation = await InvitationService.createInvitation(
        supabase,
        projectId,
        userId,
        inviteeEmail,
        role
      );

      logger.info(`Invitation created: ${invitation.id} for ${inviteeEmail} to project ${projectId}`);

      res.status(201).json({
        message: 'Invitation created successfully',
        data: invitation,
      });
    } catch (error: any) {
      logger.error('Create invitation error:', error);

      if (error.message.includes('permission') || error.message.includes('owners and editors')) {
        res.status(403).json({
          error: 'Forbidden',
          message: error.message,
        });
        return;
      }

      if (error.message.includes('already')) {
        res.status(400).json({
          error: 'Validation error',
          message: error.message,
        });
        return;
      }

      if (error.message.includes('Invalid email')) {
        res.status(400).json({
          error: 'Validation error',
          message: error.message,
        });
        return;
      }

      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while creating the invitation',
      });
    }
  }

  /**
   * List all pending invitations for the current user
   * GET /api/invitations
   */
  async list(req: Request, res: Response): Promise<void> {
    try {
      const userEmail = req.user?.email;
      const supabase = req.supabase;

      logger.info('List invitations request', {
        userEmail,
        hasSupabase: !!supabase,
        hasUser: !!req.user,
      });

      if (!userEmail || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      // Use service client for invitations query to bypass RLS issues
      // The controller already verified authentication, so this is safe
      const { getServiceClient } = await import('../../config/db');
      const serviceSupabase = getServiceClient();

      const invitations = await InvitationService.listUserInvitations(
        serviceSupabase,
        userEmail
      );

      logger.info('Invitations fetched', { count: invitations.length });

      res.status(200).json({
        message: 'Invitations fetched successfully',
        data: invitations,
      });
    } catch (error: any) {
      logger.error('List invitations error:', {
        message: error.message,
        stack: error.stack,
        name: error.name,
      });
      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while fetching invitations',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  }

  /**
   * Accept an invitation
   * POST /api/invitations/:id/accept
   */
  async accept(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const userEmail = req.user?.email;
      const supabase = req.supabase;

      if (!userId || !userEmail || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      const invitationId = req.params.id as string;

      const result = await InvitationService.acceptInvitation(
        supabase,
        invitationId,
        userId,
        userEmail
      );

      logger.info(`Invitation accepted: ${invitationId} by user ${userId}`);

      res.status(200).json({
        message: 'Invitation accepted successfully',
        data: {
          projectId: result.projectId,
          projectName: result.projectName,
        },
      });
    } catch (error: any) {
      logger.error('Accept invitation error:', error);

      if (error.message.includes('not found')) {
        res.status(404).json({
          error: 'Not found',
          message: error.message,
        });
        return;
      }

      if (error.message.includes('expired')) {
        res.status(410).json({
          error: 'Invitation expired',
          message: error.message,
        });
        return;
      }

      if (error.message.includes('not for your email') || error.message.includes('already been processed')) {
        res.status(400).json({
          error: 'Validation error',
          message: error.message,
        });
        return;
      }

      if (error.message.includes('already a member')) {
        res.status(400).json({
          error: 'Validation error',
          message: error.message,
        });
        return;
      }

      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while accepting the invitation',
      });
    }
  }

  /**
   * Decline an invitation
   * POST /api/invitations/:id/decline
   */
  async decline(req: Request, res: Response): Promise<void> {
    try {
      const userEmail = req.user?.email;
      const supabase = req.supabase;

      if (!userEmail || !supabase) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'User authentication required',
        });
        return;
      }

      const invitationId = req.params.id as string;

      await InvitationService.declineInvitation(
        supabase,
        invitationId,
        userEmail
      );

      logger.info(`Invitation declined: ${invitationId} by ${userEmail}`);

      res.status(200).json({
        message: 'Invitation declined successfully',
      });
    } catch (error: any) {
      logger.error('Decline invitation error:', error);

      if (error.message.includes('not found')) {
        res.status(404).json({
          error: 'Not found',
          message: error.message,
        });
        return;
      }

      if (error.message.includes('not for your email')) {
        res.status(400).json({
          error: 'Validation error',
          message: error.message,
        });
        return;
      }

      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while declining the invitation',
      });
    }
  }

  /**
   * Cancel an invitation (inviter only)
   * DELETE /api/invitations/:id
   */
  async cancel(req: Request, res: Response): Promise<void> {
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

      const invitationId = req.params.id as string;

      await InvitationService.cancelInvitation(
        supabase,
        invitationId,
        userId
      );

      logger.info(`Invitation cancelled: ${invitationId} by user ${userId}`);

      res.status(204).send();
    } catch (error: any) {
      logger.error('Cancel invitation error:', error);

      if (error.message.includes('not found')) {
        res.status(404).json({
          error: 'Not found',
          message: error.message,
        });
        return;
      }

      if (error.message.includes('Only the inviter')) {
        res.status(403).json({
          error: 'Forbidden',
          message: error.message,
        });
        return;
      }

      res.status(500).json({
        error: 'Internal server error',
        message: 'An unexpected error occurred while cancelling the invitation',
      });
    }
  }
}
