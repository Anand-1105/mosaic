import { router } from 'expo-router';
import { useCallback } from 'react';

import { useLiquidTransition } from '../../animations/LiquidTransition';
import { useOnboarding } from '../../providers/OnboardingProvider';
import { useTheme } from '../../theme';
import type { OnboardingStepKey } from '../../types/onboarding';

const STEP_ROUTE_MAP: Record<OnboardingStepKey, string> = {
  welcome: '/(onboarding)',
  discover: '/(onboarding)/discover',
  routines: '/(onboarding)/routines',
  progress: '/(onboarding)/progress',
  theme: '/(onboarding)/theme',
  brands: '/(onboarding)/brands',
  personalisation: '/(onboarding)/personalisation',
  auth: '/(onboarding)/auth',
  'welcome-home': '/(onboarding)/welcome-home',
};

export function useOnboardingNavigation() {
  const { triggerLiquidTransition } = useLiquidTransition();
  const { setCurrentStep } = useOnboarding();
  const { editorialTheme, theme } = useTheme();

  const goToStep = useCallback(
    (nextStep: OnboardingStepKey, options?: { useThemedBlob?: boolean }) => {
      const targetRoute = STEP_ROUTE_MAP[nextStep];
      const blobColor = options?.useThemedBlob
        ? theme.colors.accent
        : editorialTheme.colors.textPrimary;

      triggerLiquidTransition({
        originXRatio: 0.5,
        originYRatio: 0.24,
        blobColor,
        onMidpoint: () => {
          void setCurrentStep(nextStep);
          router.push(targetRoute as never);
        },
      });
    },
    [editorialTheme.colors.textPrimary, setCurrentStep, theme.colors.accent, triggerLiquidTransition],
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    }
  }, []);

  return { goToStep, goBack };
}
