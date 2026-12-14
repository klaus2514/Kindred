import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { apiRequest } from '../../lib/api';

type MatchItem = {
  _id: string;
  matchedAt: string;
  unreadCount: number;
  lastMessage?: {
    content: string;
    senderId: string;
    createdAt: string;
    isRead: boolean;
  } | null;
  user: {
    _id: string;
    name: string;
    age: number | null;
    image?: string | null;
    photos?: {
      url: string;
      isPrimary: boolean;
      order: number;
    }[];
    bio?: string;
  };
};

const COLORS = {
  background: '#FAF5EF',
  white: '#FFFCF8',
  text: '#30252A',
  muted: '#8D7D78',
  coral: '#E65B70',
  border: '#EEE5DD',
};

export default function MatchesScreen() {
  const router = useRouter();

  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadMatches = useCallback(async (refresh = false) => {
    try {
      if (refresh) setRefreshing(true);
      else setLoading(true);

      setError('');

      const data = await apiRequest('/matches?page=1&limit=30');

      setMatches(Array.isArray(data.matches) ? data.matches : []);
    } catch (err: any) {
      setError(err.message || 'Unable to load your matches.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadMatches();
    }, [loadMatches])
  );

  const getPhoto = (item: MatchItem) =>
    item.user.photos?.find((photo) => photo.isPrimary)?.url ||
    item.user.photos?.[0]?.url ||
    item.user.image ||
    null;

  const openChat = (item: MatchItem) => {
    router.push({
      pathname: '/chat/[matchId]',
      params: {
        matchId: item._id,
        name: item.user.name,
        image: getPhoto(item) || '',
      },
    } as any);
  };

  const renderMatch = ({ item }: { item: MatchItem }) => {
    const photo = getPhoto(item);

    return (
      <Pressable
        style={styles.matchRow}
        onPress={() => openChat(item)}
      >
        {photo ? (
          <Image source={{ uri: photo }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarLetter}>
              {item.user.name?.charAt(0)?.toUpperCase() || '?'}
            </Text>
          </View>
        )}

        <View style={styles.matchInfo}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {item.user.name}
              {item.user.age ? `, ${item.user.age}` : ''}
            </Text>

            {item.unreadCount > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadText}>
                  {item.unreadCount > 9 ? '9+' : item.unreadCount}
                </Text>
              </View>
            )}
          </View>

          <Text style={styles.lastMessage} numberOfLines={1}>
            {item.lastMessage?.content || 'You matched! Say hello. 💗'}
          </Text>
        </View>

        <Text style={styles.arrow}>›</Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.logo}>
          Your <Text style={styles.logoAccent}>matches.</Text>
        </Text>
        <Text style={styles.subtitle}>
          A mutual connection is a lovely start.
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.coral} />
          <Text style={styles.loadingText}>Finding your matches...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.emptyIcon}>♡</Text>
          <Text style={styles.emptyTitle}>Couldn't load matches</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => loadMatches()}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={matches}
          keyExtractor={(item) => item._id}
          renderItem={renderMatch}
          contentContainerStyle={[
            styles.list,
            matches.length === 0 && styles.emptyList,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadMatches(true)}
              tintColor={COLORS.coral}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyIcon}>♡</Text>
              <Text style={styles.emptyTitle}>
                No matches just yet.
              </Text>
              <Text style={styles.emptyText}>
                When you and someone else like each other, your match
                will appear here.
              </Text>
              <Pressable
                style={styles.retryButton}
                onPress={() => router.push('/(tabs)' as any)}
              >
                <Text style={styles.retryText}>Discover people</Text>
              </Pressable>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    paddingHorizontal: 23,
    paddingTop: 18,
    paddingBottom: 22,
  },
  logo: {
    color: COLORS.text,
    fontSize: 29,
    fontWeight: '900',
    letterSpacing: -1.2,
  },
  logoAccent: {
    color: COLORS.coral,
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
  },
  list: {
    paddingHorizontal: 18,
    paddingBottom: 25,
  },
  matchRow: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    marginBottom: 11,
  },
  avatar: {
    width: 55,
    height: 55,
    borderRadius: 28,
    backgroundColor: '#EEE5DD',
  },
  avatarPlaceholder: {
    width: 55,
    height: 55,
    borderRadius: 28,
    backgroundColor: '#FCE8EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    color: COLORS.coral,
    fontSize: 22,
    fontWeight: '800',
  },
  matchInfo: {
    flex: 1,
    marginLeft: 13,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    flex: 1,
  },
  lastMessage: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 6,
  },
  unreadBadge: {
    minWidth: 21,
    height: 21,
    borderRadius: 11,
    paddingHorizontal: 5,
    backgroundColor: COLORS.coral,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  unreadText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  arrow: {
    color: '#B6A7A0',
    fontSize: 27,
    marginLeft: 8,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  loadingText: {
    color: COLORS.muted,
    marginTop: 12,
    fontSize: 13,
  },
  emptyList: {
    flexGrow: 1,
  },
  emptyIcon: {
    fontSize: 65,
    color: COLORS.coral,
    marginBottom: 15,
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 10,
  },
  retryButton: {
    backgroundColor: COLORS.coral,
    paddingHorizontal: 23,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 20,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
});