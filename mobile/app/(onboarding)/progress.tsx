import React from 'react';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';

export default function OnboardingProgressScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();

  return (
    <EditorialOnboardingShell
      stepKey="progress"
      eyebrow="03 · Progress"
      heading="Your journey, in your hands."
      supportingText="Document your progress and celebrate every milestone."
      mosiState="celebrating"
      mode="editorial"
      onBack={goBack}
      primaryLabel="Continue"
      onPrimaryPress={() => goToStep('theme')}
    />
  );
}
