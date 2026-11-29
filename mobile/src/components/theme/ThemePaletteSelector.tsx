import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radii, Shadows, Spacing, useTheme } from '../../theme';
import type { ThemeId, ThemePalette } from '../../types/theme';
import { api } from '../../services/apiClient';
import { AppText } from '../ui';

interface ThemePaletteSelectorProps {
  onSelectTheme?: (themeId: ThemeId) => void;
  onPreviewTheme?: (themeId: ThemeId) => void;
  showPreviewBanner?: boolean;
}

/**
 * Shared theme preview & selection grid reused in Onboarding (Screen 5) and Profile > Appearance.
 */
export const ThemePaletteSelector: React.FC<ThemePaletteSelectorProps> = ({
  onSelectTheme,
  onPreviewTheme,
  showPreviewBanner = true,
}) => {
  const { palettes, effectiveThemeId, theme, selectTheme, previewTheme } = useTheme();

  const handlePress = (palette: ThemePalette) => {
    void Haptics.selectionAsync().catch(() => undefined);
    if (onPreviewTheme) {
      onPreviewTheme(palette.id);
    } else {
      previewTheme(null);
    }
    void selectTheme(palette.id);
    onSelectTheme?.(palette.id);
    // Background sync theme to remote profile when authenticated
    void api.updateProfile({ theme_preference: palette.id }).catch(() => undefined);
  };

  return (
    <View style={styles.container}>
      {showPreviewBanner ? (
        <View
          style={[
            styles.livePreviewCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              shadowColor: theme.colors.shadow,
            },
            Shadows.card,
          ]}
        >
          <View style={styles.previewHeader}>
            <View style={[styles.previewBadge, { backgroundColor: theme.colors.accentSoft }]}>
              <AppText variant="micro" style={{ color: theme.colors.textPrimary, fontWeight: '600' }}>
                LIVE PREVIEW · {theme.name.toUpperCase()}
              </AppText>
            </View>
            <View style={[styles.previewNavPill, { backgroundColor: theme.colors.navigation }]}>
              <AppText variant="micro" style={{ color: theme.colors.navigationText }}>
                Nav
              </AppText>
            </View>
          </View>
          <AppText variant="h3" style={{ color: theme.colors.textPrimary }}>
            Calm, readable, yours.
          </AppText>
          <AppText variant="caption" style={{ color: theme.colors.textSecondary }}>
            {theme.description}
          </AppText>
          <View style={styles.previewActionRow}>
            <View style={[styles.previewButton, { backgroundColor: theme.colors.accent }]}>
              <AppText variant="caption" style={{ color: theme.colors.onAccent, fontWeight: '600' }}>
                Morning Routine
              </AppText>
            </View>
            <View
              style={[
                styles.previewSecondary,
                { backgroundColor: theme.colors.surfaceMuted, borderColor: theme.colors.border },
              ]}
            >
              <AppText variant="caption" style={{ color: theme.colors.textPrimary }}>
                3-day streak
              </AppText>
            </View>
          </View>
        </View>
      ) : null}

      <View style={styles.grid}>
        {palettes.map((palette) => {
          const isSelected = effectiveThemeId === palette.id;
          return (
            <Pressable
              key={palette.id}
              onPress={() => handlePress(palette)}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${palette.name} theme`}
              style={({ pressed }) => [
                styles.paletteCard,
                {
                  backgroundColor: palette.colors.background,
                  borderColor: isSelected ? palette.colors.accent : palette.colors.border,
                  borderWidth: isSelected ? 2 : 1,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={styles.swatches}>
                  <View style={[styles.swatch, { backgroundColor: palette.colors.background, borderColor: palette.colors.border, borderWidth: 1 }]} />
                  <View style={[styles.swatch, { backgroundColor: palette.colors.surface }]} />
                  <View style={[styles.swatch, { backgroundColor: palette.colors.accent }]} />
                  <View style={[styles.swatch, { backgroundColor: palette.colors.navigation }]} />
                </View>
                {isSelected ? (
                  <View style={[styles.checkCircle, { backgroundColor: palette.colors.accent }]}>
                    <Ionicons name="checkmark" size={13} color={palette.colors.onAccent} />
                  </View>
                ) : null}
              </View>

              <AppText variant="title" style={{ color: palette.colors.textPrimary }}>
                {palette.name}
              </AppText>
              <AppText
                variant="micro"
                numberOfLines={2}
                style={{ color: palette.colors.textSecondary }}
              >
                {palette.description}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  livePreviewCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xxs,
  },
  previewBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: Radii.pill,
  },
  previewNavPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: Radii.pill,
  },
  previewActionRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  previewButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
  },
  previewSecondary: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  paletteCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.xxs,
  },
  swatches: {
    flexDirection: 'row',
    gap: 4,
  },
  swatch: {
    width: 14,
    height: 14,
    borderRadius: Radii.pill,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
