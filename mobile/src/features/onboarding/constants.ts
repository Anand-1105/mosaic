import type { BrandDefinition, OnboardingStepKey } from '../../types/onboarding';

export const ONBOARDING_STEPS: OnboardingStepKey[] = [
  'welcome',
  'discover',
  'routines',
  'progress',
  'theme',
  'brands',
  'personalisation',
  'auth',
  'welcome-home',
];

export const MOSAIC_BRANDS: BrandDefinition[] = [
  {
    id: 'man_matters',
    name: 'Man Matters',
    audience: 'Men’s Wellness',
    tagline: 'Science-backed hair, skin, sleep & daily vitality care.',
  },
  {
    id: 'be_bodywise',
    name: 'Be Bodywise',
    audience: 'Women’s Wellness',
    tagline: 'Thoughtful skin, hair, body & cycle-support routines.',
  },
  {
    id: 'little_joys',
    name: 'Little Joys',
    audience: 'Kids & Family',
    tagline: 'Gentle daily nutrition & care, managed by a parent or guardian.',
    requiresGuardianConsent: true,
  },
];

export const WELLNESS_CONCERNS: string[] = [
  'Hair Care',
  'Skin & Glow',
  'Daily Nutrition',
  'Sleep & Calm',
  'Gut Health',
  'Stress & Focus',
  'Body Care',
  'Kids Nutrition',
];

export const ROUTINE_TIMES: { id: 'morning' | 'evening' | 'custom'; label: string }[] = [
  { id: 'morning', label: 'Morning Ritual' },
  { id: 'evening', label: 'Evening Wind-down' },
  { id: 'custom', label: 'Flexible Schedule' },
];

export const CHILD_AGE_GROUPS: { id: '2-4' | '5-8' | '9-12' | '13+'; label: string }[] = [
  { id: '2-4', label: 'Ages 2–4' },
  { id: '5-8', label: 'Ages 5–8' },
  { id: '9-12', label: 'Ages 9–12' },
  { id: '13+', label: 'Ages 13+' },
];
