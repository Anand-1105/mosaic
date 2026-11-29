import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';
import { AppText } from '../../src/components/ui';
import { MOSAIC_BRANDS } from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { Radii, Spacing, useTheme } from '../../src/theme';

export default function OnboardingBrandsScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();
  const { state, toggleBrand } = useOnboarding();
  const { editorialTheme } = useTheme();

  return (
    <EditorialOnboardingShell
      stepKey="brands"
      eyebrow="05 · Brands"
      heading="Which Mosaic brands are part of your routine?"
      supportingText="Select one or more brands. Your dashboard and assistant adapt automatically, and you can update this later."
      mosiState="listening"
      mode="editorial"
      onBack={goBack}
      onSkip={() => goToStep('personalisation')}
      skipLabel="Choose later"
      primaryLabel="Continue"
      onPrimaryPress={() => goToStep('personalisation')}
      primaryDisabled={state.selectedBrands.length === 0}
    >
      <View style={styles.list}>
        {MOSAIC_BRANDS.map((brand) => {
          const isSelected = state.selectedBrands.includes(brand.id);
          return (
            <Pressable
              key={brand.id}
              onPress={() => {
                void Haptics.selectionAsync().catch(() => undefined);
                void toggleBrand(brand.id);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              style={({ pressed }) => [
                styles.brandCard,
                {
                  backgroundColor: isSelected
                    ? editorialTheme.colors.textPrimary
                    : editorialTheme.colors.surface,
                  borderColor: isSelected
                    ? editorialTheme.colors.textPrimary
                    : editorialTheme.colors.border,
                  opacity: pressed ? 0.92 : 1,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <View style={styles.titleBlock}>
                  <AppText
                    variant="micro"
                    mode="editorial"
                    style={{
                      color: isSelected
                        ? editorialTheme.colors.border
                        : editorialTheme.colors.textMuted,
                      letterSpacing: 1.1,
                      fontWeight: '600',
                    }}
                  >
                    {brand.audience.toUpperCase()}
                  </AppText>
                  <AppText
                    variant="h3"
                    mode="editorial"
                    style={{
                      color: isSelected
                        ? editorialTheme.colors.onAccent
                        : editorialTheme.colors.textPrimary,
                    }}
                  >
                    {brand.name}
                  </AppText>
                </View>

                <View
                  style={[
                    styles.checkBox,
                    {
                      borderColor: isSelected
                        ? editorialTheme.colors.onAccent
                        : editorialTheme.colors.border,
                      backgroundColor: isSelected
                        ? editorialTheme.colors.onAccent
                        : 'transparent',
                    },
                  ]}
                >
                  {isSelected ? (
                    <Ionicons name="checkmark" size={14} color={editorialTheme.colors.textPrimary} />
                  ) : null}
                </View>
              </View>

              <AppText
                variant="caption"
                mode="editorial"
                style={{
                  color: isSelected
                    ? editorialTheme.colors.borderSubtle
                    : editorialTheme.colors.textSecondary,
                }}
              >
                {brand.tagline}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </EditorialOnboardingShell>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.sm,
  },
  brandCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  titleBlock: {
    gap: 2,
    flex: 1,
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
