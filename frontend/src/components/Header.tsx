'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { api } from '@/lib/api';
import { Breadcrumbs } from './Breadcrumbs';
import { ThemeToggle } from './ThemeToggle';
import './Header.css';

/**
 * Header component
 *
 * AUTH GUARD STRATEGY:
 * 1. MIDDLEWARE: Primary defense - redirects without server-side session
 * 2. getSession(): Carries cookies from middleware, hydrates app state
 * 3. localStorage: Client-side fallback if cookies missing (user navigated directly)
 *
 * WHY CLIENT GUARD IF MIDDLEWARE EXISTS:
 * - User navigates directly to /projects (skips middleware on browser refresh)
 * - Survival mechanism - app still works via localStorage fallback
 */
export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Fetch invitations count
  const { data: invitationsData } = useQuery({
    queryKey: ['invitations'],
    queryFn: async () => {
      try {
        const response = await api.invitations.listMine();
        return response.data || [];
      } catch (error) {
        return [];
      }
    },
    enabled: !!userEmail, // Only fetch if user is logged in
    refetchInterval: 60000, // Refetch every minute
    refetchOnWindowFocus: true,
  });

  const invitationsCount = invitationsData?.length || 0;

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();

        if (error) {
          console.error('Failed to get session:', error);
          setSessionError(error.message);
          return;
        }

        if (mounted && session?.user?.email) {
          setUserEmail(session.user.email);
        }
      } catch (error: any) {
        console.error('Network error:', error);
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    loadUser();

    // Listen for auth state changes (token refresh, sign out)
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (mounted && session?.user?.email) {
          setUserEmail(session.user.email);
        } else if (mounted) {
          setUserEmail(null);
        }
      }
    );

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();

      // Clean up localStorage token (legacy for client-side API calls)
      localStorage.removeItem('auth_token');

      router.push('/login');
      router.refresh();
    } catch (error: any) {
      console.error('Logout failed:', error);
      // Even if API call fails, try basic navigation
      router.push('/login');
    }
  };

  // Show loading state or error
  if (isLoading) {
    return (
      <header className="header">
        <div className="header__container">Loading...</div>
      </header>
    );
  }

  if (sessionError) {
    return (
      <header className="header">
        <div className="header__container">Error: {sessionError} - <Link href="/login">Sign In</Link></div>
      </header>
    );
  }

  // Don't render header on login/register pages or when not authenticated
  if (!userEmail || pathname === '/login' || pathname === '/register') {
    return null;
  }

  return (
    <header className="header">
      <div className="header__container">
        <Link href="/projects" className="header__logo">
          <img src="/favicon.svg" alt="GaoPulse" className="header__logo-icon" />
          <span>GaoPulse</span>
        </Link>
        <nav className="header__nav">
          <Link
            href="/projects"
            className={`header__nav-link ${pathname.startsWith('/projects') ? 'header__nav-link--active' : ''}`}
          >
            Projects
          </Link>
          <Link
            href="/orchestration"
            className={`header__nav-link ${pathname.startsWith('/orchestration') ? 'header__nav-link--active' : ''}`}
          >
            Orchestration
          </Link>
          <Link
            href="/invitations"
            className={`header__nav-link ${pathname.startsWith('/invitations') ? 'header__nav-link--active' : ''}`}
            style={{ position: 'relative' }}
          >
            Invitations
            {invitationsCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '-4px',
                right: '-8px',
                background: 'var(--signal)',
                color: '#fff',
                fontSize: '0.625rem',
                fontWeight: 700,
                padding: '0.125rem 0.375rem',
                borderRadius: '10px',
                minWidth: '16px',
                textAlign: 'center',
              }}>
                {invitationsCount}
              </span>
            )}
          </Link>
        </nav>
        <div className="header__breadcrumbs">
          <Breadcrumbs />
        </div>
        <div className="header__right">
          <ThemeToggle />
          <span className="header__user-email">{userEmail}</span>
          <button
            onClick={handleLogout}
            className="header__logout-btn"
            type="button"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
