
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: '#FAF5EF',
          },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />

        <Stack.Screen
          name="onboarding"
          options={{
            gestureEnabled: false,
            animation: 'slide_from_right',
          }}
        />

        <Stack.Screen
          name="(tabs)"
          options={{ animation: 'fade' }}
        />

        <Stack.Screen
          name="edit-profile"
          options={{
            animation: 'slide_from_right',
          }}
        />

        <Stack.Screen
          name="modal"
          options={{ presentation: 'modal' }}
        />
      </Stack>
    </>
  );
}
