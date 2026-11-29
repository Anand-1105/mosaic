import type {
  BrandSlug,
  LittleJoysGuardianInfo,
  OnboardingState,
} from '../types/onboarding';

export const ONBOARDING_STORAGE_KEY = '@mosaic_smartcare/onboarding_state_v1';

export const INITIAL_ONBOARDING_STATE: OnboardingState = {
  completed: false,
  currentStep: 'welcome',
  selectedThemeId: 'warmth',
  selectedBrands: [],
  wellnessConcerns: [],
  preferredRoutineTimes: ['morning'],
  displayName: '',
  guardianInfo: {
    isParentOrGuardian: false,
    childAgeGroup: null,
    guardianConfirmed: false,
  },
  authMode: 'unauthenticated',
  userEmail: null,
  updatedAt: new Date(0).toISOString(),
};

export function hydrateOnboardingPayload(raw: string | null): OnboardingState {
  if (!raw) return INITIAL_ONBOARDING_STATE;
  try {
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      ...INITIAL_ONBOARDING_STATE,
      ...parsed,
      guardianInfo: {
        ...INITIAL_ONBOARDING_STATE.guardianInfo,
        ...(parsed.guardianInfo ?? {}),
      },
    };
  } catch {
    return INITIAL_ONBOARDING_STATE;
  }
}

export function toggleBrandSelection(
  prev: OnboardingState,
  brand: BrandSlug,
): OnboardingState {
  const exists = prev.selectedBrands.includes(brand);
  const nextBrands = exists
    ? prev.selectedBrands.filter((b) => b !== brand)
    : [...prev.selectedBrands, brand];
  return {
    ...prev,
    selectedBrands: nextBrands,
    guardianInfo: nextBrands.includes('little_joys')
      ? prev.guardianInfo
      : INITIAL_ONBOARDING_STATE.guardianInfo,
  };
}

export function applyGuardianPatch(
  prev: OnboardingState,
  patch: Partial<LittleJoysGuardianInfo>,
): OnboardingState {
  return {
    ...prev,
    guardianInfo: { ...prev.guardianInfo, ...patch },
  };
}
