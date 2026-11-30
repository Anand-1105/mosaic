import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LiquidTransitionProvider } from '../src/animations/LiquidTransition';
import { ErrorBoundary } from '../src/components/ui';
import { OnboardingProvider } from '../src/providers/OnboardingProvider';
import { api } from '../src/services/apiClient';
import { ThemeProvider } from '../src/theme';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export default function RootLayout() {
  const [resetKey, setResetKey] = useState(0);

  useEffect(() => {
    void api.init();
  }, []);

  return (
    <ErrorBoundary onReset={() => setResetKey((k) => k + 1)}>
      <GestureHandlerRootView key={resetKey} style={{ flex: 1 }}>
        <SafeAreaProvider>
          <ThemeProvider>
            <OnboardingProvider>
              <LiquidTransitionProvider>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="index" />
                  <Stack.Screen name="(onboarding)" />
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen
                    name="settings/appearance"
                    options={{ presentation: 'card', animation: 'slide_from_right' }}
                  />
                  <Stack.Screen
                    name="settings/notifications"
                    options={{ presentation: 'card', animation: 'slide_from_right' }}
                  />
                  <Stack.Screen
                    name="assistant/index"
                    options={{ presentation: 'modal' }}
                  />
                </Stack>
              </LiquidTransitionProvider>
            </OnboardingProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
