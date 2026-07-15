'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

interface Invitation {
  id: string;
  project_id: string;
  inviter_id: string;
  invitee_email: string;
  role: 'editor' | 'viewer';
  status: string;
  expires_at: string;
  created_at: string;
  project: {
    id: string;
    name: string;
    description?: string;
  };
}

export default function InvitationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [processingId, setProcessingId] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['invitations'],
    queryFn: async () => {
      const response = await api.invitations.listMine();
      return response.data as Invitation[];
    },
    refetchInterval: 30000, // Refetch every 30 seconds
  });

  const acceptMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      setProcessingId(invitationId);
      return api.invitations.accept(invitationId);
    },
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      // Redirect to project
      if (response.data?.projectId) {
        router.push(`/projects/${response.data.projectId}`);
      }
    },
    onError: (error: any) => {
      alert(error.message || 'Failed to accept invitation');
      setProcessingId(null);
    },
  });

  const declineMutation = useMutation({
    mutationFn: async (invitationId: string) => {
      setProcessingId(invitationId);
      return api.invitations.decline(invitationId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['invitations'] });
      setProcessingId(null);
    },
    onError: (error: any) => {
      alert(error.message || 'Failed to decline invitation');
      setProcessingId(null);
    },
  });

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const getTimeRemaining = (expiresAt: string) => {
    const now = new Date();
    const expires = new Date(expiresAt);
    const diffMs = expires.getTime() - now.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

    if (diffHours < 0) return 'Expired';
    if (diffHours < 24) return `${diffHours}h remaining`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d remaining`;
  };

  const isExpiringSoon = (expiresAt: string) => {
    const now = new Date();
    const expires = new Date(expiresAt);
    const diffHours = (expires.getTime() - now.getTime()) / (1000 * 60 * 60);
    return diffHours < 24 && diffHours > 0;
  };

  if (isLoading) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--text-secondary)' }}>Loading invitations...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'var(--error, #c00)' }}>Failed to load invitations</p>
      </div>
    );
  }

  const invitations = data || [];

  return (
    <div style={{ padding: '2rem', maxWidth: '900px', margin: '0 auto' }}>
      <div style={{ marginBottom: '2rem' }}>
        <h1 style={{ fontSize: '1.75rem', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
          Project Invitations
        </h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          You have {invitations.length} pending {invitations.length === 1 ? 'invitation' : 'invitations'}
        </p>
      </div>

      {invitations.length === 0 ? (
        <div style={{
          padding: '3rem',
          textAlign: 'center',
          background: 'var(--surface)',
          borderRadius: '8px',
          border: '1px solid var(--border)',
        }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.125rem' }}>
            No pending invitations
          </p>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
            When someone invites you to a project, it will appear here
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {invitations.map((invitation) => (
            <div
              key={invitation.id}
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: '8px',
                padding: '1.5rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                <div style={{ flex: 1 }}>
                  <h3 style={{ fontSize: '1.125rem', marginBottom: '0.25rem', color: 'var(--text-primary)' }}>
                    {invitation.project.name}
                  </h3>
                  {invitation.project.description && (
                    <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
                      {invitation.project.description}
                    </p>
                  )}
                  <div style={{ display: 'flex', gap: '1rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    <span>Role: <strong style={{ color: 'var(--text-primary)' }}>{invitation.role}</strong></span>
                    <span>•</span>
                    <span>Invited {formatDate(invitation.created_at)}</span>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{
                    fontSize: '0.75rem',
                    padding: '0.25rem 0.5rem',
                    borderRadius: '4px',
                    background: isExpiringSoon(invitation.expires_at) ? 'var(--warning-bg, #fff3cd)' : 'var(--surface)',
                    color: isExpiringSoon(invitation.expires_at) ? 'var(--warning, #856404)' : 'var(--text-secondary)',
                    border: '1px solid var(--border)',
                  }}>
                    {getTimeRemaining(invitation.expires_at)}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => declineMutation.mutate(invitation.id)}
                  disabled={processingId === invitation.id}
                  style={{
                    padding: '0.5rem 1rem',
                    background: 'var(--surface)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border)',
                    borderRadius: '4px',
                    cursor: processingId === invitation.id ? 'not-allowed' : 'pointer',
                    opacity: processingId === invitation.id ? 0.5 : 1,
                  }}
                >
                  Decline
                </button>
                <button
                  onClick={() => acceptMutation.mutate(invitation.id)}
                  disabled={processingId === invitation.id}
                  style={{
                    padding: '0.5rem 1rem',
                    background: processingId === invitation.id ? 'var(--surface)' : 'var(--signal)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: processingId === invitation.id ? 'not-allowed' : 'pointer',
                    opacity: processingId === invitation.id ? 0.5 : 1,
                  }}
                >
                  {processingId === invitation.id ? 'Processing...' : 'Accept'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
