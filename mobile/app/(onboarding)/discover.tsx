import React from 'react';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';

export default function OnboardingDiscoverScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();

  return (
    <EditorialOnboardingShell
      stepKey="discover"
      eyebrow="01 · Clarity"
      heading="Know what works for you."
      supportingText="Discover products and guidance tailored to your needs."
      mosiState="waving"
      mode="editorial"
      onBack={goBack}
      onSkip={() => goToStep('theme')}
      primaryLabel="Continue"
      onPrimaryPress={() => goToStep('routines')}
    />
  );
}
