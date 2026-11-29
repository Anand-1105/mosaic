import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';

import { useLiquidTransition } from '../../src/animations/LiquidTransition';
import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';
import { AppText, Card } from '../../src/components/ui';
import { MOSAIC_BRANDS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { api } from '../../src/services/apiClient';
import { Radii, Spacing, useTheme } from '../../src/theme';
import type { RecommendationsResult, WellnessProfile } from '../../src/types/api';

export default function OnboardingWelcomeHomeScreen() {
  const { goBack } = useOnboardingNavigation();
  const { triggerLiquidTransition } = useLiquidTransition();
  const { state, completeOnboarding } = useOnboarding();
  const { theme } = useTheme();

  const [wellnessProfile, setWellnessProfile] = useState<WellnessProfile | null>(null);
  const [recommendations, setRecommendations] = useState<RecommendationsResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    const fetchPersonalisedData = async () => {
      try {
        const [prof, recs] = await Promise.all([
          api.getWellnessProfile(),
          api.getRecommendations(),
        ]);
        if (active) {
          setWellnessProfile(prof);
          setRecommendations(recs);
        }
      } catch {
        // graceful offline fallback
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void fetchPersonalisedData();
    return () => {
      active = false;
    };
  }, []);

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
      heading={`Your wellness profile is ready${greetingName}.`}
      supportingText="Mosi has analyzed your biological rhythms, concerns, and verified products tailored strictly to you."
      mosiState="celebrating"
      mode="themed"
      onBack={goBack}
      primaryLabel="Go to my dashboard"
      onPrimaryPress={handleEnterDashboard}
    >
      <View style={styles.container}>
        {/* Profile Synthesis Summary Card */}
        <Card elevated mode="themed" style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <AppText variant="caption" tone="secondary">
              Theme Palette
            </AppText>
            <AppText variant="title">{theme.name}</AppText>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          <View style={styles.summaryRow}>
            <AppText variant="caption" tone="secondary">
              Wellness Focus
            </AppText>
            <AppText variant="body" style={styles.rightValue}>
              {wellnessProfile?.stated_concerns?.length
                ? wellnessProfile.stated_concerns.slice(0, 3).join(' · ')
                : 'General daily balance'}
            </AppText>
          </View>
          <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />

          {(wellnessProfile?.user_confirmed_classifications?.skin_type ||
            wellnessProfile?.characteristics?.skin_type) && (
            <>
              <View style={styles.summaryRow}>
                <AppText variant="caption" tone="secondary">
                  Skin Classification
                </AppText>
                <AppText variant="body" tone="accent" style={styles.rightValue}>
                  {wellnessProfile.user_confirmed_classifications?.skin_type ||
                    wellnessProfile.characteristics?.skin_type}
                </AppText>
              </View>
              <View style={[styles.divider, { backgroundColor: theme.colors.borderSubtle }]} />
            </>
          )}

          <View style={styles.summaryRow}>
            <AppText variant="caption" tone="secondary">
              Selected Brands
            </AppText>
            <AppText variant="body" style={styles.rightValue}>
              {selectedBrandNames.length > 0 ? selectedBrandNames.join(', ') : 'All Mosaic brands'}
            </AppText>
          </View>
        </Card>

        {/* Personalized Product Recommendations Tray */}
        <View style={styles.recommendationHeader}>
          <AppText variant="title">Tailored Product Matches</AppText>
          <AppText variant="caption" tone="secondary">
            Grounding based on verified catalogue formulation & clinical sources
          </AppText>
        </View>

        {isLoading ? (
          <ActivityIndicator size="small" color={theme.colors.accent} />
        ) : recommendations?.items?.length ? (
          <View style={styles.recommendationsList}>
            {recommendations.items.slice(0, 2).map((item) => (
              <Card key={item.product_id} elevated style={styles.productCard}>
                <View style={styles.prodTopRow}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption" tone="accent" style={{ textTransform: 'uppercase', fontWeight: '700' }}>
                      {item.brand_name} · {item.category}
                    </AppText>
                    <AppText variant="title">{item.title}</AppText>
                  </View>
                </View>

                {/* Grounded explanation */}
                <View style={styles.whyBox}>
                  <Ionicons name="sparkles" size={14} color={theme.colors.accent} />
                  <AppText variant="caption" style={styles.whyText}>
                    Why Mosi recommended this: {item.why_recommended}
                  </AppText>
                </View>

                {item.key_ingredients?.length > 0 && (
                  <AppText variant="micro" tone="secondary">
                    Active ingredients: {item.key_ingredients.join(', ')}
                  </AppText>
                )}
              </Card>
            ))}
          </View>
        ) : null}
      </View>
    </EditorialOnboardingShell>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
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
  recommendationHeader: {
    gap: 2,
    marginTop: Spacing.xs,
  },
  recommendationsList: {
    gap: Spacing.sm,
  },
  productCard: {
    padding: Spacing.md,
    borderRadius: Radii.md,
    gap: Spacing.xs,
  },
  prodTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  whyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(239, 161, 110, 0.1)',
    borderRadius: 8,
    padding: 8,
    marginTop: 4,
  },
  whyText: {
    flex: 1,
    lineHeight: 18,
  },
});
