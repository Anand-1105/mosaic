import { router } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Mosi } from '../../src/components/mosi';
import { AppText, Button, Card, ScreenContainer } from '../../src/components/ui';
import { MOSAIC_BRANDS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { Spacing, useTheme } from '../../src/theme';

export default function HomeTabScreen() {
  const { theme } = useTheme();
  const { state } = useOnboarding();

  const brandNames = MOSAIC_BRANDS.filter((b) =>
    state.selectedBrands.includes(b.id),
  ).map((b) => b.name);

  return (
    <ScreenContainer mode="themed">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View style={styles.greetingBlock}>
            <AppText variant="caption" tone="secondary">
              Mosaic SmartCare · {theme.name}
            </AppText>
            <AppText variant="h1">
              {state.displayName.trim() ? `Hello, ${state.displayName.trim()}` : 'Your wellness space'}
            </AppText>
          </View>
          <Mosi state="greeting" size="sm" variant="themed" />
        </View>

        <Card elevated style={styles.card}>
          <AppText variant="title">Phase 1 Foundation Active</AppText>
          <AppText variant="body" tone="secondary">
            Your theme, brand selections, and onboarding preferences are persisted locally. Phase 2 will connect Supabase routines, verified product catalogues, and reminders here.
          </AppText>
          <View style={styles.metaList}>
            <AppText variant="caption" tone="secondary">
              Active brands: {brandNames.length > 0 ? brandNames.join(', ') : 'None selected yet'}
            </AppText>
            <AppText variant="caption" tone="secondary">
              Focus areas: {state.wellnessConcerns.length > 0 ? state.wellnessConcerns.join(', ') : 'General wellness'}
            </AppText>
          </View>
        </Card>

        <Card style={styles.card}>
          <AppText variant="title">Customise your appearance</AppText>
          <AppText variant="caption" tone="secondary">
            Switch between Warmth, Monochrome, Sage, and Midnight anytime.
          </AppText>
          <Button
            label="Open Appearance Settings"
            variant="secondary"
            onPress={() => router.push('/settings/appearance')}
          />
        </Card>
      </ScrollView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: Spacing.md,
    paddingBottom: 100,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  greetingBlock: {
    flex: 1,
    gap: Spacing.xxs,
  },
  card: {
    gap: Spacing.sm,
  },
  metaList: {
    gap: Spacing.xxs,
  },
});
