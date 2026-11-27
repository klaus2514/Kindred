'use client';

import { useState } from 'react';

export function GoogleAuthButton({
  label,
}: {
  callbackUrl?: string;
  label: string;
}) {
  const [loading, setLoading] = useState(false);

  function handleClick() {
    setLoading(true);

    const apiUrl = (
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
    ).replace(/\/$/, '');

    window.location.assign(`${apiUrl}/api/auth/google`);
  }

  return (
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
  );
}