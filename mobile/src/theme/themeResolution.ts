import type { ThemeId } from '../types/theme';

export interface ThemeResolutionInput {
  selectedThemeId: ThemeId | null;
  previewThemeId: ThemeId | null;
  systemColorScheme: 'light' | 'dark' | null | undefined;
  defaultThemeId?: ThemeId;
}

export function isValidThemeId(value: unknown): value is ThemeId {
  return value === 'warmth' || value === 'monochrome' || value === 'sage' || value === 'midnight';
}

export function resolveThemeSelection({
  selectedThemeId,
  previewThemeId,
  systemColorScheme,
  defaultThemeId = 'warmth',
}: ThemeResolutionInput): ThemeId {
  if (previewThemeId && isValidThemeId(previewThemeId)) {
    return previewThemeId;
  }
  if (selectedThemeId && isValidThemeId(selectedThemeId)) {
    return selectedThemeId;
  }
  return systemColorScheme === 'dark' ? 'midnight' : defaultThemeId;
}
