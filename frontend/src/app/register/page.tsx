'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/Input';
import { Button } from '@/components/Button';
import {
  validateEmail,
  validatePassword,
  validateConfirmPassword,
} from '@/lib/validation';

export default function RegisterPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<{
    email?: string;
    password?: string;
    confirmPassword?: string;
    general?: string;
  }>({});
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    const emailValidation = validateEmail(email);
    const passwordValidation = validatePassword(password);
    const confirmPasswordValidation = validateConfirmPassword(
      password,
      confirmPassword
    );

    if (
      !emailValidation.isValid ||
      !passwordValidation.isValid ||
      !confirmPasswordValidation.isValid
    ) {
      setErrors({
        email: emailValidation.error,
        password: passwordValidation.error,
        confirmPassword: confirmPasswordValidation.error,
      });
      return;
    }

    setErrors({});
    setIsLoading(true);

    try {
      const { supabase } = await import('@/lib/supabase');
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
      });

      if (error) throw error;

      if (data.session) {
        // Store token in localStorage for client-side API calls
        localStorage.setItem('auth_token', data.session.access_token);

        // Navigate to projects - middleware will read cookies and validate
        router.push('/projects');
        router.refresh();
      } else if (data.user) {
        // Email confirmation might be required
        setErrors({
          general: 'Registration successful! Please check your email to confirm your account.',
        });
        setIsLoading(false);
      }
    } catch (error: any) {
      setErrors({
        general: error.message || 'Registration failed. Please try again.',
      });
      console.error('Registration failed:', error);
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setIsLoading(true);
    setErrors({});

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
      setErrors({
        general: error.message || 'Demo login failed. Please try again.',
      });
      console.error('Demo login failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ background: 'var(--bg)' }}
    >
      <div
        className="w-full max-w-md p-8"
        style={{
          background: 'var(--surface)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow)',
        }}
      >
        <div className="text-center mb-8">
          <h1
            className="text-3xl font-bold mb-2"
            style={{ color: 'var(--text-primary)' }}
          >
            GaoPulse
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            Create your account
          </p>
        </div>

        {errors.general && (
          <div
            className="chip chip--rejected"
            style={{ marginBottom: 'var(--space-4)', width: '100%' }}
          >
            {errors.general}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <Input
            id="email"
            type="email"
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            disabled={isLoading}
          />

          <Input
            id="password"
            type="password"
            label="Password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={isLoading}
          />

          <Input
            id="confirmPassword"
            type="password"
            label="Confirm Password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            disabled={isLoading}
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={isLoading}
          >
            {isLoading ? 'Creating account...' : 'Register'}
          </Button>
        </form>

        <div className="relative my-6">
          <div
            className="absolute inset-0 flex items-center"
            aria-hidden="true"
          >
            <div
              className="w-full border-t"
              style={{ borderColor: 'var(--border)' }}
            />
          </div>
          <div className="relative flex justify-center text-sm">
            <span
              className="px-2"
              style={{
                background: 'var(--surface)',
                color: 'var(--text-muted)',
              }}
            >
              or
            </span>
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={handleDemoLogin}
          disabled={isLoading}
        >
          Continue as Demo User
        </Button>

        <p
          className="text-center text-sm mt-6"
          style={{ color: 'var(--text-secondary)' }}
        >
          Already have an account?{' '}
          <Link
            href="/login"
            style={{ color: 'var(--signal)', fontWeight: 600 }}
            className="hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
