import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { LiquidReveal } from '../../animations/LiquidTransition';
import { ONBOARDING_STEPS } from '../../features/onboarding/constants';
import { Spacing, useTheme } from '../../theme';
import type { MosiState } from '../../types/mosi';
import type { OnboardingStepKey } from '../../types/onboarding';
import { Mosi } from '../mosi';
import { AppText, Button, ProgressIndicator, ScreenContainer } from '../ui';

interface EditorialOnboardingShellProps {
  stepKey: OnboardingStepKey;
  eyebrow?: string;
  heading: string;
  supportingText?: string;
  mosiState: MosiState;
  mode?: 'editorial' | 'themed';
  onBack?: () => void;
  onSkip?: () => void;
  skipLabel?: string;
  primaryLabel: string;
  onPrimaryPress: () => void;
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  secondaryLabel?: string;
  onSecondaryPress?: () => void;
  children?: React.ReactNode;
}

/**
 * Shared layout shell for all 9 onboarding screens.
 * Enforces generous whitespace, editorial typography, Mosi mascot placement, and consistent footer actions.
 */
export const EditorialOnboardingShell: React.FC<EditorialOnboardingShellProps> = ({
  stepKey,
  eyebrow,
  heading,
  supportingText,
  mosiState,
  mode = 'editorial',
  onBack,
  onSkip,
  skipLabel = 'Skip',
  primaryLabel,
  onPrimaryPress,
  primaryDisabled = false,
  primaryLoading = false,
  secondaryLabel,
  onSecondaryPress,
  children,
}) => {
  const { theme, editorialTheme } = useTheme();
  const active = mode === 'editorial' ? editorialTheme : theme;
  const stepIndex = Math.max(0, ONBOARDING_STEPS.indexOf(stepKey));

  return (
    <ScreenContainer mode={mode}>
      <View style={styles.topBar}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={12}
            style={styles.iconButton}
          >
            <Ionicons name="arrow-back" size={22} color={active.colors.textPrimary} />
          </Pressable>
        ) : (
          <View style={styles.iconPlaceholder} />
        )}

        <ProgressIndicator
          total={ONBOARDING_STEPS.length}
          currentIndex={stepIndex}
          mode={mode}
        />

        {onSkip ? (
          <Pressable
            onPress={onSkip}
            accessibilityRole="button"
            accessibilityLabel={skipLabel}
            hitSlop={12}
            style={styles.skipButton}
          >
            <AppText variant="caption" tone="secondary" mode={mode}>
              {skipLabel}
            </AppText>
          </Pressable>
        ) : (
          <View style={styles.iconPlaceholder} />
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.mosiStage}>
          <Mosi state={mosiState} size="lg" variant={mode} />
        </View>

        <View style={styles.copyBlock}>
          {eyebrow ? (
            <LiquidReveal triggerKey={`${stepKey}-eyebrow`} delayMs={40}>
              <AppText
                variant="micro"
                tone="muted"
                mode={mode}
                style={styles.eyebrow}
              >
                {eyebrow.toUpperCase()}
              </AppText>
            </LiquidReveal>
          ) : null}

          <LiquidReveal triggerKey={`${stepKey}-heading`} delayMs={80}>
            <AppText variant="hero" mode={mode}>
              {heading}
            </AppText>
          </LiquidReveal>

          {supportingText ? (
            <LiquidReveal triggerKey={`${stepKey}-support`} delayMs={160}>
              <AppText
                variant="body"
                tone="secondary"
                mode={mode}
                style={styles.supportingText}
              >
                {supportingText}
              </AppText>
            </LiquidReveal>
          ) : null}
        </View>

        {children ? (
          <LiquidReveal triggerKey={`${stepKey}-body`} delayMs={220}>
            <View style={styles.body}>{children}</View>
          </LiquidReveal>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          label={primaryLabel}
          onPress={onPrimaryPress}
          mode={mode}
          disabled={primaryDisabled}
          loading={primaryLoading}
        />
        {secondaryLabel && onSecondaryPress ? (
          <Button
            label={secondaryLabel}
            onPress={onSecondaryPress}
            variant="ghost"
            mode={mode}
            style={styles.secondaryButton}
          />
        ) : null}
      </View>
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.md,
  },
  iconButton: {
    width: 36,
    height: 36,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  iconPlaceholder: {
    width: 36,
    height: 36,
  },
  skipButton: {
    minWidth: 36,
    height: 36,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: Spacing.xl,
  },
  mosiStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.lg,
  },
  copyBlock: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  eyebrow: {
    letterSpacing: 1.8,
    fontWeight: '600',
  },
  supportingText: {
    marginTop: Spacing.xxs,
  },
  body: {
    marginTop: Spacing.lg,
  },
  footer: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
    gap: Spacing.xs,
  },
  secondaryButton: {
    minHeight: 44,
  },
});
