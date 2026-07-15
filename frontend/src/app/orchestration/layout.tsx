'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AlertBanner } from '@/components/orchestration';
import { browserClient as supabase } from '@/lib/supabase';
import './orchestration.css';

interface OrchestrationLayoutProps {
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

  // Show nothing while checking auth — prevents flash of unprotected content
  if (!isAuthed) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
      </div>
    );
  }

  return <>{children}</>;
}

export default function OrchestrationLayout({ children }: OrchestrationLayoutProps) {
  return (
    <div className="orchestration-layout">
      <aside className="orchestration-sidebar">
        <div className="sidebar-header">
          <h2>Orchestration</h2>
        </div>
        <nav className="sidebar-nav">
          <NavLink href="/orchestration" exact>
            Dashboard
          </NavLink>
          <NavLink href="/orchestration/tasks">
            Tasks
          </NavLink>
          <NavLink href="/orchestration/sync-jobs">
            Sync Jobs
          </NavLink>
          <NavLink href="/orchestration/metrics">
            Metrics
          </NavLink>
          <NavLink href="/orchestration/cost-dashboard">
            Cost
          </NavLink>
          <NavLink href="/orchestration/events">
            Events
          </NavLink>
          <NavLink href="/orchestration/settings">
            Settings
          </NavLink>
        </nav>
      </aside>
      <main className="orchestration-main">
        <AuthGuard>
          <AlertBanner />
          {children}
        </AuthGuard>
      </main>
    </div>
  );
}

interface NavLinkProps {
  href: string;
  exact?: boolean;
  children: React.ReactNode;
}

function NavLink({ href, exact = false, children }: NavLinkProps) {
  const pathname = usePathname();
  const isActive = exact ? pathname === href : pathname?.startsWith(href);

  return (
    <Link
      href={href}
      className={`nav-link ${isActive ? 'active' : ''}`}
    >
      <span>{children}</span>
    </Link>
  );
}
