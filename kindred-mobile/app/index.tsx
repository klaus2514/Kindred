
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

const BOY_IMAGE =
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=700&auto=format&fit=crop&q=85';

const GIRL_IMAGE =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=700&auto=format&fit=crop&q=85';

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.logo}>
            kindred<Text style={styles.dot}>.</Text>
          </Text>
          <Text style={styles.brandCaption}>
            CONNECTION, YOUR WAY.
          </Text>
        </View>

        {/* Couple portraits */}
        <View style={styles.illustration}>
          <View style={styles.portraitCard}>
            <Image
              source={{ uri: BOY_IMAGE }}
              style={styles.portrait}
              resizeMode="cover"
            />
            <View style={styles.imageLabel}>
              <Text style={styles.imageLabelText}>HIM</Text>
            </View>
          </View>

          <View style={[styles.portraitCard, styles.girlCard]}>
            <Image
              source={{ uri: GIRL_IMAGE }}
              style={styles.portrait}
              resizeMode="cover"
            />
            <View style={styles.imageLabel}>
              <Text style={styles.imageLabelText}>HER</Text>
            </View>
          </View>

          <View style={styles.heartBadge}>
            <Text style={styles.heartText}>♥</Text>
          </View>
        </View>

        {/* Main heading */}
        <View style={styles.content}>
          <Text style={styles.eyebrow}>
            A LITTLE LESS SWIPING. A LITTLE MORE FEELING.
          </Text>

          <Text style={styles.heading}>
            Find your kind of{' '}
            <Text style={styles.headingAccent}>
              connection.
            </Text>
          </Text>

          <Text style={styles.description}>
            Meet people who get you. Discover shared interests,
            meaningful conversations and connections that
            feel like you.
          </Text>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
            onPress={() => router.push('/signup' as any)}
          >
            <Text style={styles.primaryButtonText}>
              Get started
            </Text>
            <Text style={styles.buttonArrow}>→</Text>
          </Pressable>

          <Pressable
            style={styles.loginButton}
            onPress={() => router.push('/login' as any)}
          >
            <Text style={styles.loginText}>
              Already have an account?{' '}
              <Text style={styles.loginAccent}>Log in</Text>
            </Text>
          </Pressable>
        </View>

        <Text style={styles.footer}>
          MADE FOR REAL CONNECTIONS ♥
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF5EF',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 27,
    paddingBottom: 20,
  },
  header: {
    paddingTop: 10,
    alignItems: 'center',
  },
  logo: {
    fontSize: 43,
    fontWeight: '900',
    letterSpacing: -2.8,
    color: '#30252A',
  },
  dot: {
    color: '#E65B70',
  },
  brandCaption: {
    color: '#A18D85',
    fontSize: 9,
    letterSpacing: 3,
    fontWeight: '700',
    marginTop: 2,
  },
  illustration: {
    height: 270,
    marginTop: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  portraitCard: {
    width: '48%',
    height: 230,
    borderRadius: 85,
    overflow: 'hidden',
    backgroundColor: '#E8D9D0',
    borderWidth: 4,
    borderColor: '#FFFCF8',
    transform: [{ rotate: '-7deg' }],
    elevation: 5,
  },
  girlCard: {
    transform: [{ rotate: '7deg' }],
    marginLeft: -13,
  },
  portrait: {
    width: '100%',
    height: '100%',
  },
  imageLabel: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(48,37,42,0.65)',
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 20,
  },
  imageLabelText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 2,
  },
  heartBadge: {
    position: 'absolute',
    top: 112,
    left: '45%',
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#E65B70',
    borderWidth: 3,
    borderColor: '#FAF5EF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  heartText: {
    color: '#FFFFFF',
    fontSize: 20,
  },
  content: {
    alignItems: 'center',
    marginTop: 10,
  },
  eyebrow: {
    color: '#B17C78',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.3,
    textAlign: 'center',
  },
  heading: {
    color: '#30252A',
    fontSize: 35,
    lineHeight: 42,
    fontWeight: '900',
    letterSpacing: -1.5,
    textAlign: 'center',
    marginTop: 14,
  },
  headingAccent: {
    color: '#E65B70',
  },
  description: {
    color: '#8D7D78',
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 5,
  },
  actions: {
    marginTop: 24,
    gap: 12,
  },
  primaryButton: {
    height: 57,
    backgroundColor: '#E65B70',
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    elevation: 3,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  buttonArrow: {
    position: 'absolute',
    right: 21,
    color: '#FFFFFF',
    fontSize: 23,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
  loginButton: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  loginText: {
    fontSize: 13,
    color: '#8D7D78',
  },
  loginAccent: {
    color: '#E65B70',
    fontWeight: '800',
  },
  footer: {
    textAlign: 'center',
    color: '#B5A39B',
    fontSize: 9,
    letterSpacing: 2,
    fontWeight: '700',
    marginTop: 13,
  },
});
