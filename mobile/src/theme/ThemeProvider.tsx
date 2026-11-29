import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import type { ThemeId, ThemePalette } from '../types/theme';
import { EDITORIAL_ONBOARDING_PALETTE, PALETTES, THEME_LIST } from './palettes';
import { isValidThemeId, resolveThemeSelection } from './themeResolution';

export const THEME_STORAGE_KEY = '@mosaic_smartcare/theme_preference_v1';

interface StoredThemePayload {
  selectedThemeId: ThemeId | null;
  lastSyncedAt: string | null;
}

export interface ThemeContextValue {
  /** Active resolved palette (respects previewThemeId > selectedThemeId > system fallback). */
  theme: ThemePalette;
  /** Currently persisted/explicit theme ID, or null if following system default. */
  selectedThemeId: ThemeId | null;
  /** Resolved effective theme ID even when selectedThemeId is null. */
  effectiveThemeId: ThemeId;
  /** Active temporary preview ID (used in theme pickers without overwriting saved choice). */
  previewThemeId: ThemeId | null;
  /** True once persisted theme preference has been hydrated from AsyncStorage. */
  isHydrated: boolean;
  /** Last timestamp theme was synced with backend profile (Phase 2+). */
  lastSyncedAt: string | null;
  /** Available palettes list. */
  palettes: ThemePalette[];
  /** Editorial black-and-white tokens for onboarding screens. */
  editorialTheme: ThemePalette;
  /** Persist a new user-selected theme (clears temporary preview). */
  selectTheme: (id: ThemeId) => Promise<void>;
  /** Preview a theme temporarily without saving. */
  previewTheme: (id: ThemeId | null) => void;
  /** Reset to follow system light/dark defaults. */
  resetToSystemDefault: () => Promise<void>;
  /** Hook for Phase 2 backend profile synchronization. */
  applyRemoteThemeSync: (remoteThemeId: ThemeId, syncedAt?: string) => Promise<void>;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemColorScheme = useColorScheme();
  const [selectedThemeId, setSelectedThemeId] = useState<ThemeId | null>(null);
  const [previewThemeId, setPreviewThemeId] = useState<ThemeId | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const raw = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (!active) return;
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<StoredThemePayload>;
          if (parsed.selectedThemeId && isValidThemeId(parsed.selectedThemeId)) {
            setSelectedThemeId(parsed.selectedThemeId);
          }
          if (typeof parsed.lastSyncedAt === 'string') {
            setLastSyncedAt(parsed.lastSyncedAt);
          }
        }
      } catch {
        // Fallback safely to default palette if storage read fails.
      } finally {
        if (active) {
          setIsHydrated(true);
        }
      }
    };
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const persistPreference = useCallback(async (themeId: ThemeId | null, syncedAt: string | null) => {
    const payload: StoredThemePayload = {
      selectedThemeId: themeId,
      lastSyncedAt: syncedAt,
    };
    await AsyncStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(payload));
  }, []);

  const selectTheme = useCallback(
    async (id: ThemeId) => {
      setPreviewThemeId(null);
      setSelectedThemeId(id);
      await persistPreference(id, lastSyncedAt);
    },
    [lastSyncedAt, persistPreference],
  );

  const previewTheme = useCallback((id: ThemeId | null) => {
    setPreviewThemeId(id);
  }, []);

  const resetToSystemDefault = useCallback(async () => {
    setPreviewThemeId(null);
    setSelectedThemeId(null);
    await persistPreference(null, null);
  }, [persistPreference]);

  const applyRemoteThemeSync = useCallback(
    async (remoteThemeId: ThemeId, syncedAt?: string) => {
      const timestamp = syncedAt ?? new Date().toISOString();
      setPreviewThemeId(null);
      setSelectedThemeId(remoteThemeId);
      setLastSyncedAt(timestamp);
      await persistPreference(remoteThemeId, timestamp);
    },
    [persistPreference],
  );

  const effectiveThemeId = useMemo(
    () => resolveThemeSelection({ selectedThemeId, previewThemeId, systemColorScheme }),
    [previewThemeId, selectedThemeId, systemColorScheme],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: PALETTES[effectiveThemeId],
      selectedThemeId,
      effectiveThemeId,
      previewThemeId,
      isHydrated,
      lastSyncedAt,
      palettes: THEME_LIST,
      editorialTheme: EDITORIAL_ONBOARDING_PALETTE,
      selectTheme,
      previewTheme,
      resetToSystemDefault,
      applyRemoteThemeSync,
    }),
    [
      applyRemoteThemeSync,
      effectiveThemeId,
      isHydrated,
      lastSyncedAt,
      previewTheme,
      previewThemeId,
      resetToSystemDefault,
      selectTheme,
      selectedThemeId,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
