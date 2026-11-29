import React from 'react';

import { EditorialOnboardingShell } from '../../src/components/onboarding/EditorialOnboardingShell';
import { useOnboardingNavigation } from '../../src/components/onboarding/useOnboardingNavigation';
import { ThemePaletteSelector } from '../../src/components/theme/ThemePaletteSelector';
import { useOnboarding } from '../../src/providers/OnboardingProvider';

export default function OnboardingThemeScreen() {
  const { goToStep, goBack } = useOnboardingNavigation();
  const { setSelectedThemeId } = useOnboarding();

  return (
    <EditorialOnboardingShell
      stepKey="theme"
      eyebrow="04 · Appearance"
      heading="Make yourself at home."
      supportingText="Preview our four palettes. You can switch anytime under Profile > Appearance."
      mosiState="idle"
      mode="themed"
      onBack={goBack}
      primaryLabel="Continue"
      onPrimaryPress={() => goToStep('brands', { useThemedBlob: true })}
    >
      <ThemePaletteSelector
        onSelectTheme={(id) => {
          void setSelectedThemeId(id);
        }}
      />
    </EditorialOnboardingShell>
  );
}
