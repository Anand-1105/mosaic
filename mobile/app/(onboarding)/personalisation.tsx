import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';
import { AppText, Chip } from '../../src/components/ui';
import {
  CHILD_AGE_GROUPS,
  ROUTINE_TIMES,
  WELLNESS_CONCERNS,
} from '../../src/features/onboarding/constants';
import { useOnboarding } from '../../src/providers/OnboardingProvider';
import { Radii, Spacing, Typography, useTheme } from '../../src/theme';

export default function OnboardingPersonalisationScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();
  const {
    state,
    setDisplayName,
    toggleConcern,
    toggleRoutineTime,
    updateGuardianInfo,
  } = useOnboarding();
  const { editorialTheme } = useTheme();

  const hasLittleJoys = state.selectedBrands.includes('little_joys');
  const needsGuardianConfirmation = hasLittleJoys && !state.guardianInfo.guardianConfirmed;

  return (
    <EditorialOnboardingShell
      stepKey="personalisation"
      eyebrow="06 · Personalise"
      heading="Tailored to your rhythm."
      supportingText="Share only what helps Mosi guide you. You can skip any optional details."
      mosiState={hasLittleJoys ? 'thinking' : 'encouraging'}
      mode="editorial"
      onBack={goBack}
      onSkip={hasLittleJoys ? undefined : () => goToStep('auth')}
      primaryLabel="Continue"
      onPrimaryPress={() => goToStep('auth')}
      primaryDisabled={needsGuardianConfirmation}
    >
      <View style={styles.sections}>
        <View style={styles.fieldGroup}>
          <AppText variant="caption" tone="secondary" mode="editorial">
            First name or nickname (optional)
          </AppText>
          <TextInput
            value={state.displayName}
            onChangeText={(text) => void setDisplayName(text)}
            placeholder="How should Mosi greet you?"
            placeholderTextColor={editorialTheme.colors.textMuted}
            autoCapitalize="words"
            style={[
              styles.input,
              {
                backgroundColor: editorialTheme.colors.surface,
                borderColor: editorialTheme.colors.border,
                color: editorialTheme.colors.textPrimary,
              },
            ]}
          />
        </View>

        <View style={styles.fieldGroup}>
          <AppText variant="caption" tone="secondary" mode="editorial">
            Focus areas (optional)
          </AppText>
          <View style={styles.chipWrap}>
            {WELLNESS_CONCERNS.map((concern) => (
              <Chip
                key={concern}
                label={concern}
                mode="editorial"
                selected={state.wellnessConcerns.includes(concern)}
                onPress={() => void toggleConcern(concern)}
              />
            ))}
          </View>
        </View>

        <View style={styles.fieldGroup}>
          <AppText variant="caption" tone="secondary" mode="editorial">
            Preferred routine rhythm
          </AppText>
          <View style={styles.chipWrap}>
            {ROUTINE_TIMES.map((slot) => (
              <Chip
                key={slot.id}
                label={slot.label}
                mode="editorial"
                selected={state.preferredRoutineTimes.includes(slot.id)}
                onPress={() => void toggleRoutineTime(slot.id)}
              />
            ))}
          </View>
        </View>

        {hasLittleJoys ? (
          <View
            style={[
              styles.guardianBox,
              {
                backgroundColor: editorialTheme.colors.surface,
                borderColor: editorialTheme.colors.textPrimary,
              },
            ]}
          >
            <AppText variant="title" mode="editorial">
              Little Joys · Parent / Guardian Safeguard
            </AppText>
            <AppText variant="caption" tone="secondary" mode="editorial">
              Little Joys profiles are managed by a parent or legal guardian. We only ask for an age bracket—never sensitive child personal details.
            </AppText>

            <View style={styles.chipWrap}>
              {CHILD_AGE_GROUPS.map((group) => (
                <Chip
                  key={group.id}
                  label={group.label}
                  mode="editorial"
                  selected={state.guardianInfo.childAgeGroup === group.id}
                  onPress={() =>
                    void updateGuardianInfo({
                      childAgeGroup: group.id,
                      isParentOrGuardian: true,
                    })
                  }
                />
              ))}
            </View>

            <Pressable
              onPress={() =>
                void updateGuardianInfo({
                  isParentOrGuardian: true,
                  guardianConfirmed: !state.guardianInfo.guardianConfirmed,
                })
              }
              accessibilityRole="checkbox"
              accessibilityState={{ checked: state.guardianInfo.guardianConfirmed }}
              style={styles.consentRow}
            >
              <View
                style={[
                  styles.checkbox,
                  {
                    borderColor: editorialTheme.colors.textPrimary,
                    backgroundColor: state.guardianInfo.guardianConfirmed
                      ? editorialTheme.colors.textPrimary
                      : 'transparent',
                  },
                ]}
              >
                {state.guardianInfo.guardianConfirmed ? (
                  <Ionicons name="checkmark" size={14} color={editorialTheme.colors.onAccent} />
                ) : null}
              </View>
              <AppText variant="caption" mode="editorial" style={styles.consentText}>
                I confirm I am a parent or guardian managing this Little Joys profile.
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </View>
    </EditorialOnboardingShell>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: Spacing.lg,
  },
  fieldGroup: {
    gap: Spacing.xs,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: Typography.sizes.body,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  guardianBox: {
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  consentText: {
    flex: 1,
  },
});
