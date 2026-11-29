import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Mosi } from '../src/components/mosi';
import { useOnboarding } from '../src/providers/OnboardingProvider';
import { Spacing, useTheme } from '../src/theme';

export default function EntryGate() {
  const { isHydrated: themeReady, editorialTheme } = useTheme();
  const { state, isHydrated: onboardingReady } = useOnboarding();

  if (!themeReady || !onboardingReady) {
    return (
      <View style={[styles.loader, { backgroundColor: editorialTheme.colors.background }]}>
        <Mosi state="idle" size="md" variant="editorial" />
        <ActivityIndicator color={editorialTheme.colors.textPrimary} />
      </View>
    );
  }

  if (state.completed) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href="/(onboarding)" />;
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
});
