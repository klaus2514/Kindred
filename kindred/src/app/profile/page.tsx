
'use client';

import AccountSecurity from '@/components/AccountSecurity';
import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  useCallback,
  useEffect,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/$/, '');

type Photo = {
  _id?: string;
  url: string;
  publicId?: string;
  isPrimary?: boolean;
  order?: number;
};

type Profile = {
  name?: string;
  dateOfBirth?: string;
  gender?: string;
  bio?: string;
  location?: {
    city?: string;
    country?: string;
  };
  communities?: string[];
  communityVisibility?: boolean;
  datingIntentions?: string[];
  interests?: string[];
  preferredAgeRange?: {
    min?: number;
    max?: number;
  };
  photos?: Photo[];
};

const vibeOptions = [
  { id: 'sober', label: 'Sober & alcohol-free', emoji: '🌿' },
  { id: 'eco', label: 'Eco-conscious & low-waste', emoji: '🌎' },
  { id: 'vegan', label: 'Vegan & plant-based', emoji: '🌱' },
  { id: 'neuro', label: 'Neurodivergent-friendly', emoji: '💜' },
];

const intentionOptions = [
  'A serious relationship',
  'A long-term connection',
  'Something meaningful',
  'Dating with intention',
  'Friendship first',
  'Still figuring it out',
];

const interestOptions = [
  'Travel', 'Music', 'Movies', 'Photography', 'Fitness',
  'Reading', 'Food', 'Cooking', 'Technology', 'Gaming',
  'Art', 'Nature', 'Hiking', 'Dancing', 'Coffee',
  'Animals', 'Sports', 'Fashion', 'Volunteering', 'Writing',
];

async function apiRequest(
  path: string,
  options: RequestInit = {}
) {
  const isFormData =
    typeof FormData !== 'undefined' &&
    options.body instanceof FormData;

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || 'Something went wrong. Please try again.'
    );
  }

  return data;
}

function calculateAge(dateOfBirth?: string) {
  if (!dateOfBirth) return null;

  const birth = new Date(dateOfBirth);

  if (Number.isNaN(birth.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();

  if (
    today.getMonth() < birth.getMonth() ||
    (
      today.getMonth() === birth.getMonth() &&
      today.getDate() < birth.getDate()
    )
  ) {
    age--;
  }

  return age;
}

function toggleItem(
  item: string,
  current: string[],
  setter: (value: string[]) => void
) {
  setter(
    current.includes(item)
      ? current.filter(value => value !== item)
      : [...current, item]
  );
}

export default function MyProfilePage() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [photoAction, setPhotoAction] = useState('');
  const [draggedPhotoId, setDraggedPhotoId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [communities, setCommunities] = useState<string[]>([]);
  const [communityVisibility, setCommunityVisibility] = useState(true);
  const [datingIntentions, setDatingIntentions] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(35);

  const loadProfile = useCallback(async () => {
    try {
      const data = await apiRequest('/api/profile/me');
      const current: Profile = data.profile || {};

      setProfile(current);
      setName(current.name || '');
      setDateOfBirth(
        current.dateOfBirth
          ? new Date(current.dateOfBirth).toISOString().slice(0, 10)
          : ''
      );
      setGender(current.gender || '');
      setBio(current.bio || '');
      setCity(current.location?.city || '');
      setCountry(current.location?.country || '');
      setCommunities(current.communities || []);
      setCommunityVisibility(current.communityVisibility ?? true);
      setDatingIntentions(current.datingIntentions || []);
      setInterests(current.interests || []);
      setMinAge(current.preferredAgeRange?.min ?? 18);
      setMaxAge(current.preferredAgeRange?.max ?? 35);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load your profile.';

      setError(message);
      router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  function updatePhotos(updatedPhotos: Photo[]) {
    setProfile(current =>
      current ? { ...current, photos: updatedPhotos } : current
    );
  }

  function startEditing() {
    setError('');
    setSuccess('');
    setEditing(true);
  }

  function cancelEditing() {
    if (profile) {
      setName(profile.name || '');
      setDateOfBirth(
        profile.dateOfBirth
          ? new Date(profile.dateOfBirth).toISOString().slice(0, 10)
          : ''
      );
      setGender(profile.gender || '');
      setBio(profile.bio || '');
      setCity(profile.location?.city || '');
      setCountry(profile.location?.country || '');
      setCommunities(profile.communities || []);
      setCommunityVisibility(profile.communityVisibility ?? true);
      setDatingIntentions(profile.datingIntentions || []);
      setInterests(profile.interests || []);
      setMinAge(profile.preferredAgeRange?.min ?? 18);
      setMaxAge(profile.preferredAgeRange?.max ?? 35);
    }

    setEditing(false);
    setError('');
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (
      !name.trim() ||
      !dateOfBirth ||
      !gender ||
      !bio.trim() ||
      !city.trim() ||
      !country.trim()
    ) {
      setError('Please complete all required profile fields.');
      return;
    }

    if (bio.trim().length > 500) {
      setError('Your bio must be 500 characters or fewer.');
      return;
    }

    const age = calculateAge(dateOfBirth);

    if (age === null || age < 18) {
      setError('You must be at least 18 years old.');
      return;
    }

    if (
      minAge < 18 ||
      maxAge > 99 ||
      minAge > maxAge
    ) {
      setError('Please select a valid preferred age range.');
      return;
    }

    if (communities.length > 4) {
      setError('You can select up to four lifestyle communities.');
      return;
    }

    setSaving(true);

    try {
      await apiRequest('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          dateOfBirth,
          gender,
          bio: bio.trim(),
          location: {
            city: city.trim(),
            country: country.trim(),
          },
          communities,
          communityVisibility,
          datingIntentions,
          interests,
          preferredAgeRange: {
            min: minAge,
            max: maxAge,
          },
        }),
      });

      await loadProfile();
      setEditing(false);
      setSuccess('Your profile has been updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update your profile.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function uploadPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';

    if (!files.length) return;

    const existingCount = profile?.photos?.length || 0;
    const remaining = 6 - existingCount;

    if (remaining <= 0) {
      setError('You already have the maximum of 6 photos.');
      return;
    }

    const accepted = files
      .filter(file => file.type.startsWith('image/'))
      .slice(0, remaining);

    if (!accepted.length) {
      setError('Please select valid image files.');
      return;
    }

    if (accepted.length !== files.length) {
      setError('Only image files are accepted, with a maximum of 6 photos.');
    } else {
      setError('');
    }

    const formData = new FormData();

    accepted.forEach(file => formData.append('photos', file));

    setUploading(true);
    setSuccess('');

    try {
      const data = await apiRequest('/api/profile/photos', {
        method: 'POST',
        body: formData,
      });

      if (data.photos) {
        updatePhotos(data.photos);
      } else {
        await loadProfile();
      }

      setSuccess('Your photos have been uploaded.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to upload your photos.'
      );
    } finally {
      setUploading(false);
    }
  }

  async function setPrimaryPhoto(photoId: string) {
    setError('');
    setSuccess('');
    setPhotoAction(`primary-${photoId}`);

    try {
      const data = await apiRequest(
        `/api/profile/photos/${photoId}/primary`,
        { method: 'PATCH' }
      );

      if (data.photos) updatePhotos(data.photos);

      setSuccess('Your primary photo has been updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update primary photo.'
      );
    } finally {
      setPhotoAction('');
    }
  }

  async function deletePhoto(photoId: string) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this photo? This action cannot be undone.'
    );

    if (!confirmed) return;

    setError('');
    setSuccess('');
    setPhotoAction(`delete-${photoId}`);

    try {
      const data = await apiRequest(
        `/api/profile/photos/${photoId}`,
        { method: 'DELETE' }
      );

      if (data.photos) updatePhotos(data.photos);

      setSuccess(data.cloudinaryCleanupPending
        ? 'Photo removed from your profile. Image storage cleanup is pending.'
        : 'Photo deleted successfully.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete photo.'
      );
    } finally {
      setPhotoAction('');
    }
  }

  async function reorderPhotos(nextPhotos: Photo[]) {
    const photoIds = nextPhotos.map(photo => photo._id);

    if (photoIds.some(id => !id)) {
      setError('Unable to reorder photos because a photo ID is missing.');
      return;
    }

    setError('');
    setSuccess('');
    setPhotoAction('reorder');

    try {
      const data = await apiRequest('/api/profile/photos/reorder', {
        method: 'PATCH',
        body: JSON.stringify({ photoIds }),
      });

      if (data.photos) updatePhotos(data.photos);

      setSuccess('Your photo order has been updated.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reorder photos.'
      );
    } finally {
      setPhotoAction('');
      setDraggedPhotoId(null);
    }
  }

  function movePhoto(photoId: string, direction: -1 | 1) {
    const currentPhotos = [...photos];
    const currentIndex = currentPhotos.findIndex(
      photo => photo._id === photoId
    );

    if (currentIndex === -1) return;

    const nextIndex = currentIndex + direction;

    if (nextIndex < 0 || nextIndex >= currentPhotos.length) return;

    const [photo] = currentPhotos.splice(currentIndex, 1);
    currentPhotos.splice(nextIndex, 0, photo);

    void reorderPhotos(currentPhotos);
  }

  function handlePhotoDragStart(
    event: DragEvent<HTMLDivElement>,
    photoId: string
  ) {
    setDraggedPhotoId(photoId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', photoId);
  }

  function handlePhotoDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  function handlePhotoDrop(
    event: DragEvent<HTMLDivElement>,
    targetPhotoId: string
  ) {
    event.preventDefault();

    const sourcePhotoId =
      draggedPhotoId || event.dataTransfer.getData('text/plain');

    if (!sourcePhotoId || sourcePhotoId === targetPhotoId) {
      setDraggedPhotoId(null);
      return;
    }

    const nextPhotos = [...photos];
    const sourceIndex = nextPhotos.findIndex(
      photo => photo._id === sourcePhotoId
    );
    const targetIndex = nextPhotos.findIndex(
      photo => photo._id === targetPhotoId
    );

    if (sourceIndex === -1 || targetIndex === -1) {
      setDraggedPhotoId(null);
      return;
    }

    const [movedPhoto] = nextPhotos.splice(sourceIndex, 1);
    nextPhotos.splice(targetIndex, 0, movedPhoto);

    void reorderPhotos(nextPhotos);
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#faf6f0] flex items-center justify-center">
        <div className="text-center">
          <div className="text-3xl font-semibold text-[#30202b]">
            kindred<span className="text-[#e46c82]">.</span>
          </div>
          <p className="mt-3 text-sm text-[#82747d]">
            Loading your profile…
          </p>
        </div>
      </main>
    );
  }

  if (!profile) return null;

  const age = calculateAge(profile.dateOfBirth);
  const photos = [...(profile.photos || [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );

  const primaryPhoto =
    photos.find(photo => photo.isPrimary) || photos[0];

  const photoBusy = photoAction !== '';

  return (
    <main className="min-h-screen bg-[#faf6f0] text-[#30202b]">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:py-14">

        <div className="mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold tracking-[0.22em] text-[#c36c82]">
              YOUR KINDRED SPACE
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
              My <em className="font-serif font-normal text-[#c65c7c]">Profile.</em>
            </h1>
            <p className="mt-3 text-[#82747d]">
              Your story, your personality, your kind of connection.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => router.push('/discover')}
              className="rounded-full border border-[#ddcbd1] bg-white px-6 py-3 text-sm font-medium transition hover:bg-[#fff8fa]"
            >
              ← Discover
            </button>

            {!editing && (
              <button
                type="button"
                onClick={startEditing}
                className="rounded-full bg-[#30202b] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#543345]"
              >
                Edit profile ✎
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800"
          >
            {success}
          </div>
        )}

        {editing ? (
          <form onSubmit={saveProfile} className="space-y-8">

            <section className="rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-9">
              <div className="mb-7">
                <p className="text-xs font-semibold tracking-[0.18em] text-[#c36c82]">
                  THE PERSON BEHIND THE PROFILE
                </p>
                <h2 className="mt-2 text-2xl font-semibold">
                  Your personal details
                </h2>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Name</span>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    required
                    maxLength={60}
                    className="w-full rounded-xl border border-[#e7dadd] px-4 py-3 outline-none focus:border-[#cf7188]"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Date of birth</span>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={e => setDateOfBirth(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#e7dadd] px-4 py-3 outline-none focus:border-[#cf7188]"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-2 block text-sm font-medium">Gender</span>
                  <select
                    value={gender}
                    onChange={e => setGender(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3 outline-none focus:border-[#cf7188]"
                  >
                    <option value="">Select gender</option>
                    <option value="Woman">Woman</option>
                    <option value="Man">Man</option>
                    <option value="Non-binary">Non-binary</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-2 block text-sm font-medium">About me</span>
                  <textarea
                    value={bio}
                    onChange={e => setBio(e.target.value)}
                    rows={5}
                    maxLength={500}
                    required
                    className="w-full resize-y rounded-xl border border-[#e7dadd] px-4 py-3 outline-none focus:border-[#cf7188]"
                    placeholder="Tell people a little about yourself…"
                  />
                  <span className="mt-1 block text-right text-xs text-[#9b8c93]">
                    {bio.length}/500
                  </span>
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium">City</span>
                  <input
                    value={city}
                    onChange={e => setCity(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#e7dadd] px-4 py-3 outline-none focus:border-[#cf7188]"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Country</span>
                  <input
                    value={country}
                    onChange={e => setCountry(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#e7dadd] px-4 py-3 outline-none focus:border-[#cf7188]"
                  />
                </label>
              </div>
            </section>

            <section className="rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-9">
              <h2 className="text-2xl font-semibold">Your Vibes</h2>
              <p className="mt-2 text-sm text-[#82747d]">
                Completely optional. Select none to connect across all vibes.
              </p>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {vibeOptions.map(vibe => {
                  const selected = communities.includes(vibe.id);

                  return (
                    <button
                      type="button"
                      key={vibe.id}
                      onClick={() =>
                        toggleItem(vibe.id, communities, setCommunities)
                      }
                      className={`rounded-2xl border p-4 text-left transition ${
                        selected
                          ? 'border-[#d1768d] bg-[#f9e9ed] text-[#9c405e]'
                          : 'border-[#e7dadd] hover:border-[#d7a3b0]'
                      }`}
                    >
                      <span className="mr-2">{vibe.emoji}</span>
                      <span className="text-sm font-medium">{vibe.label}</span>
                      <span className="float-right">{selected ? '✓' : '+'}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-7 rounded-2xl border border-[#eadfe1] bg-[#fff9fa] p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="max-w-xl">
                    <h3 className="font-semibold">Show my vibes on my profile</h3>
                    <p className="mt-1 text-sm leading-6 text-[#82747d]">
                      When enabled, people viewing your profile can see the communities you've selected. Turn this off to keep your selections private.
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={communityVisibility}
                    aria-label="Show my vibes on my profile"
                    onClick={() =>
                      setCommunityVisibility(current => !current)
                    }
                    className={`relative h-8 w-14 shrink-0 rounded-full transition ${
                      communityVisibility ? 'bg-[#c36c82]' : 'bg-[#c9bdc2]'
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                        communityVisibility ? 'left-7' : 'left-1'
                      }`}
                    />
                  </button>
                </div>

                <p className="mt-3 text-xs font-medium text-[#9c526a]">
                  {communityVisibility
                    ? 'Your selected vibes are visible.'
                    : 'Your selected vibes are hidden from your public profile.'}
                </p>
              </div>
            </section>

            <section className="rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-9">
              <h2 className="text-2xl font-semibold">Dating intentions</h2>
              <p className="mt-2 text-sm text-[#82747d]">
                What kind of connection are you hoping to find?
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {intentionOptions.map(item => {
                  const selected = datingIntentions.includes(item);

                  return (
                    <button
                      type="button"
                      key={item}
                      onClick={() =>
                        toggleItem(item, datingIntentions, setDatingIntentions)
                      }
                      className={`rounded-xl border p-4 text-left text-sm transition ${
                        selected
                          ? 'border-[#d1768d] bg-[#f9e9ed] text-[#9c405e]'
                          : 'border-[#e7dadd] hover:border-[#d7a3b0]'
                      }`}
                    >
                      {selected ? '♥ ' : '♡ '}
                      {item}
                    </button>
                  );
                })}
              </div>

              <h2 className="mt-9 text-2xl font-semibold">Your interests</h2>
              <p className="mt-2 text-sm text-[#82747d]">
                Pick the things you enjoy.
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {interestOptions.map(item => {
                  const selected = interests.includes(item);

                  return (
                    <button
                      type="button"
                      key={item}
                      onClick={() =>
                        toggleItem(item, interests, setInterests)
                      }
                      className={`rounded-full border px-4 py-2.5 text-sm transition ${
                        selected
                          ? 'border-[#c36c82] bg-[#f8e7eb] text-[#a34662]'
                          : 'border-[#e7dadd] hover:border-[#d7a3b0]'
                      }`}
                    >
                      {selected ? '✓ ' : '+ '}
                      {item}
                    </button>
                  );
                })}
              </div>

              <h2 className="mt-9 text-2xl font-semibold">
                Preferred age range
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label>
                  <span className="mb-2 block text-sm font-medium">Minimum age</span>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={minAge}
                    onChange={e => setMinAge(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#e7dadd] px-4 py-3 outline-none focus:border-[#cf7188]"
                  />
                </label>

                <label>
                  <span className="mb-2 block text-sm font-medium">Maximum age</span>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={maxAge}
                    onChange={e => setMaxAge(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#e7dadd] px-4 py-3 outline-none focus:border-[#cf7188]"
                  />
                </label>
              </div>
            </section>

            <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
              <button
                type="button"
                onClick={cancelEditing}
                disabled={saving}
                className="rounded-full border border-[#ddcbd1] bg-white px-7 py-3.5 text-sm font-medium"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#30202b] px-8 py-3.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? 'Saving changes…' : 'Save changes'}
              </button>
            </div>
          </form>
        ) : (
          <div className="grid gap-7 lg:grid-cols-[1.1fr_0.9fr]">

            <div className="space-y-7">
              <section className="overflow-hidden rounded-3xl border border-[#eadfe1] bg-white shadow-sm">
                <div className="relative aspect-[4/3] bg-[#f1e5e8] sm:aspect-[16/10]">
                  {primaryPhoto ? (
                    <img
                      src={primaryPhoto.url}
                      alt={`${profile.name || 'Your'} profile photo`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center text-[#b88b9a]">
                      <span className="text-6xl">♡</span>
                      <p className="mt-3 text-sm">Your photos will appear here</p>
                    </div>
                  )}

                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent p-6 pt-20 text-white">
                    <h2 className="text-3xl font-semibold sm:text-4xl">
                      {profile.name || 'Your name'}
                      {age !== null && <span className="font-normal">, {age}</span>}
                    </h2>

                    <p className="mt-2 text-sm text-white/90">
                      {profile.location?.city || 'Your city'}
                      {profile.location?.country
                        ? `, ${profile.location.country}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="p-5 sm:p-7">
                  <div className="flex flex-wrap gap-2">
                    {profile.gender && (
                      <span className="rounded-full bg-[#f8edf0] px-4 py-2 text-xs text-[#9c526a]">
                        {profile.gender}
                      </span>
                    )}

                    {profile.communityVisibility !== false &&
                      profile.communities?.map(id => {
                        const vibe = vibeOptions.find(item => item.id === id);

                        return vibe ? (
                          <span
                            key={id}
                            className="rounded-full bg-[#f1edf5] px-4 py-2 text-xs text-[#765b86]"
                          >
                            {vibe.emoji} {vibe.label}
                          </span>
                        ) : null;
                      })}
                  </div>

                  <div className="mt-7">
                    <h3 className="text-lg font-semibold">About me</h3>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#82747d]">
                      {profile.bio || 'Your story will appear here once you add a bio.'}
                    </p>
                  </div>
                </div>
              </section>

              <section className="rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-7">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-xl font-semibold">My photos</h2>
                    <p className="mt-1 text-sm text-[#82747d]">
                      {photos.length} of 6 photos
                    </p>
                  </div>

                  <label className={`cursor-pointer rounded-full border border-[#ddcbd1] px-4 py-2.5 text-center text-sm font-medium transition hover:bg-[#fff8fa] ${
                    uploading || photos.length >= 6
                      ? 'pointer-events-none opacity-50'
                      : ''
                  }`}>
                    {uploading ? 'Uploading…' : '+ Add photos'}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploading || photos.length >= 6}
                      onChange={uploadPhotos}
                      className="hidden"
                    />
                  </label>
                </div>

                <p className="mt-4 text-xs leading-5 text-[#9b8c93]">
                  Drag photos to change their order, or use the arrow buttons. Your primary photo appears first on your profile.
                </p>

                {photoBusy && (
                  <p className="mt-3 text-sm text-[#9c526a]" role="status">
                    {photoAction === 'reorder'
                      ? 'Updating photo order…'
                      : photoAction.startsWith('delete-')
                        ? 'Deleting photo…'
                        : 'Updating photo…'}
                  </p>
                )}

                <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  {photos.map((photo, index) => {
                    const photoId = photo._id || '';
                    const isBusy =
                      photoAction === `primary-${photoId}` ||
                      photoAction === `delete-${photoId}` ||
                      photoAction === 'reorder';

                    return (
                      <div
                        key={photoId || photo.publicId || photo.url}
                        draggable={!photoBusy && Boolean(photoId)}
                        onDragStart={event =>
                          photoId && handlePhotoDragStart(event, photoId)
                        }
                        onDragOver={handlePhotoDragOver}
                        onDrop={event =>
                          photoId && handlePhotoDrop(event, photoId)
                        }
                        onDragEnd={() => setDraggedPhotoId(null)}
                        className={`overflow-hidden rounded-2xl border bg-white transition ${
                          draggedPhotoId === photoId
                            ? 'border-[#c36c82] opacity-40'
                            : 'border-[#eadfe1]'
                        }`}
                      >
                        <div className="relative aspect-[4/5] bg-[#f5eaed]">
                          <img
                            src={photo.url}
                            alt={`Profile photo ${index + 1}`}
                            className="h-full w-full object-cover"
                            draggable={false}
                          />

                          {photo.isPrimary && (
                            <span className="absolute left-2 top-2 rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-semibold text-[#694052] shadow-sm">
                              ★ Primary
                            </span>
                          )}

                          <span className="absolute bottom-2 right-2 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white">
                            {index + 1} / {photos.length}
                          </span>
                        </div>

                        <div className="space-y-2 p-3">
                          {!photo.isPrimary && photoId && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setPrimaryPhoto(photoId)}
                              className="w-full rounded-full bg-[#f9e9ed] px-3 py-2 text-xs font-semibold text-[#9c405e] transition hover:bg-[#f4dce3] disabled:opacity-50"
                            >
                              Set as primary
                            </button>
                          )}

                          {photo.isPrimary && (
                            <div className="w-full rounded-full bg-[#f8edf0] px-3 py-2 text-center text-xs font-semibold text-[#9c526a]">
                              Main profile photo
                            </div>
                          )}

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              title="Move photo left"
                              aria-label={`Move photo ${index + 1} earlier`}
                              disabled={isBusy || index === 0}
                              onClick={() => photoId && movePhoto(photoId, -1)}
                              className="flex-1 rounded-lg border border-[#e7dadd] py-2 text-sm transition hover:bg-[#fff8fa] disabled:opacity-30"
                            >
                              ←
                            </button>

                            <button
                              type="button"
                              title="Move photo right"
                              aria-label={`Move photo ${index + 1} later`}
                              disabled={isBusy || index === photos.length - 1}
                              onClick={() => photoId && movePhoto(photoId, 1)}
                              className="flex-1 rounded-lg border border-[#e7dadd] py-2 text-sm transition hover:bg-[#fff8fa] disabled:opacity-30"
                            >
                              →
                            </button>

                            <button
                              type="button"
                              title="Delete photo"
                              aria-label={`Delete photo ${index + 1}`}
                              disabled={isBusy || !photoId}
                              onClick={() => deletePhoto(photoId)}
                              className="flex-1 rounded-lg border border-red-200 py-2 text-sm text-red-600 transition hover:bg-red-50 disabled:opacity-30"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {photos.length === 0 && (
                    <div className="col-span-2 rounded-xl bg-[#faf6f0] p-8 text-center text-sm text-[#82747d] sm:col-span-3">
                      You haven't added any photos yet.
                    </div>
                  )}
                </div>
              </section>
            </div>

            <div className="space-y-7">
              <section className="rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-7">
                <h2 className="text-xl font-semibold">What I'm looking for</h2>

                <div className="mt-5 flex flex-wrap gap-2">
                  {profile.datingIntentions?.length ? (
                    profile.datingIntentions.map(item => (
                      <span
                        key={item}
                        className="rounded-full bg-[#f9e9ed] px-4 py-2.5 text-sm text-[#9c405e]"
                      >
                        {item}
                      </span>
                    ))
                  ) : (
                    <p className="text-sm text-[#82747d]">
                      Add your dating intentions to let people know what you're looking for.
                    </p>
                  )}
                </div>
              </section>

              <section className="rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-7">
                <h2 className="text-xl font-semibold">Things I enjoy</h2>

                <div className="mt-5 flex flex-wrap gap-2">
                  {profile.interests?.length ? (
                    profile.interests.map(item => (
                      <span
                        key={item}
                        className="rounded-full border border-[#e7dadd] px-4 py-2.5 text-sm text-[#74656d]"
                      >
                        {item}
                      </span>
                    ))
                  ) : (
                    <p className="text-sm text-[#82747d]">
                      Your interests will appear here.
                    </p>
                  )}
                </div>
              </section>

              <section className="rounded-3xl border border-[#eadfe1] bg-white p-6 shadow-sm sm:p-7">
                <h2 className="text-xl font-semibold">Discovery preferences</h2>

                <div className="mt-5">
                  <p className="text-sm text-[#82747d]">
                    Preferred age range
                  </p>
                  <p className="mt-1 text-2xl font-semibold">
                    {profile.preferredAgeRange?.min ?? 18}
                    {' – '}
                    {profile.preferredAgeRange?.max ?? 35}
                    <span className="ml-1 text-sm font-normal text-[#82747d]">
                      years
                    </span>
                  </p>
                </div>

                <p className="mt-5 text-xs leading-6 text-[#9b8c93]">
                  Your preferences help shape your discovery experience. You can update them whenever you like.
                </p>
              </section>

              <section className="rounded-3xl border border-[#eadfe1] bg-gradient-to-br from-[#fff2f4] to-[#f6edf4] p-6">
                <p className="text-xs font-semibold tracking-[0.18em] text-[#b75a79]">
                  YOUR KINDRED STORY
                </p>
                <h2 className="mt-3 font-serif text-2xl text-[#543345]">
                  Be yourself. Find your people.
                </h2>
                <p className="mt-2 text-sm leading-6 text-[#82747d]">
                  The best connections begin when you feel comfortable being exactly who you are.
                </p>
              </section>
            </div>
          </div>
        )}
      </div>

      <div className="mx-auto max-w-6xl px-5 pb-12">
        <AccountSecurity />
      </div>
    </main>
  );
}
