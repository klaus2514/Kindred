'use client';

import { FormEvent, useEffect, useState } from 'react';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

type Account = {
  email: string;
  hasPassword: boolean;
};

export default function AccountSecurity() {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    async function loadAccount() {
      try {
        const response = await fetch(`${API_URL}/api/auth/me`, {
          credentials: 'include',
          cache: 'no-store'
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || !data.user) {
          throw new Error(data.message || 'Unable to load account details.');
        }

        setAccount({
          email: data.user.email,
          hasPassword: Boolean(data.user.hasPassword)
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load account details.'
        );
      } finally {
        setLoading(false);
      }
    }

    loadAccount();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (password.length < 8) {
      setError('Your password must be at least 8 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Your new passwords do not match.');
      return;
    }

    if (account?.hasPassword && !currentPassword) {
      setError('Please enter your current password.');
      return;
    }

    setSaving(true);

    try {
      const endpoint = account?.hasPassword
        ? '/api/auth/change-password'
        : '/api/auth/set-password';

      const method = account?.hasPassword ? 'PATCH' : 'POST';

      const body = account?.hasPassword
        ? {
            currentPassword,
            newPassword: password,
            confirmPassword
          }
        : {
            password,
            confirmPassword
          };

      const response = await fetch(`${API_URL}${endpoint}`, {
        method,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || 'Unable to update your password.');
      }

      setAccount(previous =>
        previous
          ? { ...previous, hasPassword: true }
          : previous
      );

      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');

      setSuccess(data.message || 'Password updated successfully.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update your password.'
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <section className="mt-7 rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-7">
        <p className="text-sm text-[#82747d]">
          Loading account security…
        </p>
      </section>
    );
  }

  return (
    <section className="mt-7 rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-[#c36c82]">
          YOUR ACCOUNT
        </p>

        <h2 className="mt-2 text-2xl font-semibold text-[#30202b]">
          Account security
        </h2>

        <p className="mt-2 text-sm leading-6 text-[#82747d]">
          Manage the email address and password connected to your Kindred account.
        </p>
      </div>

      <div className="mb-6 rounded-2xl bg-[#faf6f0] p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-[#9b8c93]">
          Registered email
        </p>

        <p className="mt-2 break-all text-sm font-semibold text-[#30202b]">
          {account?.email || 'Email unavailable'}
        </p>

        <p className="mt-2 text-xs text-[#82747d]">
          Your registered email cannot be changed here.
        </p>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-[#30202b]">
            {account?.hasPassword ? 'Change password' : 'Create a password'}
          </h3>

          <p className="mt-1 text-sm text-[#82747d]">
            {account?.hasPassword
              ? 'Update the password you use to log in.'
              : 'You currently use Google to sign in. You can create a password too.'}
          </p>
        </div>

        <span className="rounded-full bg-[#f8edf0] px-3 py-1.5 text-xs font-medium text-[#9c526a]">
          {account?.hasPassword ? 'Password enabled' : 'Google sign-in'}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {account?.hasPassword && (
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-[#30202b]">
              Current password
            </span>

            <input
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
              className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3 text-[#30202b] outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#cf7188]/15"
              placeholder="Enter current password"
            />
          </label>
        )}

        <label className="block">
          <span className="mb-2 block text-sm font-medium text-[#30202b]">
            {account?.hasPassword ? 'New password' : 'Create password'}
          </span>

          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={event => setPassword(event.target.value)}
            className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3 text-[#30202b] outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#cf7188]/15"
            placeholder="At least 8 characters"
          />
        </label>

        <label className="block">
          <span className="mb-2 block text-sm font-medium text-[#30202b]">
            Confirm new password
          </span>

          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={event => setConfirmPassword(event.target.value)}
            className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3 text-[#30202b] outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#cf7188]/15"
            placeholder="Enter your new password again"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-[#30202b] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#543345] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving
            ? 'Saving password…'
            : account?.hasPassword
              ? 'Change password'
              : 'Create password'}
        </button>
      </form>
    </section>
  );
}