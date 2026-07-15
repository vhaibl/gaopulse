'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

function GitCodeCallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const oauthError = searchParams.get('error');
    const errorDescription = searchParams.get('error_description');

    if (oauthError) {
      setError(
        errorDescription || oauthError || 'GitCode authorization was denied'
      );
      return;
    }

    if (!code || !state) {
      setError('Missing authorization code or state parameter');
      return;
    }

    const handleCallback = async () => {
      try {
        const rawApiUrl =
          process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
        const baseUrl = rawApiUrl.replace(/\/api\/?$/, '');

        const response = await fetch(`${baseUrl}/api/auth/oauth/gitcode`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ code, state }),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({
            message: 'Authentication failed',
          }));
          throw new Error(errorData.message || 'GitCode authentication failed');
        }

        const data = await response.json();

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
        } else {
          throw new Error('No session returned from server');
        }
      } catch (err: any) {
        setError(err.message || 'Authentication failed');
      }
    };

    handleCallback();
  }, [searchParams, router]);

  if (error) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          gap: 'var(--space-4)',
        }}
      >
        <div
          className="chip chip--rejected"
          style={{ fontSize: '1rem', padding: 'var(--space-3) var(--space-4)' }}
        >
          {error}
        </div>
        <Link
          href="/login"
          style={{ color: 'var(--signal)', fontWeight: 600 }}
        >
          ← Back to login
        </Link>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '60vh',
        gap: 'var(--space-4)',
      }}
    >
      <div
        style={{
          width: '40px',
          height: '40px',
          border: '3px solid var(--border)',
          borderTopColor: 'var(--signal)',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
        }}
      />
      <p style={{ color: 'var(--text-secondary)' }}>
        Completing GitCode sign-in...
      </p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default function GitCodeCallbackPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: '60vh',
          }}
        >
          <p style={{ color: 'var(--text-secondary)' }}>Loading...</p>
        </div>
      }
    >
      <GitCodeCallbackHandler />
    </Suspense>
  );
}
