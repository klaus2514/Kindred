
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';

const API_URL = 'https://kindred-jj2k.onrender.com';
const MAX_PHOTOS = 6;

type Photo = {
  _id?: string;
  id?: string;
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

type ApiResponse = {
  success?: boolean;
  message?: string;
  profile?: Profile;
  photos?: Photo[];
  cloudinaryCleanupPending?: boolean;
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

const genderOptions = [
  'Woman',
  'Man',
  'Non-binary',
  'Other',
  'Prefer not to say',
];

function getPhotoId(photo: Photo) {
  return photo._id || photo.id || '';
}

function dateForInput(value?: string) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function calculateAge(value: string) {
  if (!value) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const birth = new Date(year, month - 1, day);

  if (
    birth.getFullYear() !== year ||
    birth.getMonth() !== month - 1 ||
    birth.getDate() !== day
  ) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - year;

  if (
    today.getMonth() < month - 1 ||
    (today.getMonth() === month - 1 && today.getDate() < day)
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

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  maxLength,
  keyboardType,
  autoCapitalize = 'sentences',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  keyboardType?: 'default' | 'numeric';
  autoCapitalize?: 'none' | 'sentences' | 'words';
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor="#AD9D96"
        multiline={multiline}
        maxLength={maxLength}
        keyboardType={keyboardType || 'default'}
        autoCapitalize={autoCapitalize}
        style={[
          styles.input,
          multiline && styles.textArea,
        ]}
      />
      {maxLength ? (
        <Text style={styles.characterCount}>
          {value.length}/{maxLength}
        </Text>
      ) : null}
    </View>
  );
}

function Section({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      <Text style={styles.sectionTitle}>{title}</Text>
      {description ? (
        <Text style={styles.sectionDescription}>{description}</Text>
      ) : null}
      {children}
    </View>
  );
}

function ChoiceChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.choiceChip,
        selected && styles.choiceChipSelected,
      ]}
    >
      <Text
        style={[
          styles.choiceChipText,
          selected && styles.choiceChipTextSelected,
        ]}
      >
        {selected ? '✓  ' : '+  '}
        {label}
      </Text>
    </Pressable>
  );
}

export default function EditProfileScreen() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [photoAction, setPhotoAction] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [profile, setProfile] = useState<Profile | null>(null);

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
  const [minAge, setMinAge] = useState('18');
  const [maxAge, setMaxAge] = useState('35');

  const photos = useMemo(
    () =>
      [...(profile?.photos || [])].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0)
      ),
    [profile?.photos]
  );

  const photoBusy = photoAction !== '';

  const getToken = useCallback(async () => {
    const token = await SecureStore.getItemAsync('kindred_token');

    if (!token) {
      router.replace('/login' as any);
      throw new Error('Your session has expired. Please log in again.');
    }

    return token;
  }, [router]);

  const apiRequest = useCallback(
    async (
      path: string,
      options: RequestInit = {}
    ): Promise<ApiResponse> => {
      const token = await getToken();

      const isFormData =
        typeof FormData !== 'undefined' &&
        options.body instanceof FormData;

      const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          ...(isFormData
            ? {}
            : { 'Content-Type': 'application/json' }),
          ...options.headers,
        },
      });

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        await SecureStore.deleteItemAsync('kindred_token');
        router.replace('/login' as any);
        throw new Error('Your session has expired. Please log in again.');
      }

      if (!response.ok) {
        throw new Error(
          data.message || 'Something went wrong. Please try again.'
        );
      }

      return data;
    },
    [getToken, router]
  );

  const applyProfile = useCallback((current: Profile) => {
    setProfile(current);
    setName(current.name || '');
    setDateOfBirth(dateForInput(current.dateOfBirth));
    setGender(current.gender || '');
    setBio(current.bio || '');
    setCity(current.location?.city || '');
    setCountry(current.location?.country || '');
    setCommunities(current.communities || []);
    setCommunityVisibility(current.communityVisibility ?? true);
    setDatingIntentions(current.datingIntentions || []);
    setInterests(current.interests || []);
    setMinAge(String(current.preferredAgeRange?.min ?? 18));
    setMaxAge(String(current.preferredAgeRange?.max ?? 35));
  }, []);

  const loadProfile = useCallback(async () => {
    try {
      setError('');

      const data = await apiRequest('/api/profile/me');

      if (!data.profile) {
        throw new Error('Your profile information was not found.');
      }

      applyProfile(data.profile);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load your profile.';

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [apiRequest, applyProfile]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const updatePhotos = (updatedPhotos: Photo[]) => {
    setProfile(current =>
      current ? { ...current, photos: updatedPhotos } : current
    );
  };

  const saveProfile = async () => {
    setError('');
    setSuccess('');

    if (
      !name.trim() ||
      !dateOfBirth.trim() ||
      !gender ||
      !bio.trim() ||
      !city.trim() ||
      !country.trim()
    ) {
      setError('Please complete all required profile fields.');
      return;
    }

    if (name.trim().length < 2 || name.trim().length > 60) {
      setError('Your name must be between 2 and 60 characters.');
      return;
    }

    if (bio.trim().length > 500) {
      setError('Your bio must be 500 characters or fewer.');
      return;
    }

    const age = calculateAge(dateOfBirth);

    if (age === null || age < 18) {
      setError('Enter a valid date of birth. You must be at least 18.');
      return;
    }

    const min = Number(minAge);
    const max = Number(maxAge);

    if (
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min < 18 ||
      max > 99 ||
      min > max
    ) {
      setError('Please select a valid preferred age range (18–99).');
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
            min,
            max,
          },
        }),
      });

      await loadProfile();
      setSuccess('Your profile has been updated.');
      Alert.alert('Profile updated', 'Your changes have been saved.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update your profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  const pickPhotos = async () => {
    setError('');
    setSuccess('');

    const remaining = MAX_PHOTOS - photos.length;

    if (remaining <= 0) {
      Alert.alert('Photo limit reached', 'You can add a maximum of 6 photos.');
      return;
    }

    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Permission required',
        'Allow Kindred to access your photo library to upload profile photos.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 0.85,
    });

    if (result.canceled || !result.assets?.length) return;

    const selected = result.assets.slice(0, remaining);

    const invalid = selected.some(asset => {
      const mime = asset.mimeType || '';
      return mime && !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(mime);
    });

    if (invalid) {
      Alert.alert(
        'Unsupported image',
        'Please choose JPEG, PNG, WebP or AVIF images.'
      );
      return;
    }

    const formData = new FormData();

    selected.forEach((asset, index) => {
      const fileName =
        asset.fileName || `kindred-photo-${Date.now()}-${index}.jpg`;

      const mimeType = asset.mimeType || 'image/jpeg';

      formData.append(
        'photos',
        {
          uri: asset.uri,
          name: fileName,
          type: mimeType,
        } as any
      );
    });

    setUploading(true);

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
      Alert.alert('Uploaded', 'Your profile photos have been uploaded.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to upload your photos.'
      );
    } finally {
      setUploading(false);
    }
  };

  const setPrimaryPhoto = async (photoId: string) => {
    if (!photoId) {
      setError('This photo is missing its ID. Please refresh your profile.');
      return;
    }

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
  };

  const deletePhoto = (photo: Photo) => {
    const photoId = getPhotoId(photo);

    if (!photoId) {
      setError('This photo is missing its ID. Please refresh your profile.');
      return;
    }

    Alert.alert(
      'Delete this photo?',
      'This photo will be removed from your profile. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setError('');
            setSuccess('');
            setPhotoAction(`delete-${photoId}`);

            try {
              const data = await apiRequest(
                `/api/profile/photos/${photoId}`,
                { method: 'DELETE' }
              );

              if (data.photos) updatePhotos(data.photos);

              setSuccess(
                data.cloudinaryCleanupPending
                  ? 'Photo removed. Image storage cleanup is pending.'
                  : 'Photo deleted successfully.'
              );
            } catch (err) {
              setError(
                err instanceof Error
                  ? err.message
                  : 'Unable to delete photo.'
              );
            } finally {
              setPhotoAction('');
            }
          },
        },
      ]
    );
  };

  const movePhoto = async (photoId: string, direction: -1 | 1) => {
    const currentPhotos = [...photos];
    const currentIndex = currentPhotos.findIndex(
      photo => getPhotoId(photo) === photoId
    );

    if (currentIndex === -1) return;

    const nextIndex = currentIndex + direction;

    if (nextIndex < 0 || nextIndex >= currentPhotos.length) return;

    const [movedPhoto] = currentPhotos.splice(currentIndex, 1);
    currentPhotos.splice(nextIndex, 0, movedPhoto);

    const photoIds = currentPhotos.map(getPhotoId);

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
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color="#E65B70" />
        <Text style={styles.loadingText}>Preparing your profile...</Text>
      </SafeAreaView>
    );
  }

  if (!profile) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.logo}>
          kindred<Text style={styles.logoDot}>.</Text>
        </Text>
        <Text style={styles.errorText}>
          {error || 'Unable to load your profile.'}
        </Text>
        <Pressable style={styles.primaryButton} onPress={loadProfile}>
          <Text style={styles.primaryButtonText}>Try again</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={styles.topBack}
            disabled={saving || uploading || photoBusy}
          >
            <Text style={styles.topBackText}>‹</Text>
          </Pressable>

          <View style={styles.topTitleWrap}>
            <Text style={styles.topTitle}>Edit profile</Text>
            <Text style={styles.topSubtitle}>Make it feel like you.</Text>
          </View>

          <View style={styles.topLogoWrap}>
            <Text style={styles.topLogo}>
              k<Text style={styles.logoDot}>.</Text>
            </Text>
          </View>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorBoxText}>{error}</Text>
            </View>
          ) : null}

          {success ? (
            <View style={styles.successBox}>
              <Text style={styles.successBoxText}>{success}</Text>
            </View>
          ) : null}

          <Section
            eyebrow="THE PERSON BEHIND THE PROFILE"
            title="Your personal details"
            description="A few details help people get to know you."
          >
            <Field
              label="Name"
              value={name}
              onChangeText={setName}
              placeholder="Your name"
              maxLength={60}
              autoCapitalize="words"
            />

            <Field
              label="Date of birth"
              value={dateOfBirth}
              onChangeText={setDateOfBirth}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
            />
            <Text style={styles.helperText}>
              Enter your date in YYYY-MM-DD format. You must be 18 or older.
            </Text>

            <Text style={styles.fieldLabel}>Gender</Text>
            <View style={styles.chipGroup}>
              {genderOptions.map(option => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={gender === option}
                  onPress={() => setGender(option)}
                />
              ))}
            </View>

            <Field
              label="About me"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell people a little about yourself..."
              multiline
              maxLength={500}
            />

            <View style={styles.twoColumns}>
              <View style={styles.column}>
                <Field
                  label="City"
                  value={city}
                  onChangeText={setCity}
                  placeholder="Your city"
                  maxLength={100}
                  autoCapitalize="words"
                />
              </View>
              <View style={styles.column}>
                <Field
                  label="Country"
                  value={country}
                  onChangeText={setCountry}
                  placeholder="Country"
                  maxLength={100}
                  autoCapitalize="words"
                />
              </View>
            </View>
          </Section>

          <Section
            eyebrow="YOUR LIFESTYLE"
            title="Your vibes"
            description="Select the communities that feel like you. You can select all, some, or none."
          >
            <View style={styles.optionList}>
              {vibeOptions.map(option => {
                const selected = communities.includes(option.id);

                return (
                  <Pressable
                    key={option.id}
                    onPress={() =>
                      toggleItem(option.id, communities, setCommunities)
                    }
                    style={[
                      styles.vibeOption,
                      selected && styles.vibeOptionSelected,
                    ]}
                  >
                    <Text style={styles.vibeEmoji}>{option.emoji}</Text>
                    <Text
                      style={[
                        styles.vibeLabel,
                        selected && styles.selectedText,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <Text style={styles.optionCheck}>
                      {selected ? '✓' : '+'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.visibilityCard}>
              <View style={styles.visibilityTextWrap}>
                <Text style={styles.visibilityTitle}>
                  Show my vibes on my profile
                </Text>
                <Text style={styles.visibilityDescription}>
                  When turned off, other people won't see your selected communities.
                </Text>
              </View>
              <Switch
                value={communityVisibility}
                onValueChange={setCommunityVisibility}
                trackColor={{ false: '#D9CDD0', true: '#E8A0AD' }}
                thumbColor={communityVisibility ? '#C65370' : '#FFFFFF'}
              />
            </View>
          </Section>

          <Section
            title="Dating intentions"
            description="What kind of connection are you hoping to find?"
          >
            <View style={styles.optionList}>
              {intentionOptions.map(item => (
                <ChoiceChip
                  key={item}
                  label={item}
                  selected={datingIntentions.includes(item)}
                  onPress={() =>
                    toggleItem(item, datingIntentions, setDatingIntentions)
                  }
                />
              ))}
            </View>
          </Section>

          <Section
            title="Your interests"
            description="Choose the things you enjoy."
          >
            <View style={styles.chipGroup}>
              {interestOptions.map(item => (
                <ChoiceChip
                  key={item}
                  label={item}
                  selected={interests.includes(item)}
                  onPress={() =>
                    toggleItem(item, interests, setInterests)
                  }
                />
              ))}
            </View>
          </Section>

          <Section
            title="Preferred age range"
            description="Choose the age range you'd like to discover."
          >
            <View style={styles.twoColumns}>
              <View style={styles.column}>
                <Field
                  label="Minimum age"
                  value={minAge}
                  onChangeText={value =>
                    setMinAge(value.replace(/[^0-9]/g, ''))
                  }
                  keyboardType="numeric"
                  placeholder="18"
                />
              </View>
              <View style={styles.column}>
                <Field
                  label="Maximum age"
                  value={maxAge}
                  onChangeText={value =>
                    setMaxAge(value.replace(/[^0-9]/g, ''))
                  }
                  keyboardType="numeric"
                  placeholder="35"
                />
              </View>
            </View>
          </Section>

          <Section
            eyebrow="YOUR PHOTOS"
            title={`Photo gallery · ${photos.length}/${MAX_PHOTOS}`}
            description="Your primary photo is the first impression people see. Use the arrows to arrange your photos."
          >
            <Pressable
              style={[
                styles.uploadButton,
                (uploading || photos.length >= MAX_PHOTOS) &&
                  styles.disabledButton,
              ]}
              onPress={pickPhotos}
              disabled={uploading || photos.length >= MAX_PHOTOS || photoBusy}
            >
              {uploading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.uploadButtonText}>
                  +  Add photos
                </Text>
              )}
            </Pressable>

            <Text style={styles.photoHint}>
              JPEG, PNG, WebP and AVIF supported. Maximum 6 photos, 8 MB per photo.
            </Text>

            {photoBusy ? (
              <View style={styles.photoBusy}>
                <ActivityIndicator size="small" color="#C65370" />
                <Text style={styles.photoBusyText}>
                  {photoAction === 'reorder'
                    ? 'Updating photo order...'
                    : photoAction.startsWith('delete-')
                      ? 'Deleting photo...'
                      : 'Updating photo...'}
                </Text>
              </View>
            ) : null}

            {photos.length > 0 ? (
              <View style={styles.photoGrid}>
                {photos.map((photo, index) => {
                  const photoId = getPhotoId(photo);
                  const isPrimary = Boolean(photo.isPrimary);

                  return (
                    <View
                      key={photoId || `${photo.url}-${index}`}
                      style={styles.photoCard}
                    >
                      <View style={styles.photoImageWrap}>
                        <Image
                          source={{ uri: photo.url }}
                          style={styles.photoImage}
                        />

                        {isPrimary ? (
                          <View style={styles.primaryBadge}>
                            <Text style={styles.primaryBadgeText}>
                              ★ Primary
                            </Text>
                          </View>
                        ) : null}

                        <View style={styles.photoNumber}>
                          <Text style={styles.photoNumberText}>
                            {index + 1}/{photos.length}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.photoControls}>
                        {isPrimary ? (
                          <View style={styles.primaryLabel}>
                            <Text style={styles.primaryLabelText}>
                              Main photo
                            </Text>
                          </View>
                        ) : (
                          <Pressable
                            style={styles.setPrimaryButton}
                            disabled={photoBusy || uploading || !photoId}
                            onPress={() => setPrimaryPhoto(photoId)}
                          >
                            <Text style={styles.setPrimaryText}>
                              Set as primary
                            </Text>
                          </Pressable>
                        )}

                        <View style={styles.photoActions}>
                          <Pressable
                            style={styles.arrowButton}
                            disabled={
                              photoBusy ||
                              uploading ||
                              index === 0 ||
                              !photoId
                            }
                            onPress={() => movePhoto(photoId, -1)}
                          >
                            <Text style={styles.arrowText}>←</Text>
                          </Pressable>

                          <Pressable
                            style={styles.arrowButton}
                            disabled={
                              photoBusy ||
                              uploading ||
                              index === photos.length - 1 ||
                              !photoId
                            }
                            onPress={() => movePhoto(photoId, 1)}
                          >
                            <Text style={styles.arrowText}>→</Text>
                          </Pressable>

                          <Pressable
                            style={styles.deleteButton}
                            disabled={photoBusy || uploading || !photoId}
                            onPress={() => deletePhoto(photo)}
                          >
                            <Text style={styles.deleteButtonText}>×</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyPhotos}>
                <Text style={styles.emptyPhotoIcon}>♡</Text>
                <Text style={styles.emptyPhotoTitle}>No photos yet</Text>
                <Text style={styles.emptyPhotoText}>
                  Add photos to make your profile feel more like you.
                </Text>
              </View>
            )}
          </Section>

          <View style={styles.bottomActions}>
            <Pressable
              style={styles.cancelButton}
              onPress={() => router.back()}
              disabled={saving || uploading || photoBusy}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>

            <Pressable
              style={[
                styles.saveButton,
                (saving || uploading || photoBusy) && styles.disabledButton,
              ]}
              onPress={saveProfile}
              disabled={saving || uploading || photoBusy}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveButtonText}>Save changes</Text>
              )}
            </Pressable>
          </View>

          <Text style={styles.footer}>
            Be yourself. Find your people. ♡
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: '#FAF5EF',
  },
  centered: {
    flex: 1,
    backgroundColor: '#FAF5EF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
  },
  loadingText: {
    color: '#8E7E78',
    fontSize: 13,
    marginTop: 13,
  },
  logo: {
    color: '#30252A',
    fontSize: 30,
    fontWeight: '800',
  },
  logoDot: {
    color: '#E65B70',
  },
  errorText: {
    color: '#9A5364',
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 18,
  },
  primaryButton: {
    backgroundColor: '#30252A',
    paddingHorizontal: 30,
    paddingVertical: 14,
    borderRadius: 25,
    marginTop: 22,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  backButton: {
    padding: 16,
  },
  backButtonText: {
    color: '#9A5364',
    fontWeight: '700',
  },
  topBar: {
    minHeight: 66,
    paddingHorizontal: 19,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF5EF',
    borderBottomWidth: 1,
    borderBottomColor: '#EFE3DD',
  },
  topBack: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F0E3DF',
  },
  topBackText: {
    color: '#30252A',
    fontSize: 31,
    lineHeight: 34,
    marginTop: -3,
  },
  topTitleWrap: {
    flex: 1,
    marginLeft: 13,
  },
  topTitle: {
    color: '#30252A',
    fontSize: 18,
    fontWeight: '800',
  },
  topSubtitle: {
    color: '#9A8982',
    fontSize: 11,
    marginTop: 2,
  },
  topLogoWrap: {
    width: 38,
    alignItems: 'flex-end',
  },
  topLogo: {
    color: '#30252A',
    fontSize: 25,
    fontWeight: '900',
  },
  scrollContent: {
    paddingHorizontal: 19,
    paddingTop: 20,
    paddingBottom: 45,
  },
  errorBox: {
    padding: 13,
    borderRadius: 13,
    backgroundColor: '#FDEBEC',
    borderWidth: 1,
    borderColor: '#F4C8CE',
    marginBottom: 15,
  },
  errorBoxText: {
    color: '#A33E50',
    fontSize: 12,
    lineHeight: 18,
  },
  successBox: {
    padding: 13,
    borderRadius: 13,
    backgroundColor: '#EAF5EC',
    borderWidth: 1,
    borderColor: '#C8E5CF',
    marginBottom: 15,
  },
  successBoxText: {
    color: '#34744A',
    fontSize: 12,
    lineHeight: 18,
  },
  section: {
    backgroundColor: '#FFFDFC',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F0E5DF',
    padding: 18,
    marginBottom: 17,
  },
  eyebrow: {
    color: '#C36C82',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 7,
  },
  sectionTitle: {
    color: '#30252A',
    fontSize: 19,
    fontWeight: '800',
  },
  sectionDescription: {
    color: '#94837C',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 17,
  },
  fieldWrap: {
    marginBottom: 16,
  },
  fieldLabel: {
    color: '#4B3C3B',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  input: {
    minHeight: 49,
    backgroundColor: '#FFFAF8',
    borderWidth: 1,
    borderColor: '#EADDD9',
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: '#30252A',
    fontSize: 13,
  },
  textArea: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  characterCount: {
    color: '#A3948D',
    fontSize: 10,
    textAlign: 'right',
    marginTop: 5,
  },
  helperText: {
    color: '#9A8982',
    fontSize: 10,
    marginTop: -8,
    marginBottom: 17,
    lineHeight: 15,
  },
  twoColumns: {
    flexDirection: 'row',
    gap: 10,
  },
  column: {
    flex: 1,
  },
  chipGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 9,
  },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EADDD9',
    backgroundColor: '#FFFCFA',
  },
  choiceChipSelected: {
    borderColor: '#D47B91',
    backgroundColor: '#F9E9ED',
  },
  choiceChipText: {
    color: '#76656A',
    fontSize: 11,
    fontWeight: '600',
  },
  choiceChipTextSelected: {
    color: '#A34662',
    fontWeight: '800',
  },
  optionList: {
    gap: 9,
  },
  vibeOption: {
    minHeight: 55,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#EADDD9',
    backgroundColor: '#FFFCFA',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
  },
  vibeOptionSelected: {
    backgroundColor: '#F9E9ED',
    borderColor: '#D47B91',
  },
  vibeEmoji: {
    fontSize: 19,
    marginRight: 11,
  },
  vibeLabel: {
    color: '#66565A',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  selectedText: {
    color: '#A34662',
    fontWeight: '800',
  },
  optionCheck: {
    color: '#C36C82',
    fontSize: 19,
    fontWeight: '800',
  },
  visibilityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF5F6',
    borderRadius: 15,
    padding: 13,
    marginTop: 17,
    gap: 10,
  },
  visibilityTextWrap: {
    flex: 1,
  },
  visibilityTitle: {
    color: '#49383D',
    fontSize: 12,
    fontWeight: '800',
  },
  visibilityDescription: {
    color: '#93817F',
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
  uploadButton: {
    backgroundColor: '#30252A',
    minHeight: 49,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.5,
  },
  photoHint: {
    color: '#A0918A',
    fontSize: 10,
    lineHeight: 16,
    marginTop: 9,
  },
  photoBusy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 13,
  },
  photoBusyText: {
    color: '#A34662',
    fontSize: 11,
    fontWeight: '700',
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 16,
    rowGap: 13,
  },
  photoCard: {
    width: '48.2%',
    overflow: 'hidden',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#EADDD9',
    backgroundColor: '#FFFFFF',
  },
  photoImageWrap: {
    height: 180,
    backgroundColor: '#F4E6E8',
    position: 'relative',
  },
  photoImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  primaryBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#FFFCF8',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  primaryBadgeText: {
    color: '#A34662',
    fontSize: 9,
    fontWeight: '900',
  },
  photoNumber: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    backgroundColor: 'rgba(35,25,30,0.65)',
    borderRadius: 15,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  photoNumberText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  photoControls: {
    padding: 8,
    gap: 8,
  },
  primaryLabel: {
    backgroundColor: '#F8EDF0',
    borderRadius: 9,
    paddingVertical: 9,
    alignItems: 'center',
  },
  primaryLabelText: {
    color: '#A34662',
    fontSize: 10,
    fontWeight: '800',
  },
  setPrimaryButton: {
    backgroundColor: '#F9E9ED',
    borderRadius: 9,
    paddingVertical: 9,
    alignItems: 'center',
  },
  setPrimaryText: {
    color: '#A34662',
    fontSize: 10,
    fontWeight: '800',
  },
  photoActions: {
    flexDirection: 'row',
    gap: 5,
  },
  arrowButton: {
    flex: 1,
    height: 35,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#EADDD9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {
    color: '#5C4850',
    fontSize: 17,
    fontWeight: '800',
  },
  deleteButton: {
    flex: 1,
    height: 35,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#F0C8CC',
    backgroundColor: '#FFF5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    color: '#C44D5D',
    fontSize: 21,
    lineHeight: 24,
  },
  emptyPhotos: {
    alignItems: 'center',
    paddingVertical: 25,
    backgroundColor: '#FFFAF8',
    borderRadius: 15,
    marginTop: 15,
  },
  emptyPhotoIcon: {
    color: '#D9879B',
    fontSize: 36,
  },
  emptyPhotoTitle: {
    color: '#49383D',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 7,
  },
  emptyPhotoText: {
    color: '#9A8982',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 5,
    paddingHorizontal: 15,
  },
  bottomActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 5,
  },
  cancelButton: {
    flex: 0.8,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#DDCBD1',
    backgroundColor: '#FFFFFF',
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    color: '#604D53',
    fontSize: 13,
    fontWeight: '800',
  },
  saveButton: {
    flex: 1.3,
    borderRadius: 28,
    backgroundColor: '#30252A',
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  footer: {
    color: '#B2A39B',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 22,
  },
});
