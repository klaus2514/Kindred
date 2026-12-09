
import { useState } from 'react';
import { API_BASE_URL } from '../config/api';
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
import {
  GoogleSignin,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

const GOOGLE_WEB_CLIENT_ID =
  '481176601421-580rh8r4rfeqn00t71g1buvrg7uft9et.apps.googleusercontent.com';

GoogleSignin.configure({
  webClientId: GOOGLE_WEB_CLIENT_ID,
});

export default function SignupScreen() {
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSignup = async () => {
    if (loading) return;

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 60) {
      Alert.alert(
        'Invalid name',
        'Your name must contain between 2 and 60 characters.'
      );
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(cleanEmail)) {
      Alert.alert(
        'Invalid email',
        'Please enter a valid email address.'
      );
      return;
    }

    const passwordBytes = encodeURIComponent(password).replace(
      /%[A-F\d]{2}/gi,
      'U'
    ).length;

    if (password.length < 8 || passwordBytes > 72) {
      Alert.alert(
        'Invalid password',
        'Your password must contain at least 8 characters and no more than 72 bytes.'
      );
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Platform': 'mobile',
        },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          password,
        }),
      });

      const data = await response.json();

      console.log('SIGNUP STATUS:', response.status);
      console.log('SIGNUP RESPONSE:', JSON.stringify(data, null, 2));

      if (!response.ok) {
        Alert.alert(
          'Unable to create account',
          data.message || 'Something went wrong. Please try again.'
        );
        return;
      }

      if (!data.token) {
        Alert.alert(
          'Authentication error',
          'Your account was created, but the server did not return a login token. Please contact support.'
        );
        return;
      }

      await SecureStore.setItemAsync('kindred_token', data.token);

      Alert.alert(
        'Welcome to Kindred!',
        'Your account has been created successfully.',
        [
          {
            text: 'Continue',
            onPress: () => {
              router.replace('/onboarding' as any);
            },
          },
        ]
      );
    } catch (error) {
      console.error('Signup error:', error);

      Alert.alert(
        'Connection problem',
        'We could not connect to Kindred. Please check your internet connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignup = async () => {
    if (loading) return;

    setLoading(true);

    try {
      await GoogleSignin.hasPlayServices();

      const googleResponse = await GoogleSignin.signIn();

      if (!isSuccessResponse(googleResponse)) {
        return;
      }

      const idToken = googleResponse.data.idToken;

      if (!idToken) {
        Alert.alert(
          'Google Sign-In failed',
          'Google did not return an ID token. Please try again.'
        );
        return;
      }

      const response = await fetch(
        `${API_BASE_URL}/auth/google/mobile`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Client-Platform': 'mobile',
          },
          body: JSON.stringify({ idToken }),
        }
      );

      const data = await response.json();

      console.log('GOOGLE SIGNUP STATUS:', response.status);
      console.log(
        'GOOGLE SIGNUP RESPONSE:',
        JSON.stringify(data, null, 2)
      );

      if (!response.ok) {
        Alert.alert(
          'Google Sign-Up failed',
          data.message || 'Unable to create your account with Google.'
        );
        return;
      }

      if (!data.token) {
        Alert.alert(
          'Authentication error',
          'The server did not return an authentication token.'
        );
        return;
      }

      await SecureStore.setItemAsync('kindred_token', data.token);

      router.replace(
        data.onboardingCompleted ? '/(tabs)' as any : '/onboarding' as any
      );
    } catch (error: any) {
      console.error('Google signup error:', error);

      if (error?.code === statusCodes.SIGN_IN_CANCELLED) {
        return;
      }

      if (error?.code === statusCodes.IN_PROGRESS) {
        Alert.alert(
          'Please wait',
          'Google Sign-In is already in progress.'
        );
        return;
      }

      if (error?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        Alert.alert(
          'Google Play Services unavailable',
          'Please update Google Play Services and try again.'
        );
        return;
      }

      Alert.alert(
        'Google Sign-In error',
        error?.message || 'Something went wrong while signing in with Google.'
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
          <Text style={styles.eyebrow}>YOUR STORY STARTS HERE</Text>
          <Text style={styles.title}>
            Find your{'\n'}kind of people.
          </Text>

          <Text style={styles.subtitle}>
            Create your account. Meaningful connections begin with being yourself.
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>Your name</Text>

            <TextInput
              style={styles.input}
              placeholder="What should we call you?"
              placeholderTextColor="#A69B94"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              autoCorrect={false}
              editable={!loading}
              returnKeyType="next"
            />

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
              <Text style={styles.label}>Create a password</Text>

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
              placeholder="At least 8 characters"
              placeholderTextColor="#A69B94"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              editable={!loading}
              returnKeyType="done"
              onSubmitEditing={handleSignup}
            />

            <Text style={styles.terms}>
              By continuing, you agree to our{' '}
              <Text style={styles.termsLink}>Terms of Service</Text> and{' '}
              <Text style={styles.termsLink}>Privacy Policy</Text>.
            </Text>

            <Pressable
              style={[
                styles.primaryButton,
                loading && styles.disabledButton,
              ]}
              onPress={handleSignup}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.primaryButtonText}>
                    Create account
                  </Text>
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
              style={[
                styles.googleButton,
                loading && styles.disabledButton,
              ]}
              disabled={loading}
              onPress={handleGoogleSignup}
            >
              {loading ? (
                <ActivityIndicator color="#4285F4" />
              ) : (
                <>
                  <Text style={styles.googleG}>G</Text>
                  <Text style={styles.googleText}>
                    Sign up with Google
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Already have an account?{' '}
            </Text>

            <Pressable
              onPress={() => router.push('/login' as any)}
              disabled={loading}
            >
              <Text style={styles.footerLink}>Log in</Text>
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
    marginBottom: 25,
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
    marginBottom: 30,
  },
  eyebrow: {
    color: '#D96B70',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2.2,
    marginBottom: 12,
  },
  title: {
    color: '#302725',
    fontSize: 38,
    lineHeight: 43,
    fontWeight: '800',
    letterSpacing: -1.5,
  },
  subtitle: {
    color: '#887B73',
    fontSize: 13,
    lineHeight: 21,
    marginTop: 12,
    marginBottom: 25,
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
    height: 54,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E9DED4',
    backgroundColor: '#FFFDFC',
    paddingHorizontal: 17,
    fontSize: 14,
    color: '#302725',
    marginBottom: 17,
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
  terms: {
    color: '#94867D',
    fontSize: 11,
    lineHeight: 19,
    marginTop: -3,
    marginBottom: 20,
  },
  termsLink: {
    color: '#D65F68',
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
    marginVertical: 21,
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
    height: 54,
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
    marginTop: 27,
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
