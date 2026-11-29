import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type {
  BrandSlug,
  LittleJoysGuardianInfo,
  OnboardingState,
  OnboardingStepKey,
} from '../types/onboarding';
import type { ThemeId } from '../types/theme';
import {
  INITIAL_ONBOARDING_STATE,
  ONBOARDING_STORAGE_KEY,
  applyGuardianPatch,
  hydrateOnboardingPayload,
  toggleBrandSelection,
} from './onboardingState';

export { INITIAL_ONBOARDING_STATE, ONBOARDING_STORAGE_KEY } from './onboardingState';

interface OnboardingContextValue {
  state: OnboardingState;
  isHydrated: boolean;
  setCurrentStep: (step: OnboardingStepKey) => Promise<void>;
  setSelectedThemeId: (themeId: ThemeId) => Promise<void>;
  toggleBrand: (brand: BrandSlug) => Promise<void>;
  toggleConcern: (concern: string) => Promise<void>;
  toggleRoutineTime: (time: 'morning' | 'evening' | 'custom') => Promise<void>;
  setDisplayName: (name: string) => Promise<void>;
  updateGuardianInfo: (patch: Partial<LittleJoysGuardianInfo>) => Promise<void>;
  setAuthSession: (mode: OnboardingState['authMode'], email?: string | null) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) {
    throw new Error('useOnboarding must be used within an OnboardingProvider');
  }
  return ctx;
}

export const OnboardingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<OnboardingState>(INITIAL_ONBOARDING_STATE);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const raw = await AsyncStorage.getItem(ONBOARDING_STORAGE_KEY);
        if (!active) return;
        setState(hydrateOnboardingPayload(raw));
      } catch {
        // Fallback safely to initial onboarding state.
      } finally {
        if (active) setIsHydrated(true);
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const updateAndPersist = useCallback(async (updater: (prev: OnboardingState) => OnboardingState) => {
    let nextState: OnboardingState | null = null;
    setState((prev) => {
      nextState = {
        ...updater(prev),
        updatedAt: new Date().toISOString(),
      };
      return nextState;
    });
    if (nextState) {
      await AsyncStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(nextState));
    }
  }, []);

  const setCurrentStep = useCallback(
    async (step: OnboardingStepKey) => {
      await updateAndPersist((prev) => ({ ...prev, currentStep: step }));
    },
    [updateAndPersist],
  );

  const setSelectedThemeId = useCallback(
    async (themeId: ThemeId) => {
      await updateAndPersist((prev) => ({ ...prev, selectedThemeId: themeId }));
    },
    [updateAndPersist],
  );

  const toggleBrand = useCallback(
    async (brand: BrandSlug) => {
      await updateAndPersist((prev) => toggleBrandSelection(prev, brand));
    },
    [updateAndPersist],
  );

  const toggleConcern = useCallback(
    async (concern: string) => {
      await updateAndPersist((prev) => {
        const exists = prev.wellnessConcerns.includes(concern);
        return {
          ...prev,
          wellnessConcerns: exists
            ? prev.wellnessConcerns.filter((c) => c !== concern)
            : [...prev.wellnessConcerns, concern],
        };
      });
    },
    [updateAndPersist],
  );

  const toggleRoutineTime = useCallback(
    async (time: 'morning' | 'evening' | 'custom') => {
      await updateAndPersist((prev) => {
        const exists = prev.preferredRoutineTimes.includes(time);
        return {
          ...prev,
          preferredRoutineTimes: exists
            ? prev.preferredRoutineTimes.filter((t) => t !== time)
            : [...prev.preferredRoutineTimes, time],
        };
      });
    },
    [updateAndPersist],
  );

  const setDisplayName = useCallback(
    async (displayName: string) => {
      await updateAndPersist((prev) => ({ ...prev, displayName }));
    },
    [updateAndPersist],
  );

  const updateGuardianInfo = useCallback(
    async (patch: Partial<LittleJoysGuardianInfo>) => {
      await updateAndPersist((prev) => applyGuardianPatch(prev, patch));
    },
    [updateAndPersist],
  );

  const setAuthSession = useCallback(
    async (authMode: OnboardingState['authMode'], email?: string | null) => {
      await updateAndPersist((prev) => ({
        ...prev,
        authMode,
        userEmail: email !== undefined ? email : prev.userEmail,
      }));
    },
    [updateAndPersist],
  );

  const completeOnboarding = useCallback(async () => {
    await updateAndPersist((prev) => ({
      ...prev,
      completed: true,
      currentStep: 'welcome-home',
    }));
  }, [updateAndPersist]);

  const resetOnboarding = useCallback(async () => {
    const resetState: OnboardingState = {
      ...INITIAL_ONBOARDING_STATE,
      updatedAt: new Date().toISOString(),
    };
    setState(resetState);
    await AsyncStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(resetState));
  }, []);

  const value = useMemo<OnboardingContextValue>(
    () => ({
      state,
      isHydrated,
      setCurrentStep,
      setSelectedThemeId,
      toggleBrand,
      toggleConcern,
      toggleRoutineTime,
      setDisplayName,
      updateGuardianInfo,
      setAuthSession,
      completeOnboarding,
      resetOnboarding,
    }),
    [
      completeOnboarding,
      isHydrated,
      resetOnboarding,
      setAuthSession,
      setCurrentStep,
      setDisplayName,
      setSelectedThemeId,
      state,
      toggleBrand,
      toggleConcern,
      toggleRoutineTime,
      updateGuardianInfo,
    ],
  );

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
};
