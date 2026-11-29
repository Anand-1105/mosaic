import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { MOSAIC_BRANDS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { Spacing, useTheme } from '../../src/theme';

export default function ProfileTabScreen() {
  const { theme } = useTheme();
  const { state, resetOnboarding } = useOnboarding();

  const activeBrands = MOSAIC_BRANDS.filter((b) =>
    state.selectedBrands.includes(b.id),
  ).map((b) => b.name);

  const handleReplayOnboarding = async () => {
    await resetOnboarding();
    router.replace('/(onboarding)');
  };

  return (
    <ScreenContainer mode="themed">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AppText variant="h1">Profile</AppText>

        <Card elevated style={styles.card}>
          <AppText variant="title">
            {state.displayName.trim() || 'Mosaic Member'}
          </AppText>
          <AppText variant="caption" tone="secondary">
            Brands: {activeBrands.length > 0 ? activeBrands.join(', ') : 'Not selected'}
          </AppText>
          <AppText variant="caption" tone="secondary">
            Session: {state.authMode === 'authenticated' ? state.userEmail ?? 'Signed in' : 'Local Phase 1 preview'}
          </AppText>
        </Card>

        <Pressable
          onPress={() => router.push('/settings/appearance')}
          accessibilityRole="button"
          accessibilityLabel="Appearance and themes"
        >
          <Card style={styles.rowCard}>
            <View style={styles.rowLeft}>
              <Ionicons name="color-palette-outline" size={20} color={theme.colors.accent} />
              <View>
                <AppText variant="title">Appearance</AppText>
                <AppText variant="caption" tone="secondary">
                  Current palette: {theme.name}
                </AppText>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
          </Card>
        </Pressable>

        <Button
          label="Replay Onboarding Flow"
          variant="secondary"
          onPress={() => void handleReplayOnboarding()}
        />
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.md,
    paddingBottom: 100,
  },
  card: {
    gap: Spacing.xs,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
});
