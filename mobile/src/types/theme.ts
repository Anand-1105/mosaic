export type ThemeId = 'warmth' | 'monochrome' | 'sage' | 'midnight';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  statusBarStyle: 'light' | 'dark';
  colors: {
    background: string;
    surface: string;
    surfaceElevated: string;
    surfaceMuted: string;
    accent: string;
    accentSecondary: string;
    accentSoft: string;
    onAccent: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    border: string;
    borderSubtle: string;
    navigation: string;
    navigationText: string;
    navigationInactive: string;
    tabActiveForeground: string;
    tabInactiveForeground: string;
    shadow: string;
    success: string;
    warning: string;
    error: string;
    info: string;
    mosiBody: string;
    mosiHighlight: string;
    mosiEye: string;
    mosiCheek: string;
  };
}

export interface ThemePreferenceState {
  /** Explicitly chosen theme; null means follow system light/dark default until chosen. */
  selectedThemeId: ThemeId | null;
  /** Temporary preview theme (e.g. during onboarding or Appearance preview). */
  previewThemeId: ThemeId | null;
  /** Last synced timestamp (ISO string) when connected to backend profile. */
  lastSyncedAt: string | null;
}
