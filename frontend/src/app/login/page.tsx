'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

/**
 * Login Page
 *
 * AUTH FLOW (Supabase SSR):
 * 1. Client signs in with supabase.auth.signInWithPassword (localStorage)
 * 2. Browser stores session in localStorage + browser cookies (if configured)
 * 3. Navigate to /projects → browser sends cookies automatically
 * 4. Middleware reads cookies → validates session → allows access
 *
 * COOKIE SYNC:
 * - Supabase BrowserClient auto-syncs with server via cookies
 * - Middleware handles token refresh and cookie updates
 * - No manual sync endpoint needed (middleware does it on every request)
 *
 * FALLBACK:
 * - Client-side guards (Header getSession) work via localStorage
 * - If cookies fail, localStorage auth still prevents hard failures
 */

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Email and password are required');
      return;
    }

    setIsLoading(true);

    try {
      const { supabase } = await import('@/lib/supabase');
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      if (data.session) {
        // Store token in localStorage for client-side API calls (legacy)
        localStorage.setItem('auth_token', data.session.access_token);

        // Navigate to projects - middleware will read cookies and validate
        router.push('/projects');
        router.refresh();
      }
    } catch (error: any) {
      setError(error.message || 'Login failed');
      console.error('Login failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setIsLoading(true);
    setError('');

    try {
      const { api } = await import('@/lib/api');
      const data = await api.auth.demoLogin();

      if (data.session?.access_token) {
        const { supabase } = await import('@/lib/supabase');
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });

        if (sessionError) throw sessionError;

        localStorage.setItem('auth_token', data.session.access_token);

        router.push('/projects');
        router.refresh();
      }
    } catch (error: any) {
      setError(error.message || 'Demo login failed');
      console.error('Demo login failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGitCodeLogin = () => {
    const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
    const baseUrl = rawApiUrl.replace(/\/api\/?$/, '');
    window.location.href = `${baseUrl}/api/auth/oauth/gitcode/start`;
  };

  return (
    <div style={{ padding: '0 var(--space-5)' }}>
      <section
        style={{
          alignItems: 'center',
          display: 'flex',
          gap: 'var(--space-4)',
          margin: '80px auto var(--space-5)',
          maxWidth: '400px',
        }}
      >
        <div
          style={{
            color: 'var(--text-primary)',
            flex: '0 0 auto',
            fontFamily: 'var(--font-cjk)',
            fontSize: '72px',
            lineHeight: 1,
          }}
        >
          稿
        </div>
        <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
          gǎo is Chinese for &quot;draft&quot; — a document not yet alive. GaoPulse gives it a pulse, carrying it from rough draft to ready-to-ship.
        </p>
      </section>

      <div
        className="card"
        style={{ maxWidth: '400px', margin: '0 auto' }}
      >
        <h1 style={{ fontSize: '1.75rem', fontWeight: 700, marginBottom: 'var(--space-4)' }}>Sign in to GaoPulse</h1>
        <p
          style={{
            color: 'var(--text-secondary)',
            marginBottom: 'var(--space-5)',
          }}
        >
          Enter your email and password to continue
        </p>

        {error && (
          <div
            className="chip chip--rejected"
            style={{ marginBottom: 'var(--space-4)', width: '100%' }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <input
            className="input"
            name="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={isLoading}
            style={{ width: '100%', marginBottom: 'var(--space-4)' }}
          />
          <input
            className="input"
            name="password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={isLoading}
            style={{ width: '100%', marginBottom: 'var(--space-4)' }}
          />
          <button
            className="btn-primary"
            type="submit"
            disabled={isLoading}
            style={{ width: '100%' }}
          >
            {isLoading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="relative my-6">
          <div
            className="absolute inset-0 flex items-center"
            aria-hidden="true"
          >
            <div
              style={{
                width: '100%',
                borderTop: '1px solid var(--border)',
              }}
            />
          </div>
          <div
            style={{
              position: 'relative',
              display: 'flex',
              justifyContent: 'center',
              fontSize: '0.875rem',
            }}
          >
            <span
              style={{
                padding: '0 8px',
                background: 'var(--surface)',
                color: 'var(--text-muted)',
              }}
            >
              or
            </span>
          </div>
        </div>

        <button
          className="btn-primary"
          type="button"
          onClick={handleGitCodeLogin}
          disabled={isLoading}
          style={{ width: '100%', marginBottom: 'var(--space-3)' }}
        >
          Sign in with GitCode
        </button>

        <button
          className="btn-primary"
          type="button"
          onClick={handleDemoLogin}
          disabled={isLoading}
          style={{ width: '100%' }}
        >
          Continue as Demo User
        </button>
      </div>

      <p
        style={{
          textAlign: 'center',
          fontSize: '0.875rem',
          marginTop: 'var(--space-5)',
          color: 'var(--text-secondary)',
        }}
      >
        Don&apos;t have an account?{' '}
        <Link
          href="/register"
          style={{ color: 'var(--signal)', fontWeight: 600 }}
        >
          Register
        </Link>
      </p>
    </div>
  );
}