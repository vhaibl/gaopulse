'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';

interface Project {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = params.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);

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

      setProject(data);
    } catch (error) {
      console.error('Failed to load project:', error);
      router.push('/projects');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--bg)' }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4" style={{ color: 'var(--text-secondary)' }}>Loading...</p>
        </div>
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div>
              <Link href="/projects" className="text-sm hover:underline" style={{ color: 'var(--signal)' }}>
                ← Back to projects
              </Link>
              <h1 className="text-2xl font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                {project.name}
              </h1>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {project.description || 'No description'}
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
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
      </main>
    </div>
  );
}
