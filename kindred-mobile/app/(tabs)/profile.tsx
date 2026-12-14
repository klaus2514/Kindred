
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';

const API_URL = 'https://kindred-jj2k.onrender.com';

interface ProfilePhoto {
  id?: string;
  url: string;
  isPrimary?: boolean;
  order?: number;
}

interface Profile {
  _id?: string;
  id?: string;
  name?: string;
  image?: string;
  dateOfBirth?: string;
  gender?: string;
  bio?: string;
  location?: {
    city?: string;
    country?: string;
  };
  photos?: ProfilePhoto[];
  communities?: string[];
  datingIntentions?: string[];
  interests?: string[];
  isVerified?: boolean;
  onboardingCompleted?: boolean;
}

function calculateAge(dateOfBirth?: string) {
  if (!dateOfBirth) return null;

  const dob = new Date(dateOfBirth);

  if (Number.isNaN(dob.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();

  if (
    today.getMonth() < dob.getMonth() ||
    (today.getMonth() === dob.getMonth() &&
      today.getDate() < dob.getDate())
  ) {
    age--;
  }

  return age;
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Chips({ items }: { items?: string[] }) {
  if (!items || items.length === 0) {
    return <Text style={styles.emptyText}>Nothing added yet.</Text>;
  }

  return (
    <View style={styles.chips}>
      {items.map((item, index) => (
        <View key={`${item}-${index}`} style={styles.chip}>
          <Text style={styles.chipText}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

export default function ProfileScreen() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState('');
  const [accountIssue, setAccountIssue] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      setError('');
      setAccountIssue(false);

      const token = await SecureStore.getItemAsync('kindred_token');

      if (!token) {
        router.replace('/login' as any);
        return;
      }

      const response = await fetch(`${API_URL}/api/profile/me`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      const data = await response.json();

      if (response.status === 401) {
        await SecureStore.deleteItemAsync('kindred_token');
        router.replace('/login' as any);
        return;
      }

      if (
        response.status === 403 &&
        data.message === 'User account is inactive'
      ) {
        setAccountIssue(true);
        setError(data.message);
        return;
      }

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to load your profile.'
        );
      }

      if (!data.profile) {
        throw new Error('Your profile information was not found.');
      }

      setProfile(data.profile);
    } catch (err) {
      console.error('[Kindred Profile] Error:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while loading your profile.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadProfile();
  };

  const handleLogout = () => {
    Alert.alert(
      'Log out of Kindred?',
      'Are you sure you want to log out of your account?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: async () => {
            if (loggingOut) return;

            setLoggingOut(true);

            try {
              await SecureStore.deleteItemAsync('kindred_token');
              setProfile(null);
              router.replace('/login' as any);
            } catch (err) {
              console.error('[Kindred Logout] Error:', err);

              Alert.alert(
                'Logout failed',
                'Unable to clear your session. Please try again.'
              );

              setLoggingOut(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color="#E65B70" />
        <Text style={styles.loadingText}>Loading your profile...</Text>
      </SafeAreaView>
    );
  }

  // Dedicated screen for the backend's inactive-account response.
  if (accountIssue && !profile) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.accountIssueIcon}>♡</Text>

        <Text style={styles.errorTitle}>
          We couldn't verify your account
        </Text>

        <Text style={styles.errorText}>
          Kindred couldn't verify the account linked to this session.
          Your account may be inactive, or your current session may
          be linked to an unavailable account.
        </Text>

        <Text style={styles.accountHelpText}>
          Please log out and sign in again. If the problem continues,
          contact Kindred support.
        </Text>

        <Pressable
          style={[
            styles.retryButton,
            loggingOut && styles.disabledButton,
          ]}
          onPress={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.retryButtonText}>
              Log out and sign in again
            </Text>
          )}
        </Pressable>

        <Text style={styles.footer}>
          kindred. · Find your kind of connection.
        </Text>
      </SafeAreaView>
    );
  }

  if (error && !profile) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.errorIcon}>♡</Text>

        <Text style={styles.errorTitle}>
          Couldn't load your profile
        </Text>

        <Text style={styles.errorText}>{error}</Text>

        <Pressable
          style={styles.retryButton}
          onPress={() => {
            setLoading(true);
            loadProfile();
          }}
        >
          <Text style={styles.retryButtonText}>Try again</Text>
        </Pressable>

        <Pressable
          style={styles.errorLogout}
          onPress={handleLogout}
        >
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const age = calculateAge(profile?.dateOfBirth);

  const photos = [...(profile?.photos || [])].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0)
  );

  const primaryPhoto =
    photos.find((photo) => photo.isPrimary)?.url ||
    photos[0]?.url ||
    profile?.image;

  const location = [
    profile?.location?.city,
    profile?.location?.country,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#E65B70"
            colors={['#E65B70']}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>
              kindred<Text style={styles.dot}>.</Text>
            </Text>
            <Text style={styles.headerSubtitle}>
              Your space, your story.
            </Text>
          </View>

          <Pressable
            style={styles.logoutButton}
            onPress={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? (
              <ActivityIndicator color="#D95363" size="small" />
            ) : (
              <>
                <Text style={styles.logoutIcon}>↗</Text>
                <Text style={styles.logoutButtonText}>Log out</Text>
              </>
            )}
          </Pressable>
        </View>

        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            {primaryPhoto ? (
              <Image
                source={{ uri: primaryPhoto }}
                style={styles.avatar}
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarPlaceholderText}>
                  {profile?.name?.charAt(0)?.toUpperCase() || '?'}
                </Text>
              </View>
            )}
          </View>

          <View style={styles.nameRow}>
            <Text style={styles.name}>
              {profile?.name || 'Your name'}
            </Text>

            {profile?.isVerified && (
              <Text style={styles.verified}>✓</Text>
            )}
          </View>

          <Text style={styles.profileMeta}>
            {[age !== null ? `${age} years old` : null, profile?.gender]
              .filter(Boolean)
              .join(' · ') || 'Complete your personal details'}
          </Text>

          {location ? (
            <Text style={styles.location}>⌖ {location}</Text>
          ) : null}

          {profile?.bio ? (
            <Text style={styles.bio}>{profile.bio}</Text>
          ) : (
            <Text style={styles.emptyText}>
              Add a little about yourself.
            </Text>
          )}
        </View>

        <Section title={`Your photos (${photos.length})`}>
          {photos.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photoList}
            >
              {photos.map((photo, index) => (
                <View
                  key={photo.id || `${photo.url}-${index}`}
                  style={styles.photoWrapper}
                >
                  <Image
                    source={{ uri: photo.url }}
                    style={styles.photo}
                  />

                  {photo.isPrimary && (
                    <View style={styles.primaryBadge}>
                      <Text style={styles.primaryBadgeText}>
                        Main
                      </Text>
                    </View>
                  )}
                </View>
              ))}
            </ScrollView>
          ) : (
            <Text style={styles.emptyText}>
              You haven't uploaded any photos yet.
            </Text>
          )}
        </Section>

        <Section title="Lifestyle communities">
          <Chips items={profile?.communities} />
        </Section>

        <Section title="Dating intentions">
          <Chips items={profile?.datingIntentions} />
        </Section>

        <Section title="Interests">
          <Chips items={profile?.interests} />
        </Section>

        <View style={styles.accountCard}>
          <Text style={styles.accountTitle}>
            Your Kindred account
          </Text>

          <Text style={styles.accountDescription}>
            Your profile is your introduction. Keep it authentic and
            let people discover your kind of connection.
          </Text>

          <Text style={styles.accountStatus}>
            {profile?.onboardingCompleted
              ? '✓  Onboarding completed'
              : '•  Profile setup in progress'}
          </Text>
        </View>

        <Pressable
          style={styles.bottomLogout}
          onPress={handleLogout}
          disabled={loggingOut}
        >
          <Text style={styles.bottomLogoutText}>
            Log out of Kindred
          </Text>
        </Pressable>

        <Text style={styles.footer}>
          kindred. · Find your kind of connection.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF5EF',
  },
  centered: {
    flex: 1,
    backgroundColor: '#FAF5EF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 35,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 26,
  },
  logo: {
    color: '#30252A',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  dot: {
    color: '#E65B70',
  },
  headerSubtitle: {
    color: '#95847E',
    fontSize: 12,
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 13,
    backgroundColor: '#FCE9E8',
  },
  logoutIcon: {
    color: '#D95363',
    fontSize: 17,
    fontWeight: '800',
  },
  logoutButtonText: {
    color: '#D95363',
    fontSize: 12,
    fontWeight: '800',
  },
  profileCard: {
    backgroundColor: '#FFFDFC',
    borderRadius: 23,
    padding: 21,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F0E6DE',
    marginBottom: 25,
  },
  avatarContainer: {
    marginBottom: 14,
  },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#F1E6DE',
  },
  avatarPlaceholder: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#F9E3E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPlaceholderText: {
    color: '#D95E6B',
    fontSize: 43,
    fontWeight: '800',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  name: {
    color: '#30252A',
    fontSize: 23,
    fontWeight: '800',
  },
  verified: {
    color: '#FFFFFF',
    backgroundColor: '#4D9BD5',
    overflow: 'hidden',
    borderRadius: 10,
    width: 19,
    height: 19,
    textAlign: 'center',
    lineHeight: 19,
    fontSize: 13,
    fontWeight: '800',
  },
  profileMeta: {
    color: '#8E7E78',
    fontSize: 13,
    marginTop: 7,
  },
  location: {
    color: '#8E7E78',
    fontSize: 12,
    marginTop: 9,
  },
  bio: {
    color: '#544640',
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 16,
  },
  section: {
    marginBottom: 25,
  },
  sectionTitle: {
    color: '#30252A',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 13,
  },
  photoList: {
    gap: 12,
    paddingRight: 5,
  },
  photoWrapper: {
    position: 'relative',
  },
  photo: {
    width: 118,
    height: 145,
    borderRadius: 16,
    backgroundColor: '#F0E6DE',
  },
  primaryBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: '#E65B70',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 9,
  },
  primaryBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  chip: {
    backgroundColor: '#FCE9E8',
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipText: {
    color: '#B94F60',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  emptyText: {
    color: '#A3948D',
    fontSize: 13,
    lineHeight: 20,
  },
  accountCard: {
    backgroundColor: '#FFFDFC',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#F0E6DE',
    marginBottom: 22,
  },
  accountTitle: {
    color: '#30252A',
    fontSize: 15,
    fontWeight: '800',
  },
  accountDescription: {
    color: '#8E7E78',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },
  accountStatus: {
    color: '#D65F68',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 13,
  },
  bottomLogout: {
    backgroundColor: '#FCE9E8',
    borderRadius: 15,
    paddingVertical: 15,
    alignItems: 'center',
  },
  bottomLogoutText: {
    color: '#D95363',
    fontSize: 13,
    fontWeight: '800',
  },
  footer: {
    color: '#B2A39B',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 22,
  },
  loadingText: {
    color: '#8E7E78',
    fontSize: 13,
    marginTop: 13,
  },
  errorIcon: {
    color: '#E65B70',
    fontSize: 65,
  },
  accountIssueIcon: {
    color: '#E65B70',
    fontSize: 70,
    marginBottom: 8,
  },
  errorTitle: {
    color: '#30252A',
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 12,
  },
  errorText: {
    color: '#8E7E78',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 10,
  },
  accountHelpText: {
    color: '#A3948D',
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 13,
  },
  retryButton: {
    backgroundColor: '#E65B70',
    borderRadius: 14,
    paddingHorizontal: 25,
    paddingVertical: 15,
    marginTop: 25,
    minWidth: 220,
    alignItems: 'center',
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  disabledButton: {
    opacity: 0.6,
  },
  errorLogout: {
    padding: 15,
    marginTop: 5,
  },
  logoutText: {
    color: '#D95363',
    fontSize: 13,
    fontWeight: '700',
  },
});
