import { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import { canEditProject } from '../utils/projectAccess';

export interface Invitation {
  id: string;
  project_id: string;
  inviter_id: string;
  invitee_email: string;
  role: 'editor' | 'viewer';
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  expires_at: string;
  created_at: string;
  accepted_at?: string;
}

export interface InvitationWithProject extends Invitation {
  project: {
    id: string;
    name: string;
    description?: string;
  };
}

export class InvitationService {
  /**
   * Create a new project invitation
   */
  static async createInvitation(
    supabase: SupabaseClient,
    projectId: string,
    inviterUserId: string,
    inviteeEmail: string,
    role: 'editor' | 'viewer'
  ): Promise<Invitation> {
    // Validate inviter has permission (owner or editor)
    const canEdit = await canEditProject(supabase, inviterUserId, projectId);
    if (!canEdit) {
      throw new Error('Only project owners and editors can invite members');
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(inviteeEmail)) {
      throw new Error('Invalid email address');
    }

    // Check if user is already a member
    const { data: existingMember } = await supabase
      .from('project_members')
      .select('user_id')
      .eq('project_id', projectId)
      .eq('user_id', supabase.auth.getUser().then(u => u.data.user?.id))
      .single();

    // Better approach: check by email in users table then project_members
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', inviteeEmail)
      .single();

    if (existingUser) {
      const { data: membership } = await supabase
        .from('project_members')
        .select('id')
        .eq('project_id', projectId)
        .eq('user_id', existingUser.id)
        .single();

      if (membership) {
        throw new Error('User is already a member of this project');
      }
    }

    // Check for existing pending invitation
    const { data: existingInvitation } = await supabase
      .from('project_invitations')
      .select('id, status')
      .eq('project_id', projectId)
      .eq('invitee_email', inviteeEmail)
      .eq('status', 'pending')
      .single();

    if (existingInvitation) {
      throw new Error('An invitation has already been sent to this email');
    }

    // Generate secure random token
    const token = crypto.randomBytes(32).toString('hex');

    // Set expiry to 7 days from now
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // Create invitation
    const { data: invitation, error } = await supabase
      .from('project_invitations')
      .insert({
        project_id: projectId,
        inviter_id: inviterUserId,
        invitee_email: inviteeEmail.toLowerCase().trim(),
        role,
        token,
        expires_at: expiresAt.toISOString(),
      })
      .select('id, project_id, inviter_id, invitee_email, role, status, expires_at, created_at')
      .single();

    if (error) {
      throw new Error(`Failed to create invitation: ${error.message}`);
    }

    return invitation;
  }

  /**
   * List all pending invitations for a user's email
   */
  static async listUserInvitations(
    supabase: SupabaseClient,
    userEmail: string
  ): Promise<InvitationWithProject[]> {
    const now = new Date().toISOString();

    const { data: invitations, error } = await supabase
      .from('project_invitations')
      .select(`
        id,
        project_id,
        inviter_id,
        invitee_email,
        role,
        status,
        expires_at,
        created_at,
        accepted_at,
        project:projects(id, name, description)
      `)
      .eq('invitee_email', userEmail.toLowerCase().trim())
      .eq('status', 'pending')
      .gt('expires_at', now)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch invitations: ${error.message}`);
    }

    return invitations as unknown as InvitationWithProject[];
  }

  /**
   * Accept an invitation and add user to project
   */
  static async acceptInvitation(
    supabase: SupabaseClient,
    invitationId: string,
    userId: string,
    userEmail: string
  ): Promise<{ projectId: string; projectName: string }> {
    // Fetch invitation
    const { data: invitation, error: fetchError } = await supabase
      .from('project_invitations')
      .select('*, project:projects(id, name)')
      .eq('id', invitationId)
      .single();

    if (fetchError || !invitation) {
      throw new Error('Invitation not found');
    }

    // Verify email matches
    if (invitation.invitee_email.toLowerCase() !== userEmail.toLowerCase().trim()) {
      throw new Error('This invitation is not for your email address');
    }

    // Verify not expired
    if (new Date(invitation.expires_at) < new Date()) {
      throw new Error('This invitation has expired');
    }

    // Verify status is pending
    if (invitation.status !== 'pending') {
      throw new Error('This invitation has already been processed');
    }

    // Add user to project_members
    const { error: memberError } = await supabase
      .from('project_members')
      .insert({
        project_id: invitation.project_id,
        user_id: userId,
        role: invitation.role,
      });

    if (memberError) {
      // Check if already a member (race condition)
      if (memberError.code === '23505') {
        throw new Error('You are already a member of this project');
      }
      throw new Error(`Failed to add member: ${memberError.message}`);
    }

    // Update invitation status
    const { error: updateError } = await supabase
      .from('project_invitations')
      .update({
        status: 'accepted',
        accepted_at: new Date().toISOString(),
      })
      .eq('id', invitationId);

    if (updateError) {
      throw new Error(`Failed to update invitation: ${updateError.message}`);
    }

    return {
      projectId: invitation.project_id,
      projectName: (invitation as any).project.name,
    };
  }

  /**
   * Decline an invitation
   */
  static async declineInvitation(
    supabase: SupabaseClient,
    invitationId: string,
    userEmail: string
  ): Promise<void> {
    // Fetch invitation to verify email
    const { data: invitation, error: fetchError } = await supabase
      .from('project_invitations')
      .select('invitee_email')
      .eq('id', invitationId)
      .single();

    if (fetchError || !invitation) {
      throw new Error('Invitation not found');
    }

    // Verify email matches
    if (invitation.invitee_email.toLowerCase() !== userEmail.toLowerCase().trim()) {
      throw new Error('This invitation is not for your email address');
    }

    // Update status to declined
    const { error: updateError } = await supabase
      .from('project_invitations')
      .update({ status: 'declined' })
      .eq('id', invitationId);

    if (updateError) {
      throw new Error(`Failed to decline invitation: ${updateError.message}`);
    }
  }

  /**
   * Cancel an invitation (inviter only)
   */
  static async cancelInvitation(
    supabase: SupabaseClient,
    invitationId: string,
    userId: string
  ): Promise<void> {
    // Fetch invitation to verify inviter
    const { data: invitation, error: fetchError } = await supabase
      .from('project_invitations')
      .select('inviter_id')
      .eq('id', invitationId)
      .single();

    if (fetchError || !invitation) {
      throw new Error('Invitation not found');
    }

    // Verify user is the inviter
    if (invitation.inviter_id !== userId) {
      throw new Error('Only the inviter can cancel this invitation');
    }

    // Update status to cancelled
    const { error: updateError } = await supabase
      .from('project_invitations')
      .update({ status: 'cancelled' })
      .eq('id', invitationId);

    if (updateError) {
      throw new Error(`Failed to cancel invitation: ${updateError.message}`);
    }
  }
}
