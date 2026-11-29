import React from 'react';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';

export default function OnboardingWelcomeScreen() {
  const { goToStep } = useOnboardingNavigation();

  return (
    <EditorialOnboardingShell
      stepKey="welcome"
      eyebrow="Mosaic SmartCare"
      heading="Wellness, made personal."
      supportingText="A smarter way to understand your products, build routines and track your journey."
      mosiState="greeting"
      mode="editorial"
      onSkip={() => goToStep('theme')}
      primaryLabel="Continue"
      onPrimaryPress={() => goToStep('discover')}
    />
  );
}
