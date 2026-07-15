'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import { browserClient as supabase } from '@/lib/supabase';
import '../projects-layout.css';

interface ProjectLayoutProps {
  children: React.ReactNode;
}

function AuthGuard({ children }: { children: React.ReactNode }) {
  const [isAuthed, setIsAuthed] = useState(false);
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      if (!session) {
        const loginUrl = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
        router.push(loginUrl);
      } else {
        setIsAuthed(true);
      }
    }).catch(() => {
      if (!cancelled) {
        router.push('/login');
      }
    });

    return () => { cancelled = true; };
  }, [router]);

  if (!isAuthed) {
    return (
      <div className="projects-auth-loading">
        <div className="projects-auth-loading-spinner" />
      </div>
    );
  }

  return <>{children}</>;
}

interface NavLinkProps {
  href: string;
  exact?: boolean;
  children: React.ReactNode;
}

function ProjectNavLink({ href, exact = false, children }: NavLinkProps) {
  const pathname = usePathname();
  const isActive = exact ? pathname === href : pathname?.startsWith(href);

  return (
    <Link
      href={href}
      className={`projects-nav-link ${isActive ? 'active' : ''}`}
    >
      <span>{children}</span>
    </Link>
  );
}

export default function ProjectLayout({ children }: ProjectLayoutProps) {
  const params = useParams();
  const projectId = params.id as string;
  const [projectName, setProjectName] = useState<string>('');
  const [projectDesc, setProjectDesc] = useState<string>('');

  useEffect(() => {
    if (!projectId) return;

    let cancelled = false;

    supabase
      .from('projects')
      .select('name, description')
      .eq('id', projectId)
      .single()
      .then(({ data }) => {
        if (cancelled || !data) return;
        setProjectName(data.name || '');
        setProjectDesc(data.description || '');
      });

    return () => { cancelled = true; };
  }, [projectId]);

  return (
    <div className="projects-layout">
      <aside className="projects-sidebar">
        <div className="projects-sidebar-header">
          <h2>{projectName || 'Project'}</h2>
          {projectDesc && <p>{projectDesc}</p>}
        </div>
        <Link href="/projects" className="projects-sidebar-back">
          ← All Projects
        </Link>
        <nav className="projects-sidebar-nav">
          <ProjectNavLink href={`/projects/${projectId}`} exact>
            Overview
          </ProjectNavLink>
          <ProjectNavLink href={`/projects/${projectId}/repositories`}>
            Repositories
          </ProjectNavLink>
          <ProjectNavLink href={`/projects/${projectId}/issues`}>
            Issues
          </ProjectNavLink>
          <ProjectNavLink href={`/projects/${projectId}/pulls`}>
            Pull Requests
          </ProjectNavLink>
          <ProjectNavLink href={`/projects/${projectId}/documents`}>
            Documents
          </ProjectNavLink>
          <ProjectNavLink href={`/projects/${projectId}/agents`}>
            Agents
          </ProjectNavLink>
        </nav>
      </aside>
      <main className="projects-main">
        <AuthGuard>
          {children}
        </AuthGuard>
      </main>
    </div>
  );
}
