
'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

const vibes = [
  {
    id: 'sober',
    title: 'Sober Living',
    short: 'Meaningful connections beyond alcohol.',
    description:
      'A social life where connection comes first, without alcohol at the centre of every plan.',
    symbol: '◌',
    image:
      'https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=1100&q=85',
    tone: 'rose',
  },
  {
    id: 'eco',
    title: 'Eco-Conscious',
    short: 'People who care for the planet, together.',
    description:
      'For people drawn to conscious choices, low-waste habits and a lighter footprint.',
    symbol: '✳',
    image:
      'https://images.unsplash.com/photo-1472396961693-142e6e269027?auto=format&fit=crop&w=1100&q=85',
    tone: 'green',
  },
  {
    id: 'vegan',
    title: 'Plant-Based',
    short: 'For those who choose a kinder plate.',
    description:
      'Find people who share your interest in plant-based food, compassion and conscious living.',
    symbol: '✿',
    image:
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1100&q=85',
    tone: 'gold',
  },
  {
    id: 'neuro',
    title: 'Neurodivergent Community',
    short: 'Different minds. A more understanding space.',
    description:
      'A more understanding space for different communication styles, sensory needs and ways of experiencing the world.',
    symbol: '∞',
    image:
      'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1100&q=85',
    tone: 'violet',
  },
];

export default function Onboarding() {
  const router = useRouter();

  const [selected, setSelected] = useState<string[]>([]);
  const [openDetail, setOpenDetail] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const selectedNames = useMemo(
    () => vibes.filter((v) => selected.includes(v.id)).map((v) => v.title),
    [selected]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const response = await fetch(`${API_URL}/api/profile/me`, {
          credentials: 'include',
          cache: 'no-store',
        });

        if (response.status === 401) {
          router.replace('/login');
          return;
        }

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Unable to load your profile.');
        }

        if (!cancelled && Array.isArray(data.profile?.communities)) {
          setSelected(data.profile.communities);
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Loading onboarding profile failed:', err);
        }
      }
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [router]);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  function toggleDescription(id: string) {
    setOpenDetail((current) => (current === id ? null : id));
  }

  async function continueToProfile(skip = false) {
    if (loading) return;

    setLoading(true);
    setError('');

    try {
      const communities = skip ? [] : selected;

      const profileResponse = await fetch(`${API_URL}/api/profile/me`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ communities }),
      });

      const profileData = await profileResponse.json();

      if (!profileResponse.ok) {
        throw new Error(profileData.message || 'Unable to save your vibes.');
      }

      const progressResponse = await fetch(
        `${API_URL}/api/profile/onboarding/progress`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ step: 1 }),
        }
      );

      const progressData = await progressResponse.json();

      if (!progressResponse.ok) {
        throw new Error(
          progressData.message || 'Unable to save onboarding progress.'
        );
      }

      router.push('/profile/setup');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Something went wrong.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    try {
      await fetch(`${API_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch (err) {
      console.error('Sign out failed:', err);
    }

    router.replace('/');
  }

  return (
    <main className="vibe-experience">
      <div className="vibe-grain" aria-hidden="true" />

      <header className="vibe-topbar">
        <button
          className="vibe-back"
          onClick={() => window.history.back()}
          aria-label="Go back"
        >
          ←
        </button>

        <a href="/" className="vibe-wordmark">
          kindred<span>.</span>
        </a>

        <nav className="vibe-steps" aria-label="Onboarding progress">
          <span className="step-current"><i />Vibes</span>
          <b />
          <span><i />About You</span>
          <b />
          <span><i />Preferences</span>
          <b />
          <span><i />Profile</span>
        </nav>

        <button
          className="vibe-skip"
          onClick={() => {
            setSelected([]);
            setOpenDetail(null);
            setError('');
            setShowDetails(true);
          }}
        >
          Skip for now <span>↗</span>
        </button>
      </header>

      <section className="vibe-stage">
        <div className="vibe-intro">
          <span className="vibe-eyebrow">YOUR WORLD, YOUR PEOPLE</span>

          <h1>
            What makes
            <br />
            you, <em>you?</em>
          </h1>

          <p>
            Pick the vibes that feel like home. These aren’t just tags —
            they’re communities of people who live, think and connect like you.
          </p>

          <div className="vibe-selection-note">
            <span className="selection-pulse" />
            SELECT AS MANY AS FEEL RIGHT
          </div>
        </div>

        <div className="vibe-orbit-scene">
          <div className="orbit orbit-a" />
          <div className="orbit orbit-b" />
          <div className="orbit orbit-c" />

          <motion.div
            className="vibe-core"
            animate={{
              scale: selected.length ? [1, 1.045, 1] : [1, 1.025, 1],
              rotate: selected.length ? [0, 3, 0] : 0,
            }}
            transition={{
              duration: 4,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            <div className="core-glow" />

            <AnimatePresence mode="wait">
              <motion.div
                key={selected.length}
                className="core-copy"
                initial={{ opacity: 0, y: 9 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                <span>{selected.length ? 'YOUR WORLD' : 'YOUR'}</span>
                <strong>
                  {selected.length
                    ? `${selected.length} ${selected.length === 1 ? 'Vibe' : 'Vibes'}`
                    : 'Vibes'}
                </strong>
                <small>{selected.length} SELECTED</small>
              </motion.div>
            </AnimatePresence>
          </motion.div>

          {vibes.map((vibe, index) => {
            const isSelected = selected.includes(vibe.id);
            const isDetailOpen = openDetail === vibe.id;

            return (
              <motion.button
                key={vibe.id}
                type="button"
                className={`vibe-photo-card card-${index + 1} tone-${vibe.tone} ${
                  isSelected ? 'is-selected' : ''
                } ${isDetailOpen ? 'is-active' : ''}`}
                style={{
                  backgroundImage: `linear-gradient(180deg, transparent 25%, rgba(22,12,23,.88) 100%), url("${vibe.image}")`,
                }}
                onClick={() => toggle(vibe.id)}
                aria-pressed={isSelected}
                aria-label={`${vibe.title}, ${isSelected ? 'selected' : 'not selected'}`}
                whileHover={{
                  y: -9,
                  rotate: index % 2 ? -1 : 1,
                  scale: 1.025,
                }}
                whileTap={{ scale: 0.97 }}
                initial={{
                  opacity: 0,
                  y: 35,
                  rotate: index % 2 ? 5 : -5,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  rotate: index % 2 ? 2 : -2,
                }}
                transition={{
                  duration: 0.65,
                  delay: 0.12 * index,
                  type: 'spring',
                  stiffness: 100,
                }}
              >
                <span className="vibe-card-symbol">{vibe.symbol}</span>

                <span className="vibe-card-copy">
                  <strong>{vibe.title}</strong>
                  <small>{vibe.short}</small>
                </span>

                <span className="vibe-card-add">
                  {isSelected ? '✓' : '+'}
                </span>

                <span className="vibe-card-selected-label">
                  IN YOUR WORLD
                </span>

                <span
                  className="vibe-info-toggle"
                  role="button"
                  tabIndex={0}
                  title={isDetailOpen ? 'Hide details' : 'Show details'}
                  aria-label={
                    isDetailOpen
                      ? `Hide ${vibe.title} details`
                      : `Show ${vibe.title} details`
                  }
                  aria-expanded={isDetailOpen}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleDescription(vibe.id);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      event.stopPropagation();
                      toggleDescription(vibe.id);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    top: 12,
                    right: 12,
                    zIndex: 5,
                    width: 30,
                    height: 30,
                    display: 'grid',
                    placeItems: 'center',
                    borderRadius: '50%',
                    background: 'rgba(20, 12, 24, 0.65)',
                    border: '1px solid rgba(255,255,255,0.45)',
                    color: '#fff',
                    fontSize: 15,
                    fontWeight: 700,
                    cursor: 'pointer',
                    backdropFilter: 'blur(8px)',
                  }}
                >
                  {isDetailOpen ? '×' : 'i'}
                </span>
              </motion.button>
            );
          })}

          <motion.div
            className="orbit-spark spark-one"
            animate={{ y: [0, -13, 0], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 3, repeat: Infinity }}
          />

          <motion.div
            className="orbit-spark spark-two"
            animate={{ y: [0, 11, 0], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 4, repeat: Infinity }}
          />
        </div>

        <div className="vibe-mobile-list">
          {vibes.map((vibe) => {
            const isSelected = selected.includes(vibe.id);
            const isDetailOpen = openDetail === vibe.id;

            return (
              <div
                key={vibe.id}
                className={`vibe-mobile-option-wrap ${
                  isSelected ? 'picked' : ''
                }`}
              >
                <button
                  type="button"
                  className={`vibe-mobile-option ${isSelected ? 'picked' : ''}`}
                  onClick={() => toggle(vibe.id)}
                  aria-pressed={isSelected}
                >
                  <span>{vibe.symbol}</span>

                  <span>
                    <strong>{vibe.title}</strong>
                    <small>{vibe.short}</small>
                  </span>

                  <i>{isSelected ? '✓' : '+'}</i>
                </button>

                <button
                  type="button"
                  className="vibe-mobile-info"
                  onClick={() => toggleDescription(vibe.id)}
                  aria-expanded={isDetailOpen}
                >
                  {isDetailOpen ? 'Hide details −' : 'About this vibe +'}
                </button>

                <AnimatePresence>
                  {isDetailOpen && (
                    <motion.p
                      className="vibe-mobile-description"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                    >
                      {vibe.description}
                    </motion.p>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      <footer className="vibe-bottom">
        <div className="vibe-bottom-copy">
          <strong>
            {selected.length
              ? `${selected.length} ${selected.length === 1 ? 'vibe' : 'vibes'} in your world`
              : 'Your world is waiting'}
          </strong>

          <span>
            {selected.length
              ? selectedNames.join(' · ')
              : 'Choose the communities that feel like you.'}
          </span>
        </div>

        <button
          className="vibe-continue"
          disabled={loading}
          onClick={() => {
            setOpenDetail(null);
            setError('');
            setShowDetails(true);
          }}
        >
          {loading ? 'Saving…' : 'Continue'} <span>→</span>
        </button>
      </footer>

      {error && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            bottom: 90,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 100,
            background: '#fff0f0',
            color: '#a32626',
            padding: '12px 18px',
            borderRadius: 12,
            maxWidth: '90%',
            textAlign: 'center',
          }}
        >
          {error}
        </div>
      )}

      <AnimatePresence>
        {showDetails && (
          <motion.div
            className="vibe-confirm-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="vibe-confirm"
              initial={{ y: 24, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
            >
              <button
                className="confirm-close"
                onClick={() => setShowDetails(false)}
                disabled={loading}
                aria-label="Close confirmation"
              >
                ×
              </button>

              <span className="vibe-eyebrow">A LITTLE MORE YOU</span>

              <h2>
                {selected.length
                  ? 'Your world is taking shape.'
                  : 'No labels required.'}
              </h2>

              <p>
                {selected.length
                  ? `You've chosen ${selectedNames.join(', ')}. You can always change these later.`
                  : 'You can skip this step and explore Kindred your own way. Your feed will include all communities.'}
              </p>

              <button
                className="vibe-continue confirm-continue"
                disabled={loading}
                onClick={() => continueToProfile(false)}
              >
                {loading ? 'Saving…' : 'Continue to My Profile'}
                <span>→</span>
              </button>

              {!selected.length && (
                <button
                  type="button"
                  onClick={() => continueToProfile(true)}
                  disabled={loading}
                  style={{
                    marginTop: 12,
                    background: 'transparent',
                    border: 0,
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Skip and explore all communities
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <button className="vibe-signout" onClick={handleSignOut}>
        Sign out
      </button>
    </main>
  );
}
