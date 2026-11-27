
'use client';

import {
  ChangeEvent,
  FormEvent,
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
  datingIntentions?: string[];
  interests?: string[];
  preferredAgeRange?: {
    min?: number;
    max?: number;
  };
  photos?: Photo[];
  onboardingStep?: number;
  onboardingCompleted?: boolean;
};

const intentionOptions = [
  'A serious relationship',
  'A long-term connection',
  'Something meaningful',
  'Dating with intention',
  'Friendship first',
  'Still figuring it out',
];

const interestOptions = [
  'Travel',
  'Music',
  'Movies',
  'Photography',
  'Fitness',
  'Reading',
  'Food',
  'Cooking',
  'Technology',
  'Gaming',
  'Art',
  'Nature',
  'Hiking',
  'Dancing',
  'Coffee',
  'Animals',
  'Sports',
  'Fashion',
  'Volunteering',
  'Writing',
];

const steps = ['About You', 'Preferences', 'Profile'];

async function apiRequest(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || 'Something went wrong. Please try again.');
  }

  return data;
}

export default function ProfileSetupPage() {
  const router = useRouter();

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');

  const [datingIntentions, setDatingIntentions] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(35);

  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const data = await apiRequest('/api/profile/me');

        if (cancelled) return;

        const profile: Profile = data.profile || {};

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
        setDatingIntentions(profile.datingIntentions || []);
        setInterests(profile.interests || []);
        setMinAge(profile.preferredAgeRange?.min ?? 18);
        setMaxAge(profile.preferredAgeRange?.max ?? 35);
        setPhotos(profile.photos || []);

        if (profile.onboardingCompleted) {
          router.replace('/discover');
          return;
        }

        if ((profile.onboardingStep || 0) >= 4) {
          setStep(2);
        } else if ((profile.onboardingStep || 0) >= 2) {
          setStep(1);
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Unable to load your profile.';

          if (message.toLowerCase().includes('authentication')) {
            router.replace('/login');
          } else {
            setError(message);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [router]);

  useEffect(() => {
    return () => {
      previews.forEach(url => URL.revokeObjectURL(url));
    };
  }, [previews]);

  function toggleItem(
    item: string,
    current: string[],
    setter: (value: string[]) => void,
    limit: number
  ) {
    if (current.includes(item)) {
      setter(current.filter(value => value !== item));
      return;
    }

    if (current.length >= limit) return;

    setter([...current, item]);
  }

  function handlePhotoSelection(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    const remaining = 6 - photos.length - selectedFiles.length;

    if (remaining <= 0) {
      setError('You can upload a maximum of 6 photos.');
      event.target.value = '';
      return;
    }

    const accepted = files
      .filter(file => file.type.startsWith('image/'))
      .slice(0, remaining);

    if (accepted.length !== files.length) {
      setError('Only image files are accepted. You can upload up to 6 photos.');
    } else {
      setError('');
    }

    const urls = accepted.map(file => URL.createObjectURL(file));

    setSelectedFiles(current => [...current, ...accepted]);
    setPreviews(current => [...current, ...urls]);

    event.target.value = '';
  }

  function removeSelectedPhoto(index: number) {
    const preview = previews[index];

    if (preview) URL.revokeObjectURL(preview);

    setSelectedFiles(current => current.filter((_, i) => i !== index));
    setPreviews(current => current.filter((_, i) => i !== index));
  }

  async function saveAboutYou(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (!name.trim() || !dateOfBirth || !gender || !bio.trim() || !city.trim() || !country.trim()) {
      setError('Please complete all the fields before continuing.');
      return;
    }

    if (bio.trim().length > 500) {
      setError('Your bio must be 500 characters or fewer.');
      return;
    }

    const dob = new Date(dateOfBirth);
    const today = new Date();

    let age = today.getFullYear() - dob.getFullYear();

    if (
      today.getMonth() < dob.getMonth() ||
      (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate())
    ) {
      age--;
    }

    if (Number.isNaN(dob.getTime()) || age < 18) {
      setError('You must be at least 18 years old to join Kindred.');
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
        }),
      });

      await apiRequest('/api/profile/onboarding/progress', {
        method: 'PATCH',
        body: JSON.stringify({ step: 2 }),
      });

      setStep(1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your details.');
    } finally {
      setSaving(false);
    }
  }

  async function savePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (minAge < 18 || maxAge > 99 || minAge > maxAge) {
      setError('Please select a valid age range between 18 and 99.');
      return;
    }

    setSaving(true);

    try {
      await apiRequest('/api/profile/me', {
        method: 'PATCH',
        body: JSON.stringify({
          datingIntentions,
          interests,
          preferredAgeRange: {
            min: minAge,
            max: maxAge,
          },
        }),
      });

      await apiRequest('/api/profile/onboarding/progress', {
        method: 'PATCH',
        body: JSON.stringify({ step: 4 }),
      });

      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your preferences.');
    } finally {
      setSaving(false);
    }
  }

  async function finishProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (photos.length === 0 && selectedFiles.length === 0) {
      setError('Please upload at least one profile photo.');
      return;
    }

    setSaving(true);

    try {
      if (selectedFiles.length > 0) {
        const formData = new FormData();

        selectedFiles.forEach(file => {
          formData.append('photos', file);
        });

        const uploadData = await apiRequest('/api/profile/photos', {
          method: 'POST',
          body: formData,
        });

        if (Array.isArray(uploadData.photos)) {
          setPhotos(uploadData.photos);
          setSelectedFiles([]);
          setPreviews([]);
        }
      }

      await apiRequest('/api/profile/onboarding/complete', {
        method: 'PATCH',
        body: JSON.stringify({}),
      });

      router.replace('/discover');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to finish your profile.');
    } finally {
      setSaving(false);
    }
  }

  function goBack() {
    setError('');

    if (step === 0) {
      router.push('/onboarding');
      return;
    }

    setStep(current => current - 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#faf6f0] flex items-center justify-center px-6">
        <div className="text-center">
          <div className="text-3xl font-semibold tracking-tight text-[#30202b]">
            kindred<span className="text-[#e46c82]">.</span>
          </div>
          <p className="mt-3 text-sm text-[#82747d]">Getting your profile ready…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf6f0] text-[#30202b]">
      <header className="sticky top-0 z-20 border-b border-[#eadfe1] bg-[#faf6f0]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="text-2xl font-semibold tracking-tight"
          >
            kindred<span className="text-[#e46c82]">.</span>
          </button>

          <div className="hidden items-center gap-3 text-xs font-medium sm:flex">
            {steps.map((item, index) => (
              <div key={item} className="flex items-center gap-3">
                <span className={`flex items-center gap-2 ${step === index ? 'text-[#c34d70]' : step > index ? 'text-[#5e876e]' : 'text-[#a99ca2]'}`}>
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full border ${step === index ? 'border-[#d66b83] bg-[#f8e5e9]' : step > index ? 'border-[#83a88f] bg-[#eaf1e9]' : 'border-[#dfd3d7]'}`}>
                    {step > index ? '✓' : index + 1}
                  </span>
                  {item}
                </span>
                {index < steps.length - 1 && (
                  <span className="h-px w-8 bg-[#e4d8dc]" />
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={async () => {
              await fetch(`${API_URL}/api/auth/logout`, {
                method: 'POST',
                credentials: 'include',
              }).catch(() => undefined);

              router.replace('/');
            }}
            className="text-sm text-[#8b7881] hover:text-[#c34d70]"
          >
            Sign out
          </button>
        </div>

        <div className="h-1 bg-[#eee4e4]">
          <div
            className="h-full bg-gradient-to-r from-[#e58b9b] to-[#b75a83] transition-all duration-500"
            style={{ width: `${((step + 1) / 3) * 100}%` }}
          />
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-5 py-12 sm:py-16">
        <div className="mb-10">
          <p className="text-xs font-semibold tracking-[0.22em] text-[#c36c82]">
            {step === 0 ? 'THE PERSON BEHIND THE PROFILE' : step === 1 ? 'WHAT YOU ARE LOOKING FOR' : 'MAKE YOUR FIRST IMPRESSION'}
          </p>

          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {step === 0 && <>Let's get to know <em className="font-serif font-normal text-[#c65c7c]">you.</em></>}
            {step === 1 && <>A connection that <em className="font-serif font-normal text-[#c65c7c]">feels right.</em></>}
            {step === 2 && <>Put a face to your <em className="font-serif font-normal text-[#c65c7c]">story.</em></>}
          </h1>

          <p className="mt-4 max-w-2xl leading-7 text-[#82747d]">
            {step === 0 && 'A little about you helps people understand who they are meeting. Be yourself — there is no perfect answer.'}
            {step === 1 && 'Tell us what matters to you. These preferences help Kindred make your discovery experience more meaningful.'}
            {step === 2 && 'Choose photos that feel like you. A clear, recent photo helps people recognise you and start a genuine conversation.'}
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {step === 0 && (
          <form onSubmit={saveAboutYou} className="space-y-7">
            <div className="grid gap-6 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-medium">Your name *</span>
                <input
                  value={name}
                  onChange={event => setName(event.target.value)}
                  required
                  minLength={2}
                  maxLength={60}
                  placeholder="What should people call you?"
                  className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none transition focus:border-[#cf7188] focus:ring-2 focus:ring-[#f3dce3]"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-sm font-medium">Date of birth *</span>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={event => setDateOfBirth(event.target.value)}
                  max={new Date().toISOString().slice(0, 10)}
                  required
                  className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#f3dce3]"
                />
                <span className="mt-2 block text-xs text-[#9b8c93]">You must be at least 18 to use Kindred.</span>
              </label>
            </div>

            <label className="block">
              <span className="mb-2 block text-sm font-medium">Gender *</span>
              <select
                value={gender}
                onChange={event => setGender(event.target.value)}
                required
                className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#f3dce3]"
              >
                <option value="">Select your gender</option>
                <option value="Woman">Woman</option>
                <option value="Man">Man</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium">A little about you *</span>
              <textarea
                value={bio}
                onChange={event => setBio(event.target.value)}
                required
                maxLength={500}
                rows={5}
                placeholder="What makes you who you are? What do you enjoy? What would you love someone to know?"
                className="w-full resize-y rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#f3dce3]"
              />
              <span className="mt-2 block text-right text-xs text-[#9b8c93]">{bio.length}/500</span>
            </label>

            <div>
              <span className="mb-3 block text-sm font-medium">Where are you based? *</span>
              <div className="grid gap-4 sm:grid-cols-2">
                <input
                  value={city}
                  onChange={event => setCity(event.target.value)}
                  required
                  maxLength={100}
                  placeholder="City"
                  className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#f3dce3]"
                />

                <input
                  value={country}
                  onChange={event => setCountry(event.target.value)}
                  required
                  maxLength={100}
                  placeholder="Country"
                  className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none focus:border-[#cf7188] focus:ring-2 focus:ring-[#f3dce3]"
                />
              </div>
            </div>

            <div className="flex flex-col-reverse justify-between gap-3 border-t border-[#eadfe1] pt-6 sm:flex-row">
              <button
                type="button"
                onClick={goBack}
                className="rounded-full border border-[#ddcbd1] px-7 py-3.5 text-sm font-medium hover:bg-white"
              >
                ← Back to Vibes
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#30202b] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#543345] disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Continue to Preferences →'}
              </button>
            </div>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={savePreferences} className="space-y-9">
            <div>
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">What are you looking for?</h2>
                  <p className="mt-1 text-sm text-[#8b7d84]">Choose all that feel right. You can change these later.</p>
                </div>
                <span className="text-xs text-[#a18f98]">{datingIntentions.length}/6</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {intentionOptions.map(item => {
                  const checked = datingIntentions.includes(item);

                  return (
                    <button
                      type="button"
                      key={item}
                      onClick={() => toggleItem(item, datingIntentions, setDatingIntentions, 6)}
                      className={`rounded-xl border px-4 py-4 text-left text-sm transition ${checked ? 'border-[#d1768d] bg-[#f9e9ed] text-[#9c405e]' : 'border-[#e7dadd] bg-white hover:border-[#d7a3b0]'}`}
                    >
                      <span className="mr-3">{checked ? '♥' : '♡'}</span>
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-4">
                <h2 className="text-xl font-semibold">Things you enjoy</h2>
                <p className="mt-1 text-sm text-[#8b7d84]">Pick up to 30 interests that you'd enjoy sharing with someone.</p>
              </div>

              <div className="flex flex-wrap gap-2">
                {interestOptions.map(item => {
                  const checked = interests.includes(item);

                  return (
                    <button
                      type="button"
                      key={item}
                      onClick={() => toggleItem(item, interests, setInterests, 30)}
                      className={`rounded-full border px-4 py-2.5 text-sm transition ${checked ? 'border-[#c36c82] bg-[#f8e7eb] text-[#a34662]' : 'border-[#e7dadd] bg-white text-[#74656d] hover:border-[#d7a3b0]'}`}
                    >
                      {checked ? '✓ ' : '+ '}
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="text-xl font-semibold">Your preferred age range</h2>
              <p className="mt-1 text-sm text-[#8b7d84]">Choose the age range you'd like to discover.</p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Minimum age</span>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={minAge}
                    onChange={event => setMinAge(Number(event.target.value))}
                    className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none focus:border-[#cf7188]"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium">Maximum age</span>
                  <input
                    type="number"
                    min={18}
                    max={99}
                    value={maxAge}
                    onChange={event => setMaxAge(Number(event.target.value))}
                    className="w-full rounded-xl border border-[#e7dadd] bg-white px-4 py-3.5 outline-none focus:border-[#cf7188]"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-col-reverse justify-between gap-3 border-t border-[#eadfe1] pt-6 sm:flex-row">
              <button
                type="button"
                onClick={goBack}
                className="rounded-full border border-[#ddcbd1] px-7 py-3.5 text-sm font-medium hover:bg-white"
              >
                ← Back
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#30202b] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[#543345] disabled:opacity-60"
              >
                {saving ? 'Saving…' : 'Continue to Profile →'}
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={finishProfile} className="space-y-8">
            <div>
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold">Your photos</h2>
                  <p className="mt-1 text-sm text-[#8b7d84]">Upload at least one photo. You can add up to six.</p>
                </div>
                <span className="text-xs text-[#a18f98]">{photos.length + selectedFiles.length}/6</span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((photo, index) => (
                  <div
                    key={photo._id || photo.publicId || photo.url}
                    className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-[#e7dadd] bg-white"
                  >
                    <img
                      src={photo.url}
                      alt={`Profile photo ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {photo.isPrimary && (
                      <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-[#694052]">
                        Primary photo
                      </span>
                    )}
                  </div>
                ))}

                {previews.map((preview, index) => (
                  <div
                    key={preview}
                    className="relative aspect-[4/5] overflow-hidden rounded-2xl border border-[#e7dadd] bg-white"
                  >
                    <img
                      src={preview}
                      alt={`New profile photo ${index + 1}`}
                      className="h-full w-full object-cover"
                    />

                    <button
                      type="button"
                      onClick={() => removeSelectedPhoto(index)}
                      aria-label="Remove selected photo"
                      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
                    >
                      ×
                    </button>
                  </div>
                ))}

                {photos.length + selectedFiles.length < 6 && (
                  <label className="flex aspect-[4/5] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#d9c2ca] bg-white/70 text-center transition hover:border-[#c36c82] hover:bg-[#fff8fa]">
                    <span className="text-4xl text-[#c36c82]">+</span>
                    <span className="mt-2 text-sm font-semibold">Add photos</span>
                    <span className="mt-1 px-3 text-xs text-[#9b8c93]">JPG, PNG or other image formats</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoSelection}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <p className="mt-4 text-xs leading-5 text-[#9b8c93]">
                Your first uploaded photo becomes your primary photo. You can manage and reorder your photos later.
              </p>
            </div>

            <div className="rounded-2xl border border-[#eadfe1] bg-white p-5">
              <h3 className="font-semibold">A little photo advice</h3>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-[#82747d]">
                <li>• Use a recent photo where your face is clearly visible.</li>
                <li>• Choose photos that reflect your real personality.</li>
                <li>• Avoid misleading or heavily edited pictures.</li>
              </ul>
            </div>

            <div className="flex flex-col-reverse justify-between gap-3 border-t border-[#eadfe1] pt-6 sm:flex-row">
              <button
                type="button"
                onClick={goBack}
                className="rounded-full border border-[#ddcbd1] px-7 py-3.5 text-sm font-medium hover:bg-white"
              >
                ← Back
              </button>

              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-gradient-to-r from-[#c65e7b] to-[#a94e7c] px-8 py-3.5 text-sm font-semibold text-white shadow-lg shadow-[#c65e7b]/15 transition hover:brightness-105 disabled:opacity-60"
              >
                {saving ? 'Finishing your profile…' : 'Complete my profile →'}
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
