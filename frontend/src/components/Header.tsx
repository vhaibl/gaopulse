'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Breadcrumbs } from './Breadcrumbs';
import './Header.css';

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    async function loadUser() {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email) {
        setUserEmail(session.user.email);
      }
    }

    loadUser();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.email) {
        setUserEmail(session.user.email);
      } else {
        setUserEmail(null);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    localStorage.removeItem('auth_token');
    router.push('/login');
  };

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
        </nav>
        <div className="header__breadcrumbs">
          <Breadcrumbs />
        </div>
        <div className="header__right">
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
