import React from 'react';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';

export default function OnboardingRoutinesScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();

  return (
    <EditorialOnboardingShell
      stepKey="routines"
      eyebrow="02 · Consistency"
      heading="Small steps. Better habits."
      supportingText="Create routines, receive reminders and stay consistent."
      mosiState="encouraging"
      mode="editorial"
      onBack={goBack}
      onSkip={() => goToStep('theme')}
      primaryLabel="Continue"
      onPrimaryPress={() => goToStep('progress')}
    />
  );
}
