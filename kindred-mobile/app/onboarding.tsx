import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';

const API_URL = 'https://kindred-jj2k.onrender.com/api';
const TOKEN_KEY = 'kindred_token';
const MAX_PHOTOS = 6;

const COLORS = {
  background: '#FAF5EF',
  white: '#FFFFFF',
  text: '#302522',
  muted: '#8D817B',
  coral: '#F07870',
  coralLight: '#FCE8E5',
  border: '#E9DED5',
  purple: '#8B69A8',
  green: '#6B9B7B',
};

const COMMUNITIES = [
  {
    id: 'sober',
    title: 'Sober',
    description: 'Alcohol-free living',
    emoji: '🌿',
  },
  {
    id: 'eco',
    title: 'Eco',
    description: 'Environment-conscious',
    emoji: '🌎',
  },
  {
    id: 'vegan',
    title: 'Vegan',
    description: 'Plant-based lifestyle',
    emoji: '🥑',
  },
  {
    id: 'neuro',
    title: 'Neuro',
    description: 'Neurodivergent community',
    emoji: '🧠',
  },
];

const DATING_INTENTIONS = [
  'Long-term relationship',
  'Life partner',
  'Something meaningful',
  'New connections',
  'Friendship',
  'Still figuring it out',
];

const GENDERS = ['Man', 'Woman', 'Non-binary', 'Other'];

type Community = 'sober' | 'eco' | 'vegan' | 'neuro';

type ProfilePhoto = {
  _id: string;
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
  communities?: Community[];
  communityVisibility?: boolean;
  datingIntentions?: string[];
  interests?: string[];
  preferredAgeRange?: {
    min?: number;
    max?: number;
  };
  photos?: ProfilePhoto[];
  onboardingStep?: number;
  onboardingCompleted?: boolean;
};

type SelectedPhoto = {
  uri: string;
  fileName: string;
  mimeType: string;
};

async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

async function apiRequest(
  endpoint: string,
  method = 'GET',
  body?: unknown
) {
  const token = await getToken();

  if (!token) {
    throw new Error('Your session has expired. Please log in again.');
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || 'Something went wrong. Please try again.'
    );
  }

  return data;
}

export default function OnboardingScreen() {
  const router = useRouter();

  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<Profile>({});

  const [name, setName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');

  const [datingIntentions, setDatingIntentions] = useState<string[]>([]);
  const [minAge, setMinAge] = useState('18');
  const [maxAge, setMaxAge] = useState('35');

  const [bio, setBio] = useState('');
  const [interestsText, setInterestsText] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('India');

  const [communities, setCommunities] = useState<Community[]>([]);
  const [communityVisibility, setCommunityVisibility] = useState(true);

  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);
  const [selectedPhotos, setSelectedPhotos] = useState<SelectedPhoto[]>([]);

  const interests = useMemo(
    () =>
      interestsText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    [interestsText]
  );

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    try {
      const data = await apiRequest('/profile/me');

      const loaded: Profile = data.profile || data.user || {};

      setProfile(loaded);
      setName(loaded.name || '');
      setDateOfBirth(
        loaded.dateOfBirth
          ? String(loaded.dateOfBirth).slice(0, 10)
          : ''
      );
      setGender(loaded.gender || '');

      setDatingIntentions(loaded.datingIntentions || []);
      setMinAge(String(loaded.preferredAgeRange?.min ?? 18));
      setMaxAge(String(loaded.preferredAgeRange?.max ?? 35));

      setBio(loaded.bio || '');
      setInterestsText((loaded.interests || []).join(', '));
      setCity(loaded.location?.city || '');
      setCountry(loaded.location?.country || 'India');

      setCommunities(loaded.communities || []);
      setCommunityVisibility(loaded.communityVisibility ?? true);

      setPhotos(loaded.photos || []);

      const savedStep = Number(loaded.onboardingStep || 0);
      setCurrentStep(Math.min(Math.max(savedStep, 0), 5));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to load your profile';

      if (message.toLowerCase().includes('session')) {
        Alert.alert('Session expired', message, [
          {
            text: 'Go to login',
            onPress: () => router.replace('/login' as any),
          },
        ]);
      } else {
        Alert.alert('Could not load profile', message);
      }
    } finally {
      setLoading(false);
    }
  }

  function validateCurrentStep(): boolean {
    if (currentStep === 0) {
      if (name.trim().length < 2 || name.trim().length > 60) {
        Alert.alert('Check your name', 'Your name must be between 2 and 60 characters.');
        return false;
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
        Alert.alert('Date of birth required', 'Enter your date of birth in YYYY-MM-DD format.');
        return false;
      }

      const birthday = new Date(`${dateOfBirth}T12:00:00`);
      const today = new Date();

      if (Number.isNaN(birthday.getTime()) || birthday >= today) {
        Alert.alert('Invalid date', 'Please enter a valid date in the past.');
        return false;
      }

      let age = today.getFullYear() - birthday.getFullYear();
      const monthDifference = today.getMonth() - birthday.getMonth();

      if (
        monthDifference < 0 ||
        (monthDifference === 0 && today.getDate() < birthday.getDate())
      ) {
        age--;
      }

      if (age < 18) {
        Alert.alert('Age requirement', 'You must be at least 18 to use Kindred.');
        return false;
      }

      if (!gender) {
        Alert.alert('Choose your gender', 'Please select an option to continue.');
        return false;
      }
    }

    if (currentStep === 1) {
      const min = Number(minAge);
      const max = Number(maxAge);

      if (
        !Number.isInteger(min) ||
        !Number.isInteger(max) ||
        min < 18 ||
        max > 99 ||
        min > max
      ) {
        Alert.alert(
          'Invalid age range',
          'Enter a minimum age of at least 18 and a maximum age up to 99.'
        );
        return false;
      }
    }

    if (currentStep === 2) {
      if (bio.trim().length > 500) {
        Alert.alert('Bio is too long', 'Your bio must be 500 characters or fewer.');
        return false;
      }

      if (!city.trim() || !country.trim()) {
        Alert.alert('Location required', 'Please enter your city and country.');
        return false;
      }

      if (interests.length > 30) {
        Alert.alert('Too many interests', 'You can add up to 30 interests.');
        return false;
      }

      if (interests.some((item) => item.length > 40)) {
        Alert.alert('Interest too long', 'Each interest must be 40 characters or fewer.');
        return false;
      }
    }

    if (currentStep === 4 && photos.length + selectedPhotos.length === 0) {
      Alert.alert(
        'Add a profile photo',
        'Please upload at least one photo to continue.'
      );
      return false;
    }

    return true;
  }

  async function saveProgress(step: number) {
    await apiRequest('/profile/onboarding/progress', 'PATCH', { step });
  }

  async function saveCurrentStep() {
    if (!validateCurrentStep()) return;

    setSaving(true);

    try {
      if (currentStep === 0) {
        await apiRequest('/profile/me', 'PATCH', {
          name: name.trim(),
          dateOfBirth,
          gender,
        });
      }

      if (currentStep === 1) {
        await apiRequest('/profile/me', 'PATCH', {
          datingIntentions,
          preferredAgeRange: {
            min: Number(minAge),
            max: Number(maxAge),
          },
        });
      }

      if (currentStep === 2) {
        await apiRequest('/profile/me', 'PATCH', {
          bio: bio.trim(),
          interests,
          location: {
            city: city.trim(),
            country: country.trim(),
          },
        });
      }

      if (currentStep === 3) {
        await apiRequest('/profile/me', 'PATCH', {
          communities,
          communityVisibility,
        });
      }

      if (currentStep === 4) {
        await uploadSelectedPhotos();
      }

      await saveProgress(currentStep + 1);

      setCurrentStep((previous) => Math.min(previous + 1, 5));
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to save your progress';

      Alert.alert('Could not save', message);
    } finally {
      setSaving(false);
    }
  }

  async function uploadSelectedPhotos() {
    if (selectedPhotos.length === 0) return;

    const token = await getToken();

    if (!token) {
      throw new Error('Your session has expired. Please log in again.');
    }

    const formData = new FormData();

    selectedPhotos.forEach((photo, index) => {
      // Create a real File object from the local image URI.
      const imageFile = new File(photo.uri);

      const fileName =
        photo.fileName || `kindred-photo-${index + 1}.jpg`;

      formData.append('photos', imageFile, fileName);
    });

    // Expo fetch handles native File and FormData uploads.
    // Do not set Content-Type manually; the multipart boundary is automatic.
    const response = await expoFetch(`${API_URL}/profile/photos`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || 'Photo upload failed.');
    }

    setPhotos(data.photos || []);
    setSelectedPhotos([]);
  }

  async function choosePhotos() {
    const remaining = MAX_PHOTOS - photos.length - selectedPhotos.length;

    if (remaining <= 0) {
      Alert.alert('Photo limit reached', 'You can add a maximum of six photos.');
      return;
    }

    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Photo permission needed',
        'Allow Kindred to access your photos so you can upload profile pictures.'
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

    const newPhotos: SelectedPhoto[] = result.assets.map((asset, index) => ({
      uri: asset.uri,
      fileName: asset.fileName || `kindred-photo-${Date.now()}-${index}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
    }));

    setSelectedPhotos((previous) => [
      ...previous,
      ...newPhotos.slice(0, remaining),
    ]);
  }

  function removeSelectedPhoto(index: number) {
    setSelectedPhotos((previous) =>
      previous.filter((_, photoIndex) => photoIndex !== index)
    );
  }

  async function makePrimary(photoId: string) {
    setSaving(true);

    try {
      const data = await apiRequest(
        `/profile/photos/${photoId}/primary`,
        'PATCH'
      );

      setPhotos(data.photos || []);
    } catch (error) {
      Alert.alert(
        'Could not update photo',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function deletePhoto(photoId: string) {
    Alert.alert(
      'Remove photo?',
      'This photo will be removed from your Kindred profile.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);

            try {
              const data = await apiRequest(
                `/profile/photos/${photoId}`,
                'DELETE'
              );

              setPhotos(data.photos || []);
            } catch (error) {
              Alert.alert(
                'Could not remove photo',
                error instanceof Error ? error.message : 'Please try again.'
              );
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  }

  async function finishOnboarding() {
    if (photos.length === 0) {
      Alert.alert('Add a photo', 'Your profile needs at least one photo.');
      setCurrentStep(4);
      return;
    }

    setSaving(true);

    try {
      await apiRequest('/profile/onboarding/complete', 'PATCH', {});
      await saveProgress(6);

      Alert.alert(
        'Welcome to Kindred! 💗',
        'Your profile is ready. Let’s find your kind of connection.',
        [
          {
            text: 'Discover',
            onPress: () => router.replace('/(tabs)' as any),
          },
        ]
      );
    } catch (error) {
      Alert.alert(
        'Profile incomplete',
        error instanceof Error
          ? error.message
          : 'Please check your details and try again.'
      );
    } finally {
      setSaving(false);
    }
  }

  function toggleIntention(value: string) {
    setDatingIntentions((previous) =>
      previous.includes(value)
        ? previous.filter((item) => item !== value)
        : previous.length >= 10
          ? previous
          : [...previous, value]
    );
  }

  function toggleCommunity(value: Community) {
    setCommunities((previous) =>
      previous.includes(value)
        ? previous.filter((item) => item !== value)
        : [...previous, value]
    );
  }

  function goBack() {
    if (currentStep === 0) {
      router.back();
      return;
    }

    setCurrentStep((previous) => previous - 1);
  }

  const steps = [
    'Basics',
    'Preferences',
    'About you',
    'Vibes',
    'Photos',
    'Finish',
  ];

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={COLORS.coral} />
        <Text style={styles.loadingText}>Getting your profile ready...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.topBar}>
          <Pressable onPress={goBack} style={styles.backButton}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>

          <Text style={styles.logo}>kindred.</Text>

          <Text style={styles.stepCount}>
            {currentStep + 1}/6
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${((currentStep + 1) / 6) * 100}%` },
            ]}
          />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.eyebrow}>LET'S GET TO KNOW YOU</Text>

          {currentStep === 0 && (
            <>
              <Text style={styles.heading}>First, the basics.</Text>
              <Text style={styles.subtitle}>
                A little about the person behind the profile.
              </Text>

              <Text style={styles.label}>What should we call you?</Text>
              <TextInput
                style={styles.input}
                placeholder="Your name"
                placeholderTextColor={COLORS.muted}
                value={name}
                onChangeText={setName}
                maxLength={60}
              />

              <Text style={styles.label}>When's your birthday?</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={COLORS.muted}
                value={dateOfBirth}
                onChangeText={setDateOfBirth}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />
              <Text style={styles.helper}>
                You must be at least 18 to join Kindred.
              </Text>

              <Text style={styles.label}>I identify as</Text>
              <View style={styles.chipContainer}>
                {GENDERS.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setGender(item)}
                    style={[
                      styles.chip,
                      gender === item && styles.chipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        gender === item && styles.chipTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}

          {currentStep === 1 && (
            <>
              <Text style={styles.heading}>What are you looking for?</Text>
              <Text style={styles.subtitle}>
                There's no right answer. Choose what feels right.
              </Text>

              <Text style={styles.label}>I'm interested in</Text>

              <View style={styles.optionList}>
                {DATING_INTENTIONS.map((item) => {
                  const selected = datingIntentions.includes(item);

                  return (
                    <Pressable
                      key={item}
                      onPress={() => toggleIntention(item)}
                      style={[
                        styles.option,
                        selected && styles.optionSelected,
                      ]}
                    >
                      <Text style={styles.optionText}>{item}</Text>
                      <Text style={styles.optionCheck}>
                        {selected ? '✓' : '+'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Preferred age range</Text>

              <View style={styles.ageRow}>
                <View style={styles.ageField}>
                  <Text style={styles.helper}>Minimum age</Text>
                  <TextInput
                    style={styles.input}
                    value={minAge}
                    onChangeText={setMinAge}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>

                <View style={styles.ageField}>
                  <Text style={styles.helper}>Maximum age</Text>
                  <TextInput
                    style={styles.input}
                    value={maxAge}
                    onChangeText={setMaxAge}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </View>
              </View>
            </>
          )}

          {currentStep === 2 && (
            <>
              <Text style={styles.heading}>Your kind of connection.</Text>
              <Text style={styles.subtitle}>
                Give people a glimpse of who you are.
              </Text>

              <Text style={styles.label}>A little about me</Text>
              <TextInput
                style={[styles.input, styles.bioInput]}
                placeholder="What makes you, you?"
                placeholderTextColor={COLORS.muted}
                value={bio}
                onChangeText={setBio}
                multiline
                textAlignVertical="top"
                maxLength={500}
              />
              <Text style={styles.characterCount}>{bio.length}/500</Text>

              <Text style={styles.label}>Things I enjoy</Text>
              <TextInput
                style={styles.input}
                placeholder="Music, travel, movies, cooking..."
                placeholderTextColor={COLORS.muted}
                value={interestsText}
                onChangeText={setInterestsText}
              />
              <Text style={styles.helper}>
                Separate interests with commas. Add up to 30.
              </Text>

              <Text style={styles.label}>Where are you based?</Text>
              <TextInput
                style={styles.input}
                placeholder="City"
                placeholderTextColor={COLORS.muted}
                value={city}
                onChangeText={setCity}
                maxLength={100}
              />
              <TextInput
                style={styles.input}
                placeholder="Country"
                placeholderTextColor={COLORS.muted}
                value={country}
                onChangeText={setCountry}
                maxLength={100}
              />
            </>
          )}

          {currentStep === 3 && (
            <>
              <Text style={styles.heading}>Find your people.</Text>
              <Text style={styles.subtitle}>
                Choose the communities and lifestyles that resonate with you.
              </Text>

              <View style={styles.communityList}>
                {COMMUNITIES.map((item) => {
                  const selected = communities.includes(item.id as Community);

                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => toggleCommunity(item.id as Community)}
                      style={[
                        styles.communityCard,
                        selected && styles.communitySelected,
                      ]}
                    >
                      <Text style={styles.communityEmoji}>{item.emoji}</Text>

                      <View style={styles.communityInfo}>
                        <Text style={styles.communityTitle}>{item.title}</Text>
                        <Text style={styles.communityDescription}>
                          {item.description}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.selectionCircle,
                          selected && styles.selectionCircleSelected,
                        ]}
                      >
                        {selected && <Text style={styles.selectionTick}>✓</Text>}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                style={styles.visibilityRow}
                onPress={() => setCommunityVisibility((value) => !value)}
              >
                <View style={styles.visibilityInfo}>
                  <Text style={styles.visibilityTitle}>
                    Show my communities on my profile
                  </Text>
                  <Text style={styles.helper}>
                    You can change this later.
                  </Text>
                </View>

                <View
                  style={[
                    styles.toggle,
                    communityVisibility && styles.toggleOn,
                  ]}
                >
                  <View
                    style={[
                      styles.toggleKnob,
                      communityVisibility && styles.toggleKnobOn,
                    ]}
                  />
                </View>
              </Pressable>
            </>
          )}

          {currentStep === 4 && (
            <>
              <Text style={styles.heading}>Show them your smile.</Text>
              <Text style={styles.subtitle}>
                Add at least one photo. You can upload up to six.
              </Text>

              <View style={styles.photoGrid}>
                {photos.map((photo) => (
                  <View key={photo._id} style={styles.photoTile}>
                    <Image
                      source={{ uri: photo.url }}
                      style={styles.photoImage}
                    />

                    {photo.isPrimary && (
                      <View style={styles.primaryBadge}>
                        <Text style={styles.primaryBadgeText}>PRIMARY</Text>
                      </View>
                    )}

                    <View style={styles.photoActions}>
                      {!photo.isPrimary && (
                        <Pressable
                          style={styles.photoAction}
                          onPress={() => makePrimary(photo._id)}
                        >
                          <Text style={styles.photoActionText}>Make primary</Text>
                        </Pressable>
                      )}

                      <Pressable
                        style={[styles.photoAction, styles.deleteAction]}
                        onPress={() => deletePhoto(photo._id)}
                      >
                        <Text style={styles.photoActionText}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}

                {selectedPhotos.map((photo, index) => (
                  <View key={`${photo.uri}-${index}`} style={styles.photoTile}>
                    <Image
                      source={{ uri: photo.uri }}
                      style={styles.photoImage}
                    />

                    <View style={styles.pendingBadge}>
                      <Text style={styles.primaryBadgeText}>NOT UPLOADED</Text>
                    </View>

                    <Pressable
                      style={[styles.photoAction, styles.deleteAction]}
                      onPress={() => removeSelectedPhoto(index)}
                    >
                      <Text style={styles.photoActionText}>Remove</Text>
                    </Pressable>
                  </View>
                ))}

                {photos.length + selectedPhotos.length < MAX_PHOTOS && (
                  <Pressable
                    style={styles.addPhotoTile}
                    onPress={choosePhotos}
                  >
                    <Text style={styles.addPhotoPlus}>+</Text>
                    <Text style={styles.addPhotoText}>Add photo</Text>
                  </Pressable>
                )}
              </View>

              <Text style={styles.helper}>
                Your photos are uploaded securely to your Kindred profile.
              </Text>
            </>
          )}

          {currentStep === 5 && (
            <>
              <Text style={styles.heading}>Looking good!</Text>
              <Text style={styles.subtitle}>
                Here's a quick check before you meet your people.
              </Text>

              <View style={styles.reviewCard}>
                <Text style={styles.reviewName}>{name || 'Your name'}</Text>
                <Text style={styles.reviewDetail}>
                  {gender || 'Gender not selected'}
                </Text>
                <Text style={styles.reviewDetail}>
                  {city && country ? `${city}, ${country}` : 'Location not added'}
                </Text>

                <View style={styles.reviewDivider} />

                <Text style={styles.reviewLabel}>ABOUT ME</Text>
                <Text style={styles.reviewBody}>
                  {bio || 'You have not added a bio yet.'}
                </Text>

                <Text style={styles.reviewLabel}>INTERESTS</Text>
                <Text style={styles.reviewBody}>
                  {interests.length ? interests.join(' · ') : 'No interests added'}
                </Text>

                <Text style={styles.reviewLabel}>COMMUNITIES</Text>
                <Text style={styles.reviewBody}>
                  {communities.length
                    ? communities.join(', ')
                    : 'No communities selected'}
                </Text>

                <Text style={styles.reviewLabel}>PHOTOS</Text>
                <Text style={styles.reviewBody}>
                  {photos.length} photo(s) uploaded
                </Text>
              </View>

              <Text style={styles.finishNote}>
                Your profile can always be updated later. Let's get started. 💗
              </Text>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={
              currentStep === 5 ? finishOnboarding : saveCurrentStep
            }
            disabled={saving}
            style={[
              styles.continueButton,
              saving && styles.buttonDisabled,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.continueText}>
                {currentStep === 5 ? 'Complete my profile' : 'Continue'}
              </Text>
            )}
          </Pressable>

          {currentStep !== 5 && (
            <Text style={styles.footerNote}>
              STEP {currentStep + 1} OF 6 · {steps[currentStep].toUpperCase()}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 14,
    color: COLORS.muted,
    fontSize: 14,
  },
  topBar: {
    height: 54,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: COLORS.text,
    fontSize: 30,
    lineHeight: 34,
    marginTop: -4,
  },
  logo: {
    color: COLORS.text,
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  stepCount: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  progressTrack: {
    height: 4,
    backgroundColor: COLORS.border,
    marginHorizontal: 22,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    backgroundColor: COLORS.coral,
    borderRadius: 4,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 30,
    paddingBottom: 30,
  },
  eyebrow: {
    color: COLORS.coral,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.7,
    marginBottom: 12,
  },
  heading: {
    color: COLORS.text,
    fontSize: 31,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -1,
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 15,
    lineHeight: 23,
    marginTop: 9,
    marginBottom: 27,
  },
  label: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 9,
  },
  input: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    minHeight: 54,
    paddingHorizontal: 16,
    color: COLORS.text,
    fontSize: 15,
    marginBottom: 10,
  },
  bioInput: {
    height: 130,
    paddingTop: 15,
  },
  helper: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 0,
    marginBottom: 8,
  },
  characterCount: {
    color: COLORS.muted,
    fontSize: 11,
    textAlign: 'right',
    marginTop: -5,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  chip: {
    paddingHorizontal: 17,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  chipSelected: {
    backgroundColor: COLORS.coralLight,
    borderColor: COLORS.coral,
  },
  chipText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: COLORS.coral,
  },
  optionList: {
    gap: 9,
  },
  option: {
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  optionSelected: {
    backgroundColor: COLORS.coralLight,
    borderColor: COLORS.coral,
  },
  optionText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  optionCheck: {
    color: COLORS.coral,
    fontSize: 20,
    fontWeight: '700',
  },
  ageRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  ageField: {
    flex: 1,
  },
  communityList: {
    gap: 12,
  },
  communityCard: {
    minHeight: 80,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 17,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
  },
  communitySelected: {
    borderColor: COLORS.coral,
    backgroundColor: COLORS.coralLight,
  },
  communityEmoji: {
    fontSize: 27,
    marginRight: 14,
  },
  communityInfo: {
    flex: 1,
  },
  communityTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  communityDescription: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 4,
  },
  selectionCircle: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectionCircleSelected: {
    backgroundColor: COLORS.coral,
    borderColor: COLORS.coral,
  },
  selectionTick: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },
  visibilityRow: {
    marginTop: 22,
    padding: 15,
    borderRadius: 15,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
  },
  visibilityInfo: {
    flex: 1,
    paddingRight: 10,
  },
  visibilityTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
  toggle: {
    width: 45,
    height: 26,
    borderRadius: 14,
    backgroundColor: COLORS.border,
    padding: 3,
    justifyContent: 'center',
  },
  toggleOn: {
    backgroundColor: COLORS.coral,
  },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.white,
  },
  toggleKnobOn: {
    alignSelf: 'flex-end',
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  photoTile: {
    width: '47%',
    aspectRatio: 0.78,
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: COLORS.border,
  },
  photoImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  },
  primaryBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: COLORS.green,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  pendingBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: COLORS.purple,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  primaryBadgeText: {
    color: COLORS.white,
    fontSize: 9,
    fontWeight: '800',
  },
  photoActions: {
    position: 'absolute',
    bottom: 7,
    left: 6,
    right: 6,
    gap: 5,
  },
  photoAction: {
    backgroundColor: 'rgba(48,37,34,0.82)',
    borderRadius: 8,
    paddingVertical: 7,
    alignItems: 'center',
  },
  deleteAction: {
    backgroundColor: 'rgba(190,65,65,0.9)',
  },
  photoActionText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '700',
  },
  addPhotoTile: {
    width: '47%',
    aspectRatio: 0.78,
    borderRadius: 15,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.coral,
    backgroundColor: COLORS.coralLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoPlus: {
    color: COLORS.coral,
    fontSize: 40,
    fontWeight: '300',
  },
  addPhotoText: {
    color: COLORS.coral,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  reviewCard: {
    backgroundColor: COLORS.white,
    borderRadius: 19,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  reviewName: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '800',
  },
  reviewDetail: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
  },
  reviewDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 17,
  },
  reviewLabel: {
    color: COLORS.coral,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginTop: 15,
    marginBottom: 6,
  },
  reviewBody: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 21,
  },
  finishNote: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 20,
  },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: COLORS.background,
  },
  continueButton: {
    height: 56,
    backgroundColor: COLORS.coral,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  continueText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  footerNote: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    textAlign: 'center',
    marginTop: 10,
  },
});