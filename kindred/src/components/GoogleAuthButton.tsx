
'use client';

import { useState } from 'react';

export function GoogleAuthButton({
  callbackUrl,
  label,
}: {
  callbackUrl?: string;
  label: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function handleClick() {
    setError('');

    const apiUrl = process.env.NEXT_PUBLIC_API_URL
      ?.trim()
      .replace(/\/+$/, '');

    if (!apiUrl) {
      setError('Authentication service is not configured. Please try again later.');
      return;
    }

    try {
      setLoading(true);

      const authUrl = new URL('/api/auth/google', apiUrl);

      if (callbackUrl) {
        authUrl.searchParams.set('callbackUrl', callbackUrl);
      }

      window.location.assign(authUrl.toString());
    } catch (err) {
      console.error('Google authentication error:', err);
      setLoading(false);
      setError('Unable to connect to Google. Please try again.');
    }
  }

  return (
    <div>
      <button
        className="google-auth-button"
        type="button"
        disabled={loading}
        onClick={handleClick}
      >
        <span className="google-mark" aria-hidden="true">
          G
        </span>

        <span>
          {loading ? 'Connecting to Google…' : label}
        </span>

        <span className="google-arrow" aria-hidden="true">
          ↗
        </span>
      </button>

      {error && (
        <p role="alert" className="text-sm text-red-500 mt-2">
          {error}
        </p>
      )}
    </div>
  );
}
