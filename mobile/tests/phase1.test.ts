import assert from 'node:assert/strict';
import test from 'node:test';

import {
  INITIAL_ONBOARDING_STATE,
  applyGuardianPatch,
  hydrateOnboardingPayload,
  toggleBrandSelection,
} from '../src/providers/onboardingState.ts';
import { EDITORIAL_ONBOARDING_PALETTE, PALETTES } from '../src/theme/palettes.ts';
import { isValidThemeId, resolveThemeSelection } from '../src/theme/themeResolution.ts';
import { getContrastRatio } from '../src/utils/contrast.ts';

test('all four palettes satisfy WCAG AA text contrast on background, surface, and accent', () => {
  for (const palette of Object.values(PALETTES)) {
    const bgTextRatio = getContrastRatio(palette.colors.textPrimary, palette.colors.background);
    const surfaceTextRatio = getContrastRatio(palette.colors.textPrimary, palette.colors.surface);
    const accentTextRatio = getContrastRatio(palette.colors.onAccent, palette.colors.accent);
    const navTextRatio = getContrastRatio(palette.colors.navigationText, palette.colors.navigation);

    assert.ok(bgTextRatio >= 4.5, `${palette.id} bgTextRatio too low: ${bgTextRatio.toFixed(2)}`);
    assert.ok(surfaceTextRatio >= 4.5, `${palette.id} surfaceTextRatio too low: ${surfaceTextRatio.toFixed(2)}`);
    assert.ok(accentTextRatio >= 4.5, `${palette.id} accentTextRatio too low: ${accentTextRatio.toFixed(2)}`);
    assert.ok(navTextRatio >= 4.5, `${palette.id} navTextRatio too low: ${navTextRatio.toFixed(2)}`);

    const tabActiveRatio = getContrastRatio(palette.colors.tabActiveForeground, palette.colors.navigation);
    const tabInactiveRatio = getContrastRatio(palette.colors.tabInactiveForeground, palette.colors.navigation);
    assert.ok(tabActiveRatio >= 4.5, `${palette.id} tabActiveRatio too low: ${tabActiveRatio.toFixed(2)}`);
    assert.ok(tabInactiveRatio >= 3.0, `${palette.id} tabInactiveRatio too low: ${tabInactiveRatio.toFixed(2)}`);
  }

  const editorialRatio = getContrastRatio(
    EDITORIAL_ONBOARDING_PALETTE.colors.textPrimary,
    EDITORIAL_ONBOARDING_PALETTE.colors.background,
  );
  assert.ok(editorialRatio >= 7.0, `Editorial contrast too low: ${editorialRatio.toFixed(2)}`);
});

test('theme resolution respects explicit selection over system preference and preview over selection', () => {
  assert.equal(isValidThemeId('warmth'), true);
  assert.equal(isValidThemeId('unknown'), false);

  // System fallback when no explicit theme chosen
  assert.equal(
    resolveThemeSelection({ selectedThemeId: null, previewThemeId: null, systemColorScheme: 'light' }),
    'warmth',
  );
  assert.equal(
    resolveThemeSelection({ selectedThemeId: null, previewThemeId: null, systemColorScheme: 'dark' }),
    'midnight',
  );

  // Explicit user selection is never overridden by system dark/light preference
  assert.equal(
    resolveThemeSelection({ selectedThemeId: 'sage', previewThemeId: null, systemColorScheme: 'dark' }),
    'sage',
  );

  // Temporary preview overrides selected theme without mutating it
  assert.equal(
    resolveThemeSelection({ selectedThemeId: 'warmth', previewThemeId: 'monochrome', systemColorScheme: 'light' }),
    'monochrome',
  );
});

test('onboarding persistence hydration and Little Joys guardian safeguard reset behavior', () => {
  const afterLittleJoys = toggleBrandSelection(INITIAL_ONBOARDING_STATE, 'little_joys');
  assert.deepEqual(afterLittleJoys.selectedBrands, ['little_joys']);

  const withGuardian = applyGuardianPatch(afterLittleJoys, {
    isParentOrGuardian: true,
    childAgeGroup: '5-8',
    guardianConfirmed: true,
  });
  assert.equal(withGuardian.guardianInfo.guardianConfirmed, true);

  // Deselecting Little Joys clears guardian consent fields cleanly
  const deselected = toggleBrandSelection(withGuardian, 'little_joys');
  assert.deepEqual(deselected.selectedBrands, []);
  assert.equal(deselected.guardianInfo.guardianConfirmed, false);
  assert.equal(deselected.guardianInfo.childAgeGroup, null);

  // Round-trip serialization/hydration
  const rehydrated = hydrateOnboardingPayload(JSON.stringify(withGuardian));
  assert.deepEqual(rehydrated.selectedBrands, ['little_joys']);
  assert.equal(rehydrated.guardianInfo.childAgeGroup, '5-8');
  assert.equal(rehydrated.guardianInfo.guardianConfirmed, true);

  // Corrupt payload falls back safely
  const fallback = hydrateOnboardingPayload('{not-json');
  assert.equal(fallback.completed, false);
  assert.equal(fallback.currentStep, 'welcome');
});
