'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import InviteMemberModal from '@/components/InviteMemberModal';

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState<'owner' | 'editor' | 'viewer' | null>(null);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);

  useEffect(() => {
    loadProject();
  }, [projectId]);

  const loadProject = async () => {
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/login');
        return;
      }

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single();

      if (error || !data) {
        router.push('/projects');
        return;
      }

      // Check if user is owner
      if (data.owner_id === session.user.id) {
        setUserRole('owner');
      } else {
        // Check project_members for role
        const { data: memberData } = await supabase
          .from('project_members')
          .select('role')
          .eq('project_id', projectId)
          .eq('user_id', session.user.id)
          .single();

        if (memberData) {
          setUserRole(memberData.role as 'owner' | 'editor' | 'viewer');
        }
      }
    } catch (error) {
      console.error('Failed to load project:', error);
      router.push('/projects');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '60vh' }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4" style={{ color: 'var(--text-secondary)' }}>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
            Overview
          </h1>
          <p className="text-sm mb-0" style={{ color: 'var(--text-secondary)' }}>
            Manage repositories, issues, pull requests, and documents for this project.
          </p>
        </div>
        {(userRole === 'owner' || userRole === 'editor') && (
          <button
            onClick={() => setIsInviteModalOpen(true)}
            style={{
              padding: '0.625rem 1.25rem',
              background: 'var(--signal)',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '0.9375rem',
              fontWeight: 500,
            }}
          >
            Invite Member
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Link
          href={`/projects/${projectId}/repositories`}
          className="block p-6 rounded-lg border hover:shadow-lg transition-shadow"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        >
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
            Repositories
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Manage GitHub and GitCode repositories
          </p>
        </Link>

        <Link
          href={`/projects/${projectId}/issues`}
          className="block p-6 rounded-lg border hover:shadow-lg transition-shadow"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        >
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
            Issues
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            View and manage issues from all repositories
          </p>
        </Link>

        <Link
          href={`/projects/${projectId}/pulls`}
          className="block p-6 rounded-lg border hover:shadow-lg transition-shadow"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        >
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
            Pull Requests
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            View and manage pull requests from all repositories
          </p>
        </Link>

        <Link
          href={`/projects/${projectId}/documents`}
          className="block p-6 rounded-lg border hover:shadow-lg transition-shadow"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        >
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
            Documents
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Collaborative markdown docs with versioning
          </p>
        </Link>

        <Link
          href={`/projects/${projectId}/agents`}
          className="block p-6 rounded-lg border hover:shadow-lg transition-shadow"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        >
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
            Agents
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Monitor AI agents and their tasks
          </p>
        </Link>

        <div
          className="block p-6 rounded-lg border opacity-60"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', boxShadow: 'var(--shadow)' }}
        >
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
            Members
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Coming in Phase 5
          </p>
        </div>
      </div>

      <InviteMemberModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        projectId={projectId}
        onSuccess={() => {
          // Could show a success message or refresh members list
        }}
      />
    </div>
  );
}
