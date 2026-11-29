import type { ThemeId } from './theme';

export type BrandSlug = 'man_matters' | 'be_bodywise' | 'little_joys';

export interface BrandDefinition {
  id: BrandSlug;
  name: string;
  audience: string;
  tagline: string;
  requiresGuardianConsent?: boolean;
}

export type OnboardingStepKey =
  | 'welcome'
  | 'discover'
  | 'routines'
  | 'progress'
  | 'theme'
  | 'brands'
  | 'personalisation'
  | 'auth'
  | 'welcome-home';

export interface LittleJoysGuardianInfo {
  isParentOrGuardian: boolean;
  childAgeGroup: '2-4' | '5-8' | '9-12' | '13+' | null;
  guardianConfirmed: boolean;
}

export interface OnboardingState {
  completed: boolean;
  currentStep: OnboardingStepKey;
  selectedThemeId: ThemeId;
  selectedBrands: BrandSlug[];
  wellnessConcerns: string[];
  preferredRoutineTimes: ('morning' | 'evening' | 'custom')[];
  displayName: string;
  guardianInfo: LittleJoysGuardianInfo;
  authMode: 'authenticated' | 'guest_deferred' | 'unauthenticated';
  userEmail: string | null;
  updatedAt: string;
}
