'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/Button';
import CreateProjectModal from '@/components/CreateProjectModal';
import './[id]/project-layout.css';

interface Project {
  id: string;
  name: string;
  description: string;
  created_at: string;
}

export default function ProjectsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        router.push('/login');
        return;
      }

      setUser(session.user);
      loadProjects();
    } catch (error) {
      console.error('Auth check failed:', error);
      router.push('/login');
    }
  };

  const loadProjects = async () => {
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setProjects(data || []);
    } catch (error) {
      console.error('Failed to load projects:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProject = async (name: string, description: string) => {
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data, error } = await supabase
        .from('projects')
        .insert([{
          name,
          description,
          owner_id: user.id
        }])
        .select()
        .single();

      if (error) throw error;

      setProjects([data, ...projects]);
    } catch (error: any) {
      console.error('Failed to create project:', error);
      throw error;
    }
  };

  const handleLogout = async () => {
    const { supabase } = await import('@/lib/supabase');
    await supabase.auth.signOut();
    localStorage.removeItem('auth_token');
    router.push('/login');
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent" />
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="project-layout">
      <aside className="project-sidebar">
        <div className="project-sidebar-header">
          <h2 className="project-sidebar-title">GaoPulse</h2>
          <p className="project-sidebar-description">{user?.email}</p>
        </div>
        <nav className="project-sidebar-nav">
          <Link
            href="/projects"
            className={`project-nav-link ${pathname === '/projects' ? 'active' : ''}`}
          >
            Projects
          </Link>
          <Link
            href="/orchestration"
            className={`project-nav-link ${pathname?.startsWith('/orchestration') ? 'active' : ''}`}
          >
            Orchestration
          </Link>
          <button
            onClick={handleLogout}
            className="project-nav-link text-left"
            style={{ background: 'none', border: 'none', cursor: 'pointer' }}
          >
            Logout
          </button>
        </nav>
      </aside>

      <main className="project-main">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
              Projects
            </h2>
            <p className="mt-1" style={{ color: 'var(--text-secondary)' }}>
              Manage your GitHub and GitCode repositories
            </p>
          </div>
          <Button variant="primary" onClick={() => setIsModalOpen(true)}>
            New Project
          </Button>
        </div>

        {/* Projects Grid */}
        {projects.length === 0 ? (
          <div className="text-center py-12 border rounded-lg" style={{ borderColor: 'var(--border)' }}>
            <p className="text-lg mb-4" style={{ color: 'var(--text-secondary)' }}>
              No projects yet
            </p>
            <Button variant="primary" onClick={() => setIsModalOpen(true)}>
              Create your first project
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {projects.map((project) => (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="block p-6 rounded-lg border hover:shadow-lg transition-shadow"
                style={{
                  background: 'var(--surface)',
                  borderColor: 'var(--border)',
                  boxShadow: 'var(--shadow)',
                }}
              >
                <h3 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
                  {project.name}
                </h3>
                <p className="text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                  {project.description || 'No description'}
                </p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Created {new Date(project.created_at).toLocaleDateString()}
                </p>
              </Link>
            ))}
          </div>
        )}
      </main>

      <CreateProjectModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateProject}
      />
    </div>
  );
}
