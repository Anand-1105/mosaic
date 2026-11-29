import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useLiquidTransition } from '../../src/animations/LiquidTransition';
import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';
import { AppText, Card } from '../../src/components/ui';
import { MOSAIC_BRANDS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { Spacing, useTheme } from '../../src/theme';

export default function OnboardingWelcomeHomeScreen() {
  const { goBack } = useOnboardingNavigation();
  const { triggerLiquidTransition } = useLiquidTransition();
  const { state, completeOnboarding } = useOnboarding();
  const { theme } = useTheme();

  const selectedBrandNames = MOSAIC_BRANDS.filter((b) =>
    state.selectedBrands.includes(b.id),
  ).map((b) => b.name);

  const greetingName = state.displayName.trim() ? `, ${state.displayName.trim()}` : '';

  const handleEnterDashboard = () => {
    triggerLiquidTransition({
      originXRatio: 0.5,
      originYRatio: 0.24,
      blobColor: theme.colors.accent,
      onMidpoint: () => {
        void completeOnboarding();
        router.replace('/(tabs)');
      },
    });
  };

  return (
    <EditorialOnboardingShell
      stepKey="welcome-home"
      eyebrow="08 · Ready"
      heading={`Welcome home${greetingName}.`}
      supportingText="Mosi has prepared your personal space. Let’s build your first daily wellness routine together."
      mosiState="celebrating"
      mode="themed"
      onBack={goBack}
      primaryLabel="Go to my dashboard"
      onPrimaryPress={handleEnterDashboard}
    >
      <Card elevated mode="themed" style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <AppText variant="caption" tone="secondary">
            Theme
          </AppText>
          <AppText variant="title">{theme.name}</AppText>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />
        <View style={styles.summaryRow}>
          <AppText variant="caption" tone="secondary">
            Brands
          </AppText>
          <AppText variant="body" style={styles.rightValue}>
            {selectedBrandNames.length > 0 ? selectedBrandNames.join(', ') : 'All Mosaic brands'}
          </AppText>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />
        <View style={styles.summaryRow}>
          <AppText variant="caption" tone="secondary">
            Next step
          </AppText>
          <AppText variant="body" tone="accent" style={styles.rightValue}>
            Create your first routine
          </AppText>
        </View>
      </Card>
    </EditorialOnboardingShell>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    gap: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  rightValue: {
    flex: 1,
    textAlign: 'right',
    fontWeight: '600',
  },
  divider: {
    height: 1,
  },
});
