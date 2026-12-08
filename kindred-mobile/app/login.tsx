
import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';

const API_URL = 'https://kindred-jj2k.onrender.com';

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    console.log('[Kindred Login] Button pressed');

    if (loading) {
      console.log('[Kindred Login] Already processing login');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(cleanEmail)) {
      console.log('[Kindred Login] Invalid email');
      Alert.alert('Invalid email', 'Please enter a valid email address.');
      return;
    }

    if (!password) {
      console.log('[Kindred Login] Password is empty');
      Alert.alert('Password required', 'Please enter your password.');
      return;
    }

    setLoading(true);

    try {
      console.log('[Kindred Login] Sending request to Render');

      const response = await fetch(
        `${API_URL}/api/auth/login?platform=mobile`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Platform': 'mobile',
          },
          body: JSON.stringify({
            email: cleanEmail,
            password,
          }),
        }
      );

      console.log('[Kindred Login] HTTP status:', response.status);

      const data = await response.json();

      console.log(
        '[Kindred Login] Response keys:',
        Object.keys(data)
      );

      console.log(
        '[Kindred Login] Server message:',
        data.message
      );

      console.log(
        '[Kindred Login] Token received:',
        Boolean(data.token)
      );

      if (!response.ok) {
        Alert.alert(
          'Login unsuccessful',
          data.message || 'Incorrect email or password. Please try again.'
        );
        return;
      }

      if (!data.token || typeof data.token !== 'string') {
        console.log('[Kindred Login] Server did not return a valid token');

        Alert.alert(
          'Authentication error',
          'The server did not return a login token. Please try again later.'
        );
        return;
      }

      await SecureStore.setItemAsync('kindred_token', data.token);

      console.log('[Kindred Login] Token saved successfully');

      const onboardingCompleted =
        data.onboardingCompleted === true ||
        data.user?.onboardingCompleted === true;

      Alert.alert(
        'Welcome back!',
        'You have successfully logged in.',
        [
          {
            text: 'Continue',
            onPress: () => {
              if (onboardingCompleted) {
                router.replace('/(tabs)' as any);
              } else {
                router.replace('/onboarding' as any);
              }
            },
          },
        ]
      );
    } catch (error) {
      console.error('[Kindred Login] Error:', error);

      Alert.alert(
        'Connection problem',
        'We could not connect to Kindred. Please check your internet connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            onPress={() => router.back()}
            style={styles.backButton}
            disabled={loading}
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>

          <Text style={styles.logo}>kindred.</Text>
          <Text style={styles.eyebrow}>WELCOME BACK</Text>

          <Text style={styles.title}>
            Good to see{'\n'}you again.
          </Text>

          <Text style={styles.subtitle}>
            Your kind of connection is just a few steps away.
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>Email address</Text>

            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor="#A69B94"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              editable={!loading}
              returnKeyType="next"
            />

            <View style={styles.passwordHeading}>
              <Text style={styles.label}>Password</Text>

              <Pressable
                onPress={() => setShowPassword(!showPassword)}
                disabled={loading}
              >
                <Text style={styles.showPassword}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>

            <TextInput
              style={styles.input}
              placeholder="Enter your password"
              placeholderTextColor="#A69B94"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              editable={!loading}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            <Pressable
              style={styles.forgotButton}
              disabled={loading}
              onPress={() =>
                Alert.alert(
                  'Forgot password?',
                  'Password recovery will be connected after we implement the account recovery flow.'
                )
              }
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </Pressable>

            <Pressable
              style={[
                styles.primaryButton,
                loading && styles.disabledButton,
              ]}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.primaryButtonText}>Log in</Text>
                  <Text style={styles.buttonArrow}>→</Text>
                </>
              )}
            </Pressable>

            <View style={styles.separator}>
              <View style={styles.line} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.line} />
            </View>

            <Pressable
              style={styles.googleButton}
              disabled={loading}
              onPress={() =>
                Alert.alert(
                  'Google Sign-In',
                  'Google OAuth integration for the mobile app is coming next.'
                )
              }
            >
              <Text style={styles.googleG}>G</Text>
              <Text style={styles.googleText}>
                Continue with Google
              </Text>
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>New to Kindred? </Text>

            <Pressable
              onPress={() => router.push('/signup' as any)}
              disabled={loading}
            >
              <Text style={styles.footerLink}>Create an account</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF5EF',
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: 27,
    paddingTop: 12,
    paddingBottom: 30,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F0E8DF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  backText: {
    fontSize: 34,
    color: '#332A29',
    lineHeight: 38,
    marginTop: -4,
  },
  logo: {
    color: '#E65D68',
    fontSize: 29,
    fontWeight: '800',
    letterSpacing: -1.5,
    marginBottom: 35,
  },
  eyebrow: {
    color: '#D96B70',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2.5,
    marginBottom: 12,
  },
  title: {
    color: '#302725',
    fontSize: 39,
    lineHeight: 44,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  subtitle: {
    color: '#887B73',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 12,
    marginBottom: 30,
  },
  form: {
    width: '100%',
  },
  label: {
    color: '#493D38',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 9,
  },
  input: {
    height: 56,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E9DED4',
    backgroundColor: '#FFFDFC',
    paddingHorizontal: 17,
    fontSize: 14,
    color: '#302725',
    marginBottom: 21,
  },
  passwordHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  showPassword: {
    color: '#D65F68',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 9,
  },
  forgotButton: {
    alignSelf: 'flex-end',
    marginTop: -9,
    marginBottom: 25,
  },
  forgotText: {
    color: '#D65F68',
    fontSize: 12,
    fontWeight: '700',
  },
  primaryButton: {
    height: 57,
    borderRadius: 17,
    backgroundColor: '#E76870',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    shadowColor: '#D65F68',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  disabledButton: {
    opacity: 0.65,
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
    fontSize: 21,
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    marginVertical: 24,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: '#E9DED4',
  },
  orText: {
    color: '#A99B91',
    fontSize: 10,
    fontWeight: '700',
  },
  googleButton: {
    height: 55,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E7DCD2',
    backgroundColor: '#FFFDFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  googleG: {
    color: '#4285F4',
    fontSize: 19,
    fontWeight: '800',
  },
  googleText: {
    color: '#403631',
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 32,
  },
  footerText: {
    color: '#887B73',
    fontSize: 12,
  },
  footerLink: {
    color: '#D65F68',
    fontSize: 12,
    fontWeight: '800',
  },
});
