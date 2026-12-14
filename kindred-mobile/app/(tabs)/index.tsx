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
import { apiRequest } from '../../lib/api';

type Profile = {
  _id: string;
  name: string;
  age: number;
  image?: string | null;
  gender?: string;
  bio?: string;
  location?: {
    city?: string;
    country?: string;
  };
  photos?: {
    id: string;
    url: string;
    isPrimary: boolean;
    order: number;
  }[];
  communities?: string[];
  datingIntentions?: string[];
  interests?: string[];
  isVerified?: boolean;
};

const COLORS = {
  background: '#FAF5EF',
  card: '#FFFCF8',
  text: '#30252A',
  muted: '#8D7D78',
  coral: '#E65B70',
  coralLight: '#FCE8EA',
  border: '#EEE5DD',
  white: '#FFFFFF',
  green: '#398B68',
};

export default function DiscoverScreen() {
  const router = useRouter();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [swiping, setSwiping] = useState(false);
  const [error, setError] = useState('');

  const loadProfiles = useCallback(async (refresh = false) => {
    try {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError('');

      const data = await apiRequest('/discovery?page=1&limit=20');

      setProfiles(
        Array.isArray(data.profiles) ? data.profiles : []
      );
    } catch (err: any) {
      setError(err.message || 'Unable to load profiles.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const currentProfile = profiles[0];

  const handleSwipe = async (action: 'like' | 'pass') => {
    if (!currentProfile || swiping) return;

    setSwiping(true);

    try {
      const data = await apiRequest(
        `/swipes/${currentProfile._id}`,
        {
          method: 'POST',
          body: JSON.stringify({ action }),
        }
      );

      // Remove the profile only after the backend accepts the swipe.
      setProfiles((current) =>
        current.filter((profile) => profile._id !== currentProfile._id)
      );

      if (data.matched === true) {
        Alert.alert(
          "It's a match! 💗",
          `You and ${currentProfile.name} liked each other.`,
          [
            {
              text: 'Keep discovering',
              style: 'cancel',
            },
            {
              text: 'Send a message',
              onPress: () => {
                router.push('/(tabs)/two' as any);
              },
            },
          ]
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Could not complete action',
        err.message || 'Please try again.'
      );
    } finally {
      setSwiping(false);
    }
  };

  const primaryPhoto =
    currentProfile?.photos?.find((photo) => photo.isPrimary)?.url ||
    currentProfile?.photos?.[0]?.url ||
    currentProfile?.image ||
    null;

  const location = [
    currentProfile?.location?.city,
    currentProfile?.location?.country,
  ]
    .filter(Boolean)
    .join(', ');

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.logo}>kindred.</Text>
        <ActivityIndicator
          size="large"
          color={COLORS.coral}
          style={{ marginTop: 25 }}
        />
        <Text style={styles.loadingText}>
          Finding your kind of people...
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>
            kindred<Text style={styles.dot}>.</Text>
          </Text>
          <Text style={styles.subtitle}>
            Find your kind of connection.
          </Text>
        </View>

        <Pressable
          style={styles.refreshButton}
          onPress={() => loadProfiles(true)}
          disabled={refreshing || swiping}
        >
          <Text style={styles.refreshIcon}>↻</Text>
        </Pressable>
      </View>

      {error ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>♡</Text>
          <Text style={styles.emptyTitle}>
            Couldn't load Discover
          </Text>
          <Text style={styles.emptyDescription}>{error}</Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => loadProfiles()}
          >
            <Text style={styles.primaryButtonText}>Try again</Text>
          </Pressable>
        </View>
      ) : !currentProfile ? (
        <ScrollView
          contentContainerStyle={styles.emptyContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadProfiles(true)}
              tintColor={COLORS.coral}
            />
          }
        >
          <Text style={styles.emptyIcon}>♡</Text>
          <Text style={styles.emptyTitle}>
            That's everyone for now.
          </Text>
          <Text style={styles.emptyDescription}>
            You've seen all the profiles currently available.
            Come back later to meet more people.
          </Text>
          <Pressable
            style={styles.primaryButton}
            onPress={() => loadProfiles(true)}
          >
            <Text style={styles.primaryButtonText}>
              Refresh profiles
            </Text>
          </Pressable>
        </ScrollView>
      ) : (
        <>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadProfiles(true)}
                tintColor={COLORS.coral}
              />
            }
          >
            <View style={styles.card}>
              {primaryPhoto ? (
                <Image
                  source={{ uri: primaryPhoto }}
                  style={styles.profileImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Text style={styles.placeholderIcon}>♡</Text>
                  <Text style={styles.placeholderText}>
                    No profile photo
                  </Text>
                </View>
              )}

              <View style={styles.imageOverlay} />

              <View style={styles.photoTop}>
                <View style={styles.photoCount}>
                  <Text style={styles.photoCountText}>
                    {currentProfile.photos?.length || 1} photo
                    {(currentProfile.photos?.length || 1) !== 1
                      ? 's'
                      : ''}
                  </Text>
                </View>

                {currentProfile.isVerified && (
                  <View style={styles.verifiedBadge}>
                    <Text style={styles.verifiedText}>
                      ✓ Verified
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.nameOverlay}>
                <Text style={styles.profileName}>
                  {currentProfile.name}, {currentProfile.age}
                </Text>

                {location ? (
                  <Text style={styles.location}>
                    📍 {location}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.detailsCard}>
              <Text style={styles.sectionTitle}>About</Text>
              <Text style={styles.bio}>
                {currentProfile.bio?.trim() ||
                  'This person has not added a bio yet.'}
              </Text>

              {!!currentProfile.datingIntentions?.length && (
                <>
                  <Text style={styles.sectionTitle}>
                    Looking for
                  </Text>
                  <View style={styles.chipList}>
                    {currentProfile.datingIntentions.map((item) => (
                      <View key={item} style={styles.intentionChip}>
                        <Text style={styles.intentionText}>{item}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}

              {!!currentProfile.interests?.length && (
                <>
                  <Text style={styles.sectionTitle}>Interests</Text>
                  <View style={styles.chipList}>
                    {currentProfile.interests.map((item) => (
                      <View key={item} style={styles.chip}>
                        <Text style={styles.chipText}>{item}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}

              {!!currentProfile.communities?.length && (
                <>
                  <Text style={styles.sectionTitle}>Communities</Text>
                  <View style={styles.chipList}>
                    {currentProfile.communities.map((item) => (
                      <View key={item} style={styles.communityChip}>
                        <Text style={styles.communityText}>
                          {item}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable
              style={[styles.actionButton, styles.passButton]}
              onPress={() => handleSwipe('pass')}
              disabled={swiping}
            >
              <Text style={styles.passIcon}>×</Text>
              <Text style={styles.actionLabel}>Pass</Text>
            </Pressable>

            <Pressable
              style={[styles.actionButton, styles.likeButton]}
              onPress={() => handleSwipe('like')}
              disabled={swiping}
            >
              {swiping ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Text style={styles.likeIcon}>♥</Text>
                  <Text style={styles.likeLabel}>Like</Text>
                </>
              )}
            </Pressable>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  centered: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    color: COLORS.text,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: -2,
  },
  dot: {
    color: COLORS.coral,
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 1,
  },
  refreshButton: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  refreshIcon: {
    color: COLORS.coral,
    fontSize: 27,
  },
  loadingText: {
    color: COLORS.muted,
    marginTop: 12,
    fontSize: 13,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 17,
    paddingBottom: 15,
  },
  card: {
    height: 420,
    borderRadius: 25,
    overflow: 'hidden',
    backgroundColor: '#E9DDD4',
    position: 'relative',
  },
  profileImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0E5DF',
  },
  placeholderIcon: {
    fontSize: 70,
    color: COLORS.coral,
  },
  placeholderText: {
    color: COLORS.muted,
    marginTop: 8,
  },
  imageOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  photoTop: {
    position: 'absolute',
    top: 15,
    left: 15,
    right: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  photoCount: {
    backgroundColor: 'rgba(35,25,25,0.55)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  photoCountText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: '700',
  },
  verifiedBadge: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
  },
  verifiedText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: '800',
  },
  nameOverlay: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 22,
  },
  profileName: {
    color: COLORS.white,
    fontSize: 29,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowRadius: 8,
  },
  location: {
    color: COLORS.white,
    fontSize: 13,
    marginTop: 5,
    fontWeight: '600',
  },
  detailsCard: {
    backgroundColor: COLORS.card,
    borderRadius: 22,
    padding: 19,
    marginTop: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 13,
    marginBottom: 9,
  },
  bio: {
    color: '#625651',
    fontSize: 14,
    lineHeight: 22,
  },
  chipList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#F3EEE8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  chipText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  intentionChip: {
    backgroundColor: COLORS.coralLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  intentionText: {
    color: COLORS.coral,
    fontSize: 12,
    fontWeight: '700',
  },
  communityChip: {
    backgroundColor: '#E8F2EC',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  communityText: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 22,
    paddingHorizontal: 25,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: COLORS.background,
  },
  actionButton: {
    flex: 1,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 9,
  },
  passButton: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  likeButton: {
    backgroundColor: COLORS.coral,
  },
  passIcon: {
    color: COLORS.muted,
    fontSize: 27,
    fontWeight: '400',
  },
  likeIcon: {
    color: COLORS.white,
    fontSize: 20,
  },
  actionLabel: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },
  likeLabel: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
  emptyContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 35,
  },
  emptyIcon: {
    color: COLORS.coral,
    fontSize: 75,
    marginBottom: 15,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 23,
    fontWeight: '900',
    textAlign: 'center',
  },
  emptyDescription: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 12,
  },
  primaryButton: {
    backgroundColor: COLORS.coral,
    paddingHorizontal: 25,
    paddingVertical: 15,
    borderRadius: 15,
    marginTop: 22,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
});