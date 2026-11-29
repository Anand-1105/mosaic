import { Stack } from 'expo-router';
import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LiquidTransitionProvider } from '../src/animations/LiquidTransition';
import { OnboardingProvider } from '../src/providers/OnboardingProvider';
import { ThemeProvider } from '../src/theme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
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
                  name="assistant/index"
                  options={{ presentation: 'modal' }}
                />
              </Stack>
            </LiquidTransitionProvider>
          </OnboardingProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
