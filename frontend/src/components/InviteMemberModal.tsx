'use client';

import { useState, FormEvent } from 'react';
import { motion } from 'framer-motion';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: string;
  onSuccess?: () => void;
}

export default function InviteMemberModal({
  isOpen,
  onClose,
  projectId,
  onSuccess,
}: InviteMemberModalProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('viewer');
  const [validationError, setValidationError] = useState<string>('');
  const queryClient = useQueryClient();

  const createInvitationMutation = useMutation({
    mutationFn: async () => {
      return api.invitations.create(projectId, {
        inviteeEmail: email,
        role,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId, 'members'] });
      setEmail('');
      setRole('viewer');
      setValidationError('');
      onSuccess?.();
      onClose();
    },
    onError: (error: any) => {
      setValidationError(error.message || 'Failed to send invitation');
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setValidationError('');

    // Validate email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      setValidationError('Email is required');
      return;
    }
    if (!emailRegex.test(email)) {
      setValidationError('Please enter a valid email address');
      return;
    }

    createInvitationMutation.mutate();
  };

  const handleClose = () => {
    if (!createInvitationMutation.isPending) {
      setEmail('');
      setRole('viewer');
      setValidationError('');
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '1rem',
      }}
      onClick={handleClose}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2 }}
        style={{
          maxWidth: '500px',
          background: 'var(--bg)',
          borderRadius: '8px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '1.5rem',
          borderBottom: '1px solid var(--border)',
        }}>
          <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--text-primary)' }}>
            Invite Team Member
          </h2>
          <button
            onClick={handleClose}
            disabled={createInvitationMutation.isPending}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '1.5rem',
              cursor: createInvitationMutation.isPending ? 'not-allowed' : 'pointer',
              color: 'var(--text-secondary)',
              padding: 0,
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '4px',
              opacity: createInvitationMutation.isPending ? 0.5 : 1,
            }}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ padding: '1.5rem' }}>
            <div style={{ marginBottom: '1.25rem' }}>
              <label htmlFor="email" style={{
                display: 'block',
                marginBottom: '0.5rem',
                fontWeight: 500,
                color: 'var(--text-primary)',
              }}>
                Email Address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@example.com"
                disabled={createInvitationMutation.isPending}
                autoFocus
                required
                style={{
                  width: '100%',
                  padding: '0.625rem',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  color: 'var(--text-primary)',
                  fontSize: '0.9375rem',
                  opacity: createInvitationMutation.isPending ? 0.5 : 1,
                  cursor: createInvitationMutation.isPending ? 'not-allowed' : 'text',
                }}
              />
            </div>

            <div style={{ marginBottom: '1.25rem' }}>
              <label htmlFor="role" style={{
                display: 'block',
                marginBottom: '0.5rem',
                fontWeight: 500,
                color: 'var(--text-primary)',
              }}>
                Role
              </label>
              <select
                id="role"
                value={role}
                onChange={(e) => setRole(e.target.value as 'editor' | 'viewer')}
                disabled={createInvitationMutation.isPending}
                style={{
                  width: '100%',
                  padding: '0.625rem',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  color: 'var(--text-primary)',
                  fontSize: '0.9375rem',
                  opacity: createInvitationMutation.isPending ? 0.5 : 1,
                  cursor: createInvitationMutation.isPending ? 'not-allowed' : 'pointer',
                }}
              >
                <option value="viewer">Viewer - Read-only access</option>
                <option value="editor">Editor - Can add repositories and comment</option>
              </select>
              <small style={{ color: 'var(--text-secondary)', marginTop: '0.5rem', display: 'block' }}>
                Note: Only project owners can invite other owners
              </small>
            </div>

            {validationError && (
              <div style={{
                padding: '0.75rem',
                background: 'var(--error-bg, #fee)',
                color: 'var(--error, #c00)',
                borderRadius: '4px',
                marginTop: '1rem'
              }}>
                {validationError}
              </div>
            )}
          </div>

          <div style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '0.75rem',
            padding: '1.5rem',
            borderTop: '1px solid var(--border)',
          }}>
            <button
              type="button"
              onClick={handleClose}
              disabled={createInvitationMutation.isPending}
              style={{
                padding: '0.625rem 1.25rem',
                background: 'var(--surface)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border)',
                borderRadius: '4px',
                cursor: createInvitationMutation.isPending ? 'not-allowed' : 'pointer',
                opacity: createInvitationMutation.isPending ? 0.5 : 1,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createInvitationMutation.isPending || !email.trim()}
              style={{
                padding: '0.625rem 1.25rem',
                background: createInvitationMutation.isPending ? 'var(--surface)' : 'var(--signal)',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: createInvitationMutation.isPending || !email.trim() ? 'not-allowed' : 'pointer',
                opacity: createInvitationMutation.isPending || !email.trim() ? 0.5 : 1,
              }}
            >
              {createInvitationMutation.isPending ? 'Sending...' : 'Send Invitation'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
