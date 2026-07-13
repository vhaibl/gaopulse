'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import './orchestration.css';

interface OrchestrationLayoutProps {
  children: React.ReactNode;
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
        {children}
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
