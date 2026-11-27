
'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GoogleAuthButton } from '@/components/GoogleAuthButton';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

export default function Login() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: email.trim(),
          password
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || 'Unable to log in.');
      }

      const destination =
        data.redirectTo ||
        (data.role === 'super_admin' || data.role === 'admin' ||
          data.role === 'moderator' || data.role === 'analyst' ||
          data.role === 'support'
          ? '/admin'
          : data.onboardingCompleted
            ? '/discover'
            : '/onboarding');

      router.replace(destination);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-decoration auth-decoration-one">✳</div>
      <div className="auth-decoration auth-decoration-two">♡</div>

      <section className="auth-card">
        <div className="section-kicker">GOOD TO HAVE YOU BACK</div>

        <h1>
          Well, hello <em>again.</em>
        </h1>

        <p>
          Pick up where your next connection might be waiting.
          Sign in to your Kindred account.
        </p>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          <label className="block">
            <span className="mb-2 block text-sm font-medium">
              Email address
            </span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3 text-[#30202b] outline-none transition focus:border-[#cf7188] focus:ring-2 focus:ring-[#cf7188]/15"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium">
              Password
            </span>

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3 pr-20 text-[#30202b] outline-none transition focus:border-[#cf7188] focus:ring-2 focus:ring-[#cf7188]/15"
              />

              <button
                type="button"
                onClick={() => setShowPassword(value => !value)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#a45b73]"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#30202b] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#543345] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Signing you in…' : 'Log in'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-4">
          <div className="h-px flex-1 bg-[#eadfe1]" />
          <span className="text-xs font-medium tracking-wide text-[#9b8c93]">
            OR
          </span>
          <div className="h-px flex-1 bg-[#eadfe1]" />
        </div>

        <GoogleAuthButton label="Continue with Google" />

        <div className="auth-switch">
          New around here? <Link href="/signup">Join Kindred</Link>
        </div>

        <small className="auth-legal">
          By continuing, you agree to Kindred's Terms and Privacy Policy.
        </small>
      </section>
    </main>
  );
}
